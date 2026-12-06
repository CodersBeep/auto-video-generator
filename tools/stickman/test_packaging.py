from pathlib import Path
import unittest
from unittest.mock import patch

import packaging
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
        packaging.package(scenes, "The Day Thor Lost His Hammer")
        hook = scenes[0]
        self.assertEqual(("hook", "s3"), (hook["id"], hook["replay"]["scene"]))
        self.assertEqual(round(3.0 - packaging.HOOK_LEAD, 2), hook["replay"]["from"], "the blow lands inside the hook")
        self.assertEqual("fade-white", scenes[1]["transition_in"])
        self.assertIn("thunder", [name for _, name in sound.cues(hook)], "the hook carries the climax's sounds")

    def test_every_video_ends_on_a_bright_card_and_calm_stories_get_no_hook(self):
        scenes = [scene("s1"), scene("s2")]
        packaging.package(scenes, "A Quiet Tale")
        self.assertEqual(["s1", "s2", "end"], [s["id"] for s in scenes])
        self.assertEqual("A Quiet Tale", scenes[-1]["card"]["title"])


    def test_stories_drop_intro_cards_and_name_titles_unless_asked(self):
        for format_, kept in (("story", False), ("explainer", True)):
            episode = {"format": format_, "scenes": [
                {"id": "s1", "character_titles": [{"name": "VISHNU"}],
                 "intros": [{"type": "intro", "person": "vishnu", "name": "Vishnu", "role": "preserver god"}]}]}
            packaging.drop_name_labels(episode)
            self.assertEqual(kept, "intros" in episode["scenes"][0])
        episode = {"format": "story", "scenes": [{"id": "s1", "intros": [{"person": "vishnu"}]}]}
        with patch("ai_episode.local_settings", return_value={"STORY_NAME_CARDS": "1"}):
            packaging.drop_name_labels(episode)
        self.assertIn("intros", episode["scenes"][0])

    def test_stories_draw_no_headline_boxes_but_keep_them_for_sound(self):
        episode = {"format": "story", "scenes": [
            {"id": "s1", "sequence": {"id": "s1", "headline": "CHURN THE OCEAN", "subline": "x", "headline_at": "s1"}}]}
        with patch("ai_episode.local_settings", return_value={}):
            shown = packaging.without_headlines(episode)
        self.assertEqual({"id": "s1"}, shown["scenes"][0]["sequence"])
        self.assertEqual("CHURN THE OCEAN", episode["scenes"][0]["sequence"]["headline"])
        with patch("ai_episode.local_settings", return_value={"STORY_HEADLINES": "1"}):
            self.assertIn("headline", packaging.without_headlines(episode)["scenes"][0]["sequence"])

    def test_story_preserves_the_establishing_image_and_voices_the_question_card(self):
        opening = scene("s1", "fall")
        opening["actors"] = [{"id": "hero"}, {"id": "companion", "pose": "lie"}]
        opening["character_titles"] = [{"name": "Hero"}]
        episode = {"scenes": [opening, scene("s2", "strike")]}
        question = "If heaven asked you to abandon someone who trusted you, what would you do?"
        packaging.package_story(episode, "A Quiet Tale", question)

        self.assertEqual(["s1", "s2", "end"], [item["id"] for item in episode["scenes"]])
        self.assertEqual("A Quiet Tale", episode["title"])
        self.assertEqual("story", episode["format"])
        self.assertNotIn("character_titles", opening)
        self.assertEqual([], opening["timeline"])
        self.assertEqual("stand", opening["actors"][1]["pose"])
        self.assertEqual(question, episode["scenes"][-1]["narration"])
        self.assertEqual({"title": question, "calm": True}, episode["scenes"][-1]["card"])

    def test_export_keeps_the_10_mbps_picture_and_encodes_192_kbps_aac(self):
        render = (Path(__file__).resolve().parents[1] / "animator" / "render.ts").read_text()
        self.assertIn('codec: "h264", videoBitrate: "10M"', render)
        args = remotion_render.mux_args("ffmpeg", "picture.mp4", "sound.wav", "loudnorm", "out.mp4")
        for option, value in {"-c:v": "copy", "-c:a": "aac", "-b:a": "192k"}.items():
            self.assertEqual(value, args[args.index(option) + 1])


if __name__ == "__main__":
    unittest.main()
