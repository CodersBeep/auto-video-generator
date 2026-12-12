"""Phase 5: look at the staged scenes before rendering, and send the weak ones back to the director.

The director's code rules only catch mistakes someone has already seen. This check renders three stills per
scene (one animator bundle, no voice, seconds per episode), shows them with the narration to a vision model,
and asks fixed yes/no questions before a score: does the picture act out the line, does the place fit, is
anything odd (oversized, floating, cut in half, covering the frame), are the people whole and visible. A plain
"score this" makes vision models generous; describing first and answering checks makes them honest.

Scenes under PASS_SCORE go back to the director with the reviewer's critique; each scene keeps its best
version across rounds, so a restage that comes out worse is thrown away. Every verdict is returned for the
episode's log, so quality can be tracked over time.

Settings (repo .env or the environment): VISION_ENDPOINT, VISION_MODEL and VISION_API_KEY, each falling back
to the script model's endpoint and key; the model defaults to NVIDIA's vision Nemotron. VISION_CHECK=0 turns
the check off.
"""
import base64
import copy
import json
import math
import os
import re
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import episode_packaging
import quality
import ai_episode
import remotion_render

DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
PASS_SCORE = 6
# One restage round: a second rarely helped and the judge varies by about two points on unchanged scenes.
ROUNDS = 1
STILLS_AT = (0.2, 0.55, 0.9)  # fractions of each scene: setup, key moment, end state
PARALLEL_REQUESTS = 3
CHECKS = ("shows_line", "place_fits", "nothing_odd", "people_clear")

PROMPT = """You are a strict reviewer for an animated story. Review the {count} current-scene frames together,
in chronological order. {context}
Narration: "{line}"
{who}{guidance}
In "seen", briefly describe the visible people, central object, setting and what changes across the current frames.
Then answer each check with true or false:
- "shows_line": does the main action or its readable result appear, with the named people participating in it?
  Use the sequence of images to recognize a change, such as someone upright and then fallen. A fall need not be
  caught mid-air. For dialogue, look for the speaker and listener or a readable exchange. Reported past actions,
  motives, comparisons, and moral commentary need no literal reenactment. Read compound lines for their main event
  and use "fix" for secondary details and exact gestures. A missing named participant in the current action,
  a wrong central object, a contradictory action, or an incompatible place fails this check. People mentioned only
  in past, hypothetical, or reported events do not have to appear anew.
- "place_fits": the setting matches the location this beat takes place in. A named destination does not move the
  current action there until the story reaches it.
- "nothing_odd": nothing is oversized by mistake, misplaced, floating without reason, or covering much of the
  frame (a giant or a god drawn large on purpose is not odd). Check whether resting posture fits the activity and
  carries across shots, including seated diners, rulers on thrones, cross-legged sages, and sleepers lying down.
  Look for seats supporting the body and actors rising before they walk.
- "people_clear": every person who matters is recognisable and not hidden behind something. The frames may use
  different shot sizes on purpose: a close-up of a face or head and shoulders is good filmmaking, so it passes when
  the whole head is in the frame. Fail only when a head is cut off, someone is half out of the frame by accident,
  or a figure is lost behind another or behind an object.
Then give "score" from 1 to 10: 10 = could air on a top YouTube channel, 7 = good, 5 = confusing, 3 or less =
broken. Most automatically staged scenes score 5 to 7. Every false check costs at least 2 points.
Finally "fix": one or two sentences telling the scene director exactly what to change (place, people, props,
actions), or "" when nothing needs changing.
Return only JSON with keys seen, shows_line, place_fits, nothing_odd, people_clear, score, fix."""


def settings():
    """(endpoint, key, model) for the vision model, or None when the check is off."""
    local = ai_episode.local_settings()
    value = lambda name: os.environ.get(name) or local.get(name, "")
    if value("VISION_CHECK") in ("0", "false", "off"):
        return None
    model = value("VISION_MODEL") or DEFAULT_MODEL
    if model.startswith("claude-"):
        try:
            return ai_episode.claude_settings(model)
        except ValueError as error:
            print(f"Vision check off: {error}", flush=True)
            return None
    try:
        endpoint, key, _ = ai_episode.provider_settings()
    except ValueError:
        endpoint = key = ""
    if endpoint == ai_episode.CLAUDE:
        # The script runs on Claude but the vision model is an OpenAI-style one: it needs its own endpoint.
        endpoint = key = ""
    endpoint, key = value("VISION_ENDPOINT") or endpoint, value("VISION_API_KEY") or key
    if not endpoint or not key:
        return None
    return endpoint, key, model


def describe(cid, look):
    """How a cast member looks, in plain words, so the judge knows who is who: "pandora: a woman in a white robe,
    with a veil". Without it the judge guessed (a veiled Pandora was "a mustached man")."""
    if look.get("preset"):  # the animator draws a named deity from its preset, whatever colours the cast entry names
        try:
            import director
            text = director.manifest().get("rig_options", {}).get("presets", {}).get(look["preset"])
        except (ImportError, OSError, ValueError):
            text = None
        if text:
            return f"{cid}: {text.split(': ', 1)[-1]}"
    rig = look.get("rig", "man")
    person = {"man": "a man", "woman": "a woman", "child": "a child", "elder": "an old person", "large": "a big man",
              "slim": "a slim man"}.get(rig, f"a {rig}")
    parts = [person]
    if look.get("head", "human") != "human":
        parts.append(f"with {'an' if look['head'][0] in 'aeiou' else 'a'} {look['head']} head")
    if look.get("outfit"):
        parts.append(f"in a {look.get('colour', '')} {look['outfit']}".replace("  ", " "))
    extras = [w for w in (look.get("headwear") if look.get("headwear") not in (None, "none") else None,
                          "a beard" if look.get("beard") else None,
                          f"{look['skin']} skin" if look.get("skin") in ("blue", "green", "grey") else None,
                          *(look.get("attachments") or [])) if w]
    if extras:
        parts.append("with " + ", ".join(extras))
    return f"{cid}: " + ", ".join([parts[0], *parts[1:]]) if len(parts) > 1 else f"{cid}: {person}"


def who_note(episode, scene):
    """The judge's who-is-who line for the people in this scene."""
    cast = episode.get("cast", {})
    people = [describe(a["id"], cast[a["id"]]) for a in scene.get("actors", []) if a["id"] in cast]
    return ("Who is who (cartoon figures): " + "; ".join(people) + ".\n") if people else ""


def judge_prompt(count, narration, who, context, expected):
    return PROMPT.format(count=count, line=narration, who=who,
                         context=("The first image is the previous scene's last frame. Use it only to understand "
                                  "continuity and identify people. Score the current frames." if context else ""),
                         guidance=(f"Optional staging guidance: {expected}. Use it to clarify the narration. "
                                   "Do not require details it adds." if expected else ""))


def judge(vision, images, narration, who="", *, previous=None, expected=""):
    """The reviewer's verdict for one scene's stills, or None when the model gave no usable answer."""
    endpoint, key, model = vision
    prompt = judge_prompt(len(images), narration, who, previous is not None, expected)
    images = [previous, *images] if previous is not None else images
    if endpoint == ai_episode.CLAUDE:
        return judge_with_claude(key, model, images, prompt)
    content = [{"type": "text", "text": prompt}]
    for image in images:
        data = base64.b64encode(Path(image).read_bytes()).decode()
        content.append({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{data}"}})
    payload = {"model": model, "max_tokens": 6000, "response_format": {"type": "json_object"},
               "messages": [{"role": "user", "content": content}]}
    request = Request(endpoint, method="POST", data=json.dumps(payload).encode(),
                      headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    for attempt in range(3):
        started = time.monotonic()
        try:
            with urlopen(request, timeout=240) as response:
                reply = json.load(response)["choices"][0]["message"].get("content") or ""
            verdict = parse(reply)
            if verdict:
                print(f"Vision call: {time.monotonic() - started:.0f}s, score {verdict['score']}", flush=True)
                return verdict
        except HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504):
                print(f"Vision model returned HTTP {error.code}; skipping the check for this scene", flush=True)
                return None
        except (URLError, TimeoutError, OSError, KeyError, IndexError, ValueError):
            pass
        time.sleep(2 ** attempt)
    return None


def judge_with_claude(key, model, images, prompt):
    """judge() through Claude: the same prompt, with the stills as image blocks."""
    content = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                            "data": base64.b64encode(Path(image).read_bytes()).decode()}}
               for image in images]
    content.append({"type": "text", "text": prompt})
    for attempt in range(2):
        started = time.monotonic()
        try:
            reply, _ = ai_episode.claude_call(key, model, "", content, 3000)
        except (TimeoutError, ValueError) as error:
            print(f"Vision call failed ({error})", flush=True)
            continue
        verdict = parse(reply)
        if verdict:
            print(f"Vision call: {time.monotonic() - started:.0f}s, score {verdict['score']}", flush=True)
            return verdict
    return None


def parse(reply):
    """A verdict dict from the model's reply, tolerating code fences and a missing quote or two."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", reply.strip())
    start, end = text.find("{"), text.rfind("}")
    if 0 < start < end:
        text = text[start:end + 1]  # a sentence before the object
    try:
        raw = json.loads(text)
    except json.JSONDecodeError:
        # Small vision models sometimes leave the last string unquoted: "fix": Move the cliff outside.
        text = re.sub(r'("fix"\s*:\s*)([^"\s][^\n]*?)\s*(\}\s*)$', lambda m: m[1] + json.dumps(m[2]) + m[3], text)
        try:
            raw = json.loads(text)
        except json.JSONDecodeError:
            return None
    if not isinstance(raw, dict) or not isinstance(raw.get("score"), (int, float)):
        return None
    verdict = {check: raw.get(check) is not False for check in CHECKS}
    # The checks bind the score: a model that marks a check false but still scores high is not believed.
    failed = sum(not verdict[check] for check in CHECKS)
    verdict["score"] = max(1, min(10, round(raw["score"]), 10 - 2 * failed))
    verdict["fix"] = str(raw.get("fix") or "").strip()[:400]
    verdict["seen"] = [str(item)[:200] for item in raw.get("seen", [])][:12] if isinstance(raw.get("seen"), list) else []
    return verdict


def critique(verdict):
    """The verdict as a problem line for the director's fix_these_problems list."""
    failed = {"shows_line": "the picture does not show the line's main action with its people",
              "place_fits": "the setting does not fit the line",
              "nothing_odd": "something is oversized, misplaced, floating or covering the frame",
              "people_clear": "a person is cut off, outside the frame or hidden"}
    reasons = [text for check, text in failed.items() if not verdict.get(check, True)]
    return (f"A reviewer who watched this scene scored it {verdict['score']}/10"
            + (f" because {'; '.join(reasons)}" if reasons else "") + f". {verdict.get('fix', '')}").strip()


def evidence_times(scene):
    """Sample the action itself when the timeline names a point of contact or a climb."""
    duration = scene["duration"]
    moment = next((a for kind in ("drop-into", "drink", "climb")
                   for a in scene.get("timeline", []) if a["do"] == kind), None)
    if not moment:
        return [duration * offset for offset in STILLS_AT]
    t = moment["t"]
    span = moment.get("duration", {"drop-into": 0.5, "drink": 1.6, "climb": 1.6}[moment["do"]])
    dip = next((a for a in scene.get("timeline", []) if a["do"] == "dip"), None)
    before = dip["t"] + dip.get("duration", 1.0) * 0.5 if dip else max(0, t - 0.32)
    progress = 0.50 if moment["do"] == "drop-into" else 0.65
    return [before, min(duration - 0.04, t + span * progress), min(duration - 0.04, t + span + 0.32)]


def previous_frames(episode):
    scenes = episode["scenes"]
    return {scene["id"]: previous for previous, scene in zip(scenes, scenes[1:])
            if scene.get("transition_in") == "continue"
            and not any(previous.get(key) for key in ("card", "graphic", "replay"))}


def _failing_scenes(stderr, episode):
    """Ids of the scenes named in the animator's JSON {"problems": [...]} report (empty if it names none)."""
    try:
        issues = json.loads(stderr)["problems"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return set()
    ids = [scene["id"] for scene in episode["scenes"]]
    failing = set()
    for issue in issues:
        if (match := re.match(r"scene ([A-Za-z0-9-]+):", issue)) and match[1] in ids:
            failing.add(match[1])
        elif (match := re.match(r"scenes\.(\d+)\b", issue)) and int(match[1]) < len(ids):
            failing.add(ids[int(match[1])])
        else:
            return set()  # a problem with the whole episode cannot be worked around scene by scene
    return failing


def _simplify(episode, failing):
    """Replace the rejected scenes with a plain composition so the animator accepts the rest."""
    from director import hold_establishing, manifest

    catalog = manifest()
    for scene in episode["scenes"]:
        if scene["id"] in failing and not scene.get("card"):
            hold_establishing(scene, episode["cast"], catalog)
    for before, scene in zip(episode["scenes"], episode["scenes"][1:]):
        if scene.get("transition_in") == "continue" and (
                before["id"] in failing or scene["id"] in failing
                or before.get("sequence", {}).get("id") != scene.get("sequence", {}).get("id")):
            scene["transition_in"] = "dissolve"


def stills(episode, folder, only=None):
    """Current-scene stills, preceded by the previous last frame for continued scenes."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    prepared = copy.deepcopy(episode)
    found = remotion_render.prepare(prepared)
    if found:
        print("Vision check skipped: " + "; ".join(found), flush=True)
        return {}
    source = folder / "vision-episode.json"
    # What the renderer draws: stories carry no headline boxes, so the reviewer must not see (and fail) one.
    source.write_text(json.dumps(episode_packaging.without_headlines(prepared), ensure_ascii=False), encoding="utf-8")
    wanted = {}
    previous = previous_frames(prepared)
    fps = prepared.get("fps", 24)
    elapsed = 0
    last_frames = {}
    for scene in prepared["scenes"]:
        start = math.floor(elapsed * fps + 0.5)
        elapsed += scene["duration"]
        last_frames[scene["id"]] = max(0, math.floor(elapsed * fps + 0.5) - start - 1)
    for scene in prepared["scenes"]:
        if scene.get("graphic") or not scene.get("actors") and not scene.get("props"):
            continue
        if only is not None and scene["id"] not in only:
            continue
        sid = scene["id"]
        names = [f"{sid}@{min(last_frames[sid], max(0, round(at * fps))) / fps}" for at in evidence_times(scene)]
        if prior := previous.get(sid):
            pid = prior["id"]
            names.insert(0, f"{pid}@{last_frames[pid] / fps}")
        wanted[sid] = list(dict.fromkeys(names))
    if not wanted:
        return {}
    frames = folder / "frames"
    samples = list(dict.fromkeys(name for names in wanted.values() for name in names))
    result = remotion_render.animator("stills", source, frames, *samples, capture=True)
    if result.returncode:
        # The animator refuses a whole episode when its checker finds problems in any scene (long episodes always
        # have a few). The final render simplifies those scenes; do the same here, so the rest still get reviewed.
        failing = _failing_scenes(result.stderr, prepared)
        if failing:
            print(f"Vision check: leaving out {len(failing)} scene(s) the animator rejects: "
                  + ", ".join(sorted(failing)), flush=True)
            _simplify(prepared, failing)
            source.write_text(json.dumps(prepared, ensure_ascii=False), encoding="utf-8")
            wanted = {sid: names for sid, names in wanted.items() if sid not in failing}
            samples = list(dict.fromkeys(name for names in wanted.values() for name in names))
            if not samples:
                return {}
            result = remotion_render.animator("stills", source, frames, *samples, capture=True)
    if result.returncode:
        print("Vision check skipped: the stills did not render\n" + result.stderr[-600:], flush=True)
        return {}
    shots = {}
    for sid, names in wanted.items():
        for name in names:
            png, jpeg = frames / f"{name}.png", frames / f"{name}.jpg"
            # Small JPEGs keep the request light; the reviewer needs composition, not detail.
            if not jpeg.exists():
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(png), "-vf", "scale=768:-1", "-q:v", "4",
                                str(jpeg)], check=True)
            shots.setdefault(sid, []).append(jpeg)
    return shots


def review(episode, vision, folder, only=None, expect=None):
    """Verdicts for staged scenes (all, or those in `only`): {scene id: verdict}. Unjudged scenes are left out.

    `expect` maps scene ids to the picture the director planned, as optional interpretive guidance.
    """
    shots = stills(episode, folder, only)
    expect = expect or {}
    scenes = {scene["id"]: scene for scene in episode["scenes"]}
    previous = previous_frames(episode)

    def review_scene(sid):
        scene = scenes[sid]
        images = shots[sid]
        context = images[0] if sid in previous else None
        who = who_note(episode, scene)
        if context:
            who += "Previous frame cast only: " + who_note(episode, previous[sid]).removeprefix(
                "Who is who (cartoon figures): ")
        return judge(vision, images[1:] if context else images, scene.get("narration", ""), who,
                     previous=context, expected=expect.get(sid, ""))

    with ThreadPoolExecutor(max_workers=PARALLEL_REQUESTS) as pool:
        verdicts = dict(zip(shots, pool.map(review_scene, shots)))
    return {sid: verdict for sid, verdict in verdicts.items() if verdict}


def _judge_only(judge_scenes, episode, round_, only):
    try:
        return judge_scenes(episode, round_, only)
    except TypeError:  # a judge that takes no `only` (tests) judges everything
        return judge_scenes(episode, round_)


def _line_of(scene):
    """The staged line a shot belongs to (shotlist.py stamps `line` on each sentence shot)."""
    return scene.get("line", scene["id"])


def _look(scenes):
    return json.dumps(scenes, sort_keys=True, ensure_ascii=False)


def improve(episode, restage, vision=None, rounds=ROUNDS, judge_scenes=None, expect=None, finish=None):
    """Restage scenes the reviewer scores under PASS_SCORE, keeping each scene's best version.

    `restage(problems)` takes {scene id: [problem]} and restages those scenes in the episode in place (the
    director's repair path). Returns the episode and a log of every round's scores.

    `finish(copy)` turns a copy of the staged episode into the picture that ships (sentence shots, flat places,
    hero staging: director.finish_myth_staging). The reviewer then judges what the viewer will see, each verdict is
    mapped back to the staged line its shot was cut from, and a repair round that leaves the finished picture
    unchanged ends the loop (a restage the finishing passes throw away is not a repair). Without `finish` the
    staged scenes themselves are judged. A round that does not raise the restaged lines' scores also ends the loop.
    """
    vision = vision or settings()
    if not vision and not judge_scenes:
        return episode, []
    log, best, verdicts, restaged = [], {}, {}, None
    with tempfile.TemporaryDirectory(prefix="vision-") as folder:
        judge_scenes = judge_scenes or (lambda ep, n, only=None: review(ep, vision, Path(folder) / f"round-{n}",
                                                                        only, expect))

        def shown():
            if not finish:
                return episode
            view = copy.deepcopy(episode)
            finish(view)
            return view

        def line_means(ids=None):
            scores = {}
            for sid, verdict in verdicts.items():
                line = lines.get(sid, sid)
                if ids is None or line in ids:
                    scores.setdefault(line, []).append(verdict["score"])
            return {line: sum(v) / len(v) for line, v in scores.items()}

        view, before_means = None, {}
        for round_ in range(rounds + 1):
            try:
                view = view or shown()
                lines = {s["id"]: _line_of(s) for s in view["scenes"]}
                verdicts = {sid: v for sid, v in verdicts.items() if sid in lines}
                # After the first round only restaged lines are judged again; the rest keep their verdict, so
                # judge noise on unchanged scenes neither triggers restages nor moves the scores.
                if restaged is None:
                    fresh = judge_scenes(view, round_)
                else:
                    only = {sid for sid, line in lines.items() if line in restaged}
                    fresh = _judge_only(judge_scenes, view, round_, only)
                verdicts = {**verdicts, **fresh}
            except Exception as error:  # noqa: BLE001 - the check is optional; it must never cost the video
                quality.warn(f"Vision check stopped ({type(error).__name__}: {error}); keeping the best scenes so far")
                break
            log.append({"round": round_, "scores": {sid: v["score"] for sid, v in verdicts.items()},
                        "verdicts": verdicts})
            index = {scene["id"]: i for i, scene in enumerate(episode["scenes"])}
            for line, mean in line_means().items():
                held = [v for sid, v in verdicts.items() if lines.get(sid, sid) == line]
                rank = (all(v.get("shows_line") is not False for v in held) and any(v.get("shows_line") for v in held)
                        if finish else held[0].get("shows_line") is True, mean)
                if line in index and (line not in best or rank > best[line][0]):
                    best[line] = (rank, copy.deepcopy(episode["scenes"][index[line]]))
            weak = {}
            for sid, v in verdicts.items():
                if v["score"] < PASS_SCORE or v.get("shows_line") is False:
                    weak.setdefault(lines.get(sid, sid), []).append(
                        critique(v) if not finish or lines.get(sid, sid) == sid else f"Shot {sid}: {critique(v)}")
            scores = sorted(verdicts.values(), key=lambda v: v["score"])
            if scores:
                average = sum(v["score"] for v in scores) / len(scores)
                print(f"Vision round {round_}: average {average:.1f}/10, "
                      f"{len(weak)} below {PASS_SCORE}" + (f" ({', '.join(weak)})" if weak else ""), flush=True)
            if round_ and restaged:
                gained = {line: mean - before_means.get(line, mean) for line, mean in line_means(restaged).items()}
                if gained and sum(gained.values()) <= 0:
                    print("Vision repair did not improve the restaged scenes; stopping", flush=True)
                    break
            if not weak or round_ == rounds:
                break
            before_means = line_means(weak)
            before = {line: _look([s for s in view["scenes"] if _line_of(s) == line]) for line in weak}
            done = restage(weak)
            # restage may decline some scenes (the director keeps action scenes as choreographed); only the
            # scenes it changed are judged again.
            restaged = set(weak) if done is None else set(done)
            if finish and restaged:
                view = shown()
                restaged = {line for line in restaged
                            if before.get(line) != _look([s for s in view["scenes"] if _line_of(s) == line])}
            else:
                view = None
            if not restaged:
                print("Vision repair changed nothing in the finished picture; stopping", flush=True)
                break
    # A restage that came out worse is undone: every scene ends as its best-scoring version.
    index = {scene["id"]: i for i, scene in enumerate(episode["scenes"])}
    for sid, (_, scene) in best.items():
        episode["scenes"][index[sid]] = scene
    return episode, log
