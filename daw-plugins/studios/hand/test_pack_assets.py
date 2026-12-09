"""Exercise editor dependency resolution without downloading the camera model."""
import json
from pathlib import Path
import tempfile
import unittest

from pack_assets import verify_tree


class TestEditorAssets(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.camera = self.root / "camera"
        self.camera.mkdir()
        self.write("camera/source.json", json.dumps({
            "sourceRevision": "test",
            "versionedAssets": {"standalone-tracker.mjs": "standalone-tracker.test.mjs"},
        }))
        self.write("camera/standalone-tracker.test.mjs", "export {}")
        self.write("gamepad-studio/index.html", '<script src="./app.js?revision=1"></script>')
        self.write("gamepad-studio/app.js", """import '../shared/scales.js';
            new Worker(new URL('./poll.js', import.meta.url));""")
        self.write("shared/scales.js", "export {}")
        self.write("gamepad-studio/poll.js", "export {}")

    def write(self, name, body):
        path = self.root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(body)

    def test_shared_dependency_and_versioned_urls(self):
        verify_tree(self.root)

    def test_missing_worker(self):
        (self.root / "gamepad-studio/poll.js").unlink()
        with self.assertRaisesRegex(FileNotFoundError, "poll.js"):
            verify_tree(self.root)

    def test_pocket_qr_codec_is_a_required_local_dependency(self):
        self.write("mobile-studio/pairing-qr.js", "const codec = () => import('./vendor/qr.mjs');")
        self.write("mobile-studio/vendor/qr.mjs", "export default {}")
        verify_tree(self.root)
        (self.root / "mobile-studio/vendor/qr.mjs").unlink()
        with self.assertRaisesRegex(FileNotFoundError, "vendor/qr.mjs"):
            verify_tree(self.root)

    def test_pocket_vendor_dependencies_are_checked(self):
        self.write("mobile-studio/vendor/qr.mjs", "import './missing.mjs';")
        with self.assertRaisesRegex(FileNotFoundError, "missing.mjs"):
            verify_tree(self.root)

    def test_absolute_url_loses_instance_token(self):
        self.write("camera/drums.html", '<a href="/camera/index.html">Hand</a>')
        with self.assertRaisesRegex(ValueError, "per-instance URL"):
            verify_tree(self.root)

    def test_missing_versioned_pocket_tracker(self):
        (self.camera / "standalone-tracker.test.mjs").unlink()
        with self.assertRaisesRegex(FileNotFoundError, "standalone-tracker.test"):
            verify_tree(self.root)


if __name__ == "__main__":
    unittest.main()
