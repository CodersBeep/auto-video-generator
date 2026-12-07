import unittest

import mood


def scene(sid, line, place="mount-meru", time="day", **setting):
    return {"id": sid, "narration": line, "setting": {"id": place, "time": time, **setting}, "actors": []}


class MoodTests(unittest.TestCase):
    def test_lines_pick_the_mood_they_describe(self):
        self.assertEqual(mood.choose("A curse of darkness fell on the gods.", "mount-meru"), "dread")
        self.assertEqual(mood.choose("Brahma blessed him with a divine boon.", "mount-meru"), "sacred")
        self.assertEqual(mood.choose("Before creation the cosmos was a void.", "mount-meru"), "cosmic")

    def test_daylight_stays_when_the_line_asks_for_it(self):
        self.assertEqual(mood.choose("At noon the sun was bright overhead.", "village"), "day")
        self.assertEqual(mood.choose("Night fell over the camp.", "village"), "night")
        self.assertEqual(mood.choose("At dawn the sun rose.", "village"), "dawn")

    def test_myth_places_default_to_the_dark_side(self):
        for place in ("riverbank", "forest-dark", "mount-meru", "sky-clouds", "hindu-temple"):
            self.assertNotEqual(mood.choose("They walked on.", place), "day", place)

    def test_a_held_place_keeps_its_mood_without_a_clear_reason(self):
        self.assertEqual(mood.choose("The grief was heavy.", "mount-meru", previous="night"), "night")
        self.assertEqual(mood.choose("A curse of poison and death.", "mount-meru", previous="night"), "dread")

    def test_assign_sets_mood_and_matching_sky_time(self):
        episode = {"tradition": "Indian", "scenes": [
            scene("a", "The poison burned like a curse of death.", "milk-ocean"),
            {"id": "card", "card": {"text": "1"}},
            scene("b", "He prayed and was blessed with a boon.", "hindu-temple"),
        ]}
        mood.assign(episode)
        a, _, b = episode["scenes"]
        self.assertEqual((a["setting"]["mood"], a["setting"]["time"]), ("dread", "night"))
        self.assertEqual((b["setting"]["mood"], b["setting"]["time"]), ("sacred", "dawn"))
        self.assertNotIn("mood", episode["scenes"][1].get("setting", {}))

    def test_assign_respects_a_mood_the_director_chose_and_skips_unmythic_episodes(self):
        episode = {"tradition": "Greek", "scenes": [scene("a", "A curse.", mood="day")]}
        mood.assign(episode)
        self.assertEqual(episode["scenes"][0]["setting"]["mood"], "day")
        plain = {"scenes": [scene("a", "A curse of death.")]}
        mood.assign(plain)
        self.assertNotIn("mood", plain["scenes"][0]["setting"])


if __name__ == "__main__":
    unittest.main()
