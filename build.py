"""Build identical website and portable HTML files with Python 3."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPTS = ("neural", "orbital", "fields", "media", "ui", "runtime", "events")


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def build():
    page = read("shell.html")
    scripts = "\n".join(f"// {name}.js\n{read(name + '.js')}" for name in SCRIPTS)
    slots = {
        "/*STYLE*/": read("studio.css"),
        "<!--MEDIA-->": read("media.html"),
        "<!--AUDIO-->": read("audio.html"),
        "/*SCRIPTS*/": scripts,
    }
    for marker, content in slots.items():
        if page.count(marker) != 1:
            raise ValueError(f"Expected exactly one {marker} in shell.html")
        page = page.replace(marker, content)
    html = page.encode("utf-8")
    for name in ("index.html", "HyperLab.html"):
        (ROOT / name).write_bytes(html)


if __name__ == "__main__":
    build()
