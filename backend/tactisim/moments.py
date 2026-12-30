"""Find the passes that mattered most in a match."""

import numpy as np

from .data import metres, read_pass
from .model import evaluate, suggest, zone

FOLLOW = ("Pass", "Carry", "Shot", "Ball Recovery", "Interception", "Clearance", "Dribble")
KINDS = {
    "Missed pass": (lambda m: m["gap"], lambda m: True),
    "Dangerous turnover": (lambda m: m["threat"], lambda m: not m["complete"] and m["gap"] > 0.002),
}


def clock(e):
    return e["minute"] * 60 + e["second"]


def aftermath(events, i, goal, name):
    """Ball events in the next 12 seconds, and the threat the opponent gained within 10."""
    e, after, threat = events[i], [], 0.0
    for n in events[i + 1 : i + 40]:
        if n["period"] != e["period"] or clock(n) - clock(e) > 12:
            break
        kind = n["type"]["name"]
        if kind not in FOLLOW or "location" not in n:
            continue
        ours = n["team"]["id"] == e["team"]["id"]
        x, y = metres(n["location"])
        if not ours:
            if clock(n) - clock(e) <= 10 and kind in ("Pass", "Carry", "Shot"):
                threat = max(threat, n["shot"]["statsbomb_xg"] if kind == "Shot" else goal[zone(x, y)])
            x, y = 105 - x, 68 - y
        step = {"t": clock(n) - clock(e), "x": round(x, 1), "y": round(y, 1), "own": ours, "type": kind,
                "player": name(n["player"]["name"])}
        detail = n.get(kind.lower(), {})
        if "end_location" in detail:
            ex, ey = metres(detail["end_location"])
            height = detail["end_location"][2] * 0.9144 if len(detail["end_location"]) > 2 else 0
            step["end"] = [round(v, 1) for v in ((ex, ey) if ours else (105 - ex, 68 - ey))] + [round(height, 1)]
        if detail.get("height", {}).get("name") == "High Pass" or kind == "Clearance":
            step["high"] = 1
        if kind == "Shot":
            step["outcome"] = n["shot"]["outcome"]["name"]
        after.append(step)
    return after, threat


def find_moments(events, frames, model, names=None):
    """Every open-play pass that had a realistic alternative."""
    name = lambda n: (names or {}).get(n, n)
    found = []
    for i, e in enumerate(events):
        r = read_pass(e, frames.get(e["id"])) if e["type"]["name"] == "Pass" and e["period"] < 5 else None
        if not r:
            continue
        ball, end, mates, opps, target, complete = r
        pressure = e.get("under_pressure", False)
        options = evaluate(model, ball, mates, opps, pressure)
        best = suggest(options, exclude=target)
        if best is None:
            continue
        after, threat = aftermath(events, i, model.goal, name)
        receiver = e["pass"].get("recipient", {}).get("name")
        found.append({
            "event": i, "period": e["period"], "minute": e["minute"], "second": e["second"], "team": e["team"]["name"],
            "player": name(e["player"]["name"]), "receiver": name(receiver) if complete and receiver else None,
            "complete": complete, "pressure": pressure, "height": e["pass"]["height"]["name"],
            "ball": np.round(ball, 3).tolist(), "end": np.round(end, 3).tolist(), "target": target, "best": best,
            "mates": [[round(m[0], 3), round(m[1], 3), int(m[2])] for m in mates],
            "opps": [[round(o[0], 3), round(o[1], 3), int(o[2])] for o in opps],
            "after": after, "gap": options[best]["value"] - options[target]["value"], "threat": float(threat),
            "p": options[target]["arrives"], "p_best": options[best]["arrives"],
        })
    return found


def choose(found, team, per_kind=3):
    """Top missed passes and top turnovers, at least two minutes apart."""
    picked = []
    for kind, (score, allowed) in KINDS.items():
        count = 0
        for m in sorted((m for m in found if m["team"] == team and allowed(m)), key=score, reverse=True):
            if count < per_kind and all(abs(m["minute"] - q["minute"]) >= 2 or m["period"] != q["period"] for q in picked):
                picked.append({**m, "kind": kind, "impact": score(m)})
                count += 1
    return picked

def summary(events, names=None):
    """Shots, substitutions and shape changes, without the penalty shootout."""
    name = lambda n: (names or {}).get(n, n)
    shots, notes = [], []
    for e in events:
        if e["period"] > 4:
            break
        kind, base = e["type"]["name"], {"m": e["minute"] + e["second"] / 60, "period": e["period"], "team": e["team"]["name"]}
        if kind == "Shot":
            s = e["shot"]
            shots.append({**base, "player": name(e["player"]["name"]), "xg": round(s["statsbomb_xg"], 3),
                          "goal": s["outcome"]["name"] == "Goal", "outcome": s["outcome"]["name"], "type": s["type"]["name"]})
        elif kind == "Own Goal For":
            shots.append({**base, "player": "Own goal", "xg": 0.0, "goal": True, "outcome": "Goal", "type": "Own Goal"})
        elif kind == "Substitution":
            notes.append({**base, "kind": "sub", "text": f"{name(e['substitution']['replacement']['name'])} for {name(e['player']['name'])}"})
        elif kind == "Tactical Shift":
            notes.append({**base, "kind": "shape", "text": "-".join(str(e["tactics"]["formation"]))})
    return shots, notes
