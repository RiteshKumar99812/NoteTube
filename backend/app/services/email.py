import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from ..config import settings


def _send_via_resend(to_email: str, subject: str, html: str) -> bool:
    if not settings.RESEND_API_KEY:
        return False
    try:
        import resend
        resend.api_key = settings.RESEND_API_KEY
        resend.Emails.send({
            "from": "NoteTube <onboarding@resend.dev>",
            "to": [to_email],
            "subject": subject,
            "html": html,
        })
        print(f"[EMAIL] Resend OK -> {to_email}")
        return True
    except Exception as e:
        print(f"[EMAIL] Resend failed: {e}")
        return False


def _send_via_smtp(to_email: str, subject: str, plain: str, html: str) -> bool:
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD.strip():
        return False
    try:
        sender = settings.SMTP_USERNAME
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"NoteTube <{sender}>"
        msg["To"] = to_email
        msg.attach(MIMEText(plain, "plain"))
        msg.attach(MIMEText(html, "html"))
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(sender, settings.SMTP_PASSWORD.strip())
            server.sendmail(sender, to_email, msg.as_string())
        print(f"[EMAIL] SMTP OK -> {to_email}")
        return True
    except Exception as e:
        print(f"[EMAIL] SMTP failed: {e}")
        return False


def _send(to_email: str, subject: str, plain: str, html: str) -> bool:
    if _send_via_resend(to_email, subject, html):
        return True
    if _send_via_smtp(to_email, subject, plain, html):
        return True
    print(f"[EMAIL] All methods failed. OTP content: {plain[:120]}")
    return False


def send_otp_email(to_email: str, otp: str) -> bool:
    plain = f"Your NoteTube verification code is: {otp}\n\nIt expires in {settings.OTP_EXPIRE_MINUTES} minutes."
    html = f"""
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">
  <div style="margin-bottom:24px"><span style="font-size:20px;font-weight:700;color:#111">&#9654; NoteTube</span></div>
  <h2 style="font-size:22px;font-weight:700;color:#111;margin:0 0 8px">Verify your email</h2>
  <p style="color:#6b7280;font-size:14px;margin:0 0 24px">Your verification code expires in <strong>{settings.OTP_EXPIRE_MINUTES} minutes</strong>.</p>
  <div style="background:#f9fafb;border:2px dashed #e5e7eb;border-radius:10px;padding:20px;text-align:center;margin-bottom:24px">
    <span style="font-size:40px;font-weight:800;letter-spacing:12px;color:#111;font-family:monospace">{otp}</span>
  </div>
  <p style="color:#9ca3af;font-size:12px;margin:0">If you didn't create a NoteTube account, ignore this email.</p>
</div>"""
    return _send(to_email, f"{otp} is your NoteTube verification code", plain, html)


def send_new_device_alert(to_email, user_name, device_name, location, ip_address, revoke_url) -> bool:
    plain = f"Hi {user_name},\n\nNew sign-in detected.\n\nDevice: {device_name}\nLocation: {location}\nIP: {ip_address}\n\nNot you? {revoke_url}"
    html = f"""
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">
  <div style="margin-bottom:24px"><span style="font-size:20px;font-weight:700;color:#111">&#9654; NoteTube</span></div>
  <h2 style="font-size:20px;font-weight:700;color:#111;margin:0 0 4px">New sign-in detected</h2>
  <p style="color:#6b7280;font-size:14px;margin:0 0 20px">Hi <strong>{user_name}</strong>, your account was just accessed.</p>
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin-bottom:20px">
    <table style="width:100%;font-size:13px;color:#374151;border-collapse:collapse">
      <tr><td style="padding:4px 0;color:#9ca3af;width:90px">Device</td><td style="padding:4px 0;font-weight:600">{device_name}</td></tr>
      <tr><td style="padding:4px 0;color:#9ca3af">Location</td><td style="padding:4px 0;font-weight:600">{location}</td></tr>
      <tr><td style="padding:4px 0;color:#9ca3af">IP</td><td style="padding:4px 0;font-weight:600">{ip_address}</td></tr>
    </table>
  </div>
  <a href="{revoke_url}" style="display:inline-block;background:#dc2626;color:#fff;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;text-decoration:none">This wasn't me</a>
</div>"""
    return _send(to_email, "New sign-in to your NoteTube account", plain, html)
