# Real-person demo videos

Step 2 of Form Check ("How it should look") shows an animated form guide for every
exercise. If a real video exists for an exercise, the app shows the video first and
keeps the form guide one tap away. Exercises without a video keep the form guide.

## Add or replace a video

1. Record or export one clip per exercise (specs below).
2. Name it after the exercise id from the table, for example `hammerCurl.mp4`, and put it in this folder.
3. Run `node form-check/demos/update.mjs` from the repository root. It rewrites `clips.json`.
4. Optional: add a credit in `clips.json`, then commit and push.

```json
{
  "clips": {
    "hammerCurl": { "src": "hammerCurl.mp4", "credit": "James", "url": "https://mlwithjames.com", "license": "own footage" }
  }
}
```

`credit` is shown under the video. `url` (https only) makes the credit a link.
`license` is not shown; it is the record of where the footage came from.
An optional `hammerCurl.jpg` next to the clip is used as the still image before it plays.

## Clip specs (so it loads fast on phones)

- MP4, H.264 video, no audio track. iPhone HEVC `.mov` files must be converted first.
- Square 720 x 720 (the app crops to a square, so keep the whole body in the centre).
- 5 to 10 seconds, 2 or 3 clean reps, so the loop looks continuous.
- Under 3 MB each, about 1 Mbps.
- Film from the angle listed in the table, whole body in frame, steady camera, plain background.

Convert any phone video with ffmpeg:

```
ffmpeg -i input.mov -t 8 -an -vf "crop='min(iw,ih)':'min(iw,ih)',scale=720:720,fps=30" \
  -c:v libx264 -profile:v main -pix_fmt yuv420p -crf 26 -movflags +faststart hammerCurl.mp4
```

## Footage rules

Only use footage you own or that is licensed for reuse on a website, such as your own
recordings (with the person's permission) or free-license stock clips. Write the source
in `license` for every clip that is not your own.

## File names

**Shoulders**

| File name | Exercise | Film from |
|---|---|---|
| `dbPressStanding.mp4` | Standing dumbbell shoulder press | side or front |
| `dbPressSeated.mp4` | Seated dumbbell shoulder press | side or front |
| `machinePress.mp4` | Machine shoulder press | side or front |
| `lateralRaise.mp4` | Dumbbell lateral raise | front |
| `machineLateralRaise.mp4` | Machine lateral raise | front |
| `frontRaise.mp4` | Dumbbell front raise | side |
| `reversePecDeck.mp4` | Reverse pec deck (rear delt fly) | front |
| `uprightRow.mp4` | Dumbbell upright row | front |

**Chest**

| File name | Exercise | Film from |
|---|---|---|
| `inclineBench.mp4` | Incline barbell bench press | side |
| `dbBench.mp4` | Dumbbell flat bench press | side |
| `machineChestPress.mp4` | Machine chest press | side |
| `inclineFly.mp4` | Incline dumbbell fly | side |
| `pecDeck.mp4` | Pec deck (butterfly) | front |
| `pullover.mp4` | Dumbbell pullover | side |

**Back**

| File name | Exercise | Film from |
|---|---|---|
| `assistedPullup.mp4` | Assisted pull-up | side or front |
| `tbarRow.mp4` | T-bar row | side |
| `latPulldown.mp4` | Lat pulldown | front or side |
| `dbRow.mp4` | Single-arm dumbbell row | side |
| `reverseGripPulldown.mp4` | Reverse-grip lat pulldown | front or side |
| `seatedRow.mp4` | Seated cable row | side |

**Legs**

| File name | Exercise | Film from |
|---|---|---|
| `smithSquat.mp4` | Smith machine squat | side |
| `rdl.mp4` | Dumbbell Romanian deadlift | side |
| `hipThrust.mp4` | Barbell hip thrust | side |
| `legPress.mp4` | Leg press | side |
| `hipAbduction.mp4` | Seated hip abduction | front |
| `legCurl.mp4` | Lying leg curl | side |

**Arms**

| File name | Exercise | Film from |
|---|---|---|
| `barbellCurl.mp4` | Standing barbell curl | side |
| `preacherCurl.mp4` | Barbell preacher curl | side |
| `hammerCurl.mp4` | Standing dumbbell hammer curl | side or front |
| `skullCrusher.mp4` | Lying dumbbell triceps extension | side |
| `pushdown.mp4` | Cable triceps pushdown | side |
| `benchDip.mp4` | Bench dip | side |

**Abs**

| File name | Exercise | Film from |
|---|---|---|
| `plank.mp4` | Plank | side |
| `sidePlank.mp4` | Side plank | front |
| `crunch.mp4` | Crunch | side |
| `russianTwist.mp4` | Medicine-ball Russian twist | front |
| `cableCrunch.mp4` | Kneeling cable crunch | side |
| `hangingLegRaise.mp4` | Hanging knee/leg raise | side |

