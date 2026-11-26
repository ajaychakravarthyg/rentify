"""Browser tests against a running dev stack (docker compose up + seed).

    docker compose up -d --build
    docker compose exec backend python scripts/seed.py
    docker run --rm --network host -v "$PWD/e2e:/e2e" mcr.microsoft.com/playwright/python:v1.49.1-noble \
      sh -c "pip install -q pytest==8.3.4 playwright==1.49.1 && pytest -q /e2e"
"""
import os
import random

import pytest
from playwright.sync_api import Page, sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:5173")


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


@pytest.fixture
def page(browser) -> Page:
    ctx = browser.new_context(viewport={"width": 1400, "height": 860})
    pg = ctx.new_page()
    pg.goto(BASE_URL)
    pg.wait_for_load_state("networkidle")
    yield pg
    ctx.close()


@pytest.fixture
def phone_page(browser) -> Page:
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.goto(BASE_URL)
    pg.wait_for_load_state("networkidle")
    yield pg
    ctx.close()


def new_phone() -> str:
    return f"{random.choice('6789')}{random.randrange(10**9):09d}"


def enter_dev_otp(pg: Page) -> None:
    pg.wait_for_selector("text=Enter OTP")
    pg.keyboard.type(pg.inner_text(".banner .mono").strip())


def login_as(pg: Page, email: str, password: str = "demo-password", mode: str | None = "renter") -> None:
    """Fast login for tests that aren't about login: log in through the API (sets the session cookie).
    (OTP login has its own tests; repeating it here would also trip the 30 s resend cooldown.)"""
    # page.request shares the browser context's cookie jar, so the session cookie lands in the browser.
    r = pg.request.post(f"{BASE_URL}/api/auth/login", data={"email": email, "password": password})
    assert r.ok, r.text()
    if mode:  # don't depend on whatever mode an earlier run left the demo user in
        m = pg.request.put(f"{BASE_URL}/api/me/mode", data={"mode": mode}, headers={"X-Rentify-CSRF": "1"})
        assert m.ok, m.text()
    pg.goto(BASE_URL)
    pg.wait_for_selector(".shell")


def login_by_phone(pg: Page, phone: str) -> None:
    pg.fill(".float.has-prefix input", phone)
    pg.click("button:has-text('Login')")
    enter_dev_otp(pg)
    pg.wait_for_selector(".shell")
