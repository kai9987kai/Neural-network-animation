"""Browser regression tests for the HyperLab v2 controls and file format.

Run from the project root with Python 3.9+:
    python -m pip install playwright
    python -m playwright install chromium  # skip if system Chromium is installed
    python tests/legacy.py [path/to/HyperLab.html]

The suite drives public controls even in collapsed panels. It uses a fresh,
offline browser context, no user profile and no real microphone or files.
"""
import argparse
import json
import shutil
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

OPTIONS = {
    "modeSelect": "canvas dom",
    "networkSelect": "gru rnn hybrid",
    "paletteSelect": "neon pastel mono vintage aurora ember bio ice",
    "hiddenSizeSelect": "16 32 64",
    "grammarSelect": "all neurons geometry glyphs wires",
    "symmetrySelect": "none mirror-y mirror-x quad kaleido",
    "backgroundSelect": "deep grid aurora void",
    "blendSelect": "screen lighter source-over overlay",
    "mouseMode": "none attract repel orbit",
}
V2 = {
    "version": 2,
    "modeSelect": "canvas", "networkSelect": "hybrid", "spawnRate": "43",
    "scrollSpeed": "2.1", "maxShapes": "67", "decay": "0.0035",
    "paletteSelect": "bio", "seedInput": "v2-compatibility", "temperature": "1.35",
    "hiddenSizeSelect": "64", "shapeCap": "53", "grammarSelect": "geometry",
    "symmetrySelect": "quad", "trailStrength": "0.22", "linkStrength": "0.31",
    "flowStrength": "0.8", "glowStrength": "15", "backgroundSelect": "grid",
    "blendSelect": "lighter", "mouseMode": "orbit",
}
CONTROL_IDS = """
animationCanvas domLayer fpsHud shapeHud netHud audioHud stateReadout
toggleAnimation resetNetwork clearCanvas startRecord stopRecord downloadLast
snapshotPng toggleMic fullscreenBtn presetList presetName savePreset exportConfig
importConfig importFile
""".split() + [key for key in V2 if key != "version"]


def check(value, message):
    if not value:
        raise AssertionError(message)


def exercise(page, source):
    passed, errors, remote = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda req: remote.append(req.url)
            if req.url.startswith(("http://", "https://")) else None)
    page.on("dialog", lambda dialog: dialog.accept())
    page.set_default_timeout(8000)

    def done(name):
        check(not errors, f"{name} raised browser errors: {errors}")
        passed.append(name)
        print(f"PASS  {name}", flush=True)

    def click(control):
        page.locator("#" + control).evaluate("el => el.click()")

    def set_fields(**changes):
        page.evaluate("""values => {
            for (const [id, v] of Object.entries(values)) {
                const el = document.getElementById(id);
                el.value = String(v);
                for (const type of ['input', 'change'])
                    el.dispatchEvent(new Event(type, {bubbles:true}));
                if (el.value !== String(v)) throw Error(id + ' rejected ' + v);
            }
        }""", changes)

    def frames(n=3):
        page.evaluate("""n => new Promise(resolve => {
            function next(){ if (--n <= 0) resolve(true); else requestAnimationFrame(next); }
            requestAnimationFrame(next);
        })""", n)

    def key(name):
        page.evaluate("document.activeElement?.blur()")
        page.keyboard.press(name)

    def wait_playing(yes):
        page.wait_for_function("""playing => {
            const s = document.getElementById('stateReadout').textContent.trim();
            return playing ? /^(live|running|playing)$/i.test(s) : /^(idle|paused|stopped)$/i.test(s);
        }""", arg=yes)

    def shot():
        return page.locator("#animationCanvas").evaluate("c => c.toDataURL('image/png')")

    def download(action):
        with page.expect_download() as pending:
            action()
        item = pending.value
        check(item.failure() is None, f"Download failed: {item.failure()}")
        return item.path().read_bytes()

    def import_file(obj, expected_seed):
        page.locator("#importFile").set_input_files({
            "name": "legacy.json", "mimeType": "application/json",
            "buffer": json.dumps(obj).encode("utf-8"),
        })
        page.wait_for_function("v => document.getElementById('seedInput').value === v",
                               arg=expected_seed)

    def verify_fields(expected, actual=None):
        fields = {k: v for k, v in expected.items() if k != "version"}
        if actual is None:
            actual = page.evaluate("""ids => Object.fromEntries(
                ids.map(id => [id, document.getElementById(id).value]))""", list(fields))
        for k, v in fields.items():
            val = actual.get(k)
            ok = (str(val) == v if k in OPTIONS or k == "seedInput"
                  else val is not None and abs(float(val) - float(v)) < 1e-7)
            check(ok, f"{k}: expected {v!r}, got {val!r}")

    page.goto(source.as_uri(), wait_until="load")
    frames()
    faults = page.evaluate("""({ids, options}) => {
        const errors = [];
        for (const id of ids) {
            if (document.querySelectorAll('#' + id).length !== 1)
                errors.push('missing or duplicate #' + id);
        }
        for (const [id, values] of Object.entries(options)) {
            const actual = Array.from(document.getElementById(id)?.options || [], o => o.value);
            for (const v of values.split(' ')) if (!actual.includes(v)) errors.push(id + '/' + v);
        }
        return errors;
    }""", {"ids": CONTROL_IDS, "options": OPTIONS})
    check(not faults, f"Missing compatibility controls: {faults}")
    done(f"{len(CONTROL_IDS)} original controls and {sum(len(v.split()) for v in OPTIONS.values())} menu options")

    import_file(V2, V2["seedInput"])
    verify_fields(V2)
    if page.locator("#sceneSelect").count():
        check(page.locator("#sceneSelect").input_value() == "classic",
              "Import did not select the classic scrolling renderer")
    done("Bare v2 configuration import")
    wrapped = dict(V2, seedInput="wrapped-v2", paletteSelect="ice", networkSelect="gru")
    import_file({"name": "HyperLab Config", "config": wrapped}, wrapped["seedInput"])
    verify_fields(wrapped)
    done("Wrapped v2 configuration import")
    exported = json.loads(download(lambda: click("exportConfig")))
    verify_fields(wrapped, exported.get("config", exported))
    done("JSON download preserves all 20 original settings")

    name = "Regression preset 42"
    set_fields(presetName=name)
    click("savePreset")
    page.wait_for_function("n => document.getElementById('presetList').textContent.includes(n)", arg=name)
    set_fields(seedInput="after-save", paletteSelect="mono")
    page.reload()
    frames()
    verify_fields({"seedInput": "after-save", "paletteSelect": "mono"})
    done("Session recovery after reload")
    page.locator("#presetList").get_by_text(name, exact=True).first.evaluate("el => el.click()")
    page.wait_for_function("v => document.getElementById('seedInput').value === v", arg=wrapped["seedInput"])
    verify_fields(wrapped)
    done("Named preset survives reload and restores configuration")

    if page.locator("#stateReadout").inner_text().strip().lower() in ("paused", "idle", "stopped"):
        click("toggleAnimation")
    wait_playing(True)
    set_fields(spawnRate=90, maxShapes=48, shapeCap=33, hiddenSizeSelect=16, glowStrength=0)
    for i, network in enumerate(OPTIONS["networkSelect"].split()):
        set_fields(networkSelect=network, hiddenSizeSelect=(16, 32, 64)[i])
        click("resetNetwork")
        click("clearCanvas")
        page.wait_for_function("parseInt(document.getElementById('shapeHud').textContent, 10) > 0")
        frames()
        check(shot() != "data:,", f"{network} produced an empty canvas")
    done("RNN, GRU and Hybrid Memory generation and network reset")
    for i, grammar in enumerate(OPTIONS["grammarSelect"].split()):
        set_fields(grammarSelect=grammar, symmetrySelect=OPTIONS["symmetrySelect"].split()[i],
                   paletteSelect=OPTIONS["paletteSelect"].split()[i],
                   backgroundSelect=OPTIONS["backgroundSelect"].split()[i % 4],
                   blendSelect=OPTIONS["blendSelect"].split()[i % 4],
                   mouseMode=OPTIONS["mouseMode"].split()[i % 4])
        click("clearCanvas")
        page.wait_for_function("parseInt(document.getElementById('shapeHud').textContent, 10) > 0")
        frames()
    done("Generation with every legacy grammar, symmetry, background, blend and pointer mode")

    set_fields(modeSelect="dom", grammarSelect="neurons", symmetrySelect="quad",
               maxShapes=40, shapeCap=17, decay=0)
    click("clearCanvas")
    page.wait_for_function("document.getElementById('domLayer').childElementCount >= 16")
    frames(8)
    count = page.locator("#domLayer").evaluate("el => el.childElementCount")
    check(0 < count <= 17, f"Expected DOM nodes up to shape cap 17, got {count}")
    set_fields(shapeCap=100, maxShapes=12)
    click("clearCanvas")
    page.wait_for_function("document.getElementById('domLayer').childElementCount >= 8")
    frames(8)
    count = page.locator("#domLayer").evaluate("el => el.childElementCount")
    check(0 < count <= 12, f"Expected max shapes <= 12, got {count}")
    set_fields(modeSelect="canvas")
    frames()
    check(page.locator("#domLayer").evaluate("el => !el.childElementCount"), "Stale DOM nodes")
    done("DOM generation, independent caps and Canvas cleanup")

    set_fields(maxShapes=40, shapeCap=38, scrollSpeed=10, symmetrySelect="none",
               grammarSelect="all", trailStrength=0.95, backgroundSelect="grid")
    frames(10)
    before = page.evaluate("""() => {
        document.getElementById('toggleAnimation').click();
        return document.getElementById('animationCanvas').toDataURL('image/png');
    }""")
    wait_playing(False)
    frames(12)
    check(shot() == before, "Canvas changed while paused with trails enabled")
    key("Space")
    wait_playing(True)
    frames(10)
    key("Space")
    wait_playing(False)
    check(shot() != before, "Canvas did not change after resuming")
    done("Pause freezes pixels and Space resumes and pauses rendering")

    for action in (lambda: click("snapshotPng"), lambda: key("s")):
        data = download(action)
        check(data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", "Invalid PNG download")
        check(min(struct.unpack(">II", data[16:24])) > 32, "Empty PNG dimensions")
    done("PNG snapshots via button and S shortcut")
    key("c")
    page.wait_for_function("parseInt(document.getElementById('shapeHud').textContent, 10) === 0")
    done("C clears an idle scene")
    check(not remote, f"Unexpected network requests: {remote}")
    done("Offline operation without remote requests or uncaught script errors")
    return len(passed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", nargs="?", default="HyperLab.html", type=Path)
    parser.add_argument("--browser", help="Optional Chromium executable path")
    args = parser.parse_args()
    source = args.html.resolve(strict=True)
    with sync_playwright() as pw:
        executable = args.browser
        if not executable and not Path(pw.chromium.executable_path).is_file():
            executable = shutil.which("chromium") or shutil.which("google-chrome")
        browser = pw.chromium.launch(headless=True, executable_path=executable, args=["--disable-gpu"])
        try:
            page = browser.new_page(viewport={"width": 960, "height": 680}, offline=True,
                                    accept_downloads=True, reduced_motion="no-preference")
            print(f"Chromium {browser.version} | {source.name} | offline")
            n = exercise(page, source)
            print(f"Passed {n} test groups.")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
