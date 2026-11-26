#!/bin/sh
set -e
# Production runs migrations as a separate one-off service (RUN_MIGRATIONS=false here),
# so several backend replicas never race each other. Dev keeps the convenience.
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  alembic upgrade head
fi
# --proxy-headers: take the client IP from X-Forwarded-For, but only from trusted proxies
# (FORWARDED_ALLOW_IPS), so per-IP rate limits see real users and can't be spoofed.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}" "$@"
