from conftest import login_as


def test_map_pins_show_details_on_hover(page):
    login_as(page, "rahul@demo.rentify")  # renter
    page.click(".sidebar >> text=Map")
    pin = page.locator(".price-pin").first
    pin.wait_for()
    pin.hover()
    tip = page.locator(".map-tip")
    tip.wait_for()
    assert "₹" in tip.inner_text() and "Approximate location" in tip.inner_text()
    # The card must sit near the pin, not at the map's corner (regression: animation broke Leaflet positioning)
    p, t = pin.bounding_box(), tip.bounding_box()
    assert abs((t["x"] + t["width"] / 2) - (p["x"] + p["width"] / 2)) < 60
    assert t["y"] + t["height"] <= p["y"] + 5


def test_switching_role_changes_home(page):
    login_as(page, "rahul@demo.rentify")
    page.click(".topbar .seg button:has-text('Owner')")
    page.wait_for_selector("text=Wanted near you")
    page.click(".topbar .seg button:has-text('Renter')")
    page.wait_for_selector("text=Available near you")


def test_distances_are_marked_approximate(page):
    login_as(page, "rahul@demo.rentify")
    badge = page.locator(".item-card .badge-float").first
    badge.wait_for()
    assert badge.inner_text().strip().startswith("≈")
