"""Wave 3 D6 and E1: the timeline strip on chapter cards, and chapter cards that vary their look."""
import copy
import unittest

import compile_topic


def topic():
    beat = lambda bid, say, show: {"id": bid, "say": say, "show": show}
    kashmir = {"type": "map", "view": "region:Jammu and Kashmir", "zoom_from": "country:India"}
    return {
        "version": 2,
        "meta": {"id": "wars", "title": "Four wars", "publish_at": "2027-01-10T18:30:00+05:30",
                 "youtube": {"title": "Four wars"}, "timeline_strip": ["1947", "1965", "1971", "1999"]},
        "chapters": [
            {"id": "open", "role": "cold_open", "beats": [beat("o1", "It began with a border.", kashmir)]},
            {"id": "c1", "title": "Partition", "role": "chapter", "year": "1947",
             "beats": [beat("a1", "The raiders came over the hills into Kashmir.", kashmir)]},
            {"id": "c2", "title": "Second war", "role": "chapter", "year": "1971",
             "beats": [beat("b1", "The next war came over the same hills.", kashmir)]},
            {"id": "c3", "title": "Kargil", "role": "chapter", "card_style": "dark",
             "beats": [beat("k1", "Then the soldiers climbed the peaks of Kargil.", kashmir)]},
            {"id": "end", "role": "end", "beats": [{"id": "q", "say": "Will it end?"}]},
        ],
    }


class ChapterLooksTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, checked = compile_topic.schema_check(copy.deepcopy(topic()))
        episode, _ = compile_topic.compile_topic(checked, stage=False)
        cls.cards = {s["id"]: s["card"] for s in episode["scenes"] if (s.get("card") or {}).get("chapter")}

    def test_the_strip_lights_each_chapters_year_and_slides_on_from_the_last(self):
        self.assertEqual(self.cards["chapter-c1"]["era"], {"years": ["1947", "1965", "1971", "1999"], "current": 0})
        self.assertEqual(self.cards["chapter-c2"]["era"]["current"], 2)
        self.assertEqual(self.cards["chapter-c2"]["era"]["from"], 0)
        # A chapter with no year of its own keeps the last one lit.
        self.assertEqual(self.cards["chapter-c3"]["era"]["current"], 2)
        self.assertNotIn("from", self.cards["chapter-c3"]["era"])

    def test_cards_vary_and_a_written_style_is_kept(self):
        self.assertEqual(self.cards["chapter-c1"]["style"], "map")
        self.assertEqual(self.cards["chapter-c2"]["style"], "dark")  # never the same look twice in a row
        self.assertEqual(self.cards["chapter-c3"]["style"], "dark")  # written by the topic

    def test_rotation_prefers_a_picture_to_open_on(self):
        scenes = [{"id": "chapter-a", "card": {"chapter": True, "style": "dark"}},
                  {"id": "p", "photo": {"src": "x.jpg"}}, {"id": "m", "map": {}},
                  {"id": "chapter-b", "card": {"chapter": True, "style": "dark"}}, {"id": "h", "host": {}},
                  {"id": "chapter-c", "card": {"chapter": True, "style": "dark"}}, {"id": "m2", "map": {}}]
        compile_topic.rotate_chapter_cards(scenes)
        self.assertEqual([scenes[i]["card"]["style"] for i in (0, 3, 5)], ["footage", "dark", "map"])

    def test_a_year_off_the_strip_is_refused(self):
        broken = topic()
        broken["chapters"][1]["year"] = "1948"
        problems, _ = compile_topic.schema_check(broken)
        self.assertTrue(any("1948" in problem for problem in problems))


if __name__ == "__main__":
    unittest.main()


class EndScreenTest(unittest.TestCase):
    def scenes(self):
        return [{"id": "o1", "photo": {"src": "a.jpg"}},
                {"id": "chapter-c1", "card": {"chapter": True}}, {"id": "p1", "photo": {"src": "b.jpg"}},
                {"id": "h1", "host": {}}, {"id": "c1", "clip": {"src": "c.mp4"}}, {"id": "h2", "host": {}},
                {"id": "end", "duration": 5.0, "card": {"title": "Will it end?", "calm": True}}]

    def test_the_ending_holds_the_last_picture_of_the_final_chapter_and_leaves_end_screen_space(self):
        scenes, notes = self.scenes(), []
        compile_topic.end_screen(scenes, {"meta": {}}, notes)
        card = scenes[-1]["card"]
        self.assertEqual(card["picture"], "c1")
        self.assertTrue(card["end_screen"])
        self.assertEqual(card["pointer"], compile_topic.NEXT_LINE)
        self.assertGreaterEqual(scenes[-1]["duration"], compile_topic.END_SCREEN)

    def test_a_written_picture_and_next_title_are_used_and_off_keeps_the_plain_card(self):
        scenes = self.scenes()
        compile_topic.end_screen(scenes, {"meta": {"end_screen": {"picture": "p1", "next": "The Kargil War"}}}, [])
        self.assertEqual(scenes[-1]["card"]["picture"], "p1")
        self.assertIn("The Kargil War", scenes[-1]["card"]["pointer"])
        scenes, notes = self.scenes(), []
        compile_topic.end_screen(scenes, {"meta": {"end_screen": {"picture": "nowhere"}}}, notes)
        self.assertEqual(scenes[-1]["card"]["picture"], "c1")
        self.assertTrue(notes)
        scenes = self.scenes()
        compile_topic.end_screen(scenes, {"meta": {"end_screen": {"off": True}}}, [])
        self.assertNotIn("end_screen", scenes[-1]["card"])
