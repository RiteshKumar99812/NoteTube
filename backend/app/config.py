from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_hostname: str = ""
    database_port: str = "5432"
    database_password: str = ""
    database_name: str = ""
    database_username: str = ""
    secret_key: str
    algorithm: str
    access_token_expire_minutes: int
    GROQ_API_KEY: str
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_MAP_MODEL: str = "openai/gpt-oss-120b"   # used per-chunk in map step
    GROQ_REDUCE_MODEL: str = "openai/gpt-oss-120b" # used for final merge

    GEMINI_API_KEY: str = ""   # for embeddings — get free at aistudio.google.com

    # --- Email OTP (SMTP). If SMTP_USERNAME/SMTP_PASSWORD are empty, OTPs
    # are printed to the server console instead of being emailed. ---
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "NoteTube <no-reply@notetube.app>"
    OTP_EXPIRE_MINUTES: int = 10
    OTP_RESEND_SECONDS: int = 60

    # --- reCAPTCHA (optional). When RECAPTCHA_SECRET is set, a captcha
    # token is required on login after several failed attempts. ---
    RECAPTCHA_SECRET: str = ""
    RECAPTCHA_REQUIRED_AFTER_FAILED: int = 3

    # Frontend URL used in security-alert emails
    FRONTEND_URL: str = "http://localhost:5173"

    # Backend port (used for self-referencing URLs)
    BACKEND_PORT: int = 8001

    model_config = SettingsConfigDict(env_file=".env")


settings = Settings()  # type: ignore
