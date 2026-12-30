"""Train on Euro 2020 and Euro 2024, test on World Cup 2022.

    python -m tactisim.train
"""

from concurrent.futures import ProcessPoolExecutor

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .data import LOST, TEST_SEASON, TRAIN_SEASONS, load_events, load_frames, metres, read_pass, season_matches
from .model import MODEL_FILE, NZ, Model, chain, features, predict, zone

BOOTSTRAPS = 40


def read_match(match_id):
    """Counts and training rows from one match."""
    events = load_events(match_id)
    frames = load_frames(match_id)
    zones = np.zeros((NZ, 2))  # shots, summed xG
    losses = np.zeros((NZ, NZ))  # from where the action started to where the ball was lost
    moves = np.zeros((NZ, NZ))
    X, y, goals = [], [], 0
    for e in events:
        kind = e["type"]["name"]
        if e["period"] > 4 or "location" not in e:
            continue
        z = zone(*metres(e["location"]))
        if kind == "Shot":
            goals += e["shot"]["outcome"]["name"] == "Goal"
            if e["shot"]["type"]["name"] != "Penalty":
                zones[z] += 1, e["shot"]["statsbomb_xg"]
        elif kind == "Carry":
            moves[z, zone(*metres(e["carry"]["end_location"]))] += 1
        elif kind == "Pass":
            outcome = e["pass"].get("outcome", {}).get("name")
            if outcome is None:
                moves[z, zone(*metres(e["pass"]["end_location"]))] += 1
            elif outcome in LOST:
                losses[z, zone(*metres(e["pass"]["end_location"]))] += 1
            r = read_pass(e, frames.get(e["id"]))
            if r:
                ball, _, mates, opps, t, complete = r
                X.append(features(ball, mates[t][:2], [o[:2] for o in opps], e.get("under_pressure", False)))
                y.append(complete)
        elif kind in ("Dispossessed", "Miscontrol") or (
            kind == "Dribble" and e["dribble"]["outcome"]["name"] == "Incomplete"
        ):
            losses[z, z] += 1
    return zones, moves, np.array(X), np.array(y), goals, losses

def fit(X, y):
    model = make_pipeline(StandardScaler(), LogisticRegression(C=1.0, max_iter=500)).fit(X, y)
    scale, lr = model[0], model[1]
    w = lr.coef_[0] / scale.scale_
    return np.r_[lr.intercept_[0] - w @ scale.mean_, w]

def fit_all(rows):
    w = fit(np.vstack([r[2] for r in rows]), np.concatenate([r[3] for r in rows]))
    return w, chain(*(sum(r[i] for r in rows) for i in (0, 1, 5)))


def train():
    train_ids = [m["match_id"] for s in TRAIN_SEASONS for m in season_matches(s)]
    test_ids = [m["match_id"] for m in season_matches(TEST_SEASON)]
    if len(train_ids) < 20 or len(test_ids) < 10:
        raise SystemExit("Not enough matches. Run: python scripts/download_data.py --all")
    with ProcessPoolExecutor(4) as pool:
        rows = list(pool.map(read_match, train_ids + test_ids, chunksize=4))
    train, test = rows[: len(train_ids)], rows[len(train_ids) :]
    w, (shot, xg, lost, move, goal, against) = fit_all(train)

    y = np.concatenate([r[3] for r in train])
    Xt, yt = np.vstack([r[2] for r in test]), np.concatenate([r[3] for r in test])
    p, base = predict(w, Xt), np.full(len(yt), y.mean())
    bins = np.clip((p * 10).astype(int), 0, 9)
    check = {
        "train": len(y), "test": len(yt), "base_rate": float(y.mean()),
        "logloss": float(log_loss(yt, p)), "logloss_base": float(log_loss(yt, base)),
        "brier": float(brier_score_loss(yt, p)), "brier_base": float(brier_score_loss(yt, base)), "auc": float(roc_auc_score(yt, p)),
        "calibration": [[float(p[bins == b].mean()), float(yt[bins == b].mean()), int((bins == b).sum())]
                        for b in range(10) if (bins == b).sum() >= 100],
    }

    # Uncertainty: refit everything on resampled training matches.
    rng = np.random.default_rng(7)
    boots = [fit_all([train[i] for i in rng.integers(0, len(train), len(train))]) for _ in range(BOOTSTRAPS)]
    return Model(
        w, shot, xg, lost, move, goal, against,
        boot_w=np.array([b[0] for b in boots]), boot_goal=np.array([b[1][4] for b in boots]),
        boot_against=np.array([b[1][5] for b in boots]),
        rate=float(sum(r[4] for r in train) / len(train) / 2), check=check,
    )


if __name__ == "__main__":
    model = train()
    model.save()
    c = model.check
    print(f"Trained on {c['train']:,} passes, tested on {c['test']:,}")
    print(f"Log loss {c['logloss']:.3f} (always guessing the average: {c['logloss_base']:.3f})")
    print(f"Saved {MODEL_FILE}")
