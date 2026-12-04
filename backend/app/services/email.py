"""Send OTP emails and security alerts via SMTP. Falls back to console in dev."""

import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from ..config import settings

def _send(to_email: str, subject: str, plain: str, html: str) -> bool:
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD.strip():
        print(f"[DEV] Email to {to_email} | {subject}")
        print(plain)
        return False

    print(f"[EMAIL] Attempting to send to {to_email}")
    sender = settings.SMTP_USERNAME
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"NoteTube <{sender}>"
    msg["To"] = to_email
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(html, "html"))

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(sender, settings.SMTP_PASSWORD.strip())
            server.sendmail(sender, to_email, msg.as_string())
        print(f"[EMAIL] Sent successfully to {to_email}")
        return True
    except Exception as e:
        print(f"[EMAIL] FAILED to send to {to_email}: {e}")
        print(f"[EMAIL] OTP fallback for {to_email}: {plain[:100]}")
        return False

def send_otp_email(to_email: str, otp: str) -> bool:
    plain = f"""Your NoteTube verification code is: {otp}

It expires in {settings.OTP_EXPIRE_MINUTES} minutes.
If you didn't create a NoteTube account, ignore this email.
"""
    html = f"""
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">
  <div style="margin-bottom:24px">
    <span style="font-size:20px;font-weight:700;color:#111">&#9654; NoteTube</span>
  </div>
  <h2 style="font-size:22px;font-weight:700;color:#111;margin:0 0 8px">Verify your email</h2>
  <p style="color:#6b7280;font-size:14px;margin:0 0 24px">Use this code to complete your sign-up. It expires in <strong>{settings.OTP_EXPIRE_MINUTES} minutes</strong>.</p>
  <div style="background:#f9fafb;border:2px dashed #e5e7eb;border-radius:10px;padding:20px;text-align:center;margin-bottom:24px">
    <span style="font-size:40px;font-weight:800;letter-spacing:12px;color:#111;font-family:monospace">{otp}</span>
  </div>
  <p style="color:#9ca3af;font-size:12px;margin:0">If you didn't create a NoteTube account, you can safely ignore this email.</p>
</div>
"""
    return _send(to_email, f"{otp} is your NoteTube verification code", plain, html)

def send_new_device_alert(
    to_email: str,
    user_name: str,
    device_name: str,
    location: str,
    ip_address: str,
    revoke_url: str,
) -> bool:
    plain = f"""Hi {user_name},

A new sign-in to your NoteTube account was detected.

Device:   {device_name}
Location: {location}
IP:       {ip_address}

If this was you, no action is needed.

If this wasn't you, click the link below to immediately sign out that device:
{revoke_url}

— NoteTube Security
"""
    html = f"""
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">
  <div style="margin-bottom:24px">
    <span style="font-size:20px;font-weight:700;color:#111">&#9654; NoteTube</span>
  </div>
  <h2 style="font-size:20px;font-weight:700;color:#111;margin:0 0 4px">New sign-in detected</h2>
  <p style="color:#6b7280;font-size:14px;margin:0 0 20px">Hi <strong>{user_name}</strong>, your NoteTube account was just accessed from a new device.</p>
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin-bottom:20px">
    <table style="width:100%;font-size:13px;color:#374151;border-collapse:collapse">
      <tr><td style="padding:5px 0;color:#9ca3af;width:90px">Device</td><td style="padding:5px 0;font-weight:600">{device_name}</td></tr>
      <tr><td style="padding:5px 0;color:#9ca3af">Location</td><td style="padding:5px 0;font-weight:600">{location}</td></tr>
      <tr><td style="padding:5px 0;color:#9ca3af">IP address</td><td style="padding:5px 0;font-weight:600">{ip_address}</td></tr>
    </table>
  </div>
  <p style="color:#374151;font-size:14px;margin:0 0 16px">If this was you, no action needed — you can ignore this email.</p>
  <a href="{revoke_url}" style="display:inline-block;background:#dc2626;color:#fff;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;text-decoration:none">This wasn't me — secure my account</a>
  <p style="color:#9ca3af;font-size:11px;margin:20px 0 0">Clicking the button will immediately sign out that session. Your password will not be changed.</p>
</div>
"""
    return _send(to_email, "New sign-in to your NoteTube account", plain, html)
