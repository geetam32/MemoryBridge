from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings with a single APP_NAME constant for easy renaming."""

    APP_NAME: str = "MemoryBridge"
    APP_ENV: str = "development"
    CORS_ORIGINS: str = "http://localhost:5173"

    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""
    SUPABASE_ALLOW_HS256_FALLBACK: bool = False

    # AI & Media Providers (backend-only secrets)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "qwen/qwen3.8-27b"

    # Speech-to-Text / Text-to-Speech
    GEMINI_STT_API_KEY: str = ""
    GEMINI_STT_MODEL: str = "gemini-3.5-transcribe"
    GEMINI_TTS_MODEL: str = "gemini-3.8-flash-tts"
    GROQ_STT_MODEL: str = "whisper-large-v3-turbo"

    # Image-to-Video Providers
    MAGIC_HOUR_API_KEY: str = ""
    REPLICATE_API_TOKEN: str = ""
    IMAGE_TO_VIDEO_PROVIDER: str = "magichour"  # "magichour" | "replicate"
    REPLICATE_I2V_MODEL: str = "wan-video/wan-2.1-i2v-480p"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origins_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def supabase_issuer(self) -> str:
        return f"{self.SUPABASE_URL.rstrip('/')}/auth/v1"

    @property
    def supabase_jwks_url(self) -> str:
        return f"{self.supabase_issuer}/.well-known/jwks.json"

    @property
    def effective_stt_api_key(self) -> str:
        return self.GEMINI_STT_API_KEY or self.GEMINI_API_KEY


settings = Settings()
