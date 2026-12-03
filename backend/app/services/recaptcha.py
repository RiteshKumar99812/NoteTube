import httpx

from ..config import settings

async def verify_recaptcha(token: str | None) -> bool:
    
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
