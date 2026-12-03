"""Exercise the shipped installer's run selector without installing an app."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

INSTALLER = Path(__file__).resolve().parents[1] / "install-preview.sh"
HEAD = "a" * 40
NAME = "TIHULU Trackpad Instrument CI"


class PreviewRunSelection(unittest.TestCase):
    def select(self, runs):
        source = INSTALLER.read_text()
        self.assertIn('actions/runs?head_sha=$commit&event=pull_request&per_page=100', source)
        script = source.split("<<'PY'\n", 1)[1].split("\nPY\n", 1)[0]
        names = ["Shared core tests", "macOS build", "Local RAG portable tests and corpus coverage", "Required CI gate"]
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)
            (path / "checks.json").write_text(json.dumps({"check_runs": [
                {"id": i, "name": name, "conclusion": "success"} for i, name in enumerate(names)
            ]}))
            (path / "commit").write_text(HEAD + "\n")
            (path / "runs.json").write_text(json.dumps({"workflow_runs": runs}))
            result = subprocess.run([sys.executable, "-", temp], input=script, text=True, capture_output=True)
            selected = path / "run"
            return result.returncode, selected.read_text() if selected.exists() else None

    def test_select_latest_matching_completed_success(self):
        good = dict(id=30, name=NAME, head_sha=HEAD, event="pull_request", status="completed", conclusion="success")
        rejects = [dict(good, id=100+i, **change) for i, change in enumerate([
            {"head_sha": "b"*40}, {"event": "push"}, {"status": "in_progress"},
            {"conclusion": "failure"}, {"name": "Tihulu local RAG checks"}
        ])]
        self.assertEqual(self.select([good, *rejects, dict(good, id=12)]), (0, "30"))
        status, selected = self.select(rejects)
        self.assertNotEqual(status, 0)
        self.assertIsNone(selected)


if __name__ == "__main__":
    unittest.main()
