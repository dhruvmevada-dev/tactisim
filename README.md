# TactiSim

Replay the passes that mattered most in a football match, choose a different one, and simulate what might have followed.

TactiSim covers all 64 matches of the 2022 World Cup. It finds each team's missed passes and dangerous turnovers, shows them on a 3D pitch, and compares the real decision with yours over 10,000 simulations.

## Features

- Key moments found and ranked automatically, for either team
- 3D stadium with four cameras, replay slider and slow motion, plus a 2D view
- Tap a player to pass to them, or drag players to change the situation
- Chance of arriving, value and risk for every passing option
- Simulated goal and counterattack chances, with an uncertainty range
- Expected goals chart, match events, model checks and a downloadable report

## Set up

You need Git, Python 3.11+, Node.js 20.9+ and about 3 GB of disk space.

Get the code first, then run the steps below from the `tactisim` folder:

```bash
git clone -b v1code https://github.com/dhruvmevada-dev/tactisim.git
cd tactisim
```

**1. Backend packages**

Windows:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
```

macOS or Linux:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

**2. Frontend packages**

```bash
cd frontend
npm install
cd ..
```

**3. Match data** (1.8 GB)

```bash
python scripts/download_data.py --all
```

**4. Train the models** (from `backend/`, with the virtual environment's Python)

```bash
cd backend
.venv/Scripts/python -m tactisim.train    # macOS or Linux: .venv/bin/python
cd ..
```

## Run

```bash
python scripts/dev.py
```

Open <http://localhost:3000>. The API documentation is at <http://localhost:8000/docs>.

## Test

```bash
cd backend
.venv/Scripts/python -m pytest

cd ../frontend
npm run typecheck
```

## How it works

1. **Snapshot.** StatsBomb records where visible players stood at each pass.
2. **Pass model.** A logistic regression estimates whether a pass arrives, from distance, direction, pressure, the gap in the passing lane and nearby defenders.
3. **Zone model.** The pitch is split into 96 zones. Real possessions give the chance of a shot, a loss or a move to another zone.
4. **Value.** The chance of scoring, minus the chance the opponent scores on the next counterattack.
5. **Simulation.** Both the real pass and the alternative are played out 10,000 times. The range comes from refitting the models on 40 resampled sets of matches.
6. **Match odds.** A Poisson model of the remaining goals turns this into a win probability.

The models learn from Euro 2020 and Euro 2024 and are tested on World Cup 2022, which they never see in training:

| Test on 36,366 World Cup passes | Pass model | Always guessing the average |
|---|---|---|
| Log loss (lower is better) | 0.289 | 0.467 |
| Brier score (lower is better) | 0.090 | 0.146 |

## Limits

- Results are estimates, not what would have happened.
- Players' running in the 3D replay is illustrative. The data only has positions at the moment of each event.
- Moving a player does not make the others react.
- Only players in camera view are known, and the data does not name them.
- Only passes are compared, not shots or dribbles.

## Structure

```text
backend/tactisim/   data loading, models, moments, simulation, API
backend/tests/      tests
frontend/           Next.js app; the 3D scene is in lib/stage.js
scripts/            data download, start script, standalone demo builder
demo/               source of the standalone demo page
data/, models/      created locally, not in git
```

## Data and credit

<img src="https://raw.githubusercontent.com/statsbomb/open-data/master/img/SB%20-%20Icon%20Lockup%20-%20Colour%20positive.png" alt="StatsBomb" width="220">

Match data comes from [StatsBomb Open Data](https://github.com/statsbomb/open-data) under its [user agreement](https://github.com/statsbomb/open-data/blob/master/LICENSE.pdf), which does not allow commercial use or redistribution. This repository contains no match data. It is a non-commercial portfolio project.
