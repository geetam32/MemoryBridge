"""Keep the backend suite offline even if a local .env points at hosted services."""

import socket

import pytest


@pytest.fixture(autouse=True)
def block_non_loopback_network(monkeypatch):
    connect = socket.socket.connect
    connect_ex = socket.socket.connect_ex
    getaddrinfo = socket.getaddrinfo

    def require_loopback(host):
        if host not in {"127.0.0.1", "::1", "localhost", b"127.0.0.1", b"::1", b"localhost"}:
            raise OSError("External networking is disabled in backend tests.")

    def local_connect(sock, address):
        require_loopback(address[0])
        return connect(sock, address)

    def local_connect_ex(sock, address):
        require_loopback(address[0])
        return connect_ex(sock, address)

    def local_getaddrinfo(host, *args, **kwargs):
        require_loopback(host)
        return getaddrinfo(host, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", local_connect)
    monkeypatch.setattr(socket.socket, "connect_ex", local_connect_ex)
    monkeypatch.setattr(socket, "getaddrinfo", local_getaddrinfo)
