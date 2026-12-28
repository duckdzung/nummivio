#!/usr/bin/env python3
from pathlib import Path
import re, sys, shutil, subprocess
root = Path(__file__).resolve().parent.parent
env_path = root / ".env.production"
if not env_path.is_file():
    sys.exit("Create .env.production from .env.production.example first.")
values = {}
for line in env_path.read_text().splitlines():
    line = line.strip()
    if not line or line.startswith("#"): continue
    if "=" not in line: sys.exit("Invalid env assignment.")
    key, value = line.split("=", 1)
    values[key.strip()] = value.strip().strip('"\'')
errors = []
host = values.get("API_DOMAIN", "")
if not re.fullmatch(r"(?=.{4,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?", host) or "." not in host or host.lower().endswith((".invalid", ".example", ".localhost", ".test")) or re.search(r"(^|\.)example\.(com|org|net)$",host.lower()):
    errors.append("Set a real API_DOMAIN host name.")
if "@" not in values.get("ACME_EMAIL", "") or values.get("ACME_EMAIL", "").endswith(".invalid"):
    errors.append("Set a real ACME_EMAIL.")
mode = values.get("APP_REGISTRATION_MODE", "invite")
if mode not in ("invite", "closed", "open"): errors.append("Invalid APP_REGISTRATION_MODE.")
for name in ("db_password", "jwt_secret", "invite_code"):
    candidate = root / "secrets" / name
    if not candidate.is_file() or len(candidate.read_bytes().strip()) < 32:
        errors.append(f"Initialize {name}; do not put secrets into Git.")
smtp = root / "secrets/smtp_password"
if not smtp.is_file(): errors.append("Initialize smtp_password (may be empty when registration is not open and recovery is disabled).")
if mode == "open" or values.get("APP_PASSWORD_RESET_ENABLED") == "true":
    if not all(values.get(k) for k in ("APP_MAIL_FROM", "SPRING_MAIL_HOST", "SPRING_MAIL_USERNAME")) or not smtp.is_file() or not smtp.read_bytes().strip():
        errors.append("Open registration and password recovery need APP_MAIL_FROM, SPRING_MAIL_HOST, SPRING_MAIL_USERNAME and secrets/smtp_password.")
recipient=values.get("AGE_RECIPIENT","")
if not recipient.startswith("age1") or not shutil.which("age"):
    errors.append("Install age and configure AGE_RECIPIENT before keeping real data.")
elif subprocess.run(["age","-r",recipient],input=b"",stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
    errors.append("AGE_RECIPIENT is not a valid age public key.")
if errors: sys.exit("\n".join(errors))
print("Preflight configuration OK. Verify DNS, TLS, backup restore and device acceptance separately.")
