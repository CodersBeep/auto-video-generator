"""docs/plan-effects-and-script.md: host backdrops, page 2.0, name tags, the living map, the photo timeline, the object
row, number backdrops, the script checks and the chapter outline, on the compiler's side."""
import unittest
from unittest import mock

import commons
import compile_topic as ct
import doc_effects
import explainer_cards as cards
import maps
import page_card

PHOTO = {"src": "images/commons/" + "a" * 64 + ".jpg", "title": "File:A.jpg", "author": "A", "licence": "CC0",
         "licence_url": "https://creativecommons.org/publicdomain/zero/1.0/", "file_url": "https://example.org/a",
         "source": "Wikimedia Commons"}


def fake_photo(beat, file, field, resolved):
    return {**PHOTO, "title": file, "src": "images/commons/" + format(abs(hash(file)) % 16 ** 8, "064x") + ".jpg"}


class Finder:
    """A PhotoFinder stand-in: every search finds a fresh picture."""

    def __init__(self):
        self.files, self.searched = {}, []

    def pick(self, query, pending=()):
        self.searched.append(query)
        return {**PHOTO, "title": f"Search: {query}"}, {query}, (query, None)

    def use(self, choice):
        pass


class BackdropTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(ct, "resolve_photo", fake_photo)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_a_chapter_backdrop_is_found_once_and_grey_before_the_legacy_chapter(self):
        finder, found = Finder(), {}
        chapter = {"id": "one", "role": "chapter", "backdrop": {"search": "rural Purulia"}}
        first = ct.host_backdrop({"id": "a"}, {"type": "host"}, chapter, finder, found)
        second = ct.host_backdrop({"id": "b"}, {"type": "host"}, chapter, finder, found)
        self.assertEqual(first, second)
        self.assertEqual(first["tone"], "past")
        self.assertEqual(finder.searched, ["rural Purulia"])
        self.assertEqual(set(first["photo"]), set(doc_effects.PHOTO_KEYS) - {"courtesy"})

    def test_the_beat_wins_and_studio_keeps_the_room(self):
        finder = Finder()
        chapter = {"id": "end", "role": "legacy", "backdrop": {"file": "File:Kolkata.jpg"}}
        self.assertEqual(ct.host_backdrop({"id": "a"}, {"type": "host", "backdrop": "studio"}, chapter, finder, {}), None)
        own = ct.host_backdrop({"id": "a"}, {"type": "host", "backdrop": {"file": "File:Post.jpg", "tone": "shock"}},
                               chapter, finder, {})
        self.assertEqual((own["photo"]["title"], own["tone"]), ("File:Post.jpg", "shock"))
        legacy = ct.host_backdrop({"id": "b"}, {"type": "host"}, chapter, finder, {})
        self.assertEqual(legacy["tone"], "today")
        self.assertIsNone(ct.host_backdrop({"id": "c"}, {"type": "host"}, {"id": "x", "role": "chapter"}, finder, {}))

    def test_backdrop_photos_are_staged_and_credited(self):
        scene = {"id": "h", "host": {"framing": "medium", "backdrop": {"photo": PHOTO, "tone": "past"}}}
        self.assertEqual(commons.photos(scene), (PHOTO,))


class NameTagTest(unittest.TestCase):
    def test_a_person_over_footage_is_a_tag_once(self):
        tagged, notes = {}, []
        person = lambda: ("person", {"layout": "over", "name": "Kim Davy"}, 0.5)
        kept = ct.name_tags([person()], {"photo": PHOTO}, "drop", tagged, notes)
        self.assertEqual(kept[0][1]["style"], "tag")
        self.assertEqual(ct.name_tags([person()], {"clip": {"src": "clips/k.mp4"}}, "later", tagged, notes), [])
        self.assertIn("Kim Davy already has a name tag in drop", notes[0])
        strap = ("person", {"layout": "over", "name": "Kim Davy", "style": "strap"}, 0.5)
        self.assertEqual(ct.name_tags([strap], {"clip": {"src": "clips/k.mp4"}}, "speaks", tagged, notes), [strap])
        story = ("person", {"layout": "over", "name": "Peter Bleach"}, 0.5)
        self.assertNotIn("style", ct.name_tags([story], {"actors": []}, "story", tagged, notes)[0][1])


class LeakTest(unittest.TestCase):
    def test_a_timeline_hand_off_keeps_its_dissolve(self):
        scenes = [{"id": "t", "narration": "In 1947 it began.", "duration": 4, "chronology": {"events": [], "hand_off": True}},
                  {"id": "p", "narration": "By 1949 the line held.", "duration": 3, "transition_in": "dissolve",
                   "photo": {"src": "x", "move": "push-in"}}]
        ct.plan_moves(scenes, {})
        self.assertEqual(scenes[1]["transition_in"], "dissolve")


class PageTest(unittest.TestCase):
    def page(self, text, highlight):
        lines = page_card.lines(page_card.excerpt(text, highlight), inset=True)
        return {"source": "BBC", "highlight": highlight, "lines": lines, "start": 0.6, "mark": "highlight"}

    def test_marks_are_timed_on_their_words_or_one_after_another(self):
        text = "The warning was passed to the state, but it was not acted upon until the guns had fallen."
        say = "The warning was passed to the state, but it was not acted upon."
        page, notes = self.page(text, "warning was passed"), []
        show = {"marks": [{"text": "not acted upon", "kind": "circle", "at_word": "acted"},
                          {"text": "the guns had fallen"}, {"text": "a phrase cut from the page"}]}
        doc_effects.time_page_extras(page, show, say, ct.word_time, page_card.sweep_seconds, notes, "beat warning")
        first, second = page["marks"]
        self.assertEqual((first["colour"], first["kind"]), ("red", "circle"))
        self.assertAlmostEqual(first["start"], ct.word_time(say, "acted") - 0.1, places=2)
        self.assertEqual((second["colour"], second["kind"]), ("red", "underline"))
        self.assertEqual(len(page["marks"]), 2)
        self.assertIn("falls outside the excerpt", notes[0])
        page["duration"] = 1
        self.assertGreater(doc_effects.page_extras_seconds(page), second["start"])
        self.assertGreaterEqual(cards.card_seconds({"page": page}), doc_effects.page_extras_seconds(page))

    def test_swapping_photos_follow_their_words(self):
        say = "First the husks, then the shells, and at last the sawdust."
        page = self.page("Husks, shells and sawdust went into the mix.", "Husks")
        page["photos"] = [{**PHOTO, "at_word": "husks"}, {**PHOTO, "at_word": "shells"}, {**PHOTO, "at_word": "sawdust"}]
        doc_effects.time_page_extras(page, {}, say, ct.word_time, page_card.sweep_seconds, [], "beat mix")
        starts = [photo["start"] for photo in page["photos"]]
        self.assertEqual(starts, sorted(starts))
        self.assertAlmostEqual(starts[2], ct.word_time(say, "sawdust") - 0.1, places=2)
        scene = {"id": "mix", "page": page, "duration": 6,
                 "words": [{"t": 1.0, "text": "husks"}, {"t": 2.0, "text": "shells"}, {"t": 3.5, "text": "sawdust"}]}
        cards.fit(scene)
        self.assertEqual([photo["start"] for photo in page["photos"]], [0.9, 1.9, 3.4])
        self.assertEqual(len(commons.photos(scene)), 3)


class MapTest(unittest.TestCase):
    def test_faces_bubbles_flags_and_vehicles_reach_the_built_map(self):
        spec = {"view": "country:India", "regions": [{"name": "Pakistan", "flag": PHOTO, "start": 0.5}],
                "routes": [{"from": "Karachi", "to": "Kolkata", "vehicle": "plane", "start": 1.0}],
                "faces": [{"name": "Kim Davy", "place": "Kolkata", "photo": PHOTO, "start": 2.0}],
                "bubble": {"text": "Not one army gets these guns", "place": "Kolkata", "start": 3.0}}
        built = maps.build(spec)
        self.assertEqual(built["regions"][0]["flag"], PHOTO)
        self.assertEqual(built["routes"][0]["vehicle"], "plane")
        self.assertEqual(built["faces"][0]["name"], "Kim Davy")
        self.assertEqual(built["bubble"]["duration"], maps.BUBBLE_SECONDS)
        self.assertGreaterEqual(maps.last_moment(built), 3.0 + maps.BUBBLE_SECONDS)
        with self.assertRaises(maps.MapError):
            maps.build({**spec, "bubble": {**spec["bubble"], "text": "one two three four five six seven eight nine"}})
        with self.assertRaises(maps.MapError):
            maps.build({**spec, "routes": [{**spec["routes"][0], "vehicle": "train"}]})
        self.assertIn(PHOTO, commons.photos({"map": built}))

    def test_the_compiler_names_the_flag_and_finds_the_faces(self):
        finder = Finder()
        beat = {"id": "route", "say": "The plane flew from Nepal to Kolkata, where Kim Davy waited."}
        show = {"type": "map", "view": "country:India", "regions": [{"name": "Nepal", "flag": True, "at_word": "Nepal"}],
                "faces": [{"name": "Kim Davy", "place": "Kolkata", "search": "Kim Davy", "at_word": "Davy"}]}
        with mock.patch.object(ct, "resolve_photo", fake_photo):
            scene = ct.map_scene(beat, show, None, [], {}, None, finder)
        self.assertEqual(scene["map"]["regions"][0]["flag"]["title"], "File:Flag of Nepal.svg")
        self.assertEqual(scene["map"]["faces"][0]["photo"]["title"], "Search: Kim Davy")
        self.assertNotIn("search", scene["map"]["faces"][0])

    def test_disputed_borders_take_no_flag_and_a_flag_is_public_domain(self):
        beat = {"id": "route", "say": "The plane flew on."}
        for name in ("India", "Pakistan", "China"):
            with self.assertRaisesRegex(ValueError, "no flag on"):
                ct.map_scene(beat, {"type": "map", "view": "country:India", "regions": [{"name": name, "flag": True}]},
                             None, [], {}, None, Finder())
        show = {"type": "map", "view": "country:Nepal", "regions": [{"name": "Nepal", "flag": True}]}
        with mock.patch.object(ct, "resolve_photo", lambda *args: {**PHOTO, "licence": "CC BY-SA 4.0"}), \
                self.assertRaisesRegex(ValueError, "public domain or CC0"):
            ct.map_scene(beat, show, None, [], {}, None, Finder())


class TimelineAndNumberTest(unittest.TestCase):
    def test_each_year_gets_its_photo(self):
        beat = {"id": "years", "say": "In 2000, 2004 and 2011 the case came back."}
        show = {"events": [{"year": year, "label": "Back in court", "photo": {"file": f"File:{year}.jpg"}}
                           for year in (2000, 2004, 2011)]}
        with mock.patch.object(ct, "resolve_photo", fake_photo):
            scene = ct.chronology_scene(beat, show, Finder())
        self.assertEqual([event["photo"]["title"] for event in scene["chronology"]["events"]],
                         ["File:2000.jpg", "File:2004.jpg", "File:2011.jpg"])
        self.assertEqual(len(commons.photos(scene)), 3)

    def test_a_number_borrows_its_chapters_last_picture(self):
        clip = {"src": "clips/x.mp4", "title": "Crates", "licence": "CC0", "marks": [{"text": "x"}], "caption": "Crates"}
        scenes = [{"id": "chapter-1", "card": {"chapter": True}},
                  {"id": "p", "photo": {**PHOTO, "move": "push-in", "caption": "Field"}},
                  {"id": "c", "clip": clip},
                  {"id": "n", "number": {"layout": "full", "value": 2500}},
                  {"id": "chapter-2", "card": {"chapter": True}},
                  {"id": "m", "number": {"layout": "full", "value": 46}},
                  {"id": "q", "photo": PHOTO},
                  {"id": "o", "number": {"layout": "full", "value": 1}}]
        doc_effects.number_backdrops(scenes, {"o": {"behind": False}})
        self.assertEqual(scenes[3]["number"]["behind"], {"clip": {"src": "clips/x.mp4", "title": "Crates", "licence": "CC0"}})
        self.assertNotIn("behind", scenes[5]["number"])
        self.assertNotIn("behind", scenes[7]["number"])
        import clips
        self.assertEqual(clips.scene_clip(scenes[3])["src"], "clips/x.mp4")

    def test_a_number_never_replays_a_courtesy_clip(self):
        scenes = [{"id": "p", "photo": PHOTO}, {"id": "c", "clip": {"src": "clips/y.mp4", "licence": "courtesy"}},
                  {"id": "n", "number": {"layout": "full", "value": 2500}}]
        doc_effects.number_backdrops(scenes, {})
        self.assertEqual(scenes[2]["number"]["behind"], {"photo": PHOTO})

    def test_a_written_behind_is_resolved(self):
        beat = {"id": "n", "say": "Two and a half thousand rifles."}
        show = {"type": "number", "value": 2500, "label": "rifles", "behind": {"search": "rifle crates"}}
        with mock.patch.object(ct, "number_parts", lambda show: {"value": 2500, "label": "rifles"}):
            scene = ct.number_scene(beat, show, Finder())
        self.assertEqual(scene["number"]["behind"]["photo"]["title"], "Search: rifle crates")


class ScriptChecksTest(unittest.TestCase):
    def topic(self, *says, role="cold_open"):
        return {"meta": {"title": "Purulia"}, "chapters": [
            {"id": "open", "role": role, "beats": [{"id": f"b{i}", "say": say} for i, say in enumerate(says)]},
            {"id": "end", "role": "end", "beats": []}]}

    def test_the_four_checks(self):
        notes = doc_effects.script_checks(self.topic(
            "In December 1995, the sky rained rifles.", "Cowherds found parachutes.",
            "Police came to the village.", "They counted 2,500 rifles, 1.5 million rounds and 300 shells."),
            ct.sentences)
        self.assertTrue(any("b0 opens on a date" in note for note in notes), notes)
        self.assertTrue(any("the hook asks no question" in note for note in notes), notes)
        self.assertTrue(any("b0, b1, b2 go three beats" in note for note in notes), notes)
        self.assertTrue(any("b3 puts 3 figures in one line" in note for note in notes), notes)

    def test_a_good_opening_passes(self):
        notes = doc_effects.script_checks(self.topic(
            "A cowherd walks into his field, and finds a parachute.", "But under it is a crate of rifles.",
            "So who sent it, and why did nobody stop the plane?"), ct.sentences)
        self.assertEqual(notes, [])

    def test_years_are_not_figures(self):
        self.assertEqual(doc_effects.figures("In 1995 and 2011 there were 46 names."), ["46"])


class OutlineTest(unittest.TestCase):
    def test_outline_lists_each_chapter_and_what_is_missing(self):
        topic = {"meta": {"title": "Purulia"}, "chapters": [
            {"id": "customer", "role": "chapter", "title": "The Customer",
             "outline": {"person": "Peter Bleach", "want": "to sell the guns and stay out of prison",
                         "obstacle": "the buyer wants to arm a militia", "question": "why did the deal go on?"}},
            {"id": "sky", "role": "chapter", "title": "Open Sky"},
            {"id": "end", "role": "end"}]}
        text, missing = doc_effects.outline(topic)
        self.assertIn("## The Customer", text)
        self.assertIn("- **In the way:** the buyer wants to arm a militia", text)
        self.assertIn("## Open Sky\n\nNo outline yet.", text)
        self.assertEqual(missing, ["sky"])


if __name__ == "__main__":
    unittest.main()
