"""Run from backend/ with: python -m pytest

Needs the downloaded data and a trained model.
"""

import copy

import pytest
from fastapi.testclient import TestClient

from tactisim import api
from tactisim.data import intended_target, metres
from tactisim.model import MODEL_FILE, features, mirror, predict, zone

DEMO = 3857284
needs_model = pytest.mark.skipif(not MODEL_FILE.exists(), reason="train the model first")
client = TestClient(api.app)


def test_pitch_geometry():
    assert metres([120, 80]) == (105, 68)
    assert zone(0, 0) == 0 and zone(105, 68) == 95
    assert zone(-12, -5) == 0 and zone(115, 80) == 95
    assert mirror(zone(10, 10)) == zone(95, 58)


def test_failed_pass_target_uses_direction():
    ball, cut_out = (50, 34), (60, 34)
    assert intended_target(ball, cut_out, [(60, 50), (75, 34)], complete=False) == 1


@pytest.fixture(scope="module")
def moments():
    return client.get(f"/api/matches/{DEMO}/moments", params={"team": "Germany"}).json()["moments"]


def setup_of(m, pick):
    return {"mates": m["mates"], "opps": m["opps"], "pick": pick}


@needs_model
def test_demo_match_matches_the_plan():
    d = client.get(f"/api/matches/{DEMO}").json()
    xg = lambda team: round(sum(s["xg"] for s in d["shots"] if s["team"] == team), 2)
    assert (d["home_score"], d["away_score"]) == (1, 2)
    assert [s["player"].split()[-1] for s in d["shots"] if s["goal"]] == ["Gündoğan", "Doan", "Asano"]
    assert xg("Germany") == pytest.approx(2.77, abs=0.02) and xg("Japan") == pytest.approx(1.25, abs=0.02)


@needs_model
def test_final_leaves_out_the_shootout():
    d = client.get("/api/matches/3869685").json()
    goals = [s["team"] for s in d["shots"] if s["goal"]]
    assert (goals.count("Argentina"), goals.count("France")) == (d["home_score"], d["away_score"]) == (3, 3)


@needs_model
def test_model_beats_the_average_guess():
    c = client.get("/api/model").json()
    assert c["logloss"] < c["logloss_base"] and c["brier"] < c["brier_base"]


@needs_model
def test_defender_in_the_lane_and_pressure_lower_completion():
    w = api.simulator().m.w
    p = lambda opps, pressure=False: predict(w, features((50, 34), (70, 34), opps, pressure))
    assert p([(60, 34)]) < p([(60, 50)])
    assert p([(60, 50)], True) < p([(60, 50)])


@needs_model
def test_closer_to_goal_is_worth_more():
    goal = api.simulator().m.goal
    assert goal[zone(100, 33)] > goal[zone(80, 33)] > goal[zone(50, 33)]


@needs_model
def test_top_moments(moments):
    assert len(moments) == 6
    assert (moments[0]["minute"], moments[0]["player"]) == (25, "Joshua Kimmich")
    assert moments[0]["gap"] > moments[1]["gap"] > moments[2]["gap"]


@needs_model
def test_simulation_repeats_and_agrees_with_the_exact_value(moments):
    m = moments[0]
    body = {**setup_of(m, m["best"]), "runs": 50000, "seed": 3}
    a, b = (client.post(f"/api/moments/{m['id']}/simulate", json=body).json() for _ in range(2))
    assert a == b
    r, best = a["result"], a["options"][m["best"]]
    assert r["alternative"]["goal"] - r["alternative"]["against"] == pytest.approx(best["value"], abs=0.006)
    assert r["low"] < r["gain"] < r["high"] and a["suggested"] == m["best"]


@needs_model
def test_same_pass_gives_no_gain(moments):
    m = moments[0]
    r = client.post(f"/api/moments/{m['id']}/simulate", json=setup_of(m, m["target"])).json()["result"]
    assert r["gain"] == 0 and r["real"] == r["alternative"] and "same pass" in r["explanation"]


@needs_model
def test_moving_a_defender_into_the_lane(moments):
    m = moments[0]
    moved = copy.deepcopy(setup_of(m, m["best"]))
    t = m["mates"][m["best"]]
    moved["opps"][0] = [(m["ball"][0] + t[0]) / 2, (m["ball"][1] + t[1]) / 2, 0]
    url = f"/api/moments/{m['id']}/options"
    before, after = (client.post(url, json={k: s[k] for k in ("mates", "opps")}).json()["options"][m["best"]] for s in (m, moved))
    assert after["arrives"] < before["arrives"] - 0.1


@needs_model
def test_goal_run_ends_in_a_goal(moments):
    m = moments[0]
    run = client.post(f"/api/moments/{m['id']}/run", json={**setup_of(m, m["best"]), "goal_only": True}).json()
    assert run["end"] == "goal" and run["trail"]


@needs_model
def test_bad_requests(moments):
    m = moments[0]
    url, good = f"/api/moments/{m['id']}/simulate", setup_of(m, 0)
    assert client.get("/api/matches/1").status_code == 404
    assert client.get(f"/api/matches/{DEMO}/moments", params={"team": "Brazil"}).status_code == 404
    assert client.post("/api/moments/nope/simulate", json=good).status_code == 404
    assert client.post(url, json={**good, "pick": 10}).status_code == 422
    assert client.post(url, json={**good, "mates": good["mates"][1:]}).status_code == 422
    assert client.post(url, json={**good, "runs": 10**9}).status_code == 422
    assert client.post(url, json={**good, "opps": [[500, 0, 0]] * len(good["opps"])}).status_code == 422
