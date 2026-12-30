"""HTTP API.

    uvicorn tactisim.api:app --reload --port 8000
"""

from functools import lru_cache
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .data import STATSBOMB, TEST_SEASON, load_events, load_frames, season_matches, short_names
from .model import Model, evaluate, suggest
from .moments import choose, find_moments, summary
from .simulate import Simulator

app = FastAPI(title="TactiSim API")
# Metres. Players, often goalkeepers, can stand a little outside the lines.
X, Y = Annotated[float, Field(ge=-15, le=120)], Annotated[float, Field(ge=-15, le=83)]
Player = tuple[X, Y, Annotated[int, Field(ge=0, le=1)]]  # x, y, is goalkeeper


class Positions(BaseModel):
    mates: list[Player] = Field(max_length=11)
    opps: list[Player] = Field(max_length=11)


class Setup(Positions):
    pick: int = Field(ge=0)
    seed: int = Field(1, ge=0, lt=2**32)


class SimulateRequest(Setup):
    runs: int = Field(10000, ge=100, le=50000)


class RunRequest(Setup):
    goal_only: bool = False


@lru_cache(1)
def simulator():
    try:
        return Simulator(Model.load())
    except FileNotFoundError as error:
        raise HTTPException(503, str(error)) from error


@lru_cache(1)
def matches():
    try:
        return {m["match_id"]: m for m in season_matches(TEST_SEASON)}
    except FileNotFoundError as error:
        raise HTTPException(503, "No match data. Run: python scripts/download_data.py --all") from error


@lru_cache(16)
def analysis(match_id: int):
    """Shots, notes and every candidate moment of one match."""
    if match_id not in matches():
        raise HTTPException(404, "Match not found")
    events, names = load_events(match_id), short_names(match_id)
    shots, notes = summary(events, names)
    return shots, notes, find_moments(events, load_frames(match_id), simulator().m, names)


def match_info(m):
    return {
        "id": m["match_id"], "date": m["match_date"], "stage": m["competition_stage"]["name"],
        "home": m["home_team"]["home_team_name"], "away": m["away_team"]["away_team_name"],
        "home_score": m["home_score"], "away_score": m["away_score"],
    }


def find(moment_id: str):
    """Moment ids are "<match id>-<event index>"."""
    match_id, _, event = moment_id.partition("-")
    if not (match_id.isdecimal() and event.isdecimal()):
        raise HTTPException(404, "Moment not found")
    shots, _, found = analysis(int(match_id))
    for m in found:
        if m["event"] == int(event):
            return m, shots
    raise HTTPException(404, "Moment not found")


def checked(moment, positions):
    if len(positions.mates) != len(moment["mates"]) or len(positions.opps) != len(moment["opps"]):
        raise HTTPException(422, "Send every player in the snapshot")
    if getattr(positions, "pick", 0) >= len(positions.mates):
        raise HTTPException(422, "No such player")
    return {**positions.model_dump(), "mates": [list(p) for p in positions.mates], "opps": [list(p) for p in positions.opps]}


def score_options(moment, setup):
    options = evaluate(simulator().m, moment["ball"], setup["mates"], setup["opps"], moment["pressure"])
    shown = [{k: v for k, v in o.items() if k not in ("features", "zone")} for o in options]
    return {"options": shown, "suggested": suggest(options, exclude=moment["target"])}


@app.get("/api/matches")
def list_matches():
    return sorted(map(match_info, matches().values()), key=lambda m: (m["date"], m["id"]))


@app.get("/api/matches/{match_id}")
def get_match(match_id: int):
    shots, notes, _ = analysis(match_id)
    return {**match_info(matches()[match_id]), "shots": shots, "notes": notes}


@app.get("/api/matches/{match_id}/moments")
def get_moments(match_id: int, team: str, per_kind: int = Query(3, ge=1, le=10)):
    _, _, found = analysis(match_id)
    info = match_info(matches()[match_id])
    if team not in (info["home"], info["away"]):
        raise HTTPException(404, "Team did not play in this match")
    return {
        "scanned": len(found),
        "moments": [{**m, "id": f"{match_id}-{m['event']}"} for m in choose(found, team, per_kind)],
    }


@app.post("/api/moments/{moment_id}/options")
def post_options(moment_id: str, body: Positions):
    moment, _ = find(moment_id)
    return score_options(moment, checked(moment, body))


@app.post("/api/moments/{moment_id}/simulate")
def post_simulate(moment_id: str, body: SimulateRequest):
    moment, shots = find(moment_id)
    setup = checked(moment, body)
    return {**score_options(moment, setup), "result": simulator().compare(moment, setup, shots, body.runs, body.seed)}


@app.post("/api/moments/{moment_id}/run")
def post_run(moment_id: str, body: RunRequest):
    """One example run, for the replay."""
    moment, _ = find(moment_id)
    setup = checked(moment, body)
    o = evaluate(simulator().m, moment["ball"], setup["mates"], setup["opps"], moment["pressure"])[body.pick]
    run = simulator().one_run(o["arrives"], o["zone"], body.seed, body.goal_only)
    if run is None:
        raise HTTPException(404, "No goal in 20,000 tries for this pass")
    return run


@app.get("/api/model")
def get_model():
    return simulator().m.check


@app.get("/api/logo")
def get_logo():
    if not (STATSBOMB / "logo.png").exists():
        raise HTTPException(404, "Logo not downloaded")
    return FileResponse(STATSBOMB / "logo.png")
