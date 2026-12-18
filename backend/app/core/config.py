from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    supabase_url: str
    supabase_secret_key: str | None = None
    # Retained for projects that still use Supabase's legacy key name.
    supabase_service_role_key: str | None = None
    supabase_jwt_secret: str | None = None
    supabase_jwt_issuer: str | None = None
    cors_origins: str = "http://localhost:3000"
    quiz_ai_api_key: str | None = None
    quiz_ai_base_url: str = "https://api.openai.com/v1"
    quiz_ai_model: str = "gpt-4o-mini"
    quiz_ai_max_tokens: int = 8192
    quiz_ai_batch_size: int = 5
    quiz_ai_reasoning_effort: str | None = None
    quiz_ai_timeout_seconds: float = 120.0
    # Reviewer agent (and the planner, if enabled) around the writers; False = writers only.
    quiz_ai_agentic: bool = True
    # Extra planner request that picks every question's point up front. Off by default: the code-built
    # blueprint gives the same structure without the extra request (the planner was the slowest step on Gemini).
    quiz_ai_planner: bool = False
    # Whole generation request must finish within this; the review or top-up is skipped if time runs short.
    quiz_ai_total_budget_seconds: float = 240.0
    # Writer calls run at once. Each quiz uses planner + writers + reviewer requests; lower it on low-quota keys.
    quiz_ai_max_parallel: int = 2
    ocr_ai_api_key: str | None = None
    ocr_ai_base_url: str | None = None
    ocr_ai_model: str | None = None
    ocr_ai_max_tokens: int = 4096

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def jwt_issuer(self) -> str:
        return self.supabase_jwt_issuer or f"{self.supabase_url.rstrip('/')}/auth/v1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
