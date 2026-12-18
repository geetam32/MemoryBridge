from dataclasses import dataclass
from functools import lru_cache
import logging
import jwt
from jwt import PyJWKClient

from app.core.config import settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)
ALLOWED_JWKS_ALGORITHMS = ["RS256", "ES256"]


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str | None = None
    email_verified: bool = True


@lru_cache(maxsize=1)
def get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url)


def verify_supabase_token(token: str) -> AuthenticatedUser:
    """
    Verify a Supabase access token locally via JWKS (RS256/ES256), validating
    audience='authenticated', issuer, and exp. Optionally falls back to HS256
    only when SUPABASE_ALLOW_HS256_FALLBACK is explicitly enabled.
    """
    if not token or not token.strip():
        raise AppError(401, "UNAUTHENTICATED", "Missing authentication token.")

    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise AppError(401, "UNAUTHENTICATED", "Invalid authentication token.") from exc

    alg = header.get("alg")
    decode_options = {"require": ["exp", "sub", "aud", "iss"]}

    try:
        if alg in ALLOWED_JWKS_ALGORITHMS:
            if not settings.SUPABASE_URL:
                raise AppError(401, "UNAUTHENTICATED", "Supabase URL is not configured.")
            jwk_client = get_jwk_client(settings.supabase_jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=ALLOWED_JWKS_ALGORITHMS,
                audience="authenticated",
                issuer=settings.supabase_issuer,
                leeway=30,
                options=decode_options,
            )
        elif (
            alg == "HS256"
            and settings.SUPABASE_ALLOW_HS256_FALLBACK
            and settings.SUPABASE_JWT_SECRET
        ):
            payload = jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                issuer=settings.supabase_issuer,
                leeway=30,
                options=decode_options,
            )
        else:
            raise AppError(401, "UNAUTHENTICATED", "Unsupported token signing algorithm.")
    except AppError:
        raise
    except jwt.PyJWTError as exc:
        logger.warning("JWT verification failed (%s): %s", type(exc).__name__, exc)
        raise AppError(401, "UNAUTHENTICATED", "Invalid or expired authentication token.") from exc

    user_id = payload.get("sub")
    if not user_id or not isinstance(user_id, str):
        raise AppError(401, "UNAUTHENTICATED", "Token subject is missing.")

    user_meta = payload.get("user_metadata") if isinstance(payload.get("user_metadata"), dict) else {}
    email_verified = True
    if payload.get("email_verified") is False or user_meta.get("email_verified") is False:
        email_verified = False

    return AuthenticatedUser(id=user_id, email=payload.get("email"), email_verified=email_verified)
