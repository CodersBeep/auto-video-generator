import unittest

import editing


def scene(duration, camera, timeline=(), actors=("kubera", "ganesha")):
    return {"id": "s1", "duration": duration, "camera": [dict(k) for k in camera], "timeline": list(timeline),
            "actors": [{"id": a, "at": "center"} for a in actors], "props": [{"id": "chest", "kind": "chest"}]}


def lengths(s):
    keys = s["camera"]
    return [round((keys[i + 1]["t"] if i + 1 < len(keys) else s["duration"]) - k["t"], 2) for i, k in enumerate(keys)]


class CuttingTests(unittest.TestCase):
    def test_no_shot_runs_long(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "wide"}, {"t": 3.0, "shot": "medium", "on": "kubera"}]))
        self.assertLessEqual(max(lengths(s)), editing.MAX_SHOT + 0.01)
        self.assertTrue(all(k.get("ease") == "cut" for k in s["camera"][1:]), "shots change by cuts, not drifts")

    def test_a_cut_never_repeats_the_same_shot(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}], actors=("kubera",)))
        keys = s["camera"]
        for a, b in zip(keys, keys[1:]):
            self.assertNotEqual((a.get("shot"), a.get("on")), (b.get("shot"), b.get("on")))

    def test_the_stagings_action_shot_is_kept(self):
        action = {"t": 2.0, "shot": "close", "frame": ["kubera", "chest"], "ease": "cut"}
        s = editing.cut(scene(5.0, [{"t": 0, "shot": "medium"}, action],
                              [{"t": 2.2, "do": "open", "who": "kubera", "target": "chest"}]))
        self.assertIn(action, s["camera"])

    def test_a_reaction_gets_a_close_up_of_who_reacts(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}],
                              [{"t": 2.7, "do": "emote", "who": "ganesha", "emotion": "shock"}]))
        self.assertTrue(any(k.get("on") == "ganesha" and k["shot"] == "close" for k in s["camera"]))

    def test_someone_walking_is_not_shown_in_close_up(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "close", "on": "ganesha"}],
                              [{"t": 2.4, "do": "walk-to", "who": "ganesha", "target": "kubera", "duration": 3}]))
        walking = [k for k in s["camera"][1:] if k.get("on") == "ganesha"]
        self.assertTrue(walking and all(k["shot"] != "close" for k in walking))

    def test_no_cut_just_before_the_scene_ends(self):
        s = editing.cut(scene(3.0, [{"t": 0, "shot": "medium"}]))
        self.assertTrue(all(k["t"] <= 3.0 - editing.END_GUARD for k in s["camera"]))


if __name__ == "__main__":
    unittest.main()
