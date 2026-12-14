"""The writer's check on the mix of pictures (docs/plan-video-quality-wave3.md A1, A2 and D1)."""
import json
import unittest
from pathlib import Path

import topic_timing

TOPICS = Path(__file__).parent / "topics"


class MixTest(unittest.TestCase):
    def test_ic814_is_told_the_host_share_alternation_and_graphic_gaps(self):
        topic = json.loads((TOPICS / "ic-814-kandahar.json").read_text())
        problems, _ = topic_timing.mix_problems(topic)
        self.assertTrue(any(p.startswith("the host is on screen") and "keep her at or under 30%" in p for p in problems))
        self.assertTrue(any("host, evidence, host" in p for p in problems))
        self.assertTrue(any("without a graphic" in p for p in problems))

    def test_mix_problems_reach_the_graphics_check(self):
        topic = json.loads((TOPICS / "ic-814-kandahar.json").read_text())
        problems, _ = topic_timing.graphics_problems(topic)
        self.assertIn(topic_timing.mix_problems(topic)[0][0], problems)

    def test_short_topics_are_left_alone(self):
        self.assertEqual(topic_timing.mix_problems({"meta": {}, "chapters": [{"role": "body", "beats": []}]}), ([], []))

    def test_limits(self):
        self.assertEqual((topic_timing.HOST_SHARE_TARGET, topic_timing.HOST_SHARE_MAX), (0.25, 0.30))
        self.assertEqual(topic_timing.GRAPHIC_EVERY, 5)


if __name__ == "__main__":
    unittest.main()


class SecondPictureTest(unittest.TestCase):
    def test_a_long_line_on_one_photo_gets_a_note(self):
        topic = json.loads((TOPICS / "ic-814-kandahar.json").read_text())
        beat = next(beat for chapter in topic["chapters"] if chapter.get("role") not in ("cold_open", "end")
                    for beat in chapter["beats"] if len(topic_timing.show_list(beat)) > 1
                    and topic_timing.show_list(beat)[0].get("type") in ("photo", "clip"))
        beat["say"] = " ".join(["The hijackers kept the passengers waiting on the tarmac."] * 2)
        first = topic_timing.show_list(beat)[0]
        first.pop("marks", None)
        beat.pop("pictures", None)
        if "shows" in beat:
            beat["shows"] = [first]
        else:
            beat["show"] = first
        notes = topic_timing.second_picture_notes(topic)
        self.assertTrue(any(note.startswith(f"beat {beat['id']}: one ") and "second picture" in note for note in notes))

    def test_aim(self):
        self.assertEqual(topic_timing.SECOND_PICTURE_AFTER, 4.0)
        self.assertEqual(topic_timing.SHOT_AIM, (1.9, 2.4))


class ChapterAidTest(unittest.TestCase):
    def test_a_chapter_without_marks_or_a_map_for_its_places_gets_a_note(self):
        chapter = {"id": "c1", "title": "The border", "role": "chapter", "beats": [
            {"id": "b1", "say": "The raiders crossed from Lahore toward Srinagar.", "show": {"type": "photo",
                                                                                             "search": "raiders"}}]}
        notes = topic_timing.chapter_aid_notes({"chapters": [chapter]})
        self.assertTrue(any("no marked photo" in note for note in notes))
        self.assertTrue(any("Lahore" in note and "no map" in note for note in notes))
        chapter["beats"][0]["show"]["marks"] = [{"kind": "circle", "at": [0.5, 0.5]}]
        chapter["beats"].append({"id": "b2", "say": "Here.", "show": {"type": "map", "view": "country:India"}})
        self.assertEqual(topic_timing.chapter_aid_notes({"chapters": [chapter]}), [])
