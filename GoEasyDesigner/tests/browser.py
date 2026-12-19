"""Smoke test the local Vite server with Playwright and Chromium."""
import json
import os
import shutil
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    files = {}
    page.on("download", lambda download: files.update({download.suggested_filename: download}))
    page.goto("http://127.0.0.1:5173/", timeout=90000)
    canvas = page.locator("#designer")
    button = page.get_by_text("Button", exact=True).first
    button.drag_to(canvas, target_position={"x": 100, "y": 90})
    expect(canvas.get_by_role("button", name="Button").first).to_be_visible()
    canvas.get_by_role("button", name="Button").first.dblclick()
    editor = page.locator(".monaco-editor:visible").first
    expect(editor.locator("textarea").first).to_be_focused()
    page.keyboard.insert_text("await Dialogs.Info({Title: '提示', Message: '祖国 你好'})")
    expect(editor).to_contain_text("祖国")
    page.get_by_text("Design", exact=True).first.click()
    page.keyboard.press("Control+s")
    for _ in range(100):
        if len(files) >= 3:
            break
        page.wait_for_timeout(100)
    design = Path(tmp, "design.json")
    files["design.json"].save_as(design)
    assert files["__aux_code.js"].path().stat().st_size
    component = json.loads(design.read_text())[0]["childComponents"][0]
    assert component["componentName"] == "elButton", component
    assert component["event_click"] == "Button1Click", component
    code = files["event.js"].path().read_text()
    handler = code.split("c.Button1Click = async function () {")[1].split("\n    }")[0]
    assert "await Dialogs.Info({Title: '提示', Message: '祖国 你好'})" in handler, code
    assert "@wailsio/runtime" in code, code
    menu = page.get_by_text("File", exact=True).first
    menu.hover()
    page.get_by_text("New", exact=True).first.click()
    expect(canvas.get_by_role("button", name="Button")).to_have_count(0)
    menu.hover()
    with page.expect_file_chooser() as chooser:
        page.get_by_text("Open", exact=True).first.click()
    events = Path(tmp, "event.js")
    files["event.js"].save_as(events)
    chooser.value.set_files([design, events])
    expect(canvas.get_by_role("button", name="Button").first).to_be_visible()
    canvas.get_by_role("button", name="Button").first.dblclick()
    expect(editor).to_contain_text("祖国")
    page.get_by_text("Design", exact=True).first.click()
    button.click()
    expect(canvas.get_by_role("button", name="Button")).to_have_count(2)
    assert not errors, errors
    if destination := os.environ.get("GED_BUTTON_EXPORT"):
        folder = Path(destination)
        folder.mkdir(parents=True, exist_ok=True)
        for name in ["design.json", "event.js", "__aux_code.js"]:
            files[name].save_as(folder / name)
    browser.close()
    print("PASS: drag, click event, Chinese code, export, new, reopen, add by click")
