import time

from conftest import BASE_URL, enter_dev_otp, login_by_phone, new_phone


def test_create_an_account_link_switches_forms(page):
    page.click("button:has-text('create an account')")
    assert page.inner_text(".auth2-card h2") == "Sign up"
    page.click("button:has-text('login to your account')")
    assert page.inner_text(".auth2-card h2") == "Login"


def test_sign_up_with_phone_goes_to_location_not_verification(page):
    page.click("button:has-text('create an account')")
    page.fill(".float.has-prefix input", new_phone())
    page.fill("input[name=name]", "E2E Person")
    page.fill("input[name=email]", f"e2e{time.time_ns()}@example.com")
    page.click("button:has-text('Continue')")
    enter_dev_otp(page)
    page.wait_for_selector("text=Where are you?")  # no ID check up front


def test_sign_up_with_existing_number_logs_in(page):
    page.click("button:has-text('create an account')")
    page.fill(".float.has-prefix input", "9876500003")  # Meera (each OTP test uses its own number)
    page.fill("input[name=name]", "Whoever")
    page.fill("input[name=email]", f"x{time.time_ns()}@example.com")
    page.click("button:has-text('Continue')")
    enter_dev_otp(page)
    page.wait_for_selector(".shell")
    assert page.request.get(f"{BASE_URL}/api/auth/me").json()["name"] == "Meera"


def test_taken_email_can_be_fixed_without_new_otp(page):
    page.click("button:has-text('create an account')")
    page.fill(".float.has-prefix input", new_phone())
    page.fill("input[name=name]", "Dup Email")
    page.fill("input[name=email]", "priya@demo.rentify")
    page.click("button:has-text('Continue')")
    enter_dev_otp(page)
    page.wait_for_selector(".banner-error")
    page.fill("input[name=email]", f"fixed{time.time_ns()}@example.com")
    page.click("button:has-text('Create account')")
    page.wait_for_selector("text=Where are you?")


def test_phone_login_on_mobile(phone_page):
    login_by_phone(phone_page, "9876500001")
    phone_page.locator(".bottom-nav").wait_for()
