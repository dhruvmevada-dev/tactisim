# TactiSim data

Everything here except this file is ignored by git. Recreate it with:

```bash
python scripts/download_data.py          # demo match only
python scripts/download_data.py --all    # training, test and sample video too
```

## Contents

| Use | Data | Location |
|---|---|---|
| Demo | Germany 1–2 Japan, World Cup 2022, match `3857284` | `statsbomb/*/3857284.json` |
| Training | Euro 2020 and Euro 2024 | match lists in `statsbomb/matches/55/` |
| Testing | World Cup 2022 | match list in `statsbomb/matches/43/106.json` |
| Video experiments | Five short clips, unrelated to the demo match | `video/` |

Do not train on World Cup 2022: it is the test set and contains the demo match.

## StatsBomb files

| Folder | One file per match, containing |
|---|---|
| `events/` | Every pass, shot, carry and pressure, in order |
| `lineups/` | Players and positions |
| `three-sixty/` | Visible player positions; `event_uuid` matches an event's `id` |

Coordinates are on a 120 × 80 pitch. Open files with `encoding="utf-8"`, because player names contain accents.

## Terms

- **StatsBomb:** free for research and non-commercial use. Do not redistribute the files, and show the StatsBomb logo on published analysis. [Full agreement](https://github.com/statsbomb/open-data/blob/master/LICENSE.pdf), [logo](https://statsbomb.com/media-pack/).
- **Video clips:** from the [DFL Bundesliga Data Shootout](https://www.kaggle.com/competitions/dfl-bundesliga-data-shootout), through the [Roboflow soccer example](https://github.com/roboflow/sports/tree/main/examples/soccer). Do not re-upload them; check the competition rules before showing them publicly.
