"""Fifty isolated Chromium sessions against the local application and database."""
import asyncio
import os
import sys
from time import perf_counter
from playwright.async_api import async_playwright

async def main():
    base = sys.argv[1]
    assert base.startswith("http://127.0.0.1:")
    errors = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv("CHROME"))
        async def create(i):
            p = await browser.new_page(viewport={"width":1360 if i%2 else 390, "height":880})
            p.set_default_timeout(45000)
            p.on("pageerror",lambda e:(print("UI error",e),errors.append(str(e))))
            await p.route_web_socket("**/realtime/**", lambda ws: None)
            return p
        pages = await asyncio.gather(*(create(i) for i in range(1,51)))
        async def click(p,name):
            await p.get_by_role("button",name=name,exact=True).first.click()
        async def wait(p,text):
            await p.get_by_text(text,exact=True).first.wait_for()
        async def batch(label,fn):
            started=perf_counter()
            results=await asyncio.gather(*(fn(p,i) for i,p in enumerate(pages,1)),return_exceptions=True)
            failures=[(i,x) for i,x in enumerate(results,1) if isinstance(x,Exception)]
            print(label, "passed",50-len(failures),"of 50, elapsed", round(perf_counter()-started,2),"s")
            if failures:
                i,e=failures[0]
                print("First failure",i,(await pages[i-1].locator("body").inner_text())[:600],errors[:3])
                raise e
        async def launch(p,i):
            await p.goto(f"{base}/?portal=apartment#access_token=mock-{i}&refresh_token=fake&expires_in=3600&token_type=bearer",wait_until="domcontentloaded")
            await wait(p,"1–20 of 998")
            assert await p.locator("article").count()==20
            assert await p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        async def turn(p,i):
            await click(p,"Next")
            await wait(p,"21–40 of 998")
            await click(p,"Previous")
            await wait(p,"1–20 of 998")
        async def bookmark(p,i):
            await p.locator("article .save").first.click()
            await p.locator("article .save.on").first.wait_for()
            await click(p,"Saved")
            await p.locator("article").first.wait_for()
            assert await p.locator("article").count()==1
        async def send(p,i):
            await click(p,"Messages")
            await p.locator("aside .personRow").first.click()
            await p.locator(".bubble").first.wait_for()
            await p.get_by_label("Message",exact=True).fill(f"Test from {i}")
            await click(p,"Send message")
            await p.locator(".bubble.mine").filter(has_text=f"Test from {i}").first.wait_for()
        async def check(p,i):
            await p.reload(wait_until="domcontentloaded")
            await wait(p,"1–20 of 998")
            await click(p,"Messages")
            await p.locator("aside .personRow").first.click()
            await p.locator(".bubble:not(.mine)").filter(has_text=f"Test from {i+1 if i%2 else i-1}").first.wait_for()
        try:
            for fn in [launch,turn,bookmark,send,check]:
                await batch(fn.__name__,fn)
            p=pages[0]
            p.set_default_timeout(6000)
            await click(p,"Discover")
            await click(p,"Edit preferences")
            await p.get_by_label("Property photos",exact=True).set_input_files(["src/sample-0.webp","src/sample-1.webp"])
            await p.get_by_label("Remove room photo 2").wait_for()
            await click(p,"Save changes")
            await wait(p,"Changes saved")
            p=pages[1]
            p.set_default_timeout(6000)
            await click(p,"Connections")
            await p.locator(".personRow").first.click()
            await wait(p,"1 / 2")
            await p.locator(".flatGallery img[src]").evaluate("img=>img.decode()")
            await click(p,"Next photo")
            await p.locator(".flatGallery img[src]").evaluate("img=>img.decode()")
            print("Private upload and gallery passed")
            await click(p,"Close")
            await click(p,"Discover")
            await p.get_by_label("Search profiles").fill("Tiger Circle")
            await wait(p,"1–20 of 125")
            await click(p,"Clear all")
            await wait(p,"1–20 of 998")
            await click(p,"Compare profiles")
            await p.locator("article input").first.check()
            await click(p,"Next")
            await wait(p,"21–40 of 998")
            await p.locator("article input").first.check()
            await click(p,"Compare")
            await wait(p,"Rent / budget")
            await click(p,"Close")
            await click(p,"Stop comparing")
            await click(p,"Switch portal · Apartment")
            await click(p,"Hostel · On Campus")
            await wait(p,"Create your hostel profile")
            await click(p,"Create profile")
            await wait(p,"No new matches yet")
            await click(p,"Connections")
            await p.locator(".personRow").first.click()
            await wait(p,"1 / 2")
            await p.locator(".flatGallery img[src]").evaluate("img=>img.decode()")
            print("Search, cross-page comparison and cross-portal account passed")
            assert not errors,errors[:3]
        finally:
            await browser.close()
asyncio.run(main())
