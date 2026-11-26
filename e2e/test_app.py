from conftest import login_as


def test_map_pins_show_details_on_hover(page):
    login_as(page, "rahul@demo.rentify")  # renter
    page.click(".topnav a[href='/map']")
    pin = page.locator(".price-pin").first
    pin.wait_for()
    # The map swoops in and pins drop in; hovering mid-animation makes the pin slide out from under
    # the pointer (Leaflet then rightly closes the card). Wait for the fly-in and every pin to settle.
    page.wait_for_selector(".leaflet-container[data-ready='1']")
    # (ignore endless animations, e.g. the spotlight tour's bobbing pin, which never "finish")
    page.wait_for_function("""() => [...document.querySelectorAll('.pin3d, .price-pin')]
        .every(el => el.getAnimations().every(a =>
            a.playState === 'finished' || a.effect.getTiming().iterations === Infinity))""")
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
    page.click(".mode-switch button:has-text('Lend')")
    page.wait_for_selector("text=Wanted near you")
    page.click(".mode-switch button:has-text('Borrow')")
    page.wait_for_selector("text=Available near you")


def test_distances_are_marked_approximate(page):
    login_as(page, "rahul@demo.rentify")
    badge = page.locator(".item-card .badge-float").first
    badge.wait_for()
    assert badge.inner_text().strip().startswith("≈")
