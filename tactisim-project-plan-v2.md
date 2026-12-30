# TactiSim: Project Plan v2

TactiSim takes a finished football match, finds the decisions that mattered most, and lets a user change one and see how the likely outcome shifts.

It is a non-commercial hackathon and portfolio project.

This version narrows the [original plan](tactisim-project-plan.md) to something that can be built with data that is available today. The original remains the long-term vision.

## 1. What changed from v1

| v1 | v2 | Reason |
|---|---|---|
| Users upload any CSV or JSON | Load one known format (StatsBomb), convert it to an internal format | No standard CSV exists, so a generic uploader is a lot of work before any analysis |
| Ten kinds of critical moment | Two: risky or missed passes, and dangerous turnovers | Both can be measured with free data |
| Recommend passes, positions, formations and substitutions | Passes first, then moving one player | Formation and substitution effects cannot be validated on the free data |
| One change moves win probability from 18% to 43% | Lead with the change in goal probability for that possession | One decision rarely moves win probability by more than a few points; large claims would cost credibility |
| Postgres, Redis, Celery, S3 | FastAPI with files on disk | One match at a time does not need them |
| Video as an input to analysis | Separate, optional demo | No open source found that pairs full match video with free event data for the same match |

## 2. Input data

### 2.1 Main input: StatsBomb Open Data

<https://github.com/statsbomb/open-data> (free JSON, no login)

| File | Contents | Used for |
|---|---|---|
| `data/matches/{competition}/{season}.json` | Teams, score, date | Match picker |
| `data/events/{match_id}.json` | Every pass, shot, carry and pressure, with location, outcome and shot xG | Timeline, statistics, models |
| `data/lineups/{match_id}.json` | Players and positions | Names |
| `data/three-sixty/{match_id}.json` | Positions of visible players at the moment of an event | Pitch view, passing options |

Competitions with position data include the World Cup 2022 (`43/106`), Euro 2020 (`55/43`), Euro 2024 (`55/282`) and the Women's World Cup 2023 (`72/107`).

**Limits that shape the product**

- Positions are snapshots, not continuous movement. Movement between events must be interpolated and labelled as such.
- Only players in camera view are included.
- Players in a snapshot are marked teammate or opponent, **not named**. Only the player on the ball is known, from the event.
- The licence forbids commercial use and redistributing the data, and requires the StatsBomb logo on published analysis. Do not commit the data. A commercial product needs a paid licence or another source.

### 2.2 Demo match: Germany 1–2 Japan, World Cup 2022

Match ID `3857284`. Checked directly in the files:

| Item | Value |
|---|---|
| Events | 3,717 |
| Events with a position snapshot | 3,288, averaging 14 visible players |
| Passes with a snapshot | 957 of 1,120 |
| Goals | Gündoğan 33' (penalty), Doan 75', Asano 83' |
| Expected goals | Germany 2.77, Japan 1.25 |

It suits the "what if?" story: Germany led, created more, and still lost. Germany made two substitutions and changed shape at 67', before both Japan goals. All three goals have snapshots.

- Events: <https://raw.githubusercontent.com/statsbomb/open-data/master/data/events/3857284.json>
- Positions: <https://raw.githubusercontent.com/statsbomb/open-data/master/data/three-sixty/3857284.json>

### 2.3 Other match data

| Source | What it offers | Terms | Use it for |
|---|---|---|---|
| [PFF FC World Cup 2022](https://www.blog.fc.pff.com/blog/enhanced-2022-world-cup-dataset) | Tracking and events for all 64 matches, so it should include the demo match | Free through a form; read terms on access | Continuous movement for the demo match. **Request this first** |
| [DFL / IDSSE](https://doi.org/10.6084/m9.figshare.28196177) ([code](https://github.com/spoho-datascience/idsse-data)) | 7 German league matches: events plus full tracking, about 350–420 MB each | CC BY 4.0, credit the DFL and the paper | Best option if the product may become commercial |
| [SkillCorner](https://github.com/SkillCorner/opendata) | 10 A-League matches: tracking and derived events | MIT repository, credit requested | Smaller tracking dataset |
| [Metrica Sports](https://github.com/metrica-sports/sample-data) | 3 anonymised matches: synchronised tracking and events | Credit requested, no formal licence found | Learning and testing animation |
| [Wyscout](https://figshare.com/collections/Soccer_match_event_dataset/4415000) | A full season of events from seven competitions, no positions | Check each file's page | Extra training data |

### 2.4 Sample video

Five short match clips, used by the [Roboflow soccer example](https://github.com/roboflow/sports/tree/main/examples/soccer), which also provides player, ball and pitch detection models:

- [Clip 1](https://drive.google.com/file/d/12TqauVZ9tLAv8kWxTTBFWtgt2hNQ4_ZF/view)
- [Clip 2](https://drive.google.com/file/d/19PGw55V8aA6GZu5-Aac5_9mCy3fNxmEf/view)
- [Clip 3](https://drive.google.com/file/d/1OG8K6wqUw9t7lp9ms1M48DxRhwTYciK-/view)
- [Clip 4](https://drive.google.com/file/d/1yYPKuXbHsCxqjA9G-S6aeR2Kcnos8RPU/view)
- [Clip 5](https://drive.google.com/file/d/1vVwjW1dE1drIdd4ZSILfbCGPD4weoNiu/view)

More video:

- [DFL Bundesliga Data Shootout](https://www.kaggle.com/competitions/dfl-bundesliga-data-shootout): the original source of those clips. Needs a Kaggle account and acceptance of the competition rules.
- [SoccerNet](https://www.soccer-net.org/data): large research collection. Protected videos need a Hugging Face account and a signed NDA.
- [SoccerNet Game State](https://github.com/SoccerNet/sn-gamestate): 200 annotated clips for turning video into a 2D map of players.
- Your own recording of a local match, from a high position near halfway with the players' consent. This is the cleanest option for rights.

Do not use broadcast footage or YouTube highlights: they are copyrighted.

### 2.5 Internal format

Every source is converted to this, so the rest of the system does not depend on StatsBomb. [kloppy](https://github.com/PySport/kloppy) already reads most of these formats.

```json
{
  "event_id": "string",
  "period": 2,
  "seconds": 4482,
  "possession_id": 151,
  "team": "Germany",
  "player": "string",
  "type": "pass",
  "start": [61.0, 34.5],
  "end": [78.2, 20.1],
  "outcome": "incomplete",
  "under_pressure": true,
  "snapshot": [
    {"x": 70.1, "y": 30.4, "teammate": true, "keeper": false, "player": null}
  ]
}
```

Coordinates are metres on a 105 × 68 pitch, with the acting team attacking left to right. StatsBomb uses 120 × 80, so convert on load. `player` is null in StatsBomb snapshots and filled when tracking data is used.

## 3. MVP

The user can:

1. Open the demo match and see its timeline, score and expected goals.
2. See the three highest-impact moments, ranked automatically.
3. Open one and see the players on a 2D pitch.
4. See the available passes, each with completion chance, value and risk.
5. Choose another pass or drag a player, then rerun.
6. Compare actual and alternative side by side, with uncertainty and a plain-language explanation.

**Not in the MVP:** formation or substitution simulation, full-match simulation, video analysis, accounts, generic upload, other sports.

## 4. How the analysis works

### 4.1 Models

| Model | Question | Start with |
|---|---|---|
| Pass completion | Will this pass arrive? | Logistic regression, then LightGBM: distance, angle, pressure, nearest defender to target and passing lane |
| Position value | How likely is a goal from here? | Expected threat grid from [socceraction](https://github.com/ML-KULeuven/socceraction) |
| Shot quality | How good is this chance? | The xG supplied by StatsBomb |
| Win probability | What does it mean for the result? | Poisson model of remaining goals from score and minute |

Train on Euro 2020 and Euro 2024. Test on World Cup 2022, so the demo match is never in the training data.

### 4.2 Value of an option

```text
value = P(complete) × threat for us at the target
      − P(lost)     × threat for the opponent where the ball is lost
```

A moment's importance is the value of the best realistic option minus the value of the one chosen. Turnovers are also scored by the threat the opponent gained in the next 10 seconds.

### 4.3 Simulation

1. Start from the changed action.
2. Draw success or failure from the pass model.
3. Continue the possession as a chain of pass, carry, shot or loss, using rates learned for each pitch zone.
4. Stop at a goal, a loss or a time limit, allowing for one opponent counterattack.
5. Repeat 10,000 times for both the actual and the alternative action.
6. Report the difference in goal probability, then the resulting win probability.

More runs reduce random noise but do not fix a wrong model. Get the uncertainty range by retraining on resampled matches, not from the simulation count alone.

### 4.4 Known weaknesses to state in the product

- Models learn from passes players chose to attempt, so they are likely to be optimistic about passes nobody tried.
- Moving a player does not make the others react in the MVP.
- Players outside the camera view are unknown. Flag options near the edge of the visible area.

### 4.5 Explanations

A language model turns computed numbers into text. It receives only the calculated facts and must not add numbers of its own. Keep a template version as a fallback so the demo works offline.

## 5. Technology

| Part | Choice |
|---|---|
| Data and models | Python, pandas, kloppy, socceraction, scikit-learn, LightGBM |
| API | FastAPI |
| Storage | JSON and Parquet files; add Postgres when there are user accounts |
| Frontend | Next.js, TypeScript, Tailwind, SVG pitch |
| Video, optional | Roboflow `sports` example |

```text
tactisim/
  backend/      API, data loading, models, simulation, tests
  frontend/     pitch, timeline, comparison view
  scripts/      download_data.py, train.py
  data/         downloaded locally, never committed
  models/       trained locally, never committed
```

```http
GET  /api/matches
GET  /api/matches/{match_id}
GET  /api/matches/{match_id}/moments
GET  /api/moments/{moment_id}/options
POST /api/moments/{moment_id}/simulate
```

## 6. Build order

Each step ends with something that can be shown.

| Step | Build | Done when |
|---|---|---|
| 1. Data | Download script, converter, tests | Score, goals and xG match section 2.2 |
| 2. Pitch | Timeline and player snapshots | Any event with a snapshot can be opened |
| 3. Models | Pass completion and position value | Pass model beats the average completion rate on World Cup 2022 |
| 4. Moments | Ranking and pass options | The top three make sense to someone who knows football |
| 5. Simulation | Change a pass, compare results | Same seed gives the same result; both branches use the same model |
| 6. Editing | Drag a player and rerun | Moving a defender into a lane lowers that pass's completion chance |
| 7. Finish | Explanations, report, rehearsed demo | Full demo runs without internet |
| 8. Optional | Player detection on one sample clip | Players appear on a 2D pitch |

If time is short, steps 1 to 5 are a complete demo. Cut 8 first, then 6.

## 7. How to know it works

- **Pass model:** log loss and Brier score against a baseline that always predicts the average.
- **Calibration:** passes rated about 70% should arrive about 70% of the time.
- **Moments:** ask two or three coaches or experienced players to rate 20 moments and suggestions, without seeing the model's scores.
- **Sanity checks:** more pressure lowers completion; positions nearer goal are worth more.

## 8. Main risks

| Risk | Response |
|---|---|
| Breaking the data licence on a public GitHub repo | Commit the download script, never the data; show the StatsBomb logo in the app and README |
| Win probability changes look small | Lead with goal probability for the possession, and explain why small is honest |
| Access to PFF data is slow or refused | The MVP works on StatsBomb snapshots alone |
| Video work consumes the project | Keep it last and separate |

## 9. Demo script

1. Germany led Japan 1–0 and lost 2–1, despite better chances. Why?
2. TactiSim shows three moments that mattered.
3. Open the top one and show the options on the pitch.
4. Choose the suggested pass and run the simulation.
5. Compare both versions, including the uncertainty.
6. Drag a defender and show the answer change.
7. Export the report.

## 10. First actions

1. Run `python scripts/download_data.py --all` (see [data/README.md](data/README.md)).
2. Optional: submit the PFF FC form for named player tracking.
3. Build the converter and check it against section 2.2.
4. Draw the first snapshot on a pitch.
