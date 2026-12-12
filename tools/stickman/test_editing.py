import unittest

import editing


def scene(duration, camera, timeline=(), actors=("kubera", "ganesha"), props=({"id": "chest", "kind": "chest",
                                                                                "at": "far-left"},),
          narration="", setting="forest"):
    return {"id": "s1", "duration": duration, "camera": [dict(k) for k in camera], "timeline": list(timeline),
            "narration": narration, "setting": {"id": setting},
            "actors": [{"id": a, "at": "center-right"} for a in actors], "props": [dict(p) for p in props]}


def lengths(s):
    keys = s["camera"]
    return [round((keys[i + 1]["t"] if i + 1 < len(keys) else s["duration"]) - k["t"], 2) for i, k in enumerate(keys)]


def peopleless(s, key):
    props = {p["id"] for p in s["props"]}
    return bool(key.get("at")) or key.get("on") in props


class CuttingTests(unittest.TestCase):
    def test_held_sequence_inserts_a_named_object_that_is_the_subject(self):
        shot = scene(6, [{"t": 0, "shot": "wide"}], props=[
            {"id": "rice-bowl", "kind": "bowl", "at": "center", "scale": 1.4},
        ], narration="The bowl of rice stood untouched at the center of the feast.")
        self.assertTrue(editing.sequence_shot(shot, allow_cutaway=True))
        self.assertEqual(shot["camera"][0]["shot"], "establishing")
        self.assertEqual((shot["camera"][1]["shot"], shot["camera"][1]["on"]), ("insert", "rice-bowl"))

    def test_shots_change_by_cuts_and_never_flicker(self):
        s = editing.cut(scene(8.0, [{"t": 0, "shot": "wide"}, {"t": 3.0, "shot": "medium", "on": "kubera"}]))
        self.assertTrue(all(k.get("ease") == "cut" for k in s["camera"][1:]), "shots change by cuts, not drifts")
        self.assertGreaterEqual(min(lengths(s)), editing.MIN_SHOT - 0.01, lengths(s))

    def test_nothing_new_means_no_cut_on_the_same_person(self):
        # One person, nothing happening: the old editor zoomed in and out on him every second.
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}], actors=("kubera",)))
        self.assertEqual(1, len(s["camera"]), s["camera"])

    def test_a_long_shot_cuts_to_someone_else_not_to_a_zoom(self):
        s = editing.cut(scene(7.0, [{"t": 0, "shot": "medium", "on": "kubera"}]))
        subjects = [k.get("on") or tuple(k.get("frame") or ()) for k in s["camera"]]
        for a, b in zip(subjects, subjects[1:]):
            self.assertNotEqual(a, b, s["camera"])

    def test_a_cut_never_repeats_the_same_shot(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}], actors=("kubera",)))
        keys = s["camera"]
        for a, b in zip(keys, keys[1:]):
            self.assertNotEqual((a.get("shot"), a.get("on"), a.get("at")), (b.get("shot"), b.get("on"), b.get("at")))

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
        walking = [k for k in s["camera"] if 2.3 <= k["t"] <= 5.3 and k.get("on") == "ganesha"]
        self.assertTrue(all(k["shot"] != "close" for k in walking))

    def test_no_cut_just_before_the_scene_ends(self):
        s = editing.cut(scene(3.0, [{"t": 0, "shot": "medium"}]))
        self.assertTrue(all(k["t"] <= 3.0 - editing.END_GUARD for k in s["camera"]))
        s = editing.cut(scene(7.0, [{"t": 0, "shot": "medium"}]))
        self.assertTrue(all(k["t"] <= 7.0 - editing.END_GUARD for k in s["camera"]))

    def test_dialogue_cuts_from_speaker_to_listener_on_the_response(self):
        s = scene(6, [{"t": 0, "shot": "medium"}], [
            {"t": 0.4, "do": "talk-to", "who": "kubera", "target": "ganesha", "duration": 2},
            {"t": 1.6, "do": "emote", "who": "ganesha", "emotion": "shock"},
        ])
        keys = editing.cut(s)["camera"]
        self.assertEqual([(0, "kubera", "ganesha"), (2.4, "ganesha", "kubera")],
                         [(k["t"], k["on"], k["over"]) for k in keys])
        self.assertTrue(all(k["portrait"] == "dialogue" for k in keys))

    def test_narrated_realisation_keeps_one_subject_for_a_push(self):
        s = scene(5, [{"t": 0, "shot": "medium", "on": "sif"}, {"t": 2, "shot": "close", "on": "sif"}],
                  actors=("sif",), narration="Sif realises what happened.")
        keys = editing.cut(s)["camera"]
        self.assertEqual([(0, "sif", "push")], [(k["t"], k["on"], k["portrait"]) for k in keys])

    def test_travel_holds_the_group_in_one_wide(self):
        s = scene(6, [{"t": 0, "shot": "close", "on": "sif"}, {"t": 3, "shot": "close", "on": "idun"}],
                  [{"t": 0.4, "do": "walk-to", "who": "sif", "to": "right", "duration": 4}],
                  actors=("sif", "idun"))
        self.assertEqual([{"t": 0, "shot": "wide", "frame": ["sif", "idun"]}], editing.cut(s)["camera"])

    def test_a_giant_and_small_listener_share_a_low_angle(self):
        s = scene(5, [{"t": 0, "shot": "medium", "on": "polyphemus"}], actors=("polyphemus", "sailor"))
        s["actors"][0]["scale"] = 2
        key = editing.cut(s)["camera"][0]
        self.assertEqual("low", key["angle"])
        self.assertEqual(["polyphemus", "sailor"], key["frame"])

    def test_new_location_opens_wide_then_picks_up_the_subject(self):
        s = scene(5, [{"t": 0, "shot": "close", "on": "sif", "portrait": "push"}])
        editing.establish(s)
        editing.establish(s)
        self.assertEqual(["establishing", "close"], [k["shot"] for k in s["camera"]])
        self.assertEqual(editing.MIN_SHOT, s["camera"][1]["t"])


    def test_retiming_preserves_the_establishing_shot(self):
        from remotion_render import retime

        s = scene(5, [{"t": 0, "shot": "establishing"},
                      {"t": 1.4, "shot": "close", "on": "sif"},
                      {"t": 3.0, "shot": "medium", "on": "idun"}])
        s["key"] = {"t": 2.0, "word": "arrives"}
        self.assertTrue(retime(s, [(0.1, 0.3, "arrives")]))
        self.assertEqual([(0, "establishing"), (1.2, "medium")], [(k["t"], k["shot"]) for k in s["camera"]])


class CutawayTests(unittest.TestCase):
    def test_the_prop_the_line_names_gets_an_insert_as_it_is_named(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}],
                              narration="Kubera guards the chest, then the guests arrive from far away.",
                              props=({"id": "chest", "kind": "chest", "at": "far-left"},)))
        inserts = [k for k in s["camera"] if k.get("on") == "chest"]
        self.assertEqual(len(inserts), 1)
        self.assertEqual(inserts[0]["shot"], "insert")
        self.assertLess(inserts[0]["t"], 2.5, "cut to it when the line says it, near the start of the line")

    def test_a_plural_or_synonym_in_the_line_finds_the_prop(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}],
                              narration="Kubera counts his gold and smiles at nothing in particular today.",
                              props=({"id": "coins-left", "kind": "coins", "at": "far-left"},
                                     {"id": "chest", "kind": "chest", "at": "left"})))
        self.assertTrue(any(k.get("on") == "coins-left" for k in s["camera"]))

    def test_travel_and_background_mentions_keep_the_people_on_camera(self):
        for narration, prop_id, kind in (
            ("Servants run from the kitchen", "kitchen-door", "door"),
            ("He walks through the gate", "gate", "gate"),
            ("Midas holds up the golden crown", "golden-apple", "icon"),
            ("She pours water into the stone bowl", "bowl", "bowl"),
            ("The throne glows behind the king", "throne", "throne"),
        ):
            with self.subTest(narration=narration):
                s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "servant"},
                                            {"t": 2, "shot": "insert", "on": prop_id}],
                                      actors=("servant", "guard"), narration=narration,
                                      props=({"id": prop_id, "kind": kind, "at": "far-left"},)))
                self.assertEqual(s["camera"][0]["on"], "servant")
                self.assertFalse(any(peopleless(s, k) for k in s["camera"]))
                self.assertTrue(all(editing.MIN_SHOT <= length <= editing.MAX_SHOT for length in lengths(s)),
                                s["camera"])

    def test_opens_the_door_allows_an_insert(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "servant"}],
                              actors=("servant",), narration="She opens the door",
                              props=({"id": "kitchen-door", "kind": "door", "at": "far-left"},)))
        i = next(i for i, key in enumerate(s["camera"]) if key.get("on") == "kitchen-door")
        self.assertEqual(s["camera"][i]["shot"], "insert")
        self.assertEqual(s["camera"][i + 1].get("on"), "servant")

    def test_holds_up_the_golden_apple_allows_an_insert(self):
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "midas"}],
                              actors=("midas",), narration="Midas holds up the golden apple",
                              props=({"id": "golden-apple", "kind": "icon", "icon": "apple", "at": "far-left"},)))
        self.assertTrue(any(k.get("on") == "golden-apple" and k["shot"] == "insert" for k in s["camera"]))

    def test_a_cutaway_never_covers_the_action_or_a_reaction(self):
        timeline = [{"t": 1.5, "do": "open", "who": "kubera", "target": "chest", "duration": 1.0},
                    {"t": 3.6, "do": "emote", "who": "ganesha", "emotion": "shock"}]
        s = editing.cut(scene(7.0, [{"t": 0, "shot": "medium", "on": "kubera"}], timeline, narration="Kubera opens the chest."))
        keys = s["camera"]
        for i, k in enumerate(keys):
            if peopleless(s, k):
                end = keys[i + 1]["t"] if i + 1 < len(keys) else s["duration"]
                for m in timeline:
                    self.assertFalse(k["t"] < m["t"] + 0.8 and m["t"] - 0.2 < end, (k, m))

    def test_no_empty_shot_of_the_sky_or_wall(self):
        # They showed nothing the line is about and read as mistakes.
        s = editing.cut(scene(6.0, [{"t": 0, "shot": "medium", "on": "kubera"}], props=()))
        self.assertFalse(any(k.get("at") for k in s["camera"]))

    def test_no_sky_shot_when_someone_flies_or_towers(self):
        flying = scene(6.0, [{"t": 0, "shot": "medium"}], props=())
        flying["actors"][0]["pose"] = "fly"
        giant = scene(6.0, [{"t": 0, "shot": "medium"}], props=())
        giant["actors"][1]["scale"] = 2.0
        for s in (flying, giant):
            self.assertFalse(any(k.get("at") for k in editing.cut(s)["camera"]))

    def test_a_prop_a_person_holds_is_not_a_cutaway(self):
        s = scene(6.0, [{"t": 0, "shot": "medium"}], narration="Kubera lifts the chest.", setting="sky",
                  props=({"id": "chest", "kind": "chest", "at": "center"},),
                  timeline=[{"t": 1.0, "do": "pick-up", "who": "kubera", "target": "chest"}])
        self.assertFalse(any(k.get("on") == "chest" for k in editing.cut(s)["camera"]))

    def test_cutaways_are_one_or_two_and_never_in_the_last_moments(self):
        s = editing.cut(scene(7.0, [{"t": 0, "shot": "medium", "on": "kubera"}],
                              narration="Kubera guards the chest while the guests arrive."))
        n = sum(1 for k in s["camera"] if peopleless(s, k))
        self.assertIn(n, (1, 2))
        keys = s["camera"]
        for i, k in enumerate(keys):
            end = keys[i + 1]["t"] if i + 1 < len(keys) else s["duration"]
            if peopleless(s, k):
                self.assertLessEqual(end, s["duration"] - 0.7)

    def test_the_low_angle_looks_up_at_a_giant(self):
        s = scene(5.0, [{"t": 0, "shot": "close", "on": "ganesha"}], props=())
        s["actors"][1]["scale"] = 2.0
        s = editing.cut(s)
        self.assertTrue(any(k.get("angle") == "low" and k.get("on") == "ganesha" for k in s["camera"]))



class SequenceEditingTests(unittest.TestCase):
    def test_held_sequence_allows_one_reaction_cutaway_across_lines(self):
        import director

        master = {"t": 0, "shot": "establishing"}
        scenes = [{"id": f"s{i}", "sequence": {"id": "hall"}, "duration": 6,
                   "narration": "Athena is shocked.", "setting": {"id": "palace"},
                   "actors": [{"id": "athena", "at": "left"}], "props": [],
                   "timeline": [{"do": "emote", "who": "athena", "emotion": "shock", "t": 2}],
                   "camera": [{"t": 0, "shot": "insert", "on": "athena"},
                              {"t": 1, "shot": "close", "on": "athena", "ease": "cut"}]}
                  for i in range(3)]
        director.apply_rules(scenes)
        self.assertEqual([scene["camera"][0] for scene in scenes], [master] * 3)
        self.assertEqual([key for scene in scenes for key in scene["camera"] if key.get("ease") == "cut"],
                         [{"t": 2, "shot": "close", "on": "athena", "ease": "cut"}])

if __name__ == "__main__":
    unittest.main()


def test_host_shots_are_cut_to_and_from():
    import editing as module
    episode = {"format": "story", "scenes": [
        {"id": "a", "setting": {"id": "village"}},
        {"id": "b", "host": {"framing": "medium"}, "transition_in": "dissolve", "lead": 0.4},
        {"id": "c", "setting": {"id": "village"}, "transition_in": "dissolve"}]}
    module.transitions(episode)
    assert [s.get("transition_in") for s in episode["scenes"][1:]] == ["cut", "cut"]
    assert "lead" not in episode["scenes"][1]
