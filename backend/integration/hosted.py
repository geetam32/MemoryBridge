"""Run hosted assertions after separately approving and applying a specific fixture bundle."""

import argparse
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from .target import TargetError, connect_database, load_target, restrict_network


def verify_installation(target, digest):
    db = connect_database(target)
    try:
        cursor = db.cursor()
        cursor.execute("set transaction read only")
        cursor.execute("select project_ref,bundle_sha256 from memora_publication.test_installation")
        if [tuple(row) for row in cursor.fetchall()] != [(target.ref, digest)]:
            raise TargetError("Installed fixture does not match the approved project and bundle.")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--approved-ref", required=True)
    parser.add_argument("--approved-digest", required=True)
    args = parser.parse_args()
    try:
        target = load_target(args.approved_ref)
        from .fixtures import SCENARIOS, bundle
        if args.approved_digest not in {bundle(name)[2] for name in SCENARIOS}:
            raise TargetError("Expected the digest of a current reviewed fixture bundle.")
        if input(f"Type {target.ref} to authorize synthetic test writes and cleanup: ") != target.ref:
            raise TargetError("Project confirmation did not match.")
        from .suite import run
        # SDKs and application settings must not inherit proxies, provider keys or workspace .env.
        retained = {"PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP", "USERPROFILE"}
        for name in tuple(os.environ):
            if name.upper() not in retained:
                del os.environ[name]
        old_directory = Path.cwd()
        with TemporaryDirectory(prefix="memora-hosted-") as workspace:
            os.chdir(workspace)
            try:
                with restrict_network(((target.api_host, 443), (target.db_host, 5432))):
                    verify_installation(target, args.approved_digest)
                    return run(target)
            finally:
                os.chdir(old_directory)
    except TargetError as exc:
        print(str(exc))
    except Exception as exc:
        print(f"Hosted verification could not start ({type(exc).__name__}).")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
