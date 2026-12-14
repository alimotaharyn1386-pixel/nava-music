"""Render icons/*.png from icons/favicon.svg, and og.jpg (1200x630) from a real NAVA screenshot.
usage: pip install playwright pillow && python3 -m playwright install chromium
       python3 tools/mkicons.py <phone screenshot of Home, 390x844 at 3x>"""
import asyncio, base64, sys
from playwright.async_api import async_playwright
import os
WT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"
SVG = open(WT + "icons/favicon.svg").read()
SHOT = sys.argv[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for size, name, pad in [(192, "icon-192.png", 0), (512, "icon-512.png", 0), (180, "apple-touch-icon.png", -0.022), (512, "icon-maskable-512.png", 0.1), (32, "favicon-32.png", 0)]:
            pg = await b.new_page(viewport={"width": size, "height": size})
            bg = "linear-gradient(135deg,#f5a524,#e2673c)" if pad else "transparent"
            inner = int(size * (1 - 2 * pad))
            await pg.set_content(f"<html><body style='margin:0;background:{bg};display:grid;place-items:center;width:{size}px;height:{size}px;overflow:hidden'><div style='width:{inner}px;height:{inner}px'>{SVG.replace('<svg ', '<svg width=100% height=100% ')}</div></body></html>")
            await pg.screenshot(path=WT + "icons/" + name, omit_background=not pad); await pg.close()
        shot = base64.b64encode(open(SHOT, "rb").read()).decode()
        pg = await b.new_page(viewport={"width": 1200, "height": 630})
        await pg.set_content(f"""<html><body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:Georgia,'Iowan Old Style',serif;color:#f3eee6;
          background:radial-gradient(900px 600px at 0% 0%, rgba(245,165,36,.22), transparent 62%), radial-gradient(800px 600px at 100% 100%, rgba(226,103,60,.18), transparent 62%), #0e0c14;">
          <div style="position:absolute;left:80px;top:150px;width:620px">
            <div style="display:flex;align-items:center;gap:24px"><div style="width:112px;height:112px">{SVG.replace('<svg ', '<svg width=100% height=100% ')}</div>
              <div style="font:600 92px/1 system-ui,'Segoe UI',sans-serif;letter-spacing:.06em">NAVA</div></div>
            <div style="font-size:50px;line-height:1.15;margin-top:42px">Free music in your browser.</div>
            <div style="font:400 26px/1.45 system-ui,'Segoe UI',sans-serif;color:#cfc6ba;margin-top:22px">Public-domain classics, Creative Commons music, independent Iranian artists and your own files.</div>
          </div>
          <div style="position:absolute;right:96px;top:56px;width:300px;height:640px;border-radius:40px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.6);border:8px solid #22202a">
            <img src="data:image/png;base64,{shot}" style="width:100%;display:block"></div>
          </body></html>""")
        await pg.wait_for_timeout(300); await pg.screenshot(path=WT + "og.png"); await b.close()
        from PIL import Image; import os; Image.open(WT + 'og.png').convert('RGB').save(WT + 'og.jpg', quality=86, optimize=True, progressive=True); os.remove(WT + 'og.png')
asyncio.run(main())
