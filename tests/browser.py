"""Smoke test of the standalone build. Run npm run offline first."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import re
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True)
    for width in [1360,390]:
        p = browser.new_page(viewport=dict(width=width,height=870))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(2800)
        p.goto(Path('offline/index.html').resolve().as_uri())
        def btn(t):
            return p.get_by_role('button', name=t,exact=True).first
        def click(t):
            btn(t).click()
        def close():
            click('Close')
        def text(t):
            p.get_by_text(t,exact=True).first.wait_for()
        def menu(t):
            click('Account menu')
            click(t)
        text('Aarav Sharma')
        assert p.locator('article').count()==12
        click('Dark mode')
        assert p.locator('html.dark').count()
        click('Light mode')
        click('Save Aarav Sharma')
        click('Saved')
        assert p.locator('article').count()==2
        click('Compare profiles')
        p.get_by_role('checkbox').first.check()
        p.get_by_role('checkbox').last.check()
        click('Compare')
        click('Draft agreement')
        with p.expect_download() as download:
            click('Download agreement')
        assert 'Aarav' in download.value.path().read_text()
        close()
        click('Stop comparing')
        click('Discover')
        click('View profile')
        text('Compatibility breakdown')
        close()
        click('Connect')
        click('Connections')
        click('Sent · 1')
        click('Cancel request')
        click('Requests · 2')
        click('Accept')
        click('Connected · 2')
        click('Message')
        p.get_by_placeholder('Write a message…').fill('How about Block 14?')
        click('Send message')
        p.locator('.bubble.mine').filter(has_text='How about Block 14?').wait_for()
        click('Hostels')
        click('My listing')
        p.locator('textarea').fill('One bunk open')
        click('Save changes')
        click('Discover')
        click('Filters')
        p.get_by_label('Branch',exact=True).select_option('CSE')
        click('Apply filters')
        assert 0<p.locator('article').count()<12
        click('Clear all')
        p.get_by_placeholder('Search profiles').fill('Aarav')
        assert p.locator('article').count()==1
        click('Clear all')
        click('Swipe view')
        click('Skip')
        click('Save')
        click('Grid view')
        click('Edit preferences')
        p.get_by_role('checkbox').first.check()
        click('Save changes')
        assert p.locator('article').count()<12
        menu('Group matches')
        close()
        click('Notifications')
        close()
        click('View profile')
        click('Report')
        p.locator('textarea').fill('Testing')
        click('Submit report')
        menu('Admin dashboard')
        click('Resolve')
        close()
        click('View profile')
        click('Block')
        click('Block student')
        menu('Privacy & account')
        click('Unblock')
        close()
        menu('My profile')
        p.get_by_label('Full name').fill('Demo Student')
        click('Save changes')
        p.reload()
        menu('Privacy & account')
        click('Reset demo')
        click('Reset demo')
        menu('Exit demo')
        click('Explore demo')
        text('Aarav Sharma')
        for size in [320,375,390,540,768,900,1024,1280,1440]:
            p.set_viewport_size(dict(width=size,height=860))
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),size
        assert not errors,errors
        print('Passed offline browser flows at',width)
        p.close()
    browser.close()
