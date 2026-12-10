#!/usr/bin/env python3
"""
Mekong Auto 3S - Lightweight Gmail SMTP Alert Helper (SV10 DevOps)
Uses Python 3 standard library only ($0.00 cost, 0 GitHub Actions minutes).
Reads SMTP credentials from devops/docker/.env and skips cleanly when
GRAFANA_SMTP_ENABLED is not 'true'.
"""
import argparse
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

    msg = EmailMessage()
    msg["Subject"] = args.subject
    msg["From"] = f"Mekong Auto 3S Monitor <{from_addr}>"
    msg["To"] = to_addr
    msg.set_content(args.body)

    context = ssl.create_default_context()
    with smtplib.SMTP(host, port, timeout=20) as server:
        server.ehlo()
        server.starttls(context=context)
        server.ehlo()
        server.login(user, password)
        server.send_message(msg)

    print(f"[ALERT-SENT] Email delivered to {to_addr}: {args.subject}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
