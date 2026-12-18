"""Bind the hosted test process to one explicitly approved Supabase project."""

import base64
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
import json
from pathlib import Path
import re
import socket
import ssl
from unittest.mock import patch
from urllib.parse import unquote, urlsplit

from dotenv.parser import parse_stream

CONFIG = Path(__file__).resolve().parents[1] / ".env.integration-test"
KEYS = {
    "MEMORA_RUN_HOSTED_INTEGRATION", "MEMORA_TEST_PROJECT_REF", "MEMORA_EXISTING_PROJECT_REF",
    "MEMORA_TEST_SUPABASE_URL", "MEMORA_TEST_SUPABASE_ANON_KEY", "MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY",
    "MEMORA_TEST_DATABASE_URL", "MEMORA_TEST_DATABASE_SSLROOTCERT",
}
REF = re.compile(r"[a-z0-9]{20}")
POOLER = re.compile(r"aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com")


class TargetError(ValueError):
    pass


@dataclass(frozen=True)
class Target:
    ref: str
    api_host: str
    db_host: str
    db_user: str
    password: str = field(repr=False)
    anon_key: str = field(repr=False)
    service_key: str = field(repr=False)
    ca_file: Path = field(repr=False)


def _legacy_key(key, ref, role):
    # This preflight binds otherwise ambiguous local inputs. Supabase verifies the signature.
    try:
        header, body, signature = key.split(".")
        claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        valid = bool(header and signature) and claims.get("ref") == ref and claims.get("role") == role
    except (ValueError, AttributeError):
        valid = False
    if not valid:
        raise TargetError("Expected project-bound legacy API keys with the correct roles.")


def validate(config, approved_ref):
    if config.get("MEMORA_RUN_HOSTED_INTEGRATION") != "1":
        raise TargetError("Hosted integration opt-in is required.")
    ref = config.get("MEMORA_TEST_PROJECT_REF") or ""
    existing = config.get("MEMORA_EXISTING_PROJECT_REF") or ""
    if not REF.fullmatch(ref) or not REF.fullmatch(existing) or ref != approved_ref or ref == existing:
        raise TargetError("Test and existing project identities must be distinct and explicitly confirmed.")
    host = f"{ref}.supabase.co"
    if config.get("MEMORA_TEST_SUPABASE_URL") != f"https://{host}":
        raise TargetError("API URL must match the exact authorized project origin.")

    try:
        dsn = urlsplit(config.get("MEMORA_TEST_DATABASE_URL") or "")
        db_host = dsn.hostname or ""
        direct = db_host == f"db.{ref}.supabase.co" and dsn.username == "postgres"
        pooler = POOLER.fullmatch(db_host) and dsn.username == f"postgres.{ref}"
        if (dsn.scheme not in {"postgres", "postgresql"} or not (direct or pooler)
                or dsn.port != 5432 or dsn.path != "/postgres" or not dsn.password
                or dsn.query or dsn.fragment or dsn.netloc.count("@") != 1):
            raise ValueError
    except (ValueError, UnicodeError):
        raise TargetError("Database URL must identify the approved direct or session-pooler target.") from None

    anon = config.get("MEMORA_TEST_SUPABASE_ANON_KEY") or ""
    service = config.get("MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY") or ""
    _legacy_key(anon, ref, "anon")
    _legacy_key(service, ref, "service_role")
    ca = Path(config.get("MEMORA_TEST_DATABASE_SSLROOTCERT") or "")
    if not ca.is_absolute() or not ca.is_file():
        raise TargetError("An absolute path to the approved database CA is required.")
    return Target(ref, host, db_host, dsn.username, unquote(dsn.password), anon, service, ca)


def load_target(approved_ref):
    if not CONFIG.is_file():
        raise TargetError("Dedicated hosted test configuration is missing.")
    config = {}
    with CONFIG.open(encoding="utf-8") as stream:
        for entry in parse_stream(stream):
            if entry.error or (entry.key is not None and (entry.key not in KEYS or entry.key in config)):
                raise TargetError("Dedicated configuration contains invalid, duplicate or unexpected fields.")
            if entry.key is not None:
                config[entry.key] = entry.value
    return validate(config, approved_ref)


@contextmanager
def restrict_network(endpoints=()):
    """Allow DNS and TCP only for the exact host/port pairs, or loopback by default."""
    make_pair = socket.socketpair
    creating_pair = ContextVar("creating_pair", default=False)
    dns = socket.getaddrinfo
    connect = socket.socket.connect
    connect_ex = socket.socket.connect_ex
    permitted = set()
    approved = set(endpoints)

    def getaddrinfo(host, port, *args, **kwargs):
        if isinstance(host, bytes):
            host = host.decode("ascii")
        if not approved and host in {"localhost", "127.0.0.1", "::1"}:
            return dns(host, port, *args, **kwargs)
        if (host, port) not in approved:
            raise OSError("Network destination is outside the test allowlist.")
        result = dns(host, port, *args, **kwargs)
        permitted.update((entry[4][0], entry[4][1]) for entry in result)
        return result

    def check(address):
        if not isinstance(address, tuple) or len(address) < 2:
            raise OSError("Unexpected test socket address.")
        if (not approved or creating_pair.get()) and address[0] in {"127.0.0.1", "::1"}:
            return
        if (address[0], address[1]) not in permitted:
            raise OSError("Socket destination is outside the test allowlist.")

    def guarded_connect(sock, address):
        check(address)
        return connect(sock, address)

    def guarded_connect_ex(sock, address):
        check(address)
        return connect_ex(sock, address)

    def socketpair(*args, **kwargs):
        marker = creating_pair.set(True)
        try:
            return make_pair(*args, **kwargs)
        finally:
            creating_pair.reset(marker)

    with (patch.object(socket, "socketpair", socketpair),
          patch.object(socket, "getaddrinfo", getaddrinfo),
          patch.object(socket.socket, "connect", guarded_connect),
          patch.object(socket.socket, "connect_ex", guarded_connect_ex)):
        yield


def connect_database(target):
    # The pure Python driver uses the guarded socket calls. TLS verifies chain and hostname.
    import pg8000.dbapi

    context = ssl.create_default_context(cafile=str(target.ca_file))
    return pg8000.dbapi.connect(
        host=target.db_host, port=5432, user=target.db_user, password=target.password,
        database="postgres", timeout=12, ssl_context=context,
    )
