# SPDX-License-Identifier: AGPL-3.0-or-later
"""Adapt only the bundled editor's factory routes and connect its track port."""
from pathlib import Path
import sys


def prepare(app_js: str) -> str:
    # The two factory constructors serve first launch and the New Session menu.
    # restorePlayer/importSession retain their original routing and preset logic.
    old = "output:'internal',helperTarget:i"
    if app_js.count(old) != 2:
        raise ValueError("Gamepad Studio factory routing changed; check both constructors")
    app_js = app_js.replace(old, "...window.TihuluGamepadFX.defaultRoute,helperTarget:i")
    startup = "render();gamepadPolling.start();"
    if app_js.count(startup) != 1:
        raise ValueError("Gamepad Studio startup changed; check MIDI bridge initialization")
    return app_js.replace(startup, startup + "\nvoid window.TihuluGamepadFX.connect(midi);")


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.write_text(prepare(path.read_text(encoding="utf-8")), encoding="utf-8")
