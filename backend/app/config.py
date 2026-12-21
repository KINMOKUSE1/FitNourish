from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str | None = None
    private_files_dir: str | None = None
    secure_cookies: bool = False
    session_hours: int = 12
    remembered_session_days: int = 30
    trusted_origins: list[str] = ["http://127.0.0.1:5173", "http://localhost:5173"]
