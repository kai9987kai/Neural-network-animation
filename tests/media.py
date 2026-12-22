"""Exercise the assembled HyperLab media controls in a fresh offline Chromium context.

Python 3.9+ and Playwright are required. From the project root run
    python -m pip install playwright
    python -m playwright install chromium
    python tests/media.py [HyperLab.html] [--browser /path/to/chromium]

FFprobe and FFmpeg are optional for independent track and audio verification.
All inputs are synthetic. Chromium uses a simulated microphone. Browser profiles,
generated WAV data and downloads are temporary.
"""
import argparse
import base64
import io
import json
import math
from pathlib import Path
import shutil
import struct
import subprocess
import wave

from playwright.sync_api import sync_playwright


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def make_wav():
    """Make a 12 second 440 Hz test tone in memory."""
    buf = io.BytesIO()
    rate = 22050
    period = b"".join(struct.pack("<h", round(11000 * math.sin(2 * math.pi * 440 * i / rate)))
                      for i in range(rate))
    with wave.open(buf, "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", "uncompressed"))
        out.writeframes(period * 12)
    return buf.getvalue()


def inspect_file(path, size, sound):
    if shutil.which("ffprobe"):
        fields = "stream=codec_name,codec_type,width,height,nb_read_frames"
        streams = json.loads(subprocess.check_output([
            "ffprobe", "-v", "error", "-count_frames", "-show_entries", fields,
            "-of", "json", str(path)
        ], timeout=45))["streams"]
        tracks = [s["codec_type"] for s in streams]
        check(tracks.count("audio") == int(sound) and tracks.count("video") == 1, streams)
        video = next(s for s in streams if s["codec_type"] == "video")
        check([video["width"], video["height"]] == size, streams)
        check(int(video["nb_read_frames"]) > 1, "Video has fewer than two decoded frames")
        print("      FFprobe", ", ".join(s["codec_name"] for s in streams),
              "·", video["nb_read_frames"], "video frames", flush=True)
    if sound and shutil.which("ffmpeg"):
        pcm = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1",
            "-ar", "8000", "-f", "s16le", "-"
        ], timeout=45)
        samples = [x[0] for x in struct.iter_unpack("<h", pcm)]
        check(len(samples) > 4000 and max(map(abs, samples)) > 100, "Silent or truncated soundtrack")
        crossings = sum(a <= 0 < b for a, b in zip(samples, samples[1:]))
        hz = crossings * 8000 / len(samples)
        check(370 < hz < 510, f"Expected the 440 Hz test tone, measured {hz:.1f} Hz")
        print(f"      FFmpeg decoded a non-silent soundtrack ({hz:.1f} Hz)", flush=True)


def exercise(page, source):
    errors, requests, results = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url)
            if r.url.startswith(("http:", "https:")) else None)
    page.set_default_timeout(15000)
    page.goto(source.as_uri())
    el = page.locator

    def passed(label):
        check(not errors, f"Browser errors in {label}: {errors}")
        check(not requests, f"Unexpected remote requests: {requests}")
        results.append(label)
        print("PASS ", label, flush=True)

    def download(selector):
        with page.expect_download() as pending:
            el(selector).click()
        item = pending.value
        check(item.failure() is None, f"Download failed: {item.failure()}")
        return item.path()

    def snapshot(size):
        data = download("#snapshotPng").read_bytes()
        check(data.startswith(b"\x89PNG\r\n\x1a\n") and data[12:16] == b"IHDR", "Invalid PNG")
        actual = list(struct.unpack(">II", data[16:24]))
        check(actual == size, f"Expected PNG {size}, got {actual}")
        return data

    def raw_frame():
        payload = el("#animationCanvas").evaluate("c => c.toDataURL().split(',')[1]")
        return base64.b64decode(payload)

    def load_wav(data):
        with page.expect_file_chooser() as action:
            el("#loadAudio").click()
        action.value.set_files({"name": "test.wav", "mimeType": "audio/wav", "buffer": data})

    def record(size, sound):
        previous = el("#recordPreview").get_attribute("src")
        el("#recordSeconds").fill("3" if sound else "2")
        el("#recordFps").select_option("30" if sound else "60")
        el("#recordSound").set_checked(sound)
        el("#startRecord").click()
        page.wait_for_selector("body.recording")
        check(el("#stopRecord").is_enabled() and el("#captureSize").is_disabled(),
              "Recording settings should stay fixed during capture")
        page.wait_for_selector("body.recording", state="detached", timeout=30000)
        info = el("#captureInfo").inner_text()
        check(el("#downloadLast").is_enabled() and el("#recordPreview").get_attribute("src") != previous,
              "Recorder did not produce a new clip. " + info)
        check(el("#recordPreview").is_visible(), "Missing preview")
        el("#recordPreview").evaluate("v => v.play()")
        page.wait_for_function("document.querySelector('#recordPreview').currentTime > 0.05")
        actual = el("#recordPreview").evaluate("""v => {
            const tracks = v.captureStream();
            const result = [v.videoWidth, v.videoHeight, tracks.getAudioTracks().length];
            tracks.getTracks().forEach(t => t.stop());
            v.pause();
            return result;
        }""")
        check(actual == [*size, int(sound)], f"Unexpected preview dimensions or tracks {actual}")
        path = download("#downloadLast")
        check(path.stat().st_size > 200, "Empty recording")
        inspect_file(path, size, sound)

    page.wait_for_function("document.querySelector('#stateReadout').textContent === 'Paused'")
    native = el("#animationCanvas").evaluate("c => [c.width,c.height]")
    hd = [math.floor(d * 1920 / max(native) + 0.5) for d in native]
    frame = raw_frame()
    el("#openExport").click()
    check(snapshot(native) == frame, "Native PNG differs from paused canvas")
    el("#captureSize").select_option("1920")
    snapshot(hd)
    el("#captureSize").select_option("native")
    el("#export .close").click()
    passed(f"Native PNG {native} and resampled PNG {hd}")

    el("#engineTab").click()
    el("#modeSelect").select_option("dom")
    # Keep the software-only browser workload small. This tests export behaviour,
    # not peak frame rate or maximum particle capacity.
    el("#shapeCap").fill("10")
    el("#shapeCap").press("Tab")
    el("#sceneTab").click()
    el("#glowStrength").press("Home")
    el("#restart").click()
    page.wait_for_function("document.querySelector('#domLayer').childElementCount > 0")
    background = raw_frame()
    el("#openExport").click()
    check(el("#startRecord").is_disabled(), "DOM video requires Canvas mode")
    check(snapshot(native) != background, "DOM PNG omitted shapes")
    check(raw_frame() == background, "DOM PNG left a duplicate layer on the canvas")
    el("#captureCanvasMode").click()
    page.wait_for_function("!document.querySelector('#domLayer').childElementCount")
    check(el("#startRecord").is_enabled(), "Recording did not unlock in Canvas mode")
    el("#export .close").click()
    passed("DOM snapshot includes shapes, restores the background and enables switching to Canvas")

    el("#openAudio").click()
    load_wav(b"This is not WAV data")
    page.wait_for_function("document.querySelector('#audioHint').textContent.includes('decode')")
    check(el("#filePlayer").is_hidden(), "Failed audio stayed loaded")
    load_wav(make_wav())
    page.wait_for_function("!document.querySelector('#recordSound').disabled")
    el("#audioTrack").evaluate("a => { a.currentTime = 2; return a.play(); }")
    page.wait_for_function("""document.querySelector('#audioTrack').currentTime > 2.1 &&
                              document.querySelector('#energy').value > 0.005""")
    passed("Invalid audio recovery, WAV playback, seeking and energy meter")

    el("#toggleMic").click()
    page.wait_for_selector('#toggleMic[aria-pressed="true"]')
    check(el("#audioTrack").evaluate("a => a.paused"), "Mic did not pause the file")
    el("#audio .close").click()
    el("#openExport").click()
    check(not el("#recordSound").is_checked(), "Soundtrack was not opt-in")
    record([d + d % 2 for d in native], False)
    passed("Timed native recording, preview and download with no audio track while simulated mic is active")

    el("#captureSize").select_option("1920")
    record([2 * math.floor(960 * d / max(native) + 0.5) for d in native], True)
    check(el("#toggleMic").get_attribute("aria-pressed") == "false", "Playback left mic active")
    check(el("#audioTrack").evaluate("a => a.paused"), "Auto-started file kept playing")
    el("#export .close").click()
    passed("Timed HD recording, preview and download with the selected soundtrack")

    el("#openAudio").click()
    el("#unloadAudio").click()
    check(el("#filePlayer").is_hidden() and el("#recordSound").is_disabled() and
          not el("#recordSound").is_checked(), "Removing the file left a stale audio source")
    el("#audio .close").click()
    passed("File removal, offline operation and no uncaught browser errors")
    return len(results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", nargs="?", default="HyperLab.html", type=Path)
    parser.add_argument("--browser", help="Optional Chromium executable path")
    args = parser.parse_args()
    source = args.html.resolve(strict=True)
    for name in ("ffprobe", "ffmpeg"):
        if not shutil.which(name):
            print(f"SKIP  Optional independent {name} verification (executable unavailable)")
    with sync_playwright() as pw:
        executable = args.browser
        if not executable and not Path(pw.chromium.executable_path).is_file():
            executable = shutil.which("chromium") or shutil.which("google-chrome")
        browser = pw.chromium.launch(
            headless=True, executable_path=executable,
            args=["--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
        )
        try:
            context = browser.new_context(viewport={"width": 1280, "height": 700}, offline=True,
                                          accept_downloads=True, reduced_motion="reduce")
            try:
                print(f"Chromium {browser.version} | {source.name} | offline", flush=True)
                count = exercise(context.new_page(), source)
                print(f"Passed {count} media test groups.")
            finally:
                context.close()
        finally:
            browser.close()


if __name__ == "__main__":
    main()
