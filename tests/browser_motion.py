"""Teste local opcional: python tests/browser_motion.py (Playwright + Chromium).

Sem telemetria e sem escrever no servidor. PREPARA_CHROMIUM escolhe o binário.
Para revisar a folha antes da integração, use --isolado.
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(browser, origin, width, reduced):
    page = browser.new_page(
        viewport={"width": width, "height": 820},
        has_touch=width < 768, is_mobile=width < 768,
        reduced_motion="reduce" if reduced else "no-preference",
    )
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.effects = [];
        for (const event of ['animationstart', 'transitionrun']) {
          document.addEventListener(event, e => effects.push(e.animationName || e.propertyName));
        }
    """)
    page.goto(origin)
    if "--isolado" in sys.argv:
        page.add_style_tag(url=origin + "motion.css")
    assert page.evaluate("""[...document.styleSheets].some(s => s.href?.endsWith('/motion.css'))""")

    def check_layout():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("""document.getAnimations().every(a =>
            Number.isFinite(a.effect.getTiming().iterations))""")

    def style(node, prop):
        return node.evaluate("(el, prop) => getComputedStyle(el)[prop]", prop)

    page.locator(".miolo").wait_for()
    check_layout()
    cta = page.locator('.copy [href="#diagnostico"]')
    if width >= 768:
        start = style(cta, "transform")
        cta.hover()
        page.mouse.down()
        assert style(cta, "transitionDuration") == "0s"
        if reduced:
            assert style(cta, "transform") == start == "none"
        page.mouse.up()
    else:
        cta.tap()
    first = page.locator("label.option").first
    first.wait_for()
    check_layout()
    assert page.locator("#answer button.primary").is_disabled()
    first.locator("input").focus()
    page.keyboard.press("Space")
    assert first.locator("input").is_checked()
    assert style(first, "outlineStyle") != "none"
    assert page.locator("#answer button.primary").is_enabled()
    page.locator("#answer button.primary").click()
    page.locator(".feedback").wait_for()
    assert page.locator(".feedback").evaluate("el => el === document.activeElement")
    assert page.locator(".track").get_attribute("aria-valuenow") == "1"
    check_layout()
    page.locator('.narrow [href="#painel"]').click()
    page.locator('.focus [href="#diagnostico"]').click()
    page.locator(".feedback").wait_for()
    assert first.locator("input").is_checked()
    page.locator('[data-act="next"]').click()
    assert page.locator(".track .complete").count() == 1
    assert page.locator(".track .now").count() == 1
    if width < 768:
        first.tap()
        assert first.locator("input").is_checked()
    page.locator('.narrow [href="#painel"]').click()
    page.locator('nav [href="#simulados"]').click()
    page.locator('nav [href="#questoes"]').click()
    page.get_by_role('link', name='Treinar com os exemplos da demonstração').click()
    select = page.locator("#subject")
    initial = style(select, "backgroundColor")
    select.select_option(index=1)
    page.wait_for_function("""color =>
        getComputedStyle(document.querySelector('#subject')).backgroundColor !== color""", arg=initial)
    check_layout()
    if reduced:
        assert page.evaluate("effects.length == 0 && !document.getAnimations().length")
    else:
        page.wait_for_function("""['scale','prepara-miolo','prepara-passo','prepara-seta','background-color']
            .every(name => effects.includes(name))""")
    if not reduced:
        page.emulate_media(reduced_motion="reduce")
        assert page.evaluate("document.getAnimations().length == 0")
    assert not errors, errors
    print(width, "reduzido" if reduced else "normal", "OK")
    page.close()


if __name__ == "__main__":
    handler = partial(Quiet, directory=Path(__file__).resolve().parents[1] / "prepara")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.getenv("PREPARA_CHROMIUM"))
        for width in (320, 390, 1280):
            for reduced in (False, True):
                check(browser, f"http://127.0.0.1:{server.server_port}/", width, reduced)
        browser.close()
        server.shutdown()
