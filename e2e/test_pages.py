"""Routing, item/request pages, availability, cookie session."""
from datetime import date, timedelta

from conftest import BASE_URL, login_as


def first_item_id(page) -> int:
    href = page.locator(".item-card a.title-link").first.get_attribute("href")
    return int(href.rsplit("/", 1)[1])


def test_deep_link_requires_login_then_returns_to_item(browser):
    ctx = browser.new_context(viewport={"width": 1400, "height": 860})
    pg = ctx.new_page()
    login_as(pg, "rahul@demo.rentify")
    item_id = first_item_id(pg)
    ctx.clear_cookies()                       # logged out
    pg.goto(f"{BASE_URL}/items/{item_id}")
    pg.wait_for_url("**/login")
    pg.fill(".float.has-prefix input", "9876500002")   # Arjun
    pg.click("button:has-text('Login')")
    pg.wait_for_selector("text=Enter OTP")
    pg.keyboard.type(pg.inner_text(".banner .mono").strip())
    pg.wait_for_url(f"**/items/{item_id}")
    pg.wait_for_selector(".detail-title")  # item loads after the redirect
    ctx.close()


def test_card_opens_item_page_and_back_returns(page):
    login_as(page, "rahul@demo.rentify")
    title = page.locator(".item-card a.title-link").first.inner_text()
    page.locator(".item-card a.title-link").first.click()
    page.wait_for_url("**/items/*")
    assert page.inner_text(".detail-title") == title
    assert "Approximate area" in page.inner_text(".detail-main")
    page.go_back()
    page.wait_for_url(f"{BASE_URL}/")
    page.locator("text=Available near you").wait_for()


def test_owner_blocks_dates_renter_sees_them_unavailable(browser):
    day = date.today() + timedelta(days=3)  # the calendar shows this month and next, so always visible
    owner = browser.new_context(viewport={"width": 1400, "height": 860}).new_page()
    login_as(owner, "priya@demo.rentify", mode="owner")
    owner.goto(f"{BASE_URL}/activity")
    owner.click("button:has-text('My listings')")
    owner.locator(".item-card a.title-link").first.click()
    owner.wait_for_url("**/items/*")
    item_url = owner.url
    cell = owner.locator(f"button.cal-day[aria-label^='{day.isoformat()}']")
    cell.click(); cell.click()                                   # one-day range
    owner.click("button:has-text('Block')")
    owner.wait_for_selector(f"button.cal-day.blocked[aria-label^='{day.isoformat()}']")

    renter = browser.new_context(viewport={"width": 1400, "height": 860}).new_page()
    login_as(renter, "meera@demo.rentify")
    renter.goto(item_url)
    renter.wait_for_selector(f"button.cal-day.blocked[aria-label^='{day.isoformat()}']")
    c = renter.locator(f"button.cal-day[aria-label^='{day.isoformat()}']")
    c.click(); c.click()
    assert "Not available" in renter.inner_text(".book-card")

    owner.locator(".block-list li", has_text=day.isoformat()).locator("button:has-text('Unblock')").click()
    owner.wait_for_selector(f"button.cal-day.blocked[aria-label^='{day.isoformat()}']", state="detached")


def test_logout_ends_session(page):
    login_as(page, "rahul@demo.rentify")
    page.goto(f"{BASE_URL}/profile")
    page.click("button:has-text('Log out')")
    page.wait_for_url("**/login")
    assert page.request.get(f"{BASE_URL}/api/auth/me").status == 401
    page.goto(f"{BASE_URL}/activity")
    page.wait_for_url("**/login")


def test_unknown_page_shows_not_found(page):
    login_as(page, "rahul@demo.rentify")
    page.goto(f"{BASE_URL}/does-not-exist")
    page.wait_for_selector("text=We couldn't find that page")  # after the session check
