"""Download the TactiSim datasets into data/. Needs only the Python standard library.

    python scripts/download_data.py                 demo match only
    python scripts/download_data.py --train         + Euro 2020 and Euro 2024
    python scripts/download_data.py --test          + the rest of World Cup 2022
    python scripts/download_data.py --video         + five sample clips
    python scripts/download_data.py --all           everything

Files that already exist are skipped, so it is safe to run again.
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
STATSBOMB = "https://raw.githubusercontent.com/statsbomb/open-data/master/data"
DEMO_MATCH = 3857284  # Germany 1-2 Japan
WORLD_CUP_2022 = (43, 106)
TRAINING = [(55, 43), (55, 282)]  # Euro 2020, Euro 2024
CLIPS = {
    "clip1.mp4": "12TqauVZ9tLAv8kWxTTBFWtgt2hNQ4_ZF",
    "clip2.mp4": "19PGw55V8aA6GZu5-Aac5_9mCy3fNxmEf",
    "clip3.mp4": "1OG8K6wqUw9t7lp9ms1M48DxRhwTYciK-",
    "clip4.mp4": "1yYPKuXbHsCxqjA9G-S6aeR2Kcnos8RPU",
    "clip5.mp4": "1vVwjW1dE1drIdd4ZSILfbCGPD4weoNiu",
}


def fetch(url: str, path: Path, attempts: int = 3) -> str | None:
    """Download and validate one file. Return an error message, or None on success."""
    if path.exists():
        return None
    error = ""
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                body = response.read()
            if path.suffix == ".json":
                json.loads(body)
            elif path.suffix == ".png":
                if not body.startswith(b"\x89PNG"):
                    raise ValueError("response is not a PNG image")
            elif body[4:8] != b"ftyp":
                raise ValueError("response is not an MP4 video")
            path.parent.mkdir(parents=True, exist_ok=True)
            # Rename at the end so an interrupted run never leaves a partial file.
            partial = path.with_name(path.name + ".part")
            partial.write_bytes(body)
            partial.replace(path)
            return None
        except (OSError, ValueError) as exc:
            error = f"{path.relative_to(DATA)}: {exc}"
            if isinstance(exc, urllib.error.HTTPError) and exc.code == 404:
                break
            time.sleep(2**attempt)
    return error


def main() -> int:
    parser = argparse.ArgumentParser(description="Download the TactiSim datasets.")
    for name in ("train", "test", "video", "all"):
        parser.add_argument(f"--{name}", action="store_true")
    args = parser.parse_args()

    seasons = [WORLD_CUP_2022]
    if args.train or args.all:
        seasons += TRAINING

    jobs = {"competitions.json": f"{STATSBOMB}/competitions.json"}
    jobs["logo.png"] = STATSBOMB.removesuffix("data") + "img/SB%20-%20Icon%20Lockup%20-%20Colour%20positive.png"
    match_ids = {DEMO_MATCH}
    for competition, season in seasons:
        name = f"matches/{competition}/{season}.json"
        if error := fetch(f"{STATSBOMB}/{name}", DATA / "statsbomb" / name):
            print(f"FAILED {error}", file=sys.stderr)
            return 1
        if (competition, season) != WORLD_CUP_2022 or args.test or args.all:
            matches = json.loads((DATA / "statsbomb" / name).read_text(encoding="utf-8"))
            match_ids.update(match["match_id"] for match in matches)

    for match_id in match_ids:
        for folder in ("events", "lineups", "three-sixty"):
            name = f"{folder}/{match_id}.json"
            jobs[name] = f"{STATSBOMB}/{name}"

    downloads = [(url, DATA / "statsbomb" / name) for name, url in jobs.items()]
    if args.video or args.all:
        downloads += [
            (f"https://drive.google.com/uc?export=download&id={file_id}", DATA / "video" / name)
            for name, file_id in CLIPS.items()
        ]

    print(f"{len(match_ids)} matches, {len(downloads)} files")
    with ThreadPoolExecutor(max_workers=8) as pool:
        errors = [e for e in pool.map(lambda job: fetch(*job), downloads) if e]

    for error in errors:
        print(f"FAILED {error}", file=sys.stderr)
    print(f"Done: {len(downloads) - len(errors)} ready, {len(errors)} failed, in {DATA}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
