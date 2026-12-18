"""
Direct Supabase RLS verification script/test.
Requires an explicit opt-in and loopback Supabase URL.
Reads test-account credentials exclusively from environment variables:
  SUPABASE_URL, SUPABASE_ANON_KEY,
  TEST_CAREGIVER_A_EMAIL, TEST_CAREGIVER_A_PASSWORD,
  TEST_CAREGIVER_B_EMAIL, TEST_CAREGIVER_B_PASSWORD
"""

import os
from urllib.parse import urlsplit
import pytest
from supabase import create_client


@pytest.mark.skipif(
    os.getenv("MEMORA_RUN_LOCAL_RLS") != "1"
    or urlsplit(os.getenv("SUPABASE_URL", "")).hostname not in {"127.0.0.1", "::1", "localhost"}
    or not all(
        os.getenv(k)
        for k in (
            "SUPABASE_URL",
            "SUPABASE_ANON_KEY",
            "TEST_CAREGIVER_A_EMAIL",
            "TEST_CAREGIVER_A_PASSWORD",
            "TEST_CAREGIVER_B_EMAIL",
            "TEST_CAREGIVER_B_PASSWORD",
        )
    ),
    reason="Isolated loopback Supabase and synthetic RLS account opt-in required.",
)
def test_rls_blocks_caregiver_b_from_caregiver_a_patients():
    url = os.environ["SUPABASE_URL"]
    anon_key = os.environ["SUPABASE_ANON_KEY"]

    client_a = create_client(url, anon_key)
    auth_a = client_a.auth.sign_in_with_password(
        {
            "email": os.environ["TEST_CAREGIVER_A_EMAIL"],
            "password": os.environ["TEST_CAREGIVER_A_PASSWORD"],
        }
    )
    created = (
        client_a.table("patients")
        .insert(
            {
                "display_name": "RLS Test Patient",
                "preferred_language": "en",
                "created_by": auth_a.user.id,
            }
        )
        .execute()
    )
    patient_id = created.data[0]["id"]

    client_b = create_client(url, anon_key)
    client_b.auth.sign_in_with_password(
        {
            "email": os.environ["TEST_CAREGIVER_B_EMAIL"],
            "password": os.environ["TEST_CAREGIVER_B_PASSWORD"],
        }
    )
    res_b = client_b.table("patients").select("*").eq("id", patient_id).execute()
    assert res_b.data == []

    # Clean up with Caregiver A (owner)
    client_a.table("patients").delete().eq("id", patient_id).execute()
