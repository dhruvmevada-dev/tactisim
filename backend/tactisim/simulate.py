"""Simulate what follows a pass, thousands of times."""

from math import exp

import numpy as np

from .model import MAX_ACTIONS, NZ, Model, evaluate, mirror, net_value


class Simulator:
    def __init__(self, model: Model):
        self.m = model
        # One row per zone: shot, lost in zone 0-95, moved to zone 0-95.
        table = np.cumsum(np.hstack([model.shot[:, None], model.lost, model.move]), axis=1)
        self.table = table / table[:, -1:]

    def possessions(self, zones, rng):
        """Play each possession out. Returns (scored, zone where lost or -1)."""
        z = np.array(zones)
        scored, lost = np.zeros(len(z), bool), np.full(len(z), -1)
        live = np.arange(len(z))
        for _ in range(MAX_ACTIONS):
            if not len(live):
                break
            pick = np.minimum((self.table[z[live]] <= rng.random(len(live))[:, None]).sum(1), 2 * NZ)
            shot, gone = pick == 0, (pick > 0) & (pick <= NZ)
            scored[live[shot]] = rng.random(shot.sum()) < self.m.xg[z[live[shot]]]
            lost[live[gone]] = pick[gone] - 1
            stay = pick > NZ
            z[live[stay]] = pick[stay] - 1 - NZ
            live = live[stay]
        return scored, lost

    def branch(self, p, zone, runs, seed):
        rng = np.random.default_rng(seed)
        arrived = rng.random(runs) < p
        scored, lost = np.zeros(runs, bool), np.full(runs, zone)
        scored[arrived], lost[arrived] = self.possessions(np.full(arrived.sum(), zone), rng)
        counter, _ = self.possessions(mirror(lost[lost >= 0]), rng)
        return {"arrives": p, "goal": float(scored.mean()), "against": float(counter.sum() / runs)}

    def one_run(self, p, zone, seed, goal_only=False):
        """One example run for the replay, or None if no run ends in a goal."""
        rng = np.random.default_rng(seed)
        for _ in range(20000 if goal_only else 1):
            trail, end = [], "pass lost"
            if rng.random() < p:
                z, end = zone, "time"
                for _ in range(MAX_ACTIONS):
                    trail.append(int(z))
                    pick = int(np.searchsorted(self.table[z], rng.random(), side="right"))
                    if pick == 0:
                        end = "goal" if rng.random() < self.m.xg[z] else "miss"
                        break
                    if pick <= NZ:
                        end = "lost"
                        break
                    z = min(pick, 2 * NZ) - 1 - NZ
            if end == "goal" or not goal_only:
                return {"trail": trail, "end": end}
        return None

    def gain_range(self, real, alt):
        """95% range of the gain, from models refitted on resampled matches."""
        def values(o):
            p = predict_many(self.m.boot_w, o["features"])
            return net_value(p, o["zone"], self.m.boot_goal, self.m.boot_against)
        low, high = np.percentile(values(alt) - values(real), [2.5, 97.5])
        return float(low), float(high)

    def compare(self, moment, setup, shots, runs=10000, seed=1):
        """The real pass in the real positions, against the user's pass in theirs."""
        real = evaluate(self.m, moment["ball"], moment["mates"], moment["opps"], moment["pressure"])[moment["target"]]
        options = evaluate(self.m, moment["ball"], setup["mates"], setup["opps"], moment["pressure"])
        alt = options[setup["pick"]]
        win = win_model(moment, shots, self.m.rate)
        sides = {}
        for side, o in (("real", real), ("alternative", alt)):
            b = self.branch(o["arrives"], o["zone"], runs, seed)
            b["win"] = b["goal"] * win(1) + b["against"] * win(-1) + (1 - b["goal"] - b["against"]) * win(0)
            sides[side] = {**b, "danger": o["goal"]}
        low, high = self.gain_range(real, alt)
        same = setup["pick"] == moment["target"] and setup["mates"] == moment["mates"] and setup["opps"] == moment["opps"]
        gain = alt["value"] - real["value"]
        return {**sides, "gain": gain, "low": low, "high": high, "runs": runs, "explanation": explain(real, alt, low, high, same)}


def predict_many(weights, x):
    return 1 / (1 + np.exp(-(weights[:, 0] + weights[:, 1:] @ np.asarray(x))))


def win_model(moment, shots, rate):
    """Chance of leading at the final whistle, given a change to the score now."""
    now = moment["minute"] + moment["second"] / 60
    lead = sum(
        1 if s["team"] == moment["team"] else -1
        for s in shots if s["goal"] and (s["period"], s["m"]) < (moment["period"], now)
    )
    period = moment["period"]
    end, cap = (95, 45 if period == 1 else 94) if period <= 2 else (121, 105 if period == 3 else 120)
    lam = rate * max(end - min(now, cap), 1) / 90
    goals = [exp(-lam)]
    for k in range(1, 9):
        goals.append(goals[-1] * lam / k)
    return lambda change: sum(a * b for i, a in enumerate(goals) for j, b in enumerate(goals) if lead + change + i - j > 0)


def explain(real, alt, low, high, same):
    """Plain words, built only from computed numbers."""
    if same:
        return "You picked the same pass with nobody moved, so both sides are identical."
    if low > 0:
        verdict = "The model prefers your alternative, even after allowing for its uncertainty."
    elif high < 0:
        verdict = "The model prefers the original decision, even after allowing for its uncertainty."
    else:
        verdict = "The difference is within the model's uncertainty, so treat the two as about equal."
    parts = []
    if abs(alt["arrives"] - real["arrives"]) > 0.03:
        word = "more" if alt["arrives"] > real["arrives"] else "less"
        parts.append(f"it is {word} likely to arrive ({alt['arrives']:.0%} against {real['arrives']:.0%})")
    if abs(alt["goal"] - real["goal"]) > 0.002:
        word = "more" if alt["goal"] > real["goal"] else "less"
        parts.append(f"it reaches a {word} dangerous area (a goal {alt['goal']:.1%} of the time against {real['goal']:.1%})")
    detail = f"Compared with the real pass, {' and '.join(parts)}." if parts else "Both passes have similar risk and reward."
    return f"{verdict} {detail}"
