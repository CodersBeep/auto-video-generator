"""Stories keep their people standing where they are.

The reference myth videos never walk anyone across the frame: a god appears, a sage kneels, a hero raises an axe.
Walking figures (a pair strolling up to talk, a party treading in place through a held sequence, someone crossing to
pick something up) looked odd in those flat worlds, so story episodes lose every walk after staging:

- `walk-to` and an ordinary `run-to` are dropped. When the walker then does something that needs them beside the
  target (give, embrace, pick up, open...), they start the shot beside it instead.
- A ground `move` that would walk (a standing person along a line or curve, including a procession's strides) is
  dropped. Flying, falling, arcs, riders on a vehicle and props keep moving.
- A charge that ends in a blow (`run-to` followed by the runner's strike or grapple) stays: that is the fight.

A shot left with nothing moving gets a slow push-in so the picture is still alive.
"""

from verbs import _x

GROUND_PATHS = {"line", "curve"}
# Done to a target within arm's reach: the walker must already stand beside it.
CONTACT = {"give", "embrace", "pick-up", "open", "close", "push", "reach", "clasp", "pour", "drop-into", "dip",
           "look-into", "drink", "put-down", "mount"}
BLOWS = {"strike", "grapple", "knock-back", "throw", "push"}
CHARGE_WINDOW = 2.0  # seconds from the run's start to the blow it carries into
BESIDE = 0.07  # frame widths between a walker and the person or thing they came to
STILL_PUSH = 0.05


def _actor(scene, who):
    return next((a for a in scene.get("actors", []) if a["id"] == who), None)


def _thing(scene, ident):
    ident = (ident or "").split(".")[0] if isinstance(ident, str) else None
    return next((t for t in [*scene.get("actors", []), *scene.get("props", [])] if t["id"] == ident), None)


def _walks(scene, cue):
    """True if the cue would show a person walking or running along the ground."""
    actor = _actor(scene, cue.get("who"))
    if not actor or actor.get("on") or actor.get("pose") == "fly":
        return False
    if cue["do"] in ("walk-to", "run-to"):
        return True
    if cue["do"] != "move" or cue.get("path", "line") not in GROUND_PATHS:
        return False
    target = cue.get("to")
    # A move to a point in the air is a flight or a lift, not a walk.
    return not (isinstance(target, dict) and target.get("y", 1) < 0.8)


def _charge(scene, cue):
    return cue["do"] == "run-to" and any(
        other.get("who") == cue["who"] and other["do"] in BLOWS and 0 <= other["t"] - cue["t"] <= CHARGE_WINDOW
        for other in scene["timeline"])


def _place_beside(scene, walker, target_id):
    """Start the walker next to the target, on the side they would have come from."""
    target = _thing(scene, target_id)
    if not target or target is walker or not target.get("at") or target.get("on"):
        return
    tx, wx = _x(target["at"]), _x(walker.get("at"))
    side = -BESIDE if wx <= tx else BESIDE
    at = {"x": round(min(0.95, max(0.05, tx + side)), 3)}
    if isinstance(walker.get("at"), dict) and "y" in walker["at"]:
        at["y"] = walker["at"]["y"]
    walker["at"] = at
    if target in scene.get("actors", []):
        walker["facing"] = target["id"]


def hold_still(scene):
    """Remove walking from one staged scene. Returns True if anything changed."""
    timeline = scene.get("timeline", [])
    dropped = [cue for cue in timeline if _walks(scene, cue) and not _charge(scene, cue)]
    if not dropped:
        return False
    for cue in dropped:
        target = cue.get("target") if cue["do"] != "move" else cue.get("to")
        if not isinstance(target, str):
            continue
        walker = _actor(scene, cue["who"])
        touches = any(other.get("who") == cue["who"] and other["do"] in CONTACT and other["t"] >= cue["t"]
                      and (other.get("target") or "").split(".")[0] == target.split(".")[0]
                      for other in timeline)
        if touches:
            _place_beside(scene, walker, target)
    gone = {id(cue) for cue in dropped}
    timeline[:] = [cue for cue in timeline if id(cue) not in gone]
    camera = scene.get("camera") or []
    moving = any(cue.get("who") for cue in timeline if cue["do"] != "look-at")
    if not moving and camera and not any(key.get("push") for key in camera):
        camera[0]["push"] = STILL_PUSH
    return True


def stage(episode):
    """Hold every person in a story episode still. Returns the ids of the scenes that changed."""
    return [scene["id"] for scene in episode.get("scenes", []) if not scene.get("graphic") and hold_still(scene)]
