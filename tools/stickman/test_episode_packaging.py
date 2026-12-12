from pathlib import Path
import unittest
from unittest.mock import patch

import episode_packaging
import remotion_render
import sound


def scene(sid, pattern=None, key_t=2.0, duration=6.0):
    out = {"id": sid, "duration": duration, "setting": {"id": "norse-hall", "time": "day"}, "timeline": []}
    if pattern:
        out["key"] = {"t": key_t, "pattern": pattern, "word": "x"}
        out["timeline"] = [{"t": key_t - 0.7, "do": "strike", "who": "thor", "duration": 1.2},
                           {"t": key_t, "do": "knock-back", "who": "thrym"}]
    return out


class PackagingTests(unittest.TestCase):
    def test_the_video_opens_on_its_most_dramatic_moment(self):
        scenes = [scene("s1"), scene("s2", "handover"), scene("s3", "strike", key_t=3.0), scene("s4", "eat")]
        episode_packaging.package(scenes, "The Day Thor Lost His Hammer")
        hook = scenes[0]
        self.assertEqual(("hook", "s3"), (hook["id"], hook["replay"]["scene"]))
        self.assertEqual(round(3.0 - episode_packaging.HOOK_LEAD, 2), hook["replay"]["from"], "the blow lands inside the hook")
        self.assertEqual("fade-white", scenes[1]["transition_in"])
        self.assertIn("thunder", [name for _, name in sound.cues(hook)], "the hook carries the climax's sounds")

    def test_every_video_ends_on_a_bright_card_and_calm_stories_get_no_hook(self):
        scenes = [scene("s1"), scene("s2")]
        episode_packaging.package(scenes, "A Quiet Tale")
        self.assertEqual(["s1", "s2", "end"], [s["id"] for s in scenes])
        self.assertEqual("A Quiet Tale", scenes[-1]["card"]["title"])


    def test_stories_drop_intro_cards_and_name_titles_unless_asked(self):
        for format_, kept in (("story", False), ("explainer", True)):
            episode = {"format": format_, "scenes": [
                {"id": "s1", "character_titles": [{"name": "VISHNU"}],
                 "intros": [{"type": "intro", "person": "vishnu", "name": "Vishnu", "role": "preserver god"}]}]}
            episode_packaging.drop_name_labels(episode)
            self.assertEqual(kept, "intros" in episode["scenes"][0])
        episode = {"format": "story", "scenes": [{"id": "s1", "intros": [{"person": "vishnu"}]}]}
        with patch("ai_episode.local_settings", return_value={"STORY_NAME_CARDS": "1"}):
            episode_packaging.drop_name_labels(episode)
        self.assertIn("intros", episode["scenes"][0])

    def test_stories_draw_no_headline_boxes_but_keep_them_for_sound(self):
        episode = {"format": "story", "scenes": [
            {"id": "s1", "sequence": {"id": "s1", "headline": "CHURN THE OCEAN", "subline": "x", "headline_at": "s1"}}]}
        with patch("ai_episode.local_settings", return_value={}):
            shown = episode_packaging.without_headlines(episode)
        self.assertEqual({"id": "s1"}, shown["scenes"][0]["sequence"])
        self.assertEqual("CHURN THE OCEAN", episode["scenes"][0]["sequence"]["headline"])
        with patch("ai_episode.local_settings", return_value={"STORY_HEADLINES": "1"}):
            self.assertIn("headline", episode_packaging.without_headlines(episode)["scenes"][0]["sequence"])

    def test_story_preserves_the_establishing_image_and_voices_the_question_card(self):
        opening = scene("s1", "fall")
        opening["actors"] = [{"id": "hero"}, {"id": "companion", "pose": "lie"}]
        opening["character_titles"] = [{"name": "Hero"}]
        episode = {"scenes": [opening, scene("s2", "strike")]}
        question = "If heaven asked you to abandon someone who trusted you, what would you do?"
        episode_packaging.package_story(episode, "A Quiet Tale", question)

        self.assertEqual(["s1", "s2", "end"], [item["id"] for item in episode["scenes"]])
        self.assertEqual("A Quiet Tale", episode["title"])
        self.assertEqual("story", episode["format"])
        self.assertNotIn("character_titles", opening)
        self.assertEqual([], opening["timeline"])
        self.assertEqual("stand", opening["actors"][1]["pose"])
        self.assertEqual(question, episode["scenes"][-1]["narration"])
        self.assertEqual({"title": question, "calm": True}, episode["scenes"][-1]["card"])

    def test_chapter_one_card_follows_the_series_line_even_when_lines_split_into_scenes(self):
        ids = ["s1", "s2a", "s2b", "s3", "s4", "s5", "s6a", "s6b", "s7", "s8", "s9", "s10"]
        episode = {"scenes": [{"id": i, "narration": i, "duration": 3, "transition_in": "dissolve"} for i in ids]}
        episode_packaging.package_story(
            episode, "T", None, chapters=[{"name": "A Garland", "beats": 10}, {"name": "B", "beats": 2}], hook_beats=8,
        )
        order = [s["id"] for s in episode["scenes"]]
        self.assertEqual("s8", order[order.index("chapter-1") - 1], "the series line is the last hook beat")
        self.assertEqual("s9", order[order.index("chapter-1") + 1])

    def test_chapter_cards_carry_their_number_for_the_card_to_draw(self):
        episode = {"scenes": [{"id": f"s{i}", "narration": "x", "duration": 3, "transition_in": "dissolve"} for i in range(1, 7)]}
        episode_packaging.package_story(
            episode, "T", None, chapters=[{"name": "First", "beats": 3}, {"name": "Second", "beats": 3}], hook_beats=1,
        )
        cards = [s["card"] for s in episode["scenes"] if s.get("card", {}).get("chapter")]
        self.assertEqual([1, 2], [card["number"] for card in cards])
        self.assertEqual(["1. First", "2. Second"], [card["title"] for card in cards])

    def test_stories_open_cold_without_a_title_box_unless_asked(self):
        episode = {"format": "story", "title": "Why the Gods Needed Their Greatest Enemies", "scenes": [{"id": "s1"}]}
        with patch("ai_episode.local_settings", return_value={}):
            self.assertNotIn("title", episode_packaging.without_headlines(episode))
        with patch("ai_episode.local_settings", return_value={"STORY_TITLE_CARD": "1"}):
            self.assertIn("title", episode_packaging.without_headlines(episode))
        self.assertIn("title", episode, "the title stays in the episode for the metadata")

    def test_a_table_left_behind_after_the_garland_was_lifted_is_removed(self):
        scene = {"id": "s10", "actors": [{"id": "indra", "holding": "garland"}],
                 "props": [{"id": "stand", "kind": "table"}, {"id": "garland", "kind": "garland"}],
                 "timeline": [], "camera": [{"t": 0, "shot": "medium"}]}
        remotion_render.drop_stray_stands(scene)
        self.assertEqual(["garland"], [p["id"] for p in scene["props"]])
        used = {"id": "s9", "actors": [], "props": [{"id": "stand", "kind": "table"},
                                                    {"id": "thing", "kind": "garland", "on": "stand"}],
                "timeline": [], "camera": []}
        remotion_render.drop_stray_stands(used)
        self.assertEqual(["stand", "thing"], [p["id"] for p in used["props"]])

    def test_carried_furniture_is_not_continued_into_a_line_that_does_not_use_it(self):
        import director
        previous = {"actors": [], "timeline": [], "camera": [],
                    "props": [{"id": "stand", "kind": "table"}, {"id": "thing", "kind": "garland", "on": "stand"}]}
        scene = {"actors": [{"id": "indra"}], "timeline": [], "camera": [], "props": []}
        director.continue_scene(scene, previous, {})
        self.assertEqual(["thing"], [p["id"] for p in scene["props"]])

    def test_a_rejected_scene_keeps_its_place_and_people_under_an_establishing_frame(self):
        scene = {"id": "s6a", "setting": {"id": "milk-ocean"}, "actors": [{"id": "indra"}], "timeline": [{"do": "x"}],
                 "camera": [{"t": 0, "shot": "medium", "on": "indra", "follow": True}], "transition_in": "continue"}
        remotion_render.establishing_only(scene)
        self.assertEqual("milk-ocean", scene["setting"]["id"])
        self.assertEqual([{"t": 0, "shot": "establishing"}], scene["camera"])
        self.assertEqual("dissolve", scene["transition_in"])
        self.assertEqual("indra", scene["actors"][0]["id"])

    def test_export_keeps_the_10_mbps_picture_and_encodes_192_kbps_aac(self):
        render = (Path(__file__).resolve().parents[1] / "animator" / "render.ts").read_text()
        self.assertIn('codec: "h264", videoBitrate: "10M"', render)
        args = remotion_render.mux_args("ffmpeg", "picture.mp4", "sound.wav", "loudnorm", "out.mp4")
        for option, value in {"-c:v": "copy", "-c:a": "aac", "-b:a": "192k"}.items():
            self.assertEqual(value, args[args.index(option) + 1])


if __name__ == "__main__":
    unittest.main()
