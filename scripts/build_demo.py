"""Build the standalone demo page (the shared artifact) from demo/template.html.

    python scripts/build_demo.py

Needs a trained model. The output holds StatsBomb extracts, so it goes to
data/demo/, which git ignores.
"""

import base64
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from tactisim.data import STATSBOMB, load_events, load_frames, short_names  # noqa: E402
from tactisim.model import Model  # noqa: E402
from tactisim.moments import choose, find_moments, summary  # noqa: E402

MATCH, TEAM = 3857284, "Germany"


def sparse(matrix):
    return [[[int(j), round(float(row[j]), 5)] for j in np.flatnonzero(row > 0.0004)] for row in matrix]


def main():
    m, events, names = Model.load(), load_events(MATCH), short_names(MATCH)
    found = find_moments(events, load_frames(MATCH), m, names)
    shots, notes = summary(events, names)
    data = {
        "moments": choose(found, TEAM), "shots": shots, "notes": notes, "check": m.check, "scanned": len(found),
        "model": {
            "w": m.w.round(6).tolist(), "shot": m.shot.round(5).tolist(), "xg": m.xg.round(4).tolist(),
            "lost": sparse(m.lost), "goal": m.goal.round(5).tolist(), "against": m.against.round(5).tolist(),
            "move": sparse(m.move), "rate": m.rate,
            "boots": [{"w": w.round(5).tolist(), "goal": g.round(5).tolist(), "against": a.round(5).tolist()}
                      for w, g, a in zip(m.boot_w, m.boot_goal, m.boot_against)],
        },
    }
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    logo = base64.b64encode((STATSBOMB / "logo.png").read_bytes()).decode()
    page = (ROOT / "demo" / "template.html").read_text(encoding="utf-8")
    out = ROOT / "data" / "demo"
    out.mkdir(parents=True, exist_ok=True)
    (out / "demo.json").write_text(blob, encoding="utf-8")
    (out / "index.html").write_text(page.replace("LOGO_DATA", logo).replace("/*DATA*/null", blob), encoding="utf-8")
    (out / "stage3d.js").write_text((ROOT / "demo" / "stage3d.js").read_text(encoding="utf-8"), encoding="utf-8")
    print(f"Built {out / 'index.html'}")


if __name__ == "__main__":
    main()
