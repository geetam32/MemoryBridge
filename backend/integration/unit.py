"""Run tests without inheriting the workspace environment or provider credentials."""

import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory


def main():
    backend = Path(__file__).resolve().parents[1]
    retained = {"PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP", "USERPROFILE"}
    for name in tuple(os.environ):
        if name.upper() not in retained:
            del os.environ[name]
    import pytest
    previous = Path.cwd()
    with TemporaryDirectory(prefix="memora-unit-") as directory:
        os.chdir(directory)
        try:
            return pytest.main(["-q", "-ra", "--tb=short", str(backend / "tests"), *sys.argv[1:]])
        finally:
            os.chdir(previous)


if __name__ == "__main__":
    raise SystemExit(main())
