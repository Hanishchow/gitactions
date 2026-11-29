# Filming guide: clips for tuning the video signs

For the team (task T8). The goal is **2 or 3 short acted clips** that let us set the thresholds in `src/signs/config.ts` with `tools/tune.html`. Acted clips show that the pipeline measures what was acted. They say **nothing** about clinical accuracy, and the pitch must say so.

## Who and what

- A teammate acts, from the published descriptions of the signs (see `docs/study/04-video-signs.md`). Nobody pretends to have had a seizure for real; do not film anyone who is actually unwell.
- Get the actor's agreement to be filmed and to have the clip kept or deleted. Keep the files off the public repo (`clips/` is not in git).
- Clips stay on the team's own devices. The tool and the app analyse them in the browser; nothing is uploaded.

## What to film (one short clip each, 20 to 40 seconds, plus one longer)

| Clip | What the actor does | What the tool should show |
|---|---|---|
| **Eyes open** | Sits facing the camera, eyes open, a few normal blinks | eyes_closed: No |
| **Eyes closed** | Sits facing the camera, eyes closed throughout (as in the acted description of a non-epileptic event) | eyes_closed: Yes |
| **Head shaking** | Eyes closed, turns the head from side to side about once a second for 15 s, then holds still for 10 s | side-to-side head movement: Yes in the shaking part, No when still |
| **Limb jerking in step** | Both arms (or both legs) jerk together at a steady rhythm | asynchronous movements: No; rhythm score high |
| **Limb jerking out of step** | Arms jerk at different times, or one arm then the other | asynchronous movements: Yes |
| **Bursts** | Movement for 5 s, rest for 5 s, repeated 4 times (at least 40 s in all) | fluctuating course: Yes. A steady 40 s of movement should say No |
| **Face leaves the frame** | The actor turns away or covers the face for part of the clip | the face signs become **Unknown**, never a guess |

You can combine several rows into one longer clip if you keep a note of the time of each part.

## How to film

- **Camera**: a phone on a stand or propped, **landscape**, not moving. Do not hold it.
- **Frame**: the **whole body** in frame, sitting or lying, with room around the hands and feet. The face should fill at least a fifth of the picture height.
- **Light**: even light on the face from the front (a window in front of the person or a lamp behind the camera). No strong light behind the person. Avoid hats, masks, heavy glasses glare, or hair across the eyes.
- **Background**: plain, one person only in frame.
- **Clothes**: plain, not matching the background; sleeves short or fitted so the wrists show.
- **Sound**: not needed. Say the time out loud at the start if you like.
- **Length and format**: normal phone video (MP4 or MOV). Under 2 minutes each keeps the analysis fast (about 1 second of analysis per second of video at 15 frames per second on a laptop).

## How to use the clips

1. Start the tool: `npm run dev` in `app/`, then open `/tools/tune.html`. (First time: `npm run mediapipe:copy`, and put the two model files in `public/models/`, see `public/models/README.md`.)
2. Choose the clip, press "Analyse the clip". The frames are measured once; you can "Save the frames as JSON" and reload them later without the video.
3. Look at the three plots. The eye plot shows both eyes' blink scores and the "closed" line; the yaw plot ticks each counted turn-back; the limb plot shows each limb's speed, the "still" and "movement" lines and the span counted as movement.
4. Move the thresholds until each acted clip gives the answer in the table above and the face-leaves-the-frame clip gives Unknown. Prefer the **smallest** change from the defaults, and check the other clips after each change.
5. "Download config JSON". Paste the values into `src/signs/config.ts`, run `npm test`, and write in the commit message which clips it was tuned on.

## What not to do

- Do not set `longDurationSeconds`. There is no cited cutoff; leave it empty.
- Do not tune until every clip is perfect: with 2 or 3 clips that just fits the noise. Two clips that disagree mean the sign is hard to measure, which is worth saying in the pitch.
- Do not claim the tuned numbers are clinically valid.
