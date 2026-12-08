"""Tune each check's thresholds from reps you have labelled good or bad.

Usage:
    node training/measure.mjs data/ > training/measurements.csv
    python training/calibrate.py --measurements training/measurements.csv --labels training/labels.csv

labels.csv columns:  file,rep,check_id,label
    file      landmark file name, e.g. curl_01.json
    rep       rep number, or * for every rep in the file
    check_id  e.g. elbowsAtSides (see exercises.js), or * for every check
    label     good or bad

Writes model/thresholds.json, which the web app loads automatically.
"""
import argparse
import csv
import datetime
import json
import pathlib
import statistics
from collections import defaultdict

HERE = pathlib.Path(__file__).parent
MIN_PER_CLASS = 3


def load_labels(path):
    rules = []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rules.append((row["file"].strip(), row["rep"].strip(), row["check_id"].strip(), row["label"].strip().lower()))
    return rules


def label_for(rules, file, rep, check):
    found = None
    for f, r, c, lab in rules:
        if f == file and r in ("*", str(rep)) and c in ("*", check):
            found = lab  # later rows override earlier ones
    return found


def best_cut(good, bad, higher_better):
    """Cut that best separates the two groups (Youden's J)."""
    best_t, best_j = None, -1
    vals = sorted(set(good + bad))
    # Try cuts halfway between neighbouring values so the boundary sits between the groups.
    cuts = [(a + b) / 2 for a, b in zip(vals, vals[1:])] or vals
    for t in cuts:
        if higher_better:
            tpr = sum(v >= t for v in good) / len(good); fpr = sum(v >= t for v in bad) / len(bad)
        else:
            tpr = sum(v <= t for v in good) / len(good); fpr = sum(v <= t for v in bad) / len(bad)
        if tpr - fpr > best_j:
            best_j, best_t = tpr - fpr, t
    return best_t, best_j


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--measurements", default=str(HERE / "measurements.csv"))
    ap.add_argument("--labels", default=str(HERE / "labels.csv"))
    ap.add_argument("--out", default=str(HERE.parent / "model" / "thresholds.json"))
    a = ap.parse_args()

    specs = json.loads((HERE / "specs.json").read_text())
    rules = load_labels(a.labels)
    groups = defaultdict(lambda: {"good": [], "bad": []})
    with open(a.measurements, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            lab = label_for(rules, row["file"], row["rep"], row["check_id"])
            if lab in ("good", "bad"):
                groups[(row["exercise"], row["check_id"])][lab].append(float(row["value"]))

    out = {"version": datetime.date.today().isoformat(), "exercises": {}}
    for (ex, check), g in sorted(groups.items()):
        spec = specs.get(ex, {}).get(check)
        if not spec:
            continue
        good, bad = g["good"], g["bad"]
        if len(good) < MIN_PER_CLASS or len(bad) < MIN_PER_CLASS:
            print(f"skip {ex}.{check}: need {MIN_PER_CLASS}+ good and bad reps (have {len(good)}/{len(bad)})")
            continue
        if spec.get("band"):
            lo, hi = min(good), max(good)
            pad = (statistics.pstdev(good) or 1) * 0.75
            new = {"band": [[round(lo, 2), round(hi, 2)], [round(lo - pad, 2), round(hi + pad, 2)]]}
            print(f"{ex}.{check}: band {spec['band']} -> {new['band']}")
        else:
            old_good, old_warn = spec["lim"]
            higher = old_good > old_warn
            cut, j = best_cut(good, bad, higher)
            bad_med = statistics.median(bad)
            warn = cut + (bad_med - cut) * 0.5
            new = {"lim": [round(cut, 2), round(warn, 2)]}
            print(f"{ex}.{check}: lim {spec['lim']} -> {new['lim']}  (separation J={j:.2f}, {len(good)} good / {len(bad)} bad)")
        out["exercises"].setdefault(ex, {})[check] = new

    pathlib.Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    pathlib.Path(a.out).write_text(json.dumps(out, indent=2))
    print(f"wrote {a.out}")


if __name__ == "__main__":
    main()
