"""Generate a checksum-bound schema plan without linking the workspace or using a CLI push."""

import argparse
import hashlib
import json
from pathlib import Path
import re

from .target import TargetError, connect_database, load_target, restrict_network

ROOT = Path(__file__).resolve().parents[2] / "supabase"
FIXTURES = ROOT / "test_fixtures"
SCENARIOS = {
    "clean": ((), False),
    "everyday-only": (("006",), False),
    "ffmpeg-only": (("007",), False),
    "both-005": (("006", "007"), False),
    "partial-006": (("006", "007"), True),
}


def bundle(scenario):
    manifest = json.loads((FIXTURES / "manifest.json").read_text(encoding="utf-8"))
    bodies = {}
    for item in manifest["files"]:
        raw = (ROOT / item["source"]).read_text(encoding="utf-8")
        if hashlib.sha256(raw.encode()).hexdigest() != item["sha256_lf"]:
            raise TargetError("Fixture checksum mismatch. Review the manifest.")
        # Remove only standalone historical file wrappers. The driver owns the transaction.
        raw = re.sub(r"(?im)^(?:begin|commit);[ \t]*$", "", raw)
        bodies[item["id"]] = (item["source"], raw)

    starting_005, partial = SCENARIOS[scenario]
    prefix = [f"{i:03}" for i in range(1, 6)]
    if scenario != "clean":
        prefix.extend(starting_005)
        if partial:
            prefix.append("012")
        prefix.append("014")
        if partial:
            prefix.append("013")
    sequence = prefix + [i for i in ("006", "007", "008", "009", "010") if i not in starting_005]
    sequence += ["020", "021"]
    if scenario != "clean":
        sequence.append("022")
    statements = [f"-- scratch {i} {bodies[i][0]}\n{bodies[i][1]}" for i in sequence]
    if scenario != "clean":
        # Record and verify the declared shape before attempting any correction.
        expected_everyday = str("006" in starting_005).lower()
        expected_ffmpeg = str("007" in starting_005).lower()
        statements.insert(len(prefix) - (2 if partial else 1), f"""
          do $$
          begin
            if (to_regclass('public.everyday_entries') is not null) <> {expected_everyday}
                or (to_regclass('public.permitted_music_tracks') is not null) <> {expected_ffmpeg} then
              raise exception 'Historical 005 footprint differs from declared fixture';
            end if;
          end $$;
        """)
    digest = hashlib.sha256("\n".join(statements).encode()).hexdigest()
    files = [bodies[i][0] for i in sequence]
    if scenario != "clean":
        files.insert(len(prefix) - (2 if partial else 1), "generated: verify declared historical 005 footprint")
    return files, statements, digest


def preflight(cursor):
    cursor.execute("""
        select
          to_regclass('auth.users') is not null and to_regclass('storage.objects') is not null
          and not exists (select 1 from auth.users)
          and not exists (select 1 from storage.buckets)
          and not exists (select 1 from pg_class c join pg_namespace n on c.relnamespace=n.oid
                          where n.nspname='public' and c.relkind in ('r','p','v','m','f')
                            and not exists (select 1 from pg_depend d where d.classid='pg_class'::regclass
                                            and d.objid=c.oid and d.deptype='e'))
          and to_regnamespace('memora_publication') is null
    """)
    if tuple(cursor.fetchone() or ()) != (True,):
        raise TargetError("Fixture application requires an empty standalone Supabase test database.")


def _sqlstate(error):
    details = error.args[0] if error.args else None
    code = details.get("C") if isinstance(details, dict) else None
    return code if isinstance(code, str) and re.fullmatch(r"[A-Z0-9]{5}", code) else "unavailable"


def apply(target, files, statements, digest):
    with restrict_network(((target.db_host, 5432),)):
        database = connect_database(target)
        step = "transaction preflight"
        committing = False
        try:
            cursor = database.cursor()
            cursor.execute("set local statement_timeout = '45s'")
            cursor.execute("set local search_path = public, extensions")
            cursor.execute("set local lock_timeout = '5s'")
            cursor.execute("select pg_advisory_xact_lock(12021202)")
            preflight(cursor)
            for step, statement in zip(files, statements, strict=True):
                cursor.execute(statement)
            step = "installation marker and schema reload"
            cursor.execute("""
                create table memora_publication.test_installation (
                  project_ref text primary key, bundle_sha256 text not null
                )
            """)
            cursor.execute(
                "insert into memora_publication.test_installation values (%s,%s)", (target.ref, digest)
            )
            cursor.execute("notify pgrst, 'reload schema'")
            committing = True
            database.commit()
        except Exception as exc:
            if committing:
                raise TargetError(
                    "Fixture commit outcome is unknown. Inspect the authorized installation marker before retrying."
                ) from None
            try:
                database.rollback()
                outcome = "Rollback acknowledged."
            except Exception:
                outcome = "Rollback could not be confirmed."
            if isinstance(exc, TargetError):
                raise TargetError(f"{exc} {outcome}") from None
            raise TargetError(f"Fixture failed at {step} (SQLSTATE {_sqlstate(exc)}). {outcome}") from None
        finally:
            database.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario", choices=SCENARIOS)
    parser.add_argument("--apply", action="store_true", help="Apply a separately approved bundle")
    parser.add_argument("--approved-ref")
    parser.add_argument("--approved-digest")
    args = parser.parse_args()
    try:
        files, statements, digest = bundle(args.scenario)
        print(f"Scenario {args.scenario}, bundle {digest}")
        for source in files:
            print(f"  {source}")
        if not args.apply:
            return 0
        if not args.approved_ref or args.approved_digest != digest:
            raise TargetError("Explicit approval for the target ref and current bundle digest is required.")
        target = load_target(args.approved_ref)
        if input(f"Type the approved project ref ({target.ref}) to apply this fixture: ") != target.ref:
            raise TargetError("Project confirmation did not match.")
        apply(target, files, statements, digest)
        print("Fixture transaction committed on the selected isolated project.")
        return 0
    except TargetError as exc:
        print(str(exc))
    except Exception as exc:
        # Driver and SQL errors may contain connection strings or raw SQL.
        print(f"Fixture operation failed ({type(exc).__name__}). No success was recorded.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
