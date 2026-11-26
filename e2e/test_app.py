from conftest import login_as


def test_map_pins_show_details_on_hover(page):
    login_as(page, "rahul@demo.rentify")  # renter
    page.click(".sidebar >> text=Map")
    pin = page.locator(".price-pin").first
    pin.wait_for()
    # Pins drop in with a short animation; hovering one mid-drop makes it slide out from under the
    # pointer (Leaflet then rightly closes the card). Wait until every pin has settled.
    page.wait_for_function("""() => [...document.querySelectorAll('.price-pin')]
        .every(el => el.getAnimations().every(a => a.playState === 'finished'))""")
    pin.hover()
    # Overlapping pins can leave another card open; the newest tooltip is the hovered pin's.
    tip = page.locator(".map-tip").last
    tip.wait_for()
    assert "₹" in tip.inner_text() and "Approximate location" in tip.inner_text()
    # The card must sit just above the pin, not at the map's corner (regression: an animation once broke
    # Leaflet's positioning). Measure after the 0.5 s hover bounce has finished.
    page.wait_for_timeout(700)
    p, t = pin.bounding_box(), tip.bounding_box()
    pin_cx, pin_cy = p["x"] + p["width"] / 2, p["y"] + p["height"] / 2
    assert abs((t["x"] + t["width"] / 2) - pin_cx) < 60
    assert t["y"] + t["height"] <= pin_cy          # card is above the pin's centre
    assert pin_cy - (t["y"] + t["height"]) < 80     # ...and close to it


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
