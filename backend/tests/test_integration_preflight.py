import base64
import json
import socket

import pytest

from integration import target
from integration.fixtures import SCENARIOS, bundle

REF = "a" * 20
EXISTING = "b" * 20
POOLER = "aws-0-test-region.pooler.supabase.com"


def legacy_key(ref, role):
    body = base64.urlsafe_b64encode(json.dumps({"ref": ref, "role": role}).encode()).decode().rstrip("=")
    return f"test.{body}.test"


@pytest.fixture
def config(tmp_path):
    ca = tmp_path / "test-ca.pem"
    ca.touch()
    return {
        "MEMORA_RUN_HOSTED_INTEGRATION": "1",
        "MEMORA_TEST_PROJECT_REF": REF,
        "MEMORA_EXISTING_PROJECT_REF": EXISTING,
        "MEMORA_TEST_SUPABASE_URL": f"https://{REF}.supabase.co",
        "MEMORA_TEST_SUPABASE_ANON_KEY": legacy_key(REF, "anon"),
        "MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY": legacy_key(REF, "service_role"),
        "MEMORA_TEST_DATABASE_URL": f"postgresql://postgres.{REF}:placeholder@{POOLER}:5432/postgres",
        "MEMORA_TEST_DATABASE_SSLROOTCERT": str(ca),
    }


def test_approved_pooler_and_direct(config):
    pooler = target.validate(config, REF)
    assert (pooler.db_host, pooler.db_user) == (POOLER, f"postgres.{REF}")
    assert pooler.password not in repr(pooler)
    config["MEMORA_TEST_DATABASE_URL"] = f"postgresql://postgres:x@db.{REF}.supabase.co:5432/postgres"
    assert target.validate(config, REF).db_user == "postgres"


@pytest.mark.parametrize(("name", "value"), [
    ("MEMORA_RUN_HOSTED_INTEGRATION", "0"),
    ("MEMORA_TEST_PROJECT_REF", EXISTING),
    ("MEMORA_EXISTING_PROJECT_REF", REF),
    ("MEMORA_EXISTING_PROJECT_REF", ""),
    ("MEMORA_TEST_SUPABASE_URL", f"https://{EXISTING}.supabase.co"),
    ("MEMORA_TEST_SUPABASE_URL", f"https://{REF}.supabase.co.example.invalid"),
    ("MEMORA_TEST_SUPABASE_ANON_KEY", legacy_key(EXISTING, "anon")),
    ("MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY", legacy_key(EXISTING, "service_role")),
    ("MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY", legacy_key(REF, "anon")),
    ("MEMORA_TEST_DATABASE_URL", f"postgresql://postgres.{EXISTING}:x@{POOLER}:5432/postgres"),
    ("MEMORA_TEST_DATABASE_URL", f"postgresql://postgres:x@db.{EXISTING}.supabase.co:5432/postgres"),
    ("MEMORA_TEST_DATABASE_URL", f"postgresql://postgres.{REF}:x@{POOLER}:6543/postgres"),
    ("MEMORA_TEST_DATABASE_URL", f"postgresql://postgres.{REF}:x@{POOLER}:5432/postgres?sslmode=disable"),
    ("MEMORA_TEST_DATABASE_SSLROOTCERT", ""),
])
def test_invalid_config(config, name, value):
    config[name] = value
    with pytest.raises(target.TargetError):
        target.validate(config, REF)


def test_unapproved_reference(config):
    with pytest.raises(target.TargetError):
        target.validate(config, EXISTING)


def test_no_fallback_to_environment(monkeypatch, tmp_path):
    monkeypatch.setattr(target, "CONFIG", tmp_path / ".env.integration-test")
    monkeypatch.setenv("MEMORA_RUN_HOSTED_INTEGRATION", "1")
    with pytest.raises(target.TargetError, match="missing"):
        target.load_target(REF)


def test_hosted_network_allowlist_rejects_provider_and_other_project(monkeypatch):
    permitted = f"{REF}.supabase.co"
    ip = "192.0.2.10"
    monkeypatch.setattr(socket, "getaddrinfo", lambda *args: [(2, 1, 6, "", (ip, 443))])
    attempted = []
    monkeypatch.setattr(socket.socket, "connect", lambda _, address: attempted.append(address))
    with target.restrict_network(((permitted, 443),)):
        for host, port in [(f"{EXISTING}.supabase.co", 443), (permitted, 80),
                           ("generativelanguage.googleapis.com", 443), ("api.groq.com", 443)]:
            with pytest.raises(OSError):
                socket.getaddrinfo(host, port)
        with socket.socket() as sock:
            with pytest.raises(OSError):
                sock.connect((ip, 443))
            socket.getaddrinfo(permitted, 443)
            with pytest.raises(OSError):
                sock.connect((ip, 80))
            sock.connect((ip, 443))
    assert attempted == [(ip, 443)]


def test_hosted_network_allows_internal_socketpair():
    with target.restrict_network(((f"{REF}.supabase.co", 443),)):
        left, right = socket.socketpair()
        with left, right:
            left.sendall(b"local")
            assert right.recv(5) == b"local"



@pytest.mark.parametrize("scenario", SCENARIOS)
def test_fixture_bundle_is_complete_and_deterministic(scenario):
    files, statements, digest = bundle(scenario)
    assert len(files) == len(set(files)) == len(statements)
    assert len(digest) == 64 and bundle(scenario)[2] == digest
    assert sum("migrations/005_" in file for file in files) == 2
    assert sum("migrations/006_" in file for file in files) == 1
    assert sum("migrations/008_" in file for file in files) == 1
    assert any("021_everyday" in file for file in files)
    assert any("022_verify_upgrade" in file for file in files) == (scenario != "clean")
    assert any("013_verify_partial" in file for file in files) == (scenario == "partial-006")


def test_duplicate_configuration_rejected_before_validation(monkeypatch, tmp_path):
    path = tmp_path / ".env.integration-test"
    path.write_text("MEMORA_RUN_HOSTED_INTEGRATION=0\nMEMORA_RUN_HOSTED_INTEGRATION=1\n")
    monkeypatch.setattr(target, "CONFIG", path)
    with pytest.raises(target.TargetError, match="duplicate"):
        target.load_target(REF)


@pytest.mark.parametrize("failure", ["statement", "commit"])
def test_fixture_failure_reports_safe_transaction_state(monkeypatch, config, failure):
    from contextlib import nullcontext
    from unittest.mock import Mock

    from integration import fixtures

    database = Mock()
    cursor = database.cursor.return_value
    cursor.fetchone.return_value = [True]
    driver_error = RuntimeError({"C": "42501", "M": "private driver details"})

    def execute(sql, *args):
        if failure == "statement" and sql == "synthetic statement":
            raise driver_error

    cursor.execute.side_effect = execute
    if failure == "commit":
        database.commit.side_effect = driver_error
    monkeypatch.setattr(fixtures, "restrict_network", lambda *_: nullcontext())
    monkeypatch.setattr(fixtures, "connect_database", lambda *_: database)
    with pytest.raises(target.TargetError) as result:
        fixtures.apply(target.validate(config, REF), ["approved.sql"], ["synthetic statement"], "a" * 64)
    message = str(result.value)
    assert "private driver details" not in message
    if failure == "statement":
        assert "approved.sql (SQLSTATE 42501). Rollback acknowledged." in message
        database.rollback.assert_called_once()
        database.commit.assert_not_called()
    else:
        assert "commit outcome is unknown" in message
        database.rollback.assert_not_called()
    database.close.assert_called_once()
