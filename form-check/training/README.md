# Training: tune Form Check on your own videos

The web app uses Google's MediaPipe pose model (already trained on huge datasets) to find
33 body points, then scores each exercise with rule-based checks (angles, distances, timing)
defined in `exercises.js`. The quickest accuracy win is **calibrating those check thresholds
on real clips from you and your friends**. That is what these scripts do. Nothing here is
needed to run the website.

## 1. Set up (once)

```bash
cd form-check
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r training/requirements.txt
```
You also need Node.js 18+ (for `measure.mjs`, which reuses the app's own analysis code).

## 2. Collect clips

Film each exercise from the recommended angle (shown in the app). Aim for at least
5 clean sets and 5 sets with a typical mistake per exercise (e.g. swinging on curls).
Put them in folders such as `clips/barbellCurl/`.

## 3. Extract pose landmarks

```bash
python training/extract_landmarks.py --videos clips/barbellCurl --out data --exercise barbellCurl --view side --height 175
```
Exercise ids are listed in `exercises.js` (`dbPressStanding`, `latPulldown`, `rdl`, ...).
Alternatively, export from the website: analyse a video, then **Shift-click "Download data (CSV)"**
to get the same `landmarks-*.json` file. Put those files in `data/` too.

## 4. Measure every rep with the app's logic

```bash
node training/measure.mjs data > training/measurements.csv
```
This prints one row per rep and check (value and current verdict) and writes `training/specs.json`.

## 5. Label reps

Copy `training/labels.example.csv` to `training/labels.csv` and mark which reps are good or bad
for each check. Use `*` for "every rep" or "every check". Later rows override earlier ones.

## 6. Calibrate

```bash
python training/calibrate.py
```
This finds, for every check with at least 3 good and 3 bad reps, the cut-off that best separates
them, and writes `model/thresholds.json`. The website loads that file on start, so commit it
and the new thresholds go live.

## Ideas for later (deep learning)

Once you have a few hundred labelled reps, a small sequence model (1D-CNN or GRU over the
33 × 2 landmark coordinates per rep) can predict "good / needs work" per check directly.
`measure.mjs` and the landmark JSON files are already the right training data for it, and the
model can run in the browser with ONNX Runtime Web.
