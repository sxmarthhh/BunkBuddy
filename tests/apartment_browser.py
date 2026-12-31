"""Apartment flows with the standalone demo in both screen sizes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"), headless=True)
    for w in [1360, 390]:
        p = browser.new_page(viewport={"width":w, "height":860})
        errors=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.set_default_timeout(4000)
        def button(name):
            return p.get_by_role("button",name=name,exact=True).first
        def click(name):
            button(name).click()
        def text(value):
            p.get_by_text(value,exact=True).first.wait_for()
        def fits():
            for width in [320,375,390,540,768,900,901,1024,1171,1280,1440,w]:
                p.set_viewport_size(dict(width=width,height=860))
                assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"),width
                if p.locator('dialog').count():
                    assert p.locator('dialog').evaluate('(e)=>e.clientWidth>=e.scrollWidth'),width
        p.goto(Path('offline/index.html').resolve().as_uri())
        fits()
        click("Apartment · Off Campus")
        text("Panda #4827")
        assert p.locator("article").count()==12
        assert not p.get_by_text("Hostels").count()
        fits()
        click("View match")
        text("What I’m looking for")
        assert "Palm Gardens" not in p.locator("dialog").inner_text()
        assert not p.locator(".flatGallery").count()
        click("Close")
        click("Filters")
        p.get_by_label("Maximum rent").fill("8000")
        click("Apply filters")
        assert p.locator("article").count()==2
        click("Clear all")
        click("Filters")
        p.get_by_label("Housing status").select_option("Looking together")
        click("Apply filters")
        assert p.locator("article").count()==4
        click("Clear all")
        click("Compare profiles")
        p.get_by_role("checkbox").first.check()
        p.get_by_role("checkbox").last.check()
        click("Compare")
        text("Rent / budget")
        click("Close")
        click("Stop comparing")
        click("Edit preferences")
        fits()
        p.get_by_label("Locality",exact=True).select_option("Other")
        p.get_by_label("Custom locality").fill("Park Road")
        p.locator("summary").click()
        p.get_by_label("Security deposit").fill("16000")
        p.get_by_label("Property photos",exact=True).set_input_files(["src/sample-0.webp","src/sample-1.webp","src/sample-2.webp"])
        button("Remove room photo 3").wait_for()
        assert p.locator('.photoTile img').count()==3
        assert p.locator('.photoTile img').first.get_attribute('src').startswith("data:image/jpeg;base64,/9j/")
        p.get_by_label("Additional roommate requirements").fill("Call me 123456789")
        click("Save changes")
        p.get_by_text("Keep public text anonymous.",exact=False).wait_for()
        p.get_by_label("Additional roommate requirements").fill("Share chores and groceries.")
        click("Save changes")
        click("Switch portal · Apartment")
        click("Hostel · On Campus")
        click("Edit preferences")
        assert p.get_by_label("Hostel block").input_value()=="Block 14"
        click("Close")
        click("Switch portal · Hostel")
        click("Apartment · Off Campus")
        click("Edit preferences")
        assert p.get_by_label("Custom locality").input_value()=="Park Road"
        assert p.get_by_label("Security deposit").input_value()=="16000"
        click("Remove room photo 3")
        click("Save changes")
        click("Find a group")
        assert p.locator('dialog .panel').count()>0
        click("Close")
        click("Connections")
        assert not p.get_by_text("Tara Singh", exact=True).count()
        p.get_by_role('button',name='Accept',exact=True).last.click()
        click("Accept & reveal")
        text("Tara Singh")
        text("Palm Gardens")
        text("1 / 3")
        click("Next photo")
        text("2 / 3")
        click("Close")
        click("Switch portal · Apartment")
        click("Hostel · On Campus")
        click("Messages")
        p.locator("aside .personRow").filter(has_text="Tara Singh").click()
        text("Tara Singh")
        assert not errors,errors
        print("Passed apartment, photos and portal switching at", w)
        p.close()
    browser.close()
