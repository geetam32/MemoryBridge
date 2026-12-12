"""Assertions against a real isolated Supabase installation. Output excludes response bodies."""

from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path
import secrets
import subprocess
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4
import wave

import httpx

from .target import connect_database


class CheckFailed(AssertionError):
    pass


def require(condition, label):
    if not condition:
        raise CheckFailed(label)


class Fixtures:
    def __init__(self, http, target):
        self.http = http
        self.target = target
        self.users = []
        self.patients = []
        self.objects = []

    def request(self, method, path, *, actor="service", **kwargs):
        if not path.startswith("/") or path.startswith("//"):
            raise ValueError("Expected a project-relative API path.")
        key = self.target.service_key if actor == "service" else self.target.anon_key
        token = key if actor in {"service", "anon"} else actor
        headers = {"apikey": key, "Authorization": f"Bearer {token}", **kwargs.pop("headers", {})}
        return self.http.request(method, path, headers=headers, **kwargs)

    def row(self, table, payload):
        result = self.request("POST", f"/rest/v1/{table}", json=payload, headers={"Prefer": "return=representation"})
        require(result.status_code == 201, f"Create synthetic {table} row")
        return result.json()[0]

    def user(self):
        email = f"task02b-{uuid4()}@example.invalid"
        password = secrets.token_urlsafe(30)
        result = self.request("POST", "/auth/v1/admin/users",
                              json={"email": email, "password": password, "email_confirm": True})
        require(result.status_code in {200, 201}, "Create synthetic Auth user")
        user_id = result.json()["id"]
        self.users.append(user_id)
        result = self.request("POST", "/auth/v1/token?grant_type=password", actor="anon",
                              json={"email": email, "password": password})
        require(result.status_code == 200, "Sign in synthetic Auth user")
        return user_id, result.json()["access_token"]

    def seed(self):
        self.owner_id, self.owner = self.user()
        invited_id, self.invited = self.user()
        self.invited_id = invited_id
        revoked_id, self.revoked = self.user()
        unrelated_id, self.unrelated = self.user()
        for owner in (self.owner_id, unrelated_id):
            row = self.row("patients", {"display_name": "Synthetic patient", "created_by": owner})
            self.patients.append(row["id"])
        self.patient, self.other = self.patients
        for caregiver, status in ((invited_id, "active"), (revoked_id, "revoked")):
            self.row("caregiver_patient_access", {"patient_id": self.patient, "caregiver_id": caregiver,
                                                 "role": "family", "status": status})
        self.memory = self.row("memories", {"patient_id": self.patient, "title": "Synthetic source",
                                            "created_by": self.owner_id})["id"]
        self.entry = self.row("everyday_entries", {"patient_id": self.patient, "kind": "event",
                                                 "title": "Synthetic event", "author_id": self.owner_id,
                                                 "author_name": "Synthetic owner"})["id"]
        self.token = secrets.token_urlsafe(32)
        from hashlib import sha256
        self.session = self.row("reminiscence_sessions", {"patient_id": self.patient, "created_by": self.owner_id,
                                    "access_token_hash": sha256(self.token.encode()).hexdigest()})["id"]

    def cleanup(self):
        failures = []
        # Attempt every cleanup, even when a separate resource is already unavailable.
        for path in reversed(self.objects):
            bucket, name = path.removeprefix("/storage/v1/object/").split("/", 1)
            try:
                result = self.request("DELETE", f"/storage/v1/object/{bucket}", json={"prefixes": [name]})
                if not result.is_success:
                    failures.append(result.status_code)
            except httpx.HTTPError:
                failures.append("transport")
        for path in [
                     *(f"/rest/v1/everyday_entries?id=eq.{self.entry}" for _ in [0] if hasattr(self, "entry")),
                     *(f"/rest/v1/patients?id=eq.{item}" for item in reversed(self.patients)),
                     *(f"/auth/v1/admin/users/{item}" for item in reversed(self.users))]:
            try:
                result = self.request("DELETE", path)
                if not result.is_success and result.status_code != 404:
                    failures.append(result.status_code)
            except httpx.HTTPError:
                failures.append("transport")
        require(not failures, "Synthetic cleanup failed")


def schema(f):
    db = connect_database(f.target)
    try:
        cursor = db.cursor()
        cursor.execute("""
          select table_name,column_name,data_type from information_schema.columns
          where table_schema='public' and
            ((table_name='patients' and column_name in ('speech_cloud_consent','speech_consent_updated_at'))
             or (table_name='memories' and column_name in ('location_text','group_caption')))
        """)
        require({tuple(row) for row in cursor.fetchall()} == {
            ("patients","speech_cloud_consent","boolean"),
            ("patients","speech_consent_updated_at","timestamp with time zone"),
            ("memories","location_text","text"), ("memories","group_caption","text"),
        }, "006 column types")
        cursor.execute("""
          select relname,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname='public' and relname in
          ('memory_companion_answers','companion_audio_cache','family_members','caregiver_assistance_requests',
           'memory_graph_nodes','memory_graph_edges','memory_graph_sources','everyday_entries','permitted_music_tracks')
        """)
        rows = cursor.fetchall()
        require(len(rows) == 9 and all(row[1] for row in rows), "005–008 tables and RLS")
        cursor.execute("""
          select format_type(a.atttypid,a.atttypmod)
          from pg_attribute a where a.attrelid='public.memory_graph_embeddings'::regclass and a.attname='embedding'
        """)
        require(cursor.fetchone()[0] == "vector(768)", "Graph embedding dimensions")
        cursor.execute("""
          select count(*) from pg_constraint where conname in
          ('fk_mg_sources_node_patient','fk_mg_sources_edge_patient','fk_mg_sources_memory_patient',
           'fk_mg_edges_source_patient','fk_mg_edges_target_patient')
        """)
        require(cursor.fetchone()[0] == 5, "Graph composite ownership constraints")
        cursor.execute("""
          select count(*) from storage.buckets
          where id in ('memory-originals','memory-thumbnails','voice-recordings','generated-video') and not public
        """)
        require(cursor.fetchone()[0] == 4, "Private buckets")
    finally:
        db.close()


def row_isolation(f):
    route = f"/rest/v1/patients?select=id&id=eq.{f.patient}"
    for actor in (f.owner, f.invited):
        response = f.request("GET", route, actor=actor)
        require(response.status_code == 200 and response.json() == [{"id": f.patient}], "Authorized patient lookup")
    for actor in (f.revoked, f.unrelated, "anon"):
        response = f.request("GET", route, actor=actor)
        require(response.status_code in {401,403} or
                (response.status_code == 200 and response.json() == []), "Patient isolation")
    private = f.request("GET", f"/rest/v1/everyday_entries?id=eq.{f.entry}", actor=f.owner)
    require(private.status_code in {401,403}, "Everyday Care is service-only")


def protected_writes(f):
    checks = [
        (f"reminiscence_sessions?id=eq.{f.session}", {"status": "completed"}, f.owner),
        (f"patients?id=eq.{f.patient}", {"speech_cloud_consent": True}, f.invited),
        (f"memories?id=eq.{f.memory}", {"approval_status": "approved"}, f.invited),
    ]
    for route, payload, actor in checks:
        require(f.request("PATCH", f"/rest/v1/{route}", json=payload, actor=actor).status_code in {401,403},
                "Protected column grant")
    response = f.request("GET", f"/rest/v1/reminiscence_sessions?id=eq.{f.session}&select=access_token_hash",
                         actor=f.owner)
    require(response.status_code in {401,403}, "Session hash is backend-only")
    answer = {"patient_id": f.patient, "memory_id": f.memory, "question_id": "synthetic",
              "question_text": "Synthetic?", "answer_text": "Synthetic", "created_by": f.owner_id,
              "approval_status": "approved"}
    profile = {"patient_id": f.patient, "preferred_name": "Synthetic family", "relationship": "Family",
               "created_by": f.owner_id}
    for table, payload in (("memory_companion_answers", answer), ("family_members", profile)):
        require(f.request("POST", f"/rest/v1/{table}", actor=f.invited, json=payload).status_code in {401,403},
                "Direct publishing denied")
    node = f.row("memory_graph_nodes", {"patient_id": f.patient, "entity_type": "person",
                                      "name": "Synthetic graph node"})
    other_node = f.row("memory_graph_nodes", {"patient_id": f.other, "entity_type": "person",
                                            "name": "Other synthetic graph node"})
    edge = f.request("POST", "/rest/v1/memory_graph_edges", json={
        "patient_id": f.patient, "source_node_id": node["id"], "target_node_id": other_node["id"],
        "relationship_type": "KNOWS",
    })
    require(edge.status_code == 409 and edge.json().get("code") == "23503", "Composite graph ownership FK")
    bad_source = f.request("POST", "/rest/v1/memory_graph_sources", json={
        "patient_id": f.other, "node_id": other_node["id"], "source_memory_id": f.memory,
    })
    require(bad_source.status_code == 409 and bad_source.json().get("code") == "23503", "Graph evidence ownership FK")
    db = connect_database(f.target)
    try:
        cursor = db.cursor()
        cursor.execute("""
          select has_function_privilege('authenticated','public.claim_video_job(uuid,text,integer)','execute'),
                 has_function_privilege('anon','public.claim_video_job(uuid,text,integer)','execute'),
                 has_function_privilege('service_role','public.claim_video_job(uuid,text,integer)','execute')
        """)
        require(tuple(cursor.fetchone()) == (False, False, True), "Worker RPC execute grants")
    finally:
        db.close()


def everyday(f):
    db = connect_database(f.target)
    try:
        cursor = db.cursor()
        projection = "select id,kind,title,detail,aliases,memory_id,created_at from memora_publication.patient_entries(%s)"
        cursor.execute(projection, (f.patient,))
        require(not cursor.fetchall(), "Unreviewed projection is empty")
        cursor.execute("savepoint invited_review")
        cursor.execute("set local role authenticated")
        cursor.execute("select set_config('request.jwt.claim.sub',%s,true)", (f.invited_id,))
        try:
            cursor.execute("""
                select memora_publication.review_entry(%s,1,'approved',now(),now()+interval '1 minute','UTC','confirmed')
            """, (f.entry,))
        except Exception as exc:
            details = exc.args[0] if exc.args else None
            require(isinstance(details, dict) and details.get("C") == "42501", "Invited cannot publish")
        else:
            raise CheckFailed("Invited publication unexpectedly succeeded")
        finally:
            cursor.execute("rollback to savepoint invited_review")
        cursor.execute("set local role authenticated")
        cursor.execute("select set_config('request.jwt.claim.sub',%s,true)", (f.owner_id,))
        cursor.execute("""
          select memora_publication.review_entry(%s,1,'approved', now()-interval '1 second',
                                                  now()+interval '1 minute','UTC','confirmed')
        """, (f.entry,))
        cursor.execute("reset role")
        cursor.execute(projection, (f.patient,))
        result = cursor.fetchall()
        require(len(result) == 1 and str(result[0][0]) == f.entry and len(result[0]) == 7, "Approved minimal projection")
        cursor.execute("update public.everyday_entries set title='Synthetic edited event' where id=%s", (f.entry,))
        cursor.execute(projection, (f.patient,))
        require(not cursor.fetchall(), "An edit invalidates review")
        cursor.execute("update public.memories set approval_status='approved' where id=%s", (f.memory,))
        cursor.execute("update public.everyday_entries set memory_id=%s where id=%s", (f.memory, f.entry))
        cursor.execute("set local role authenticated")
        cursor.execute("""
          select memora_publication.review_entry(%s,3,'approved', now()-interval '1 second',
                                                  now()+interval '1 minute','UTC','confirmed')
        """, (f.entry,))
        cursor.execute("reset role")
        cursor.execute(projection, (f.patient,))
        require(len(cursor.fetchall()) == 1, "Approved linked evidence")
        cursor.execute("update public.memories set approval_status='rejected' where id=%s", (f.memory,))
        cursor.execute(projection, (f.patient,))
        require(not cursor.fetchall(), "Rejected source hides the complete entry")
        cursor.execute("delete from public.memories where id=%s", (f.memory,))
        cursor.execute("select source_required from memora_publication.entry_review where entry_id=%s", (f.entry,))
        require(cursor.fetchone()[0] is True, "Source deletion preserves dependency")
    finally:
        db.rollback()
        db.close()


def synthetic_wav():
    buffer = BytesIO()
    with wave.open(buffer, "wb") as audio:
        audio.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
        audio.writeframes(bytes(800))
    return buffer.getvalue()


def storage(f):
    path = f"/storage/v1/object/voice-recordings/patient/{f.patient}/family/{uuid4()}.wav"
    data = synthetic_wav()
    payload = {"content": data, "headers": {"Content-Type": "audio/wav"}}
    for actor in ("anon", f.unrelated, f.owner):
        require(f.request("POST", path, actor=actor, **payload).status_code >= 400,
                "Raw upload requires backend mediation")
    require(f.request("POST", path, **payload).is_success, "Backend-mediated upload")
    f.objects.append(path)
    for actor in ("anon", f.unrelated, f.revoked, f.owner):
        require(f.request("GET", path, actor=actor).status_code >= 400, "Private voice object read")
    sign = f.request("POST", path.replace("/object/", "/object/sign/"), json={"expiresIn": 2})
    require(sign.is_success, "Backend signing")
    signed = sign.json()["signedURL"]
    require(signed.startswith("/object/sign/") and not signed.startswith("//"), "Project-relative signed path")
    signed_path = "/storage/v1" + signed
    require(f.http.get(signed_path).content == data, "Signed retrieval")
    from time import sleep
    sleep(3)
    require(f.http.get(signed_path).status_code >= 400, "Signed URL expiry")


def session_and_consent(f):
    from fastapi.testclient import TestClient
    from app.core.config import settings
    from app.main import app
    from app.providers.speech import speech_provider

    settings.SUPABASE_URL = f"https://{f.target.api_host}"
    settings.SUPABASE_SERVICE_ROLE_KEY = f.target.service_key
    headers = {"X-Session-Token": f.token}
    session_url = f"/api/v1/sessions/{f.session}"
    tts_url = f"/api/v1/conversation/tts?session_id={f.session}"
    with ExitStack() as stack:
        for provider in ("app.providers.gemini.gemini_provider.generate_json",
                         "app.providers.gemini.gemini_provider.generate_text",
                         "app.providers.gemini.gemini_provider.embed_text"):
            stack.enter_context(patch(provider, side_effect=AssertionError("External AI call forbidden")))
        synth = stack.enter_context(patch.object(speech_provider, "synthesize",
                                                return_value=(synthetic_wav(), "audio/wav", "synthetic", 1)))
        stack.enter_context(patch.object(speech_provider, "transcribe",
                                        side_effect=AssertionError("External STT call forbidden")))
        client = TestClient(app)
        require(client.get(session_url, headers=headers).status_code == 200, "Session active")
        require(client.get(session_url, headers={"X-Session-Token": "invalid"}).status_code == 401, "Invalid token")
        require(client.get(session_url, params={"token": "conflict"}, headers=headers).status_code == 400, "Conflict")
        require(client.get(session_url + "/everyday", headers=headers).status_code == 503, "API remains disabled")
        require(client.post(tts_url, json={"text": "Synthetic"}, headers=headers).status_code == 403, "Consent denied")
        patient = f"/rest/v1/patients?id=eq.{f.patient}"
        for state, expected in ((True, 200), (False, 403)):
            require(f.request("PATCH", patient, json={"speech_cloud_consent": state}).is_success, "Set test consent")
            require(client.post(tts_url, json={"text": "Synthetic"}, headers=headers).status_code == expected,
                    "Live consent enforcement")
        require(synth.call_count == 1, "TTS mock only runs with consent")
        result = client.post("/api/v1/conversation/turn", headers=headers,
                             data={"session_id": f.session, "text": "Synthetic unknown detail"})
        require(result.status_code == 200 and result.json()["audio_status"] == "consent_required", "Text-only turn")
        expired = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        route = f"/rest/v1/reminiscence_sessions?id=eq.{f.session}"
        require(f.request("PATCH", route, json={"started_at": expired}).is_success, "Set expired synthetic visit")
        require(client.get(session_url, headers=headers).status_code == 403, "Expired session")
        require(f.request("PATCH", route, json={"started_at": datetime.now(timezone.utc).isoformat(),
                                                "status": "completed"}).is_success, "Complete synthetic visit")
        require(client.get(session_url, headers=headers).status_code == 403, "Completed session")
        require(f.request("PATCH", route, json={"status": "active"}).is_success, "Reset synthetic fixture status")
        access = f"/rest/v1/caregiver_patient_access?patient_id=eq.{f.patient}&caregiver_id=eq.{f.owner_id}"
        require(f.request("PATCH", access, json={"status": "revoked"}).is_success, "Revoke synthetic issuer")
        response = client.get(session_url, headers=headers)
        require(response.status_code == 403 and response.json()["error"]["code"] == "SESSION_REVOKED",
                "Revoked session issuer")


def recording_and_cache(f):
    from fastapi.testclient import TestClient
    from app.core.config import settings
    from app.main import app
    from app.providers.speech import speech_provider

    settings.SUPABASE_URL = f"https://{f.target.api_host}"
    settings.SUPABASE_SERVICE_ROLE_KEY = f.target.service_key
    memory = f.row("memories", {"patient_id": f.patient, "title": "Synthetic recorded memory",
                                "caption": "Synthetic approved caption", "created_by": f.owner_id,
                                "approval_status": "approved"})["id"]
    now = datetime.now(timezone.utc).isoformat()
    consent = f"/rest/v1/patients?id=eq.{f.patient}"
    require(f.request("PATCH", consent, json={"speech_cloud_consent": True,
                                             "speech_consent_updated_at": now}).is_success, "Set cache consent")
    url = f"/api/v1/sessions/{f.session}/memories/{memory}/companion/tap"
    headers = {"X-Session-Token": f.token}
    question = {"question_id": "play_story", "language": "en"}
    audio = synthetic_wav()
    with patch.object(speech_provider, "synthesize", return_value=(audio, "audio/wav", "synthetic", 1)) as synth:
        client = TestClient(app)
        first = client.post(url, json=question, headers=headers)
        # Register any created cache object before the subsequent verification assertions.
        cache = f.request("GET", f"/rest/v1/companion_audio_cache?memory_id=eq.{memory}&select=storage_path")
        if cache.status_code == 200:
            for row in cache.json():
                f.objects.append("/storage/v1/object/voice-recordings/" + row["storage_path"])
        require(first.status_code == 200 and first.json()["audio_source"] == "synthesized_tts", "Initial synthesis")
        cached = client.post(url, json=question, headers=headers)
        require(cached.status_code == 200 and cached.json()["audio_source"] == "cached_tts", "Same-grant cache")
        require(f.request("PATCH", consent, json={"speech_cloud_consent": False}).is_success, "Withdraw consent")
        denied = client.post(url, json=question, headers=headers)
        require(denied.status_code == 200 and denied.json()["audio_status"] == "consent_required",
                "Withdrawal denies cache reads")

        asset_id = str(uuid4())
        name = f"patient/{f.patient}/memories/{memory}/{asset_id}/original.wav"
        asset_path = "/storage/v1/object/memory-originals/" + name
        require(f.request("POST", asset_path, content=audio,
                          headers={"Content-Type": "audio/wav"}).is_success, "Store synthetic genuine recording")
        f.objects.append(asset_path)
        f.row("memory_media", {"id": asset_id, "memory_id": memory, "patient_id": f.patient,
                              "media_type": "audio", "storage_path": name, "thumbnail_status": "not_applicable",
                              "original_filename": "original.wav", "mime_type": "audio/wav",
                              "file_size_bytes": len(audio), "upload_status": "uploaded", "created_by": f.owner_id})
        playback = client.post(url, json=question, headers=headers)
        require(playback.status_code == 200 and playback.json()["audio_source"] == "caregiver_recording",
                "Genuine approved recording does not require cloud consent")
        require(synth.call_count == 1, "Cache and recording are not synthesized")
        with TemporaryDirectory(prefix="memora-film-") as directory:
            clip = Path(directory) / "synthetic.mp4"
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i",
                            "color=c=blue:s=64x64:r=4", "-t", "0.5", "-c:v", "libx264",
                            str(clip)], capture_output=True, check=True, timeout=15)
            film_name = f"patient/{f.patient}/films/{uuid4()}.mp4"
            film_path = "/storage/v1/object/generated-video/" + film_name
            require(f.request("POST", film_path, content=clip.read_bytes(),
                              headers={"Content-Type": "video/mp4"}).is_success, "Store synthetic film")
            f.objects.append(film_path)
        job = f.row("video_jobs", {"patient_id": f.patient, "created_by": f.owner_id, "provider": "ffmpeg_slideshow",
                                 "idempotency_key": str(uuid4()), "source_memory_ids": [memory], "status": "ready",
                                 "approval_status": "approved", "output_bucket": "generated-video",
                                 "output_path": film_name})
        film = f"/api/v1/sessions/{f.session}/videos/{job['id']}/playback"
        require(client.get(film, headers=headers).status_code == 200, "Approved film signing")
        status = f.request("PATCH", f"/rest/v1/memories?id=eq.{memory}", json={"approval_status": "rejected"})
        require(status.is_success, "Restrict synthetic source")
        require(client.post(url, json=question, headers=headers).status_code == 404, "Restrict recording")
        require(client.get(film, headers=headers).status_code == 403, "Withdrawn source blocks new film links")
        require(f.request("GET", asset_path, actor=f.unrelated).status_code >= 400, "Cross-patient original denied")


def run(target):
    with httpx.Client(base_url=f"https://{target.api_host}", follow_redirects=False, trust_env=False, timeout=15) as http:
        fixtures = Fixtures(http, target)
        passed = failed = executed = 0
        checks = (schema, row_isolation, protected_writes, everyday, storage, recording_and_cache, session_and_consent)
        try:
            fixtures.seed()
            for check in checks:
                executed += 1
                try:
                    check(fixtures)
                    print(f"PASS {check.__name__}")
                    passed += 1
                except Exception as exc:
                    qualifier = str(exc) if type(exc) is CheckFailed else type(exc).__name__
                    print(f"FAIL {check.__name__} ({qualifier})")
                    failed += 1
        except Exception:
            print("FAIL synthetic fixture setup")
            failed += 1
        finally:
            try:
                fixtures.cleanup()
            except Exception:
                print("FAIL synthetic fixture cleanup")
                failed += 1
        print(f"{passed} passed, {failed} failed, {len(checks) - executed} skipped")
        return int(failed != 0)
