"""Server-side Google reCAPTCHA verification.

Active only when RECAPTCHA_SECRET is set in .env. Used for logins after
several failed attempts (brute-force protection)."""

import httpx

from ..config import settings


async def verify_recaptcha(token: str | None) -> bool:
    """Verify a reCAPTCHA token with Google. Returns True when
    reCAPTCHA is not configured (feature disabled)."""
    if not settings.RECAPTCHA_SECRET:
        return True
    if not token:
        return False

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            res = await client.post(
                "https://www.google.com/recaptcha/api/siteverify",
                data={"secret": settings.RECAPTCHA_SECRET, "response": token},
            )
            return bool(res.json().get("success"))
    except Exception:
        return False


def recaptcha_enabled() -> bool:
    return bool(settings.RECAPTCHA_SECRET)
