"""Small per-IP sliding-window rate limiter, used as a FastAPI dependency.

In-memory, so limits are per process. That is fine for one backend container; with
several replicas, back it with Redis or enforce limits at the gateway (nginx/Cloudflare).
"""
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from app.config import settings

_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = threading.Lock()


def client_ip(request: Request) -> str:
    # uvicorn --proxy-headers (prod) rewrites request.client from X-Forwarded-For
    # for trusted proxies only, so this is not spoofable by clients.
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, limit: int, window_s: int):
    def dependency(request: Request) -> None:
        if not settings.rate_limit_enabled:
            return
        key, now = (name, client_ip(request)), time.monotonic()
        allowed = max(1, int(limit * settings.rate_limit_scale))
        with _lock:
            q = _hits[key]
            while q and q[0] <= now - window_s:
                q.popleft()
            if len(q) >= allowed:
                retry = int(q[0] + window_s - now) + 1
                raise HTTPException(429, "too many requests, please slow down", headers={"Retry-After": str(retry)})
            q.append(now)
    return dependency


def reset() -> None:
    with _lock:
        _hits.clear()
