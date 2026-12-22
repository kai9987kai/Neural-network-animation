# HyperLab 3 · Neural Animation Studio

Create animated particle fields, luminous orbits and scrolling shapes in your browser. Choose a scene, change the neural seed, then steer the motion with your pointer or music. The editor runs offline in a single HTML file.

**[Download the editor](https://github.com/kai9987kai/Neural-network-animation/raw/refs/heads/main/HyperLab.html)** · [Watch the 24-second demo](https://github.com/kai9987kai/Neural-network-animation/raw/refs/heads/main/docs/HyperLab-Preview.mp4) · [Download the portable source bundle](https://github.com/kai9987kai/Neural-network-animation/raw/refs/heads/main/HyperLab-Source.zip)

[![Six scenes in reading order. Blue and violet fibres, gold orbital rings, a cyan double helix, a rose spiral, a green wave grid and glowing geometric shapes.](docs/scenes.jpg)](docs/HyperLab-Preview.mp4)

## Quick start

Download **HyperLab.html** and open it in a modern browser. If GitHub shows the source, choose **Download raw file** first. No installation, account or model download is required.

In a repository checkout, open [index.html](index.html) directly. The website entry point and the portable editor are identical. To serve the editor locally, run the following command from the repository root and open [localhost on port 8000](http://127.0.0.1:8000/).

```sh
python -m http.server 8000 --bind 127.0.0.1
```

### Make a first animation

1. Pick **Drift**, then choose **Motion** and set **Pointer force** to **Orbit**. Move or drag through the field. Try **Pulse target → Glow** with a six-second cycle.
2. In **Scene**, choose a palette or click any swatch to customise its colour. **Randomise** changes the seed. **Shuffle** also changes the scene, palette and temperature. Use Undo to return to the previous settings.
3. Pause with Space, then press the full stop key to advance a single simulation frame. Press Home to restart with the same seed.
4. Open **My presets** to name your setup. Use **Export JSON** to keep a portable backup.
5. In **Export**, save a clean PNG, record a video or save a separate HTML player. The player starts at the beginning. Click the player or press Space to play or pause it.

A fresh session opens on Synaptic Drift and starts playing unless reduced motion is enabled. Saved sessions reopen with their previous settings. Browser settings and presets are scoped to the current storage origin. Changing the folder, filename, browser or device can change access to local storage. Export JSON before moving a project.

## Scenes and controls

| Scene | Visual structure |
| --- | --- |
| Synaptic Drift | Three overlapping bundles of moving fibres with luminous particles and proximity links |
| Solar Orbit | A rotating 3D shell, projected lattice and nine tilted orbital dust bands |
| Double Helix | Paired twisting strands with moving bridges, depth and local mesh connections |
| Rose Vortex | A three-arm spiral with a tilted projection and seed-driven dust |
| Tidal Terrain | Travelling waves across a projected, linked point grid |
| Classic Shapes | The scrolling neural shape generator with shape grammars, symmetry and Canvas or DOM rendering |

**Scene** controls appearance, custom colours, background, blend, seed, density or spawn rate, glow, links and trails. Selecting a scene thumbnail loads its preset. Changes can be undone. The counter reports particle samples from the renderer, including projected samples that may overlap or fall outside the visible area. In Classic it reports live shapes.

**Motion** controls drift or scroll, flow, pointer forces, field zoom and rotation, and Classic opacity decay. Choose a periodic pulse for glow, links, speed or temperature. Depth scales the base value, so a zero base stays zero. Pointer mode None ignores pointer motion. Neural input feeds pointer coordinates into the network without a direct force. Attract, Repel and Orbit use both mechanisms.

**Engine** controls GRU-Attention, Classic RNN or Hybrid Memory, hidden width, temperature, rendering resolution and the Classic settings. The activation bars display the actual hidden vector. Reset NN rebuilds network weights and memory. The restart button also resets the clock and regenerates the scene. Clear empties a frame. If running, generation resumes at the next simulation step. Pause first to keep the canvas empty.

## Original HyperLab compatibility

- The [original v2 editor](reference/HyperLab-v2.html) is available for comparing legacy behaviour. The build does not depend on it.
- The editor reads the original `hyperlab_session` and `hyperlab_presets` keys where available. Import a bare v2 object or the original JSON wrapper in **My presets**. Configurations with no scene field open in Classic. New files use version 3. They carry the 20 original setting names plus additional controls.
- All original networks, hidden sizes, eight palettes, five grammars, five symmetry choices, backgrounds, blend modes, pointer forces, both shape caps, mic reactivity, PNG, recording, reset, clear and fullscreen remain available.
- v2 files start from the right edge so shapes appear sooner. To reproduce the original distant source, choose **Classic → Engine → Spawn area → Original offstage**. At low speed this can leave a long empty interval or allow shapes to expire offstage. Full canvas uses an additional deterministic spread for shape position, colour, type and scale.
- In v2, mouse mode None still supplied coordinates to the neural network. Imports map it to **Neural input** to retain that behaviour. Switch to None for pointer-independent restarts.
- Classic supports per-shape glow for v2 files. Its new default composites a single blurred layer where the browser supports Canvas filters. DOM mode uses CSS primitives, as in the original. PNGs from DOM mode render equivalent Canvas shapes. Switch to Canvas for video.
- Right-click a preset or use its delete button to remove it after confirmation. Setting history covers up to 80 edits within the open tab. It does not restore deleted presets, media files, recordings or an earlier animation frame.

## Audio and capture

Audio processing happens locally. Use **Audio** to load a track or enable the microphone. Playing a track turns off the mic. Microphone access requires browser support, permission and a trustworthy context. If direct file access blocks it, use the [local server instructions](#quick-start).

- **PNG** saves only the artwork. Canvas size uses the actual render resolution. HD resamples to a 1920-pixel long edge, preserving aspect ratio. For more native detail, choose High resolution in Engine first.
- **Video** records the live Canvas at a target of 30 or 60 fps. Auto-stop accepts 1–3600 seconds. Zero requires manual stop. The output is WebM when available with a browser-dependent fallback. Capture rounds dimensions to even pixels. Keep the tab visible and avoid resizing during capture. Clips use memory, so save a recording before beginning another.
- The microphone affects motion but is excluded from the recording bus. **Include loaded audio** adds a local file from its playhead. It is off by default. Source playback runs on its own audio clock.
- **Save animated HTML** embeds the current settings in a standalone, full-window player without audio, other presets or recording data. Settings describe the start of a simulation. They do not contain the current frame, trail buffer, transient input or audio samples.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Home | Restart the scene from its seed |
| . | Pause and advance one simulation frame |
| R | Start or stop recording |
| S | Save a PNG |
| C | Clear |
| F | Toggle fullscreen |
| H | Hide or show the studio controls |
| Escape | Close the current dialog or leave focus mode |
| Ctrl/Cmd Z, Ctrl/Cmd Shift Z | Undo, redo |
| ? | Show shortcuts |

When editing form fields, move focus back to the preview for playback shortcuts. The transport buttons also work on touchscreens.

## Reproducibility and performance

The three seeded networks use generated, untrained weights. No training, remote model or external inference service is involved. Classic uses the original 8-input and 34-output mapping. The five fields use analytic geometry modulated by smoothed network outputs, evaluated every five simulation ticks. Rendering uses a 60 Hz simulation clock with a bounded catch-up interval. Pausing stops simulation and trail compositing. The renderer caches attention projections, light sprites and seeded geometry, batches link paths, and accumulates small additive particles in a pixel buffer at common canvas sizes.

For repeatable comparisons use the same browser, viewport, resolution, settings, seed and step sequence, with pointer forces and audio disabled. Trail accumulation depends on rendered frames. Different browser rasterisers, display scales, timing, input or codecs may give different pixels. Lower density, links or render resolution if playback is slow. Live FPS depends on the device and scene.

## Source and tests

The offline Chromium test run passed **28 test groups**. The [compatibility suite](verification/legacy.txt) covers the original 42 controls and 38 menu choices, configuration imports and pause behaviour. The [studio suite](verification/studio.txt) checks frame stepping, saved players, custom settings and eight viewport sizes. The [media suite](verification/media.txt) checks snapshots, audio and video tracks.

Edit the modular source files, then run `python build.py` to regenerate both HTML entry points. Building uses the Python 3.9+ standard library. The optional tests require Playwright. Run these commands from the repository root.

```sh
python build.py
python -m pip install playwright
python -m playwright install chromium
python tests/legacy.py
python tests/studio.py
python tests/media.py
```

An installed browser can be selected with `--browser /path/to/chromium`. The media suite uses a simulated microphone and generated 440 Hz WAV. Install FFmpeg and FFprobe on PATH for independent stream checks. Verification logs in this package are from offline Chromium on Linux. They document the tested paths, without certifying other browsers or real microphone hardware.

| Source | Responsibility |
| --- | --- |
| shell.html, audio.html, media.html, studio.css | Accessible controls, presentation and responsive layout |
| neural.js | Seed generation, original neural engines and Classic shape physics and drawing |
| fields.js, orbital.js | Particle fields, projected geometry and lighting |
| runtime.js | Clock, draw passes, neural modulation and activation plots |
| ui.js, events.js | Scene presets, validation, history, storage, player generation and input |
| media.js | Audio graph, snapshot capture, recording and resource cleanup |
| build.py | Assemble the website and portable editor from the same sources |
| tools/render.py | Optional fixed-frame MP4 output |
| tools/restore_showcase.py | Reassemble the original showcase and verify its checksum |
| tests/ | Compatibility, studio and media suites |

## Fixed-frame MP4 rendering

For smooth export when the browser cannot draw each frame in real time, use [the renderer](tools/render.py). Install Playwright Chromium as shown above and make sure FFmpeg with libx264 is available on PATH. It drives the same simulation one output frame at a time, encodes high-quality JPEG intermediates in memory and pipes them to FFmpeg with libx264. This path produces silent H.264 MP4s. It renders at the requested resolution in Canvas mode. Keep the matching editor build and script together. Each command expects a new output filename.

```sh
python tools/render.py --scene all --seconds 4 --fps 30 --out HyperLab-Render.mp4
python tools/render.py --scene orbit --width 1920 --height 1080 --seconds 10 --fps 30 --out orbit.mp4
python tools/render.py --config hyperlab_config.json --seconds 8 --out custom.mp4
```

The scene names are `drift`, `orbit`, `helix`, `vortex`, `terrain`, `classic` and `all`. Output may take longer than the video duration. Frame counts and timings can be checked with FFprobe.

## Downloads and verification

The [portable ZIP](HyperLab-Source.zip) contains the standalone HyperLab 3 project with its own instructions and checksums. The repository adds a website entry point, a dual-output build script, preview media and a restoration tool. The editor inside the ZIP is byte-identical to the published editor.

The [compressed preview](docs/HyperLab-Preview.mp4) plays directly in a video player. To recover the full-quality original from the [three stored parts](media/), run the following command in a full checkout. It requires only Python, checks the size and SHA-256 against [the video metadata](verification/showcase.json), and leaves an existing file untouched.

```sh
python tools/restore_showcase.py
```

The original is a silent 24-second H.264 video at 1280 × 720 and 30 fps, with four seconds per scene. To verify all tracked release files except the checksum manifest itself, run `sha256sum -c SHA256SUMS.txt` from a clean checkout on a system with GNU Coreutils.

## Licence

[MIT](LICENSE) © 2026 Kai Piper.
