"""Work a person does through a whole story line ("activity" on a story beat), staged after every other pass.

The sentence-shot and editor passes cut a line into pieces, hold faces briefly and cut away to what the line is
about. A beat with an activity skips all of that: each of its pieces shows the subject doing the work, the camera
moving between a medium, a wide and a close look at the work itself, so the picture is always busy with the story.
"""

STRIKE_EVERY = 1.1  # seconds between hammer blows; the strike itself takes 1 s
STRIKE_IMPACT = 0.6  # when in the strike the hammer lands (animator STRIKE_IMPACT is 0.6 of its duration)

ACTIVITIES = ("forge",)


def _forge(scene, who, piece):
    actor = next((dict(a) for a in scene.get("actors", []) if a["id"] == who), {"id": who})
    actor.update(at={"x": 0.4}, facing="right", holding="forge-hammer", pose="stand")
    actor.pop("gaze", None)
    scene["actors"] = [actor]
    scene["props"] = [{"id": "anvil", "kind": "anvil", "at": {"x": 0.56}},
                      {"id": "forge-hammer", "kind": "forge-hammer", "at": {"x": 0.4}},
                      {"id": "forge-fire", "kind": "brazier", "at": {"x": 0.78}, "state": {"fire": "open"}}]
    timeline, t = [], 0.3 + (piece % 2) * 0.4
    while t + 1.0 <= scene["duration"] + 0.2:
        timeline.append({"t": round(t, 2), "duration": 1.0, "do": "strike", "who": who})
        timeline.append({"t": round(t + STRIKE_IMPACT, 2), "do": "effect", "kind": "sparks", "from": "anvil.top",
                         "amount": 24, "duration": 0.5})
        t += STRIKE_EVERY
    scene["timeline"] = timeline
    shot = piece % 3
    if shot == 0:
        camera = {"t": 0, "shot": "medium", "on": who, "frame": [who, "anvil"], "push": 0.05}
    elif shot == 1:
        camera = {"t": 0, "shot": "wide", "push": 0.04}
    else:
        camera = {"t": 0, "shot": "object", "on": "anvil", "fill": 0.55, "push": 0.05}
    scene["camera"] = [camera]


STAGES = {"forge": _forge}


def apply(episode, beats):
    """Restages every piece of a beat with an activity. `beats` is {beat id: its show}."""
    pieces = {}
    for scene in episode["scenes"]:
        group = (scene.get("sequence") or {}).get("group") or scene.get("line") or scene["id"]
        show = beats.get(group) or beats.get(scene["id"]) or {}
        activity, who = show.get("activity"), show.get("subject") or (show.get("cast") or [None])[0]
        if not activity or not who or not scene.get("setting") or scene.get("card"):
            continue
        piece = pieces.get(group, 0)
        pieces[group] = piece + 1
        for key in ("inset", "cutaway_at", "shot_kind", "shots"):
            scene.pop(key, None)
        STAGES[activity](scene, who, piece)
