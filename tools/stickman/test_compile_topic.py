import copy
import json
import unittest
from pathlib import Path
from unittest.mock import patch

import compile_topic
import explainer_cards as cards
import episode_job
import remotion_render

TOPICS = Path(__file__).resolve().parent / "topics"


def read(name):
    return json.loads((TOPICS / name).read_text(encoding="utf-8"))


def test_headline_dates_use_latest_event_and_exclude_the_headlines_own_publication_date():
    url = "https://example.com/archive"
    headline = {"type": "headline", "date": "25 JUL 2026", "url": url}
    topic = {"chapters": [{"beats": [
        {"id": "opening", "over": [{"type": "stamp", "style": "chip", "date": "26 JUN 1975"}]},
        {"id": "archive", "shows": [{"type": "host"}, headline]},
    ]}], "facts": [{"value": "21 Mar 1977", "source": "https://example.com/events"},
                   {"value": "25 Jul 2026", "source": url}]}

    warnings = compile_topic.headline_date_warnings(topic)
    assert len(warnings) == 1 and "beat archive" in warnings[0] and "1977" in warnings[0]
    headline["retrospective"] = True
    assert compile_topic.headline_date_warnings(topic) == []
    headline["retrospective"] = False
    headline["date"] = "1982-03-21"
    topic["facts"].pop()
    assert compile_topic.headline_date_warnings(topic) == []
    headline["date"] = "1982-03-22"
    assert len(compile_topic.headline_date_warnings(topic)) == 1


class SchemaTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.moon_problems, cls.moon = compile_topic.schema_check(read("moon-south-pole.json"))

    def test_the_worked_example_passes_and_gets_its_defaults(self):
        self.assertEqual(self.moon_problems, [])
        self.assertEqual(self.moon["theme"], "myth-dark")
        self.assertEqual(self.moon["chapters"][0]["beats"][1]["over"], [])

    def test_a_broken_topic_names_every_problem(self):
        found, topic = compile_topic.schema_check(read("broken-example.json"))
        self.assertIsNone(topic)
        text = "\n".join(found)
        for expected in ('at_word "2020" is not a word of say', "say has 4 sentences", "needs a title for its card",
                         "every beat outside the end needs show", "the cold open comes first", "the id b1 is used twice",
                         "ravi is not in the cast"):
            self.assertIn(expected, text)

    def test_narration_delivery_is_optional_and_validated(self):
        raw = read("moon-south-pole.json")
        beat = raw["chapters"][0]["beats"][0]
        beat.update(tone="whisper", intensity=0, pace="quick")
        problems, topic = compile_topic.schema_check(raw)
        self.assertEqual(problems, [])
        self.assertEqual(topic["chapters"][0]["beats"][0]["tone"], "whisper")
        beat.update(tone="angry", intensity=1.01, pace="fast")
        problems, topic = compile_topic.schema_check(raw)
        self.assertIsNone(topic)
        for field in ("tone", "intensity", "pace"):
            self.assertTrue(any(problem.startswith(f"chapters.0.beats.0.{field}:") for problem in problems), problems)

    def test_the_job_check_adds_youtube_rules(self):
        found, _ = episode_job.topic_problems(read("broken-example.json"), draw=False)
        self.assertIn("meta.publish_at 'next friday' is not an ISO 8601 time", found)
        self.assertIn("meta.youtube.title cannot hold < or >", found)


class CompileTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, topic = compile_topic.schema_check(read("moon-south-pole.json"))
        cls.topic = topic
        cls.episode, cls.notes = compile_topic.compile_topic(copy.deepcopy(topic), stage=False)
        cls.scenes = {scene["id"]: scene for scene in cls.episode["scenes"]}

    def test_chapter_cards_are_numbered_with_their_emblems(self):
        cards = [s["card"] for s in self.episode["scenes"] if (s.get("card") or {}).get("chapter")]
        self.assertEqual([(c["number"], c["title"]) for c in cards],
                         [(1, "The crash that taught everything"), (2, "The descent to the Moon"),
                          (3, "Why the south pole matters")])
        self.assertEqual(cards[0]["emblem"], "moon")
        self.assertEqual(self.episode["topic"]["roles"]["chapter-c3"], "legacy")

    def test_the_end_beat_becomes_the_calm_question_card(self):
        end = self.episode["scenes"][-1]
        self.assertEqual(end["id"], "end")
        self.assertTrue(end["card"]["calm"])
        self.assertEqual(end["narration"], "Would you have tried again after the crash?")

    def test_voice_defaults_and_overrides_follow_the_original_beat(self):
        topic = copy.deepcopy(self.topic)
        topic["chapters"][3]["beats"][2].update(tone="whisper", intensity=0, pace="quick")
        topic["chapters"][-1]["beats"][0]["intensity"] = 0.2
        with patch.object(compile_topic, "_env", return_value={"PRAKRITI_DEFAULT_TONE": "empathetic"}):
            episode, _ = compile_topic.compile_topic(topic, stage=False)
        scenes = {scene["id"]: scene for scene in episode["scenes"]}
        serious = {"tone": "serious", "intensity": 0.7, "pace": "slow"}
        ordinary = {"tone": "empathetic", "intensity": 0.4, "pace": "normal"}
        self.assertEqual(scenes["b1"]["voice"], serious)
        self.assertEqual(scenes["b2"]["voice"], serious)
        self.assertEqual(scenes["c1b3"]["voice"], serious)
        self.assertEqual(scenes["c2b2"]["voice"], serious)
        self.assertEqual(scenes["c1b1"]["voice"], ordinary)
        self.assertEqual(scenes["c3b2"]["voice"], ordinary)
        self.assertEqual(scenes["end"]["voice"], {"tone": "calm", "intensity": 0.2, "pace": "slow"})
        self.assertEqual(self.scenes["end"]["voice"], {"tone": "calm", "intensity": 0.6, "pace": "slow"})
        self.assertEqual(scenes["vikram"]["voice"], {"tone": "whisper", "intensity": 0.0, "pace": "quick"})

    def test_authored_picture_slices_keep_the_beats_voice(self):
        raw = read("fast-cuts-sample.json")
        beat = next(beat for chapter in raw["chapters"] for beat in chapter["beats"] if beat.get("shows"))
        beat.update(tone="surprised", intensity=0.8, pace="quick")
        problems, topic = compile_topic.schema_check(raw)
        self.assertEqual(problems, [])
        episode, _ = compile_topic.compile_topic(topic, stage=False)
        parts = [scene for scene in episode["scenes"] if scene.get("sequence", {}).get("group") == beat["id"]]
        self.assertEqual(len(parts), 2)
        self.assertTrue(all(scene["voice"] == {"tone": "surprised", "intensity": 0.8, "pace": "quick"}
                            for scene in parts))

    def test_story_beats_are_staged_in_library_places(self):
        b1 = self.scenes["b1"]
        self.assertEqual(b1["setting"], {"id": "lab", "mood": "night", "time": "night"})
        self.assertEqual([(a["id"], a["at"]) for a in b1["actors"]], [("anika", "center-left"), ("ravi", "center-right")])
        self.assertEqual(b1["camera"][0]["on"], "anika")
        self.assertIn("beat b1: no place 'mission control'; showing lab", self.notes)

    def test_stamps_start_near_their_word_and_numbers_are_split(self):
        stamp = self.scenes["c1b1"]["stamp"]
        self.assertEqual(stamp["at_word"], "2019")
        self.assertLess(stamp["start"], 1.5)
        # The title now sits on the series card, so the cold open's stamp lands on its own word.
        self.assertLess(self.scenes["b1"]["stamp"]["start"], 1.5)
        number = self.scenes["b2"]["number"]
        self.assertEqual((number["value"], number["decimals"], number["unit"], number["layout"]), (2.1, 1, "km", "full"))
        self.assertGreaterEqual(self.scenes["b2"]["duration"], compile_topic.NUMBER_SCENE)

    def test_maps_are_region_map_scenes_and_infographics_stay(self):
        scene = self.scenes["c3b1"]
        self.assertEqual(scene["map"], {"view": "country:India", "zoom_from": "world",
                                        "heading": "Fourth to land, first near the south pole"})
        self.assertNotIn("graphic", scene)
        # Long enough for the zoom from the world to land and the map to be read.
        self.assertGreaterEqual(scene["duration"], 4.0)
        self.assertFalse(any("map component" in note for note in self.notes))
        self.assertNotIn("graphic", self.scenes["c1b2"])
        self.assertEqual([step["text"] for step in self.scenes["c1b2"]["process"]["steps"]][0], "Replay the fall")
        rows = self.scenes["c1b3"]["compare"]["rows"]
        self.assertEqual((rows[0]["left"], rows[0]["right"]), ("500 m by 500 m", "4 km by 2.4 km"))

    def test_the_landing_is_a_process_and_the_lander_a_cutaway(self):
        descent = self.scenes["descent"]["process"]
        self.assertEqual([step["id"] for step in descent["steps"]], ["s1", "s2", "s3", "s4"])
        self.assertEqual(descent["edges"][0], {"from": "s1", "to": "s2", "label": "7.4 km up"})
        starts = [step["start"] for step in descent["steps"]]
        self.assertTrue(all(b - a >= cards.STEP_GAP - 0.005 for a, b in zip(starts, starts[1:])))
        vikram = self.scenes["vikram"]
        self.assertEqual(vikram["cutaway"]["subject"], "lander")
        self.assertEqual(vikram["cutaway"]["parts"][0]["label"], "Pragyan rover")
        self.assertGreaterEqual(vikram["duration"], cards.cutaway_seconds(vikram["cutaway"]))
        self.assertNotIn("actors", {key for key, value in vikram.items() if value})

    def test_a_chapters_last_beat_holds_longer_and_music_starts_on_the_first_shot(self):
        self.assertEqual(self.scenes["c1b3"]["hold"], compile_topic.CHAPTER_END_HOLD)
        self.assertEqual(self.scenes["c1b2"]["hold"], compile_topic.DEFAULT_HOLD)
        self.assertEqual(self.scenes["b1"]["music"], "low")

    def test_the_compiled_episode_draws(self):
        self.assertEqual(compile_topic.drawing_problems(self.episode), [])


class PeopleTest(unittest.TestCase):
    """Stage 4: name cards, quote cards and timelines in the Kashmir example."""

    @classmethod
    def setUpClass(cls):
        problems, topic = compile_topic.schema_check(read("kashmir-1947.json"))
        assert problems == [], problems
        cls.topic = topic
        cls.episode, cls.notes = compile_topic.compile_topic(copy.deepcopy(topic))
        cls.scenes = {scene["id"]: scene for scene in cls.episode["scenes"]}

    def test_the_chapter_draws(self):
        self.assertEqual(compile_topic.drawing_problems(self.episode), [])

    def test_a_name_card_goes_over_the_shot_that_names_the_person(self):
        carrying = [s for s in self.episode["scenes"] if s.get("person")]
        over = next(s["person"] for s in carrying if s["person"]["layout"] == "over")
        self.assertEqual((over["name"], over["portrait"], over["at_word"]), ("Maharaja Hari Singh", "hari-singh", "Maharaja"))
        full = self.scenes["prime-minister"]["person"]
        self.assertEqual((full["layout"], full["portrait"], full["years"]), ("full", "nehru", "1889–1964"))
        self.assertEqual(self.scenes["prime-minister"]["actors"], [])

    def test_a_quote_the_line_reads_appears_as_it_is_spoken(self):
        quote = self.scenes["tryst"]["quote"]
        self.assertEqual((quote["speaker"], quote["portrait"], quote["year"]), ("Jawaharlal Nehru", "nehru", "1947"))
        self.assertTrue(quote["read"])
        self.assertGreater(quote["start"], 2.0)  # "On the night of 14 August he told the assembly:" comes first
        self.assertGreater(quote["reveal"], 4.0)
        self.assertGreaterEqual(self.scenes["tryst"]["duration"] + 0.01, compile_topic.quote_seconds(quote))

    def test_a_quote_the_line_does_not_read_shows_whole(self):
        topic = copy.deepcopy(self.topic)
        topic["chapters"][1]["beats"][1]["say"] = "Nehru spoke to the assembly at midnight."
        episode, notes = compile_topic.compile_topic(topic, stage=False)
        quote = next(s["quote"] for s in episode["scenes"] if s.get("quote"))
        self.assertNotIn("read", quote)
        self.assertEqual(quote["start"], compile_topic.QUOTE_LEAD)
        self.assertTrue(any("does not read the quote" in note for note in notes))

    def test_timeline_events_arrive_on_their_years_and_hand_off_to_the_story_shot(self):
        scene = self.scenes["dates"]
        chronology = scene["chronology"]
        starts = [event["start"] for event in chronology["events"]]
        self.assertEqual([event["year"] for event in chronology["events"]], ["1846", "1947", "1949", "1972", "2019"])
        self.assertTrue(all(b - a >= compile_topic.TRAVEL for a, b in zip(starts, starts[1:])))
        self.assertEqual(chronology["focus"], 1)
        self.assertTrue(chronology["hand_off"])
        self.assertGreaterEqual(scene["duration"] + 0.01, compile_topic.chronology_seconds(chronology))
        following = self.episode["scenes"][self.episode["scenes"].index(scene) + 1]
        self.assertEqual(following["sequence"]["group"], "accession")
        self.assertEqual(following["transition_in"], "dissolve")

    def test_untimed_events_share_the_line(self):
        starts = compile_topic.event_starts("One two three four five six seven eight nine ten eleven twelve.",
                                            [{}, {}, {}, {"at": 1.0}])
        self.assertEqual(starts[0], 0.4)
        self.assertTrue(all(b - a >= compile_topic.TRAVEL for a, b in zip(starts, starts[1:])))

    def test_a_timeline_at_the_end_of_a_chapter_does_not_hand_off(self):
        _, moon = compile_topic.schema_check(read("moon-south-pole.json"))
        episode, _ = compile_topic.compile_topic(moon, stage=False)
        chronology = next(s["chronology"] for s in episode["scenes"] if s.get("chronology"))
        self.assertNotIn("hand_off", chronology)
        self.assertFalse(any(s.get("graphic", {}).get("type") == "timeline" for s in episode["scenes"]))


class StagedTest(unittest.TestCase):
    def test_the_myth_is_cut_into_sentence_shots_that_draw(self):
        _, topic = compile_topic.schema_check(read("dog-over-paradise.json"))
        episode, _ = compile_topic.compile_topic(topic)
        ids = [scene["id"] for scene in episode["scenes"]]
        self.assertGreater(len(ids), 18)
        self.assertEqual(ids.count("chapter-climb"), 1)
        groups = {(s.get("sequence") or {}).get("group") for s in episode["scenes"]}
        self.assertTrue({"north", "refuse", "embrace"} <= groups)
        self.assertEqual(compile_topic.drawing_problems(episode), [])


class ChapterListTest(unittest.TestCase):
    def scenes(self, lengths):
        out = []
        for index, (kind, seconds) in enumerate(lengths):
            scene = {"id": f"s{index}", "duration": seconds}
            if kind == "card":
                scene["card"] = {"chapter": True, "title": f"Part {index}"}
            elif kind == "end":
                scene["id"] = "end"
            out.append(scene)
        return {"scenes": out}

    def test_chapter_starts_follow_the_scene_lengths(self):
        episode = self.scenes([("line", 20), ("card", 3), ("line", 40), ("card", 3), ("line", 70.5), ("end", 5)])
        self.assertEqual(compile_topic.chapter_list(episode, "Intro"), ["0:00 Intro", "0:20 Part 1", "1:03 Part 3"])

    def test_youtube_ignores_short_chapters_so_none_are_listed(self):
        episode = self.scenes([("line", 5), ("card", 3), ("line", 40), ("card", 3), ("line", 40), ("end", 5)])
        self.assertEqual(compile_topic.chapter_list(episode), [])

    def test_the_description_gets_the_list(self):
        topic = {"meta": {"youtube": {"title": "T", "description": "About.", "tags": []}},
                 "chapters": [{"role": "cold_open", "title": "The landing"}]}
        episode = self.scenes([("line", 20), ("card", 3), ("line", 40), ("card", 3), ("line", 40), ("end", 5)])
        self.assertEqual(compile_topic.youtube_copy(topic, episode)["description"],
                         "About.\n\nChapters\n0:00 The landing\n0:20 Part 1\n1:03 Part 3")


class RenderTimingTest(unittest.TestCase):
    def test_overlays_move_onto_their_spoken_word_and_the_line_makes_room(self):
        scenes = [
            {"id": "a", "duration": 3.0, "sequence": {"group": "b1"}, "words": [[0.0, 0.4, "23rd"], [0.5, 1.2, "2023,"]],
             "stamp": {"date": "23 August 2023", "at_word": "2023", "start": 0.4, "duration": 4.5}},
            {"id": "b", "duration": 2.0, "sequence": {"group": "b1"}},
            {"id": "c", "duration": 4.0, "sequence": {"group": "b2"}},
        ]
        moved = remotion_render.fit_overlays(scenes)
        self.assertEqual(scenes[0]["stamp"]["start"], 0.4)
        self.assertEqual(len(moved), 1)
        self.assertAlmostEqual(scenes[1]["duration"], 2.0)  # 0.4 + 4.5 fits in the line's 5 seconds
        scenes[0]["words"] = [[0.0, 0.4, "23rd"], [1.5, 2.0, "2023"]]
        remotion_render.fit_overlays(scenes)
        self.assertEqual(scenes[0]["stamp"]["start"], 1.4)
        self.assertAlmostEqual(scenes[1]["duration"], 2.95)  # the line's last shot grows; the next line does not
        self.assertEqual(scenes[2]["duration"], 4.0)

    def test_the_first_scenes_overlay_waits_for_the_story_title(self):
        scenes = [{"id": "a", "duration": 6.0, "words": [[0.5, 1.0, "2023"]],
                   "stamp": {"date": "2023", "at_word": "2023", "start": 0, "duration": 4.5}}]
        remotion_render.fit_overlays(scenes, title=True)
        self.assertEqual(scenes[0]["stamp"]["start"], remotion_render.OPENING_TITLE)
        self.assertAlmostEqual(scenes[0]["duration"], 7.55)

    def test_a_read_quote_follows_the_voice_and_holds_to_be_read(self):
        scene = {"id": "q", "duration": 5.0, "words": [[0.0, 0.3, "He"], [0.4, 0.8, "said:"], [1.0, 1.3, "Freedom"],
                                                         [1.4, 1.6, "is"], [2.5, 3.0, "near."]],
                 "quote": {"text": "Freedom is near.", "speaker": "A speaker", "start": 2.0, "reveal": 1.0, "read": True}}
        moved = remotion_render.fit_quote(scene)
        self.assertEqual((scene["quote"]["start"], scene["quote"]["reveal"]), (0.9, 1.5))
        self.assertEqual(len(moved), 1)
        self.assertAlmostEqual(scene["duration"], 5.0)
        scene["words"][-1] = [5.0, 5.5, "near."]
        remotion_render.fit_quote(scene)
        self.assertAlmostEqual(scene["duration"], 0.9 + 4.0 + 0.3 + remotion_render.READ_HOLD)

    def test_timeline_events_move_onto_their_years_and_stay_apart(self):
        scene = {"id": "t", "duration": 3.0, "words": [[0.2, 0.6, "In"], [1.0, 1.4, "1846,"], [1.5, 1.9, "1947"]],
                 "chronology": {"events": [{"year": "1846", "label": "Treaty of Amritsar", "start": 0.4, "at_word": "1846"},
                                           {"year": "1947", "label": "Instrument of Accession", "start": 2.0,
                                            "at_word": "1947"}], "hand_off": True}}
        remotion_render.fit_chronology(scene)
        first, second = scene["chronology"]["events"]
        self.assertEqual(first["start"], 0.9)
        self.assertAlmostEqual(second["start"], 0.9 + remotion_render.TRAVEL + 0.1)
        self.assertAlmostEqual(scene["duration"], second["start"] + remotion_render.TRAVEL + remotion_render.EVENT_READ
                               + remotion_render.HAND_OFF)

    def test_a_beats_hold_sets_the_gap_after_its_line(self):
        self.assertEqual(remotion_render.line_gap({"narration": "A line.", "hold": 1.2}, {}), 1.2)


if __name__ == "__main__":
    unittest.main()


class SeriesOpeningAndEndingTest(unittest.TestCase):
    """Stage 5: every topic of a series opens and closes the same way."""

    @classmethod
    def setUpClass(cls):
        _, moon = compile_topic.schema_check(read("moon-south-pole.json"))
        _, dog = compile_topic.schema_check(read("dog-over-paradise.json"))
        cls.moon, _ = compile_topic.compile_topic(copy.deepcopy(moon), stage=False)
        cls.dog, _ = compile_topic.compile_topic(copy.deepcopy(dog))

    def ids(self, episode):
        return [scene["id"] for scene in episode["scenes"]]

    def test_the_series_card_comes_after_the_question_and_before_chapter_one(self):
        for episode in (self.moon, self.dog):
            ids = self.ids(episode)
            series = ids.index("series")
            self.assertTrue(ids[series + 1].startswith("chapter-"))
            card = episode["scenes"][series]["card"]
            self.assertTrue(card["series"])
        self.assertEqual(self.moon["scenes"][self.ids(self.moon).index("series")]["narration"],
                         "You're watching Science Stories.")
        self.assertEqual(self.moon["scenes"][self.ids(self.moon).index("series")]["card"]["title"],
                         "How India Reached the Lunar South Pole")
        self.assertEqual(self.moon["series"]["name"], "Science Stories")
        self.assertTrue(self.moon["series"]["corner_logo"])

    def test_the_cold_open_stamp_lands_on_its_spoken_word_or_at_the_start(self):
        stamp = self.moon["scenes"][0]["stamp"]
        self.assertLess(stamp["start"], 1.5)
        chapter = {"stamp": {"date": "After the great war"}, "beats": [{"say": "The brothers walked north."}]}
        self.assertEqual(compile_topic.opening_stamp(chapter)["at"], 0.2)
        chapter = {"stamp": {"date": "August 2023"}, "beats": [{"say": "In 2023 a lander came down."}]}
        self.assertEqual(compile_topic.opening_stamp(chapter)["at_word"], "2023")

    def test_the_series_line_can_be_changed_or_silenced(self):
        identity = {"name": "Science Stories", "channel": "Karan Explains"}
        self.assertEqual(compile_topic.series_line({}, identity), "You're watching Science Stories on Karan Explains.")
        self.assertEqual(compile_topic.series_line({"series_line": "A Science Stories film."}, identity),
                         "A Science Stories film.")
        self.assertEqual(compile_topic.series_line({"series_line": False}, identity), "")
        silent = compile_topic.series_card({"title": "T", "series_line": False}, identity)
        self.assertEqual((silent["narration"], silent["duration"]), ("", compile_topic.SERIES_CARD))

    def test_the_legacy_chapter_drops_the_music_and_holds_before_the_end_card(self):
        scenes = {scene["id"]: scene for scene in self.moon["scenes"]}
        self.assertEqual(scenes["c3b1"]["music"], "low")
        self.assertEqual(scenes["c3b2"]["hold"], compile_topic.LEGACY_END_HOLD)
        self.assertEqual(scenes["end"]["duration"], compile_topic.END_CARD)
        self.assertEqual(self.moon["topic"]["roles"]["end"], "end")

    def test_a_topic_without_a_question_ends_on_the_silent_mark(self):
        end = compile_topic.end_scene(None, {})
        self.assertEqual((end["narration"], end["card"]["title"], end["card"]["end_at"]), ("", "", 0.0))
        self.assertEqual(end["card"]["subscribe_at"], compile_topic.END_PRESS)

    def test_both_topics_draw(self):
        self.assertEqual(compile_topic.drawing_problems(self.moon), [])
        self.assertEqual(compile_topic.drawing_problems(self.dog), [])


class ExplainerCardsTest(unittest.TestCase):
    """Stage 6: timing for the document, compare, process and cutaway cards."""

    def test_untimed_items_share_the_line_between_timed_ones(self):
        word_time = {"a": 5.0, "b": 9.0}.get
        starts = cards.spread([{}, {}, {"at_word": "a"}, {}, {"at_word": "b"}, {}], 14, 0.4, 0.55, word_time)
        self.assertEqual(starts[0], 0.4)
        self.assertEqual((starts[2], starts[4]), (4.9, 8.9))
        self.assertTrue(all(b - a >= 0.55 for a, b in zip(starts, starts[1:])))

    def test_fit_moves_items_onto_their_words_and_holds_the_scene(self):
        scene = {"id": "x", "duration": 3.0, "words": [(1.0, 1.3, "first"), (4.0, 4.3, "Engines,")],
                 "cutaway": {"subject": "lander", "parts": [{"part": "rover", "start": 1.2, "at_word": "first"},
                                                             {"part": "engines", "start": 2.0, "at_word": "engines"}]}}
        moved = cards.fit(scene)
        self.assertAlmostEqual(scene["cutaway"]["parts"][0]["start"], cards.first_part({}))
        self.assertEqual(scene["cutaway"]["parts"][1]["start"], 3.9)
        self.assertEqual(len(moved), 2)
        self.assertEqual(scene["duration"], round(cards.cutaway_seconds(scene["cutaway"]), 3))

    def test_a_document_highlight_lands_on_its_word_and_the_stamp_follows(self):
        scene = {"id": "d", "duration": 2.0, "words": [(3.0, 3.4, "accede")],
                 "document": {"kind": "treaty", "title": "T", "lines": ["a"], "highlight": 0, "stamp": "Accepted",
                              "start": 0.3, "at_word": "accede"}}
        cards.fit(scene)
        self.assertEqual(scene["document"]["highlight_at"], 2.9)
        self.assertEqual(scene["document"]["stamp_at"], round(2.9 + cards.SWEEP + 0.5, 2))
        self.assertGreaterEqual(scene["duration"], cards.document_seconds(scene["document"]))



class DataCardsTest(unittest.TestCase):
    def test_chart_ranks_stably_and_follows_narration_after_alignment(self):
        beat = {"id": "pop", "say": "Leading areas first. The other areas follow."}
        show = {"type": "chart", "kind": "rank", "heading": "Area", "source": "Example",
                "series": [{"label": "Other", "value": 3, "at_word": "other"},
                           {"label": "Leading", "value": 10, "highlight": True, "at": 0.8},
                           {"label": "Equal", "value": 3}]}
        scene = compile_topic.data_scene(beat, show)
        self.assertEqual(scene["chart"]["source"], "Example")
        self.assertEqual(scene["chart"]["series"][0], {"label": "Leading", "value": 10, "highlight": True, "start": 0.8})
        self.assertEqual([point["label"] for point in scene["chart"]["series"]], ["Leading", "Other", "Equal"])
        scene["words"] = [(4.2, 4.4, "Other,")]
        scene["duration"] = 3
        self.assertIn('chart point 2 on "other"', remotion_render.fit_overlays([scene])[0])
        self.assertEqual(scene["chart"]["series"][1]["start"], 4.1)
        self.assertEqual(scene["chart"]["series"][2]["start"], 4.75)
        self.assertEqual(scene["duration"], 6.55)

    def test_facts_share_the_spoken_line_and_load_icons(self):
        beat = {"id": "x", "say": "Each fact gets its own moment as the narrator speaks through this line."}
        show = {"type": "facts", "heading": "Three facts", "items": ["First", {"text": "Second", "icon": "lotus"}, "Third"]}
        scene = compile_topic.data_scene(beat, show)
        items = scene["facts"]["items"]
        self.assertEqual([item["text"] for item in items], ["First", "Second", "Third"])
        self.assertAlmostEqual(items[1]["start"] - items[0]["start"], items[2]["start"] - items[1]["start"], delta=0.02)
        episode = {"scenes": [scene]}
        self.assertEqual(remotion_render.prepare(episode), [])
        self.assertIn(items[1]["icon"], episode["icons"])

    def test_the_copied_topic_compiles_and_draws_both_cards(self):
        found, topic = compile_topic.schema_check(read("kailasa-ellora-charts.json"))
        self.assertEqual(found, [])
        episode, _ = compile_topic.compile_topic(topic)
        scenes = {scene["id"]: scene for scene in episode["scenes"]}
        self.assertEqual(scenes["india-population"]["chart"]["kind"], "line")
        self.assertEqual(len(scenes["cave-groups"]["facts"]["items"]), 3)
        self.assertEqual(compile_topic.drawing_problems(episode), [])


class OverlayFramingTest(unittest.TestCase):
    """The Everest test render showed a "6 stations" number running on over the next shot, a detail of a face."""

    def shot(self, sid, camera, duration=3.0):
        return {"id": sid, "narration": "x", "duration": duration, "sequence": {"id": "far", "group": "far"},
                "actors": [{"id": "surveyor", "at": {"x": 0.5}, "scale": 1.4}], "camera": camera}

    def test_a_number_running_on_opens_the_next_close_shot_out_to_a_medium(self):
        scenes = [self.shot("fa", [{"t": 0, "shot": "wide", "on": "surveyor"}]),
                  self.shot("fb", [{"t": 0, "shot": "detail", "on": "surveyor.face", "push": 0.06}])]
        overlays = {"far": [("number", {"value": 6, "label": "stations", "layout": "over", "duration": 5.0,
                                        "at_word": "x"}, None)]}
        compile_topic.place_overlays(scenes, {"far": ["fa", "fb"]}, overlays)
        self.assertEqual("medium", scenes[1]["camera"][0]["shot"])
        self.assertEqual("surveyor", scenes[1]["camera"][0]["on"])
        self.assertEqual(1.15, scenes[1]["actors"][0]["scale"])

    def test_a_close_shot_after_the_overlay_ends_keeps_its_framing(self):
        scenes = [self.shot("fa", [{"t": 0, "shot": "wide", "on": "surveyor"}], duration=8.0),
                  self.shot("fb", [{"t": 0, "shot": "detail", "on": "surveyor.face"}])]
        overlays = {"far": [("number", {"value": 6, "label": "stations", "layout": "over", "duration": 3.0}, None)]}
        compile_topic.place_overlays(scenes, {"far": ["fa", "fb"]}, overlays)
        self.assertEqual("detail", scenes[1]["camera"][0]["shot"])
