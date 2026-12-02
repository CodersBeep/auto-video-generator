import unittest

import performance


def timed(line, start=0.2, step=0.35):
    return [[round(start + i * step, 2), round(start + i * step + 0.3, 2), w.strip(".,!?\"")]
            for i, w in enumerate(line.split())]


class PerformanceTests(unittest.TestCase):
    def test_faces_change_on_emotional_words_for_the_one_the_sentence_is_about(self):
        line = "Thrym laughs at the bride, but Thor is furious."
        scene = {"narration": line, "duration": 5, "timeline": [],
                 "actors": [{"id": "thor"}, {"id": "thrym"}]}
        performance.cue(scene, timed(line))
        emotes = [(a["who"], a["emotion"], a["t"]) for a in scene["timeline"]]
        self.assertEqual([("thrym", "laughing", 0.55), ("thor", "angry", 3.0)], emotes)

    def test_a_pronoun_keeps_the_last_one_named_and_a_lone_actor_reacts(self):
        line = "Thor reaches for his hammer. He gasps."
        scene = {"narration": line, "duration": 5, "timeline": [], "actors": [{"id": "thor"}, {"id": "loki"}]}
        performance.cue(scene, timed(line))
        self.assertEqual([("thor", "shock")], [(a["who"], a["emotion"]) for a in scene["timeline"]])
        alone = {"narration": "The hall falls silent in horror.", "duration": 4, "timeline": [],
                 "actors": [{"id": "freyja"}]}
        performance.cue(alone, timed(alone["narration"]))
        self.assertEqual("freyja", alone["timeline"][0]["who"])

    def test_a_character_who_speaks_moves_their_mouth_from_the_speech_verb(self):
        line = "Loki explains that the bride has not eaten for eight days."
        scene = {"narration": line, "duration": 5, "timeline": [], "actors": [{"id": "thor"}, {"id": "loki"}]}
        performance.cue(scene, timed(line))
        self.assertEqual(("loki", 0.85), (scene["speaker"], scene["speaker_from"]))
        unnamed = {"narration": "The gods gather and argue.", "duration": 4, "timeline": [],
                   "actors": [{"id": "thor"}, {"id": "loki"}]}
        performance.cue(unnamed, timed(unnamed["narration"]))
        self.assertNotIn("speaker", unnamed, "nobody named, nobody lip-syncs")
        relative = {"narration": "Thor has no weapon against the giants who threaten the gods.", "duration": 4,
                    "timeline": [], "actors": [{"id": "thor"}]}
        performance.cue(relative, timed(relative["narration"]))
        self.assertNotIn("speaker", relative, "the giants threaten, not Thor")


if __name__ == "__main__":
    unittest.main()


class EyelineTests(unittest.TestCase):
    def scene(self, camera):
        return {"duration": 6.0, "props": [{"id": "rack", "kind": "weapon-rack"}], "actors": [{"id": "thor"}],
                "camera": camera, "timeline": [{"t": 2.0, "do": "look-at", "who": "thor", "target": "rack"}]}

    def test_a_look_at_an_unseen_object_cuts_to_it_and_back(self):
        scene = self.scene([{"t": 0, "shot": "wide"}, {"t": 1.5, "shot": "medium", "on": "thor"}])
        performance.show_what_they_see(scene, [])
        self.assertEqual([(2.6, "rack"), (4.4, "thor")], [(k["t"], k.get("on")) for k in scene["camera"][2:]])

    def test_no_cut_when_the_object_is_already_shown_or_the_shot_is_wide(self):
        for camera in ([{"t": 0, "shot": "wide"}], [{"t": 0, "shot": "medium", "on": "thor"}, {"t": 3, "shot": "close", "on": "rack"}]):
            scene = self.scene(list(camera))
            performance.show_what_they_see(scene, [])
            self.assertEqual(camera, scene["camera"])
