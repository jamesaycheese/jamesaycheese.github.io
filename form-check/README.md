# Form Check: AI gym form analysis

Pick an exercise, watch an animated demo of correct form, upload a video, and get:

- a skeleton overlay with joint angles, coloured green / yellow / red per check
- a "ghost" of your best rep to compare against
- a score for every rep, hand speed and (with a weight entered) estimated power
- coaching tips and a printable PDF report

38 exercises in 6 sections (shoulders, chest, back, legs & glutes, arms, abs).
The interface and report are available in English, Mandarin (简体), Cantonese (繁體) and Thai.

**Privacy:** everything runs in the browser. Pose detection uses
[MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker);
videos are never uploaded.

Not medical advice or professional coaching.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css` | Page layout and styles (matches the main site) |
| `app.js` | UI: exercise picker, upload, video processing, results, downloads |
| `exercises.js` | The exercise library: checks, thresholds, rep counting, demo poses |
| `analysis.js` | Turns pose landmarks into measurements, reps, check results and scores |
| `overlay.js` | Draws the skeleton overlay and charts |
| `demo.js` | Animated stick-figure demos of correct form |
| `report.js` | Printable report (Save as PDF) |
| `i18n.js`, `i18n-ex.js` | All text in 4 languages |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app (PWA) and offline cache |
| `model/thresholds.json` | Optional tuned thresholds (made by `training/calibrate.py`) |
| `training/` | Scripts to tune accuracy on your own clips. See `training/README.md` |

## Run locally

Any static server works, for example:

```bash
python -m http.server 8000
# open http://localhost:8000/
```

## Install as an app

Installing is switched off for now: the header button shows "App coming soon". To turn it on, set
`APP_LIVE = true` near the bottom of `app.js`. Then:

- **iPhone / iPad (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** the "Install app" button in the header, or menu → Install app.
- **Desktop Chrome / Edge:** install icon in the address bar.

## Adding an exercise

Add an entry to `EXERCISES` in `exercises.js` (checks, driver measure, demo poses), then add its
name to `i18n-ex.js` (`ex_<id>`) in all four languages. Run the self-test in the
`training/README.md` workflow, or simply check that the demo scores 100 when fed to `analyse()`.

## Real-person demo videos

Drop one clip per exercise into `demos/` and run `node form-check/demos/update.mjs`. Names, specs and credits are documented in [demos/README.md](demos/README.md). Exercises without a clip show the animated form guide.
