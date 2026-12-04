import threading
from .email import send_otp_email as _send_otp, send_new_device_alert as _send_alert


def send_otp_email(to_email: str, otp: str) -> None:
    threading.Thread(target=_send_otp, args=(to_email, otp), daemon=True).start()


def send_new_device_alert(to_email, user_name, device_name, location, ip_address, revoke_url) -> None:
    threading.Thread(
        target=_send_alert,
        args=(to_email, user_name, device_name, location, ip_address, revoke_url),
        daemon=True,
    ).start()
