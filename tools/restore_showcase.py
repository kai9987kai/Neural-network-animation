"""Reassemble the original HyperLab demo and check its size and SHA-256."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryFile
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "HyperLab-Showcase.mp4"


def main():
    meta = json.loads((ROOT / "verification" / "showcase.json").read_text(encoding="utf-8"))
    if OUTPUT.exists():
        if OUTPUT.is_file() and sha256(OUTPUT.read_bytes()).hexdigest() == meta["sha256"]:
            print("The original showcase is already present and verified.")
            return
        raise SystemExit(f"{OUTPUT.name} already exists with different content. Move it before restoring.")
    digest = sha256()
    parts = sorted((ROOT / "media").glob(OUTPUT.name + ".part-??"))
    if not parts:
        raise SystemExit("Missing video parts. Run this script from the full repository checkout.")
    with TemporaryFile() as combined:
        for part in parts:
            with part.open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(chunk)
                    combined.write(chunk)
        if combined.tell() != meta["size"] or digest.hexdigest() != meta["sha256"]:
            raise SystemExit("Incomplete or corrupt video parts. Check the files against SHA256SUMS.txt.")
        combined.seek(0)
        with OUTPUT.open("xb") as output:
            shutil.copyfileobj(combined, output)
    print(f"Verified {OUTPUT.name}  {digest.hexdigest()}")


if __name__ == "__main__":
    main()
