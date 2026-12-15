"""The host shots, pauses, moves and cuts the compiler plans (docs/plan-host-natural-narration.md parts 1e, 2b, 3, 4)."""
import unittest

import compile_topic as ct
import shot_pacing
import sound


def host(sid, text, **fields):
    return {"id": sid, "narration": text, "duration": 3.0, "hold": 0.4, "host": {"framing": "medium", **fields}}


def photo(sid, text, **fields):
    return {"id": sid, "narration": text, "duration": 3.0, "hold": 0.4, "transition_in": "leak",
            "photo": {"src": "images/commons/x.jpg", "move": "push-in", **fields}}


class HostFramingTest(unittest.TestCase):
    """docs/plan-video-quality-wave3.md A3: a host shot left without a framing takes one from its place in the story."""

    def bare(self, sid, text):
        return {"id": sid, "narration": text, "duration": 3.0, "hold": 0.4, "host": {}}

    def test_role_picks_the_framing_and_screen_shows_the_last_picture(self):
        scenes = [self.bare("a", "What happened that night?"), photo("p", "A plane on the tarmac."),
                  self.bare("b", "Nobody knew."), self.bare("c", "And then the phone rang.")]
        ct.plan_host_shots(scenes, {"a": "cold_open"})
        framings = [s["host"]["framing"] for s in scenes if "host" in s]
        self.assertEqual(framings[0], "close")
        self.assertEqual(framings[1], "screen")
        self.assertEqual(scenes[2]["host"]["screen"]["photo"]["src"], "images/commons/x.jpg")
        self.assertNotEqual(framings[1], framings[2])

    def test_screen_falls_back_when_there_is_no_picture(self):
        scenes = [self.bare("a", "One."), self.bare("b", "Two."), self.bare("c", "Three.")]
        ct.plan_host_shots(scenes)
        framings = [s["host"]["framing"] for s in scenes]
        self.assertNotIn("screen", framings)
        self.assertTrue(all(a != b for a, b in zip(framings, framings[1:])))

    def test_framings_are_the_animators(self):
        self.assertEqual(set(ct.HOST_FRAMINGS), {"wide", "medium", "close", "screen", "angle"})


class HostShotsTest(unittest.TestCase):
    def test_framing_and_gesture_never_repeat_and_she_glances_to_the_picture(self):
        scenes = [host("a", "So how did it start?", gesture="open"), host("b", "It started with a line."),
                  photo("p", "A long border."), host("c", "And it never ended.", gesture="none")]
        ct.plan_host_shots(scenes)
        framings = [s["host"]["framing"] for s in scenes if s.get("host")]
        self.assertNotEqual(framings[0], framings[1])
        self.assertEqual(scenes[0]["host"]["gesture"], "shrug")
        self.assertNotEqual(scenes[0]["host"]["gesture"], scenes[1]["host"]["gesture"])
        self.assertFalse(scenes[0]["host"]["hand_over"])
        self.assertTrue(scenes[1]["host"]["hand_over"])
        self.assertEqual(scenes[3]["host"]["gesture"], "none")

    def test_too_much_host_is_noted(self):
        scenes = [host(f"h{i}", "A line.") for i in range(4)] + [photo("p", "A picture.")]
        self.assertTrue(any("host is on screen 12 s of 15 s" in note and "4 of 5 shots" in note
                            for note in ct.plan_host_shots(scenes)))
        self.assertEqual(ct.plan_host_shots([host("h", "A line.")] + [photo(f"p{i}", "x") for i in range(4)]), [])

    def test_a_gesture_in_more_than_one_host_shot_in_three_is_noted(self):
        scenes = []
        for i in range(6):
            scenes += [host(f"h{i}", "In 1971 it began.", gesture="count" if i % 2 else "shrug"), photo(f"p{i}", "x")]
        notes = ct.plan_host_shots(scenes)
        self.assertTrue(any('gestures "count" in 3 of 6 host shots' in n for n in notes), notes)
        varied = [host(f"h{i}", "A line.", gesture=g) for i, g in enumerate(("count", "shrug", "point", "chop", "calm", "both"))]
        self.assertFalse(any("1 shot in 3" in n for n in ct.plan_host_shots(varied)))

    def test_gestures_follow_the_line(self):
        self.assertEqual(ct.host_gesture_for("Why Kashmir?"), "shrug")
        self.assertEqual(ct.host_gesture_for("93,000 men surrendered"), "count")
        self.assertEqual(ct.host_gesture_for("Look at this map"), "point")
        self.assertEqual(ct.host_gesture_for("The bomb changed everything for both sides"), "chop")
        self.assertEqual(ct.host_gesture_for("Read that again."), "calm")


class PauseTest(unittest.TestCase):
    def test_holds_are_capped_and_the_line_after_a_chapter_card_leads_in(self):
        card = {"id": "chapter-2", "narration": "", "duration": ct.CHAPTER_CARD, "card": {"chapter": True}}
        scenes = [photo("a", "One.", hold=0), photo("b", "Two."), card, photo("c", "Three."), host("d", "Four."),
                  {"id": "end", "narration": "Bye", "duration": 5, "card": {"calm": True}}]
        scenes[0]["hold"], scenes[1]["hold"], scenes[4]["hold"] = 1.2, 1.2, 2.0
        ct.apply_pause_rules(scenes)
        self.assertEqual(scenes[0]["hold"], ct.LINE_HOLD)
        self.assertEqual(scenes[1]["hold"], ct.BIG_HOLD)
        self.assertEqual(scenes[3]["voice_lead"], ct.CHAPTER_LEAD)
        self.assertEqual(scenes[4]["hold"], ct.FINAL_HOLD)  # the final blow keeps a longer hold, at most 0.8 s
        self.assertLessEqual(ct.FINAL_HOLD, 0.8)
        self.assertLessEqual(ct.LINE_HOLD, 0.25)
        self.assertLessEqual(ct.CHAPTER_CARD, 1.2)  # wave 3 B2
        self.assertLessEqual(ct.SERIES_CARD, 1.5)

    def test_a_host_shot_after_a_chapter_card_keeps_its_voice_on_the_picture(self):
        scenes = [{"id": "chapter-1", "narration": "", "duration": 2.2, "card": {"chapter": True}}, host("h", "Hi.")]
        ct.apply_pause_rules(scenes)
        self.assertNotIn("voice_lead", scenes[1])

    def test_one_picture_for_too_long_is_noted(self):
        long = photo("long", "words " * 20)
        long["duration"] = 6.3
        self.assertTrue(any("long: one picture for 6.3 s" in note for note in ct.apply_pause_rules([long])))


class MovesTest(unittest.TestCase):
    def test_moves_follow_the_line_and_never_repeat(self):
        scenes = [photo("a", "93,000 soldiers surrendered in Dhaka."), photo("b", "Refugees crossed the border."),
                  photo("c", "Then the missiles came."), photo("d", "Nobody slept."), photo("e", "Nobody spoke.")]
        ct.plan_moves(scenes, {})
        moves = [s["photo"]["move"] for s in scenes]
        self.assertEqual(moves[0], "pull-out")
        self.assertEqual(scenes[0]["photo"]["peak_word"], "93,000")
        self.assertIn(moves[1], ("pan-left", "pan-right"))
        self.assertEqual(moves[2], "punch-in")
        self.assertTrue(all(a != b for a, b in zip(moves, moves[1:])))

    def test_one_punch_in_every_15_seconds(self):
        scenes = [photo(f"p{i}", "The bomb test.") for i in range(4)]
        ct.plan_moves(scenes, {})
        self.assertEqual(sum(s["photo"]["move"] == "punch-in" for s in scenes), 1)

    def test_written_moves_are_kept(self):
        scenes = [photo("a", "93,000 surrendered.")]
        ct.plan_moves(scenes, {"a": {"move": "pan-left"}})
        self.assertEqual(scenes[0]["photo"]["move"], "push-in")
        self.assertNotIn("peak_word", scenes[0]["photo"])

    def test_transitions_by_meaning_with_a_leak_on_every_jump_in_time(self):
        scenes = [photo("a", "In 1965, war came."), photo("b", "It lasted weeks."), photo("c", "Then Tashkent."),
                  photo("d", "Peace."), photo("e", "In 1971, a new war."), photo("f", "Then a surrender."),
                  photo("g", "Again."), photo("h", "And again."), photo("i", "By 1998, a bomb.")]
        ct.plan_moves(scenes, {})
        kinds = [s["transition_in"] for s in scenes[1:]]
        self.assertEqual(kinds[:3], ["cut", "whip", "cut"])
        self.assertEqual(kinds[3], "leak")  # 1971 is a jump in time: it always gets the leak
        self.assertEqual(kinds[4], "cut")  # a whip waits three shots after any other transition
        self.assertEqual(kinds[-1], "leak")

    def test_at_most_six_leaks_and_none_at_a_host_shot(self):
        scenes = [photo(f"p{year}", f"In {year}, it changed.") for year in range(1950, 1960)]
        scenes.insert(3, host("h", "In 2024, I went there."))
        ct.plan_moves(scenes, {})
        kinds = [s["transition_in"] for s in scenes[1:]]
        self.assertEqual(kinds.count("leak"), ct.MAX_LEAKS)
        self.assertEqual(scenes[3]["transition_in"], "cut")
        self.assertEqual(scenes[4]["transition_in"], "cut")
        self.assertEqual(ct.plan_moves([photo("a", "In 1990."), photo("b", "Ten years later, a trial.")], {}), [])

    def test_a_leak_is_not_only_for_two_photos_in_a_row(self):
        scenes = [photo("a", "In 1947, the line was drawn."),
                  {"id": "m", "narration": "By 1971 it had moved.", "duration": 4, "map": {"camera": {}}}]
        ct.plan_moves(scenes, {})
        self.assertEqual(scenes[1]["transition_in"], "leak")

    def test_the_last_chapter_dips_to_black(self):
        scenes = [{"id": "chapter-1", "card": {"chapter": True}, "transition_in": "dissolve", "narration": ""},
                  photo("a", "One."),
                  {"id": "chapter-2", "card": {"chapter": True}, "transition_in": "dissolve", "narration": ""}]
        ct.plan_moves(scenes, {})
        self.assertEqual(scenes[0]["transition_in"], "dissolve")
        self.assertEqual(scenes[2]["transition_in"], "fade-black")

    def test_a_whoosh_only_on_whips_and_punch_ins(self):
        whip = {"id": "w", "duration": 3, "transition_in": "whip", "narration": "", "photo": {"move": "push-in"}}
        punch = {"id": "p", "duration": 3, "narration": "", "photo": {"move": "punch-in", "peak": 1.0}}
        plain = {"id": "q", "duration": 3, "narration": "", "photo": {"move": "push-in"}}
        self.assertIn((0.0, "whoosh"), sound.cues(whip))
        self.assertIn((0.9, "whoosh"), sound.cues(punch))
        self.assertEqual(sound.cues(plain), [])
        self.assertEqual(sound.cues({"id": "story", "duration": 3, "transition_in": "whip", "narration": ""}), [])


class ScriptTest(unittest.TestCase):
    def topic(self, lines, role="chapter"):
        return {"chapters": [{"id": "c", "role": role, "beats": [{"id": f"b{i}", "say": s} for i, s in enumerate(lines)]}]}

    def test_short_lines_textbook_phrases_and_talking_to_the_viewer(self):
        notes = ct.script_notes(self.topic(["Bangladesh was born.", "Short one.", "Two.", "Three.", "Four."]))
        self.assertTrue(any("no line says" in note for note in notes))
        self.assertTrue(any('"was born"' in note for note in notes))
        self.assertTrue(any("five short lines" in note for note in notes))
        self.assertEqual(ct.script_notes(self.topic(["Now you know why we still argue about it, and why it matters."])), [])


class CutTest(unittest.TestCase):
    def test_no_cut_right_after_the(self):
        spoken = shot_pacing.word_starts({"narration": "At Simla, the Line of Control replaced the old ceasefire line between them."})
        cuts = shot_pacing.boundaries(spoken, 6.0, count=2)
        self.assertNotEqual(spoken[cuts[0] - 1][1].lower(), "the")


if __name__ == "__main__":
    unittest.main()
