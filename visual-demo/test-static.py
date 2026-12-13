#!/usr/bin/env python3
"""Offline, dependency-free integrity checks for the teaching demo."""

from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parent
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
JS = (ROOT / "app.js").read_text(encoding="utf-8")
CSS = (ROOT / "styles.css").read_text(encoding="utf-8")
NARRATION = (ROOT / "narration.md").read_text(encoding="utf-8")


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)
    print(f"PASS: {message}")


check((ROOT / "index.html").is_file(), "index.html exists")
check((ROOT / "styles.css").is_file(), "styles.css exists")
check((ROOT / "app.js").is_file(), "app.js exists")
check((ROOT / "narration.md").is_file(), "narration.md exists")
check('href="styles.css"' in HTML, "HTML references local CSS")
check('src="app.js"' in HTML, "HTML references local JavaScript")
check("192.168.10.0/24" in HTML and "0x80000018" in HTML, "repository-aligned route and mark are visible")
check("Conceptual Simulation" in HTML, "simulation boundary is labelled")
check("actual experiment evidence" in HTML.lower(), "actual evidence boundary is labelled")
check("Traditional CPE NAT" in HTML and "No route · no NAT" in HTML, "NAT and no-route scenarios are distinct")
check("guided = [" in JS and JS.count("title:") >= 12, "guided demo contains the requested sequence")
check("requestFullscreen" in JS, "fullscreen action is wired")
check("markToggle" in JS and "aria-checked" in JS, "downlink mark switch is wired accessibly")
check("SpeechSynthesisUtterance" in JS and "voiceschanged" in JS, "Web Speech API and voiceschanged are wired")
check("requestAnimationFrame" in JS and "getPointAtLength" in JS, "packet movement uses SVG path animation")
check("actualEvidence" in JS and "1796631653.849051" in JS and "1796631653.852746" in JS and "toFixed(6)" in JS, "actual trace evidence and computed duration are present")
check("motionReject" in JS and "speechResolve" in JS and "timeoutMs" in JS, "animation and speech cancellation/timeout state exists")
check("zh[-_]TW" in JS and "updatePlaybackControls" in JS and "setPlaying" in JS, "voice priority and shared playback state are wired")
check("narrationStartBtn" in HTML and "voiceSelect" in HTML and len(NARRATION) > 1500, "narration controls and full script are present")
check("fetch(" not in JS and "WebSocket" not in JS, "demo has no runtime network dependency")
check("cdn." not in HTML.lower() and "https://" not in HTML.lower(), "HTML has no external CDN or network URL")

ids = set(re.findall(r'id="([A-Za-z][\w-]*)"', HTML))
references = set(re.findall(r'\$\("([A-Za-z][\w-]*)"\)', JS))
missing = sorted(references - ids)
check(not missing, f"all direct JavaScript element references exist ({len(references)} checked)")
check('id="fieldRoute"' in HTML and "@media" in CSS, "route decision field and responsive CSS rules exist")

print(f"PASS: static validation completed ({len(ids)} HTML ids, {len(references)} direct JS references)")

