"""Start the API (port 8000) and the web app (port 3000) together. Ctrl+C stops both.

    python scripts/dev.py
"""

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND, FRONTEND = ROOT / "backend", ROOT / "frontend"
PYTHON = BACKEND / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def main():
    npm = shutil.which("npm")
    missing = [
        text for ok, text in [
            (PYTHON.exists(), "Backend packages: see step 1 in README.md"),
            (npm and (FRONTEND / "node_modules").exists(), "Frontend packages: see step 2 in README.md"),
            ((ROOT / "data/statsbomb/matches").exists(), "Match data: python scripts/download_data.py --all"),
            ((ROOT / "models/model.npz").exists(), "Trained model: see step 4 in README.md"),
        ] if not ok
    ]
    if missing:
        sys.exit("Setup is not finished:\n  " + "\n  ".join(missing))
    jobs = [
        subprocess.Popen([str(PYTHON), "-m", "uvicorn", "tactisim.api:app", "--port", "8000"], cwd=BACKEND),
        subprocess.Popen([npm, "run", "dev"], cwd=FRONTEND),
    ]
    print("\nOpen http://localhost:3000\n")
    try:
        while all(j.poll() is None for j in jobs):
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for j in jobs:
            if j.poll() is None:
                if os.name == "nt":  # npm starts child processes, so stop the whole tree
                    subprocess.run(["taskkill", "/T", "/F", "/PID", str(j.pid)], capture_output=True)
                else:
                    j.terminate()


if __name__ == "__main__":
    main()
