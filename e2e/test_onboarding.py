"""Location -> role -> browse freely; ID verification only when posting."""
import struct
import time
import zlib

from conftest import BASE_URL, enter_dev_otp, new_phone


def png_bytes() -> bytes:
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + b"\x10\x80\x50" * 16 for _ in range(16))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 16, 16, 8, 2, 0, 0, 0)) \
        + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def sign_up(pg, name="New Person"):
    pg.click("button:has-text('create an account')")
    pg.fill(".float.has-prefix input", new_phone())
    pg.fill("input[name=name]", name)
    pg.fill("input[name=email]", f"onb{time.time_ns()}@example.com")
    pg.click("button:has-text('Continue')")
    enter_dev_otp(pg)
    pg.wait_for_selector("text=Where are you?")


def test_location_auto_detect(browser):
    ctx = browser.new_context(viewport={"width": 1400, "height": 860},
                              geolocation={"latitude": 18.5590, "longitude": 73.7868}, permissions=["geolocation"])
    pg = ctx.new_page(); pg.goto(BASE_URL)
    sign_up(pg)
    pg.click("button:has-text('Use my current location')")
    pg.wait_for_selector("text=Detected Pune")
    assert pg.input_value("input[list=city-list]") == "Pune"
    pg.fill("input[placeholder='e.g. Koramangala']", "Baner")
    pg.click("button:has-text('Continue')")
    pg.wait_for_selector("text=How will you use Rentify?")
    pg.click(".role-card.renter"); pg.click("button:has-text('Continue')")
    pg.wait_for_selector(".shell")
    assert "Pune" in pg.inner_text(".topbar .loc")  # live GPS is on, so it reads "Current location / Pune"
    ctx.close()


def test_skip_location_still_gets_in(page):
    sign_up(page)
    page.click("button:has-text('Skip for now')")
    page.click(".role-card.owner"); page.click("button:has-text('Continue')")
    page.wait_for_selector(".shell")
    page.wait_for_selector("text=Set your location")


def test_browse_freely_verify_only_when_posting(browser, page):
    sign_up(page, "Verify Later")
    page.fill("input[list=city-list]", "Bengaluru"); page.fill("input[placeholder='e.g. Koramangala']", "Indiranagar")
    page.click("button:has-text('Continue')")
    page.click(".role-card.owner"); page.click("button:has-text('Continue')")
    page.wait_for_selector(".shell")

    # browsing without verification: owner home lists wanted posts; open one, then the map
    page.wait_for_selector(".verify-nudge")
    page.locator(".req-card a.title-link").first.click()
    page.wait_for_selector(".detail-title")
    page.click(".sidebar >> text=Map")
    page.wait_for_selector(".want-pin2")

    # posting asks for verification
    page.click(".sidebar >> text=List an item")
    page.wait_for_selector("text=Verify your ID to list items")
    page.click("a:has-text('Verify now')")
    page.wait_for_url("**/verify?next=%2Fpost")

    # step 1: details (phone already verified by OTP)
    page.wait_for_selector("text=Your details")
    page.click("button:has-text('Continue to ID')")
    # step 2: ID
    page.wait_for_selector("text=Your ID document")
    page.click("button.choice:has-text('PAN card')")
    page.fill("input[name=doc_number]", "ABCPV1234K")
    page.fill("input[name=dob]", "1995-05-05")
    page.set_input_files("input[name=doc_front]", files=[{"name": "pan.png", "mimeType": "image/png", "buffer": png_bytes()}])
    page.set_input_files("input[name=selfie]", files=[{"name": "me.png", "mimeType": "image/png", "buffer": png_bytes()}])
    page.click("button:has-text('Submit for verification')")
    page.wait_for_selector("text=Verification in progress")

    # still pending: Post shows the waiting state
    page.goto(f"{BASE_URL}/post")
    page.wait_for_selector("text=Your ID is being checked")

    # an admin approves (in another browser)
    admin = browser.new_context().new_page()
    admin.goto(BASE_URL)
    admin.request.post(f"{BASE_URL}/api/auth/login", data={"email": "admin@demo.rentify", "password": "demo-password"})
    queue = admin.request.get(f"{BASE_URL}/api/admin/kyc").json()
    sub = next(k for k in queue if k["user_name"] == "Verify Later")
    assert admin.request.post(f"{BASE_URL}/api/admin/kyc/{sub['id']}/approve",
                              headers={"X-Rentify-CSRF": "1"}).ok

    # back in the app: verified, posting is unlocked
    page.goto(f"{BASE_URL}/verify?next=/post")
    page.wait_for_selector("text=You're verified")
    page.click("button:has-text('Continue')")
    page.wait_for_url("**/post")
    page.wait_for_selector("text=List an item")
    page.fill("input[name=title]", "Verified Owner Tripod")
    page.fill("input[name=price]", "120")
    page.click("button:has-text('Publish listing')")
    page.wait_for_url("**/items/*")
    page.wait_for_selector("text=Verified Owner Tripod")
    # clean up so repeated runs don't pile listings onto the same spot in the dev database
    item_id = page.url.rstrip("/").rsplit("/", 1)[1]
    assert page.request.delete(f"{BASE_URL}/api/items/{item_id}", headers={"X-Rentify-CSRF": "1"}).ok
