"""Read StatsBomb files and convert them to metres on a 105 x 68 pitch.

The acting team always attacks towards x = 105.
"""

import json
import os
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
STATSBOMB = Path(os.environ.get("TACTISIM_DATA", ROOT / "data" / "statsbomb"))
TRAIN_SEASONS = ("55/43", "55/282")  # Euro 2020, Euro 2024
TEST_SEASON = "43/106"  # World Cup 2022, never used for training
SET_PIECES = {"Corner", "Free Kick", "Goal Kick", "Kick Off", "Throw-in"}
LOST = {"Incomplete", "Out", "Pass Offside"}


def load(name):
    return json.loads((STATSBOMB / name).read_text(encoding="utf-8"))


def season_matches(season):
    """Matches of a season whose files have been downloaded."""
    return [
        m for m in load(f"matches/{season}.json")
        if all((STATSBOMB / f"{d}/{m['match_id']}.json").exists() for d in ("events", "three-sixty", "lineups"))
    ]


def load_events(match_id):
    return load(f"events/{match_id}.json")


def load_frames(match_id):
    """Visible player positions, keyed by event id."""
    return {f["event_uuid"]: f["freeze_frame"] for f in load(f"three-sixty/{match_id}.json")}


def short_names(match_id):
    """Full name to the name fans know, such as Lionel Messi."""
    return {p["player_name"]: p["player_nickname"] or p["player_name"] for t in load(f"lineups/{match_id}.json") for p in t["lineup"]}


def metres(loc):
    return loc[0] * 105 / 120, loc[1] * 68 / 80



def intended_target(ball, end, mates, complete):
    """Teammate the pass was meant for. For a failed pass the end point is where it
    was cut out, so use the teammate that best fits its direction instead."""
    if not mates:
        return None
    b, e, m = np.array(ball), np.array(end), np.array(mates)
    to_end = np.hypot(*(m - e).T)
    if complete:
        i = int(to_end.argmin())
        return i if to_end[i] < 6 else None
    a, v = e - b, m - b
    cos = (v @ a) / (np.hypot(*v.T) * np.hypot(*a) + 1e-9)
    angle = np.degrees(np.arccos(np.clip(cos, -1, 1)))
    score = np.where(angle < 25, (to_end + 3) * (angle + 5), np.inf)
    i = int(score.argmin())
    return i if np.isfinite(score[i]) else None


def read_pass(e, frame):
    """Snapshot in metres plus the intended target, or None if it cannot be used."""
    p = e["pass"]
    outcome = p.get("outcome", {}).get("name")
    if frame is None or p.get("type", {}).get("name") in SET_PIECES or outcome not in LOST | {None}:
        return None
    ball, end = metres(e["location"]), metres(p["end_location"])
    mates, opps = [], []
    for q in frame:
        if not q["actor"]:
            (mates if q["teammate"] else opps).append((*metres(q["location"]), q["keeper"]))
    target = intended_target(ball, end, [m[:2] for m in mates], outcome is None)
    if target is None or len(opps) < 3:
        return None
    return ball, end, mates, opps, target, outcome is None
