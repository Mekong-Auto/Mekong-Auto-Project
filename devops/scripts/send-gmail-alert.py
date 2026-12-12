#!/usr/bin/env python3
"""
Mekong Auto 3S - Gmail SMTP Alert Helper (HTML + Plain Text, 100% Vietnamese)
Uses Python 3 standard library only ($0.00 cost, 0 GitHub Actions minutes).
Reads SMTP credentials from devops/docker/.env and skips cleanly when
GRAFANA_SMTP_ENABLED is not 'true'.
"""
import argparse
import html
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path


def load_env(path: Path) -> dict[str, str]:
    data: dict[str, str] = {}
    if not path.is_file():
        return data
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        data[k.strip()] = v.strip().strip('"').strip("'")
    return data


def build_html(subject: str, body: str) -> str:
    upper = subject.upper()
    is_error = any(k in upper for k in ("ALERT", "ROLLBACK", "THẤT BẠI", "CẢNH BÁO", "LỖI"))
    banner_bg = "#b91c1c" if is_error else "#047857"
    badge_text = "CẢNH BÁO VẬN HÀNH" if is_error else "THÔNG BÁO HỆ THỐNG"
    lines_html = "".join(
        f"<p style='margin:0 0 8px 0;'>{html.escape(line)}</p>"
        for line in body.replace("\\n", "\n").splitlines()
        if line.strip()
    )
    return f"""<!doctype html>
<html lang="vi">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background:{banner_bg};padding:20px 26px;color:#ffffff;">
            <div style="font-size:11px;letter-spacing:1.1px;font-weight:700;opacity:0.9;">MEKONG AUTO 3S · {badge_text}</div>
            <div style="font-size:18px;font-weight:700;margin-top:6px;">{html.escape(subject)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:22px 26px;font-size:14px;line-height:1.6;color:#1e293b;">
            {lines_html}
            <div style="margin-top:18px;">
              <a href="https://monitor.mekongauto3s.id.vn" target="_blank" rel="noopener" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 16px;border-radius:6px;">
                Mở Bảng giám sát Grafana
              </a>
            </div>
          </td>
        </tr>
        <tr>
          <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:12px 26px;font-size:12px;color:#64748b;">
            Hệ thống Vận hành Tự động Mekong Auto 3S (SV10 QA/DevOps) · Máy chủ <code>mekongauto3s.id.vn</code>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Send Mekong Auto 3S DevOps Gmail alert")
    parser.add_argument("--subject", required=True)
    parser.add_argument("--body", required=True)
    parser.add_argument("--env-file", default="/opt/mekong-auto/devops/docker/.env")
    args = parser.parse_args()

    env = load_env(Path(args.env_file))
    enabled = env.get("GRAFANA_SMTP_ENABLED", os.environ.get("GRAFANA_SMTP_ENABLED", "false")).lower()
    if enabled != "true":
        print("[ALERT-SKIP] GRAFANA_SMTP_ENABLED is not 'true'; skipping email alert.")
        return 0

    host_port = env.get("GRAFANA_SMTP_HOST", "smtp.gmail.com:587")
    if ":" in host_port:
        host, port_str = host_port.rsplit(":", 1)
        port = int(port_str)
    else:
        host, port = host_port, 587

    user = env.get("GRAFANA_SMTP_USER", "")
    password = env.get("GRAFANA_SMTP_PASSWORD", "")
    from_addr = env.get("GRAFANA_SMTP_FROM_ADDRESS", user)
    to_addr = env.get("ALERT_EMAIL_TO", from_addr)

    if not user or not password or password.startswith("CHANGE_ME"):
        print("[ALERT-SKIP] Missing valid GRAFANA_SMTP_USER/PASSWORD in .env.", file=sys.stderr)
        return 0

    plain_body = args.body.replace("\\n", "\n")
    msg = EmailMessage()
    msg["Subject"] = args.subject
    msg["From"] = f"Mekong Auto 3S Monitor <{from_addr}>"
    msg["To"] = to_addr
    msg.set_content(plain_body)
    msg.add_alternative(build_html(args.subject, plain_body), subtype="html")

    context = ssl.create_default_context()
    with smtplib.SMTP(host, port, timeout=20) as server:
        server.ehlo()
        server.starttls(context=context)
        server.ehlo()
        server.login(user, password)
        server.send_message(msg)

    print(f"[ALERT-SENT] HTML email delivered to {to_addr}: {args.subject}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
