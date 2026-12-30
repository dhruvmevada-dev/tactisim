"""The pass model, the zone model, and the value they give to a pass."""

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .data import ROOT

MODEL_FILE = ROOT / "models" / "model.npz"
NX, NY = 12, 8
NZ = NX * NY
MAX_ACTIONS = 15


def zone(x, y):
    return min(max(int(x / 105 * NX), 0), NX - 1) * NY + min(max(int(y / 68 * NY), 0), NY - 1)


def flip_y(z):
    return z // NY * NY + NY - 1 - z % NY


def mirror(z):
    """The same spot seen by the other team."""
    return NZ - 1 - z


def features(ball, target, opponents, pressure):
    """Inputs of the pass model. demo/template.html has a JavaScript copy."""
    b, t = np.array(ball), np.array(target)
    d = t - b
    length = max(float(np.hypot(*d)), 1.0)
    lane, near_target, near_ball = 3.0, 20.0, 20.0
    for o in opponents:
        o = np.array(o)
        near_target = min(near_target, float(np.hypot(*(o - t))))
        near_ball = min(near_ball, float(np.hypot(*(o - b))))
        s = float((o - b) @ d) / length**2
        if s > 0.05:
            s = min(s, 1.0)
            gap = float(np.hypot(*(o - b - s * d)))
            lane = min(lane, gap / (1 + 0.15 * s * length))
    return [length, length**2 / 100, np.log(length), d[0], lane, np.log1p(near_target),
            np.log1p(near_ball), float(pressure), t[0], abs(t[1] - 34)]

def chain(zones, moves, losses):
    """Possession as a chain of zones. The pitch is treated as left-right symmetric."""
    f = [flip_y(z) for z in range(NZ)]
    zones = zones + zones[f]
    moves = moves + moves[np.ix_(f, f)]
    losses = losses + losses[np.ix_(f, f)]
    total = zones[:, 0] + losses.sum(1) + moves.sum(1)
    xg = zones[:, 1] / np.maximum(zones[:, 0], 1)
    shot, lost, move = zones[:, 0] / total, losses / total[:, None], moves / total[:, None]
    goal = np.zeros(NZ)
    for _ in range(MAX_ACTIONS):
        goal = shot * xg + move @ goal
    against = np.zeros(NZ)
    counter = goal[::-1]  # goal[mirror(z)]
    for _ in range(MAX_ACTIONS):
        against = lost @ counter + move @ against
    return shot, xg, lost, move, goal, against

def predict(w, X):
    return 1 / (1 + np.exp(-(w[0] + np.asarray(X) @ w[1:])))

@dataclass
class Model:
    w: np.ndarray  # pass model weights, intercept first
    shot: np.ndarray  # per zone: chance the next action is a shot
    xg: np.ndarray  # per zone: average shot quality
    lost: np.ndarray  # from zone, to zone where the ball is lost
    move: np.ndarray  # from zone, to zone with the ball kept
    goal: np.ndarray  # chance this possession ends in a goal
    against: np.ndarray  # chance it is lost and the opponent scores on the counter
    boot_w: np.ndarray  # the same, refitted on resampled matches
    boot_goal: np.ndarray
    boot_against: np.ndarray
    rate: float  # goals per team per match
    check: dict = field(default_factory=dict)

    def save(self, path: Path = MODEL_FILE):
        path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(path, **{k: json.dumps(v) if k == "check" else v for k, v in vars(self).items()})

    @classmethod
    def load(cls, path: Path = MODEL_FILE):
        if not path.exists():
            raise FileNotFoundError("No trained model. Run: python -m tactisim.train")
        with np.load(path) as f:
            values = {k: f[k] for k in f.files}
        return cls(**{**values, "rate": float(values["rate"]), "check": json.loads(str(values["check"]))})


def net_value(p, z, goal, against):
    """Chance we score minus chance they score on the counter, for a pass into zone z."""
    return p * (goal[..., z] - against[..., z]) - (1 - p) * goal[..., mirror(z)]


def offside_line(ball, opponents):
    """Judged from visible outfield defenders only."""
    return max([52.5, ball[0]] + [o[0] for o in opponents if not o[2]])


def evaluate(model, ball, mates, opponents, pressure):
    """Score a pass to every visible teammate."""
    spots, line, options = [o[:2] for o in opponents], offside_line(ball, opponents), []
    for i, m in enumerate(mates):
        x = features(ball, m[:2], spots, pressure)
        p, z = float(predict(model.w, x)), zone(m[0], m[1])
        options.append({
            "index": i, "arrives": p, "goal": float(model.goal[z]), "against": float(model.against[z]),
            "value": float(net_value(p, z, model.goal, model.against)), "offside": m[0] > line,
            "distance": float(x[0]), "defender": float(np.expm1(x[5])), "zone": z, "features": x,
        })
    return options


def suggest(options, exclude=None):
    """Best onside option with at least a 60% chance of arriving."""
    ok = [o for o in options if not o["offside"] and o["arrives"] >= 0.6 and o["index"] != exclude]
    return max(ok, key=lambda o: o["value"])["index"] if ok else None
