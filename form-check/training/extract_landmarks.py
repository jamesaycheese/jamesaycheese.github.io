"""Extract MediaPipe pose landmarks from your videos, in the same format the web app uses.

Usage:
    python extract_landmarks.py --videos clips/ --out data/ --exercise barbellCurl --view side --height 175

Each video becomes data/<video-name>.json. You can also export the same JSON from the
web app: analyse a video, then hold Shift and click "Download data (CSV)".
"""
import argparse
import json
import pathlib
import urllib.request

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
             "pose_landmarker_full/float16/latest/pose_landmarker_full.task")
MODEL_PATH = pathlib.Path(__file__).with_name("pose_landmarker_full.task")
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm", ".avi"}


def get_model():
    if not MODEL_PATH.exists():
        print("Downloading pose model...")
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return str(MODEL_PATH)


def extract(path, fps=15, max_seconds=60):
    options = vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=get_model()),
        running_mode=vision.RunningMode.VIDEO, num_poses=1,
        min_pose_detection_confidence=0.5, min_pose_presence_confidence=0.5, min_tracking_confidence=0.5)
    cap = cv2.VideoCapture(str(path))
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frames, next_t, idx = [], 0.0, 0
    with vision.PoseLandmarker.create_from_options(options) as lmk:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            t = idx / src_fps
            idx += 1
            if t > max_seconds:
                break
            if t + 1e-6 < next_t:
                continue
            next_t += 1 / fps
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            res = lmk.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), int(t * 1000))
            lm = None
            if res.pose_landmarks:
                lm = [[p.x * W, p.y * H, p.visibility if p.visibility is not None else 1.0] for p in res.pose_landmarks[0]]
            frames.append({"t": round(t, 4), "lm": lm})
    cap.release()
    return {"W": W, "H": H, "frames": frames}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos", required=True, help="folder of videos (or one video)")
    ap.add_argument("--out", default="data")
    ap.add_argument("--exercise", required=True, help="exercise id, e.g. barbellCurl (see exercises.js)")
    ap.add_argument("--view", choices=["side", "front", "auto"], default="auto")
    ap.add_argument("--height", type=float, required=True, help="lifter height in cm")
    a = ap.parse_args()
    src = pathlib.Path(a.videos)
    videos = [src] if src.is_file() else sorted(p for p in src.iterdir() if p.suffix.lower() in VIDEO_EXT)
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    for v in videos:
        data = extract(v)
        data.update({"exercise": a.exercise, "view": a.view, "heightCm": a.height, "source": v.name})
        dst = out / f"{v.stem}.json"
        dst.write_text(json.dumps(data))
        found = sum(1 for f in data["frames"] if f["lm"])
        print(f"{v.name}: {found}/{len(data['frames'])} frames with a person -> {dst}")


if __name__ == "__main__":
    main()
