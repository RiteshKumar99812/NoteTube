"""Reverse geocoding using OpenStreetMap Nominatim — no API key needed."""

import httpx


async def reverse_geocode(latitude: float, longitude: float) -> str:
    """Return a human-readable location string like 'New Delhi, India'.
    Falls back to coordinate string if the request fails."""
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            res = await client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={
                    "lat": latitude,
                    "lon": longitude,
                    "format": "json",
                    "zoom": 10,          # city level
                    "addressdetails": 1,
                },
                headers={"User-Agent": "NoteTube/1.0 (security-alert)"},
            )
            data = res.json()
            addr = data.get("address", {})

            # Build: "City, State, Country"
            parts = [
                addr.get("city") or addr.get("town") or addr.get("village") or addr.get("county"),
                addr.get("state"),
                addr.get("country"),
            ]
            location = ", ".join(p for p in parts if p)
            return location or data.get("display_name", f"{latitude:.4f}, {longitude:.4f}")
    except Exception:
        return f"{latitude:.4f}°, {longitude:.4f}°"
