"""The edit between shots (editing.transitions): slow dissolves inside a place, double exposure for before and after,
slide then wipe between faces, a hard cut between places, and cards left alone."""
import unittest

import director
import editing


def shot(sid, place, who=None, narration="x", camera=None, transition="dissolve", **extra):
    actors = [{"id": who, "at": {"x": 0.5}}] if isinstance(who, str) else [{"id": w, "at": {"x": 0.5}} for w in (who or [])]
    return {"id": sid, "narration": narration, "duration": 4, "setting": {"id": place}, "actors": actors, "props": [],
            "timeline": [], "camera": camera or [{"t": 0, "shot": "medium", "on": actors[0]["id"] if actors else None}],
            "transition_in": transition, **extra}


def face(sid, place, who, narration="x", **extra):
    return shot(sid, place, who, narration, [{"t": 0, "shot": "close", "on": who, "portrait": "push"}], **extra)


def episode(*scenes):
    return {"format": "story", "scenes": list(scenes)}


def kinds(ep):
    return [s["transition_in"] for s in ep["scenes"][1:]]


class TransitionTests(unittest.TestCase):
    def test_inside_one_place_the_default_is_a_slow_dissolve(self):
        ep = episode(shot("a", "svarga-flat", "indra"), shot("b", "svarga-flat", "shiva", transition="cut"),
                     shot("c", "svarga-flat", "indra", transition="cut"))
        editing.transitions(ep)
        self.assertEqual(["dissolve", "dissolve"], kinds(ep))

    def test_a_change_of_place_is_a_cut(self):
        ep = episode(shot("a", "svarga-flat", "indra"), shot("b", "milk-ocean", "indra", transition="dissolve"))
        editing.transitions(ep)
        self.assertEqual(["cut"], kinds(ep))

    def test_the_void_symbol_is_an_insert_in_its_passage_not_a_place(self):
        void = shot("b", "cosmic-void", None, shot_kind="symbol", camera=[{"t": 0, "shot": "wide"}])
        ep = episode(shot("a", "svarga-flat", "indra"), void, shot("c", "svarga-flat", "indra"))
        editing.transitions(ep)
        self.assertEqual(["dissolve", "dissolve"], kinds(ep))

    def test_the_same_figure_changed_is_a_double_exposure(self):
        ep = episode(shot("a", "svarga-flat", "hanuman", "Hanuman stood small and unsure."),
                     shot("b", "svarga-flat", "hanuman", "Then he grew until he filled the sky."))
        editing.transitions(ep)
        self.assertEqual(["double-exposure"], kinds(ep))

    def test_a_changed_look_is_a_double_exposure_without_any_word(self):
        later = shot("b", "svarga-flat", "shiva")
        later["looks"] = {"shiva": {"head": "elephant"}}
        ep = episode(shot("a", "svarga-flat", "shiva"), later)
        editing.transitions(ep)
        self.assertEqual(["double-exposure"], kinds(ep))

    def test_two_figures_cross_fade_when_the_line_hands_one_over_to_the_other(self):
        ep = episode(shot("a", "svarga-flat", "indra", "Indra ruled heaven."),
                     shot("b", "svarga-flat", "bali", "Bali took the throne Indra gave up, and heaven changed hands."))
        editing.transitions(ep)
        self.assertEqual(["double-exposure"], kinds(ep))

    def test_double_exposures_are_rare(self):
        ep = episode(*[shot(f"s{i}", "svarga-flat", "hanuman", "He grew and grew.") for i in range(7)])
        editing.transitions(ep)
        self.assertEqual(["double-exposure", "dissolve", "dissolve", "dissolve", "double-exposure", "dissolve"], kinds(ep))

    def test_one_face_to_another_slides_and_the_next_one_wipes(self):
        ep = episode(face("a", "svarga-flat", "indra"), face("b", "svarga-flat", "shiva"),
                     face("c", "svarga-flat", "brahma"), face("d", "svarga-flat", "agni"))
        editing.transitions(ep)
        self.assertEqual(["slide", "wipe", "slide"], kinds(ep))

    def test_the_same_face_again_dissolves(self):
        ep = episode(face("a", "svarga-flat", "indra"), face("b", "svarga-flat", "indra"))
        editing.transitions(ep)
        self.assertEqual(["dissolve"], kinds(ep))

    def test_cards_replays_holds_and_the_directors_fades_are_left_alone(self):
        ep = episode(shot("a", "svarga-flat", "indra"), {**shot("card", "plain", None), "card": {"title": "1. The Leap", "chapter": True}},
                     shot("b", "milk-ocean", "indra", transition="fade-black"),
                     shot("c", "milk-ocean", "indra", transition="continue"),
                     shot("d", "svarga-flat", "indra", transition="whip"))
        before = kinds(ep)
        editing.transitions(ep)
        self.assertEqual(before, kinds(ep))

    def test_other_formats_are_not_touched(self):
        ep = {"format": "explainer", "scenes": [shot("a", "x"), shot("b", "y", transition="dissolve")]}
        self.assertEqual({}, editing.transitions(ep))
        self.assertEqual(["dissolve"], kinds(ep))

    def test_an_older_engine_without_slide_gets_a_wipe_and_without_blend_a_dissolve(self):
        ep = episode(face("a", "svarga-flat", "indra"), face("b", "svarga-flat", "shiva"))
        editing.transitions(ep, ["cut", "dissolve", "wipe"])
        self.assertEqual(["wipe"], kinds(ep))
        ep = episode(shot("a", "svarga-flat", "hanuman"), shot("b", "svarga-flat", "hanuman", "He grew."))
        editing.transitions(ep, ["cut", "dissolve"])
        self.assertEqual(["dissolve"], kinds(ep))

    def test_the_animator_offers_every_transition_the_pass_chooses(self):
        for name in ("cut", "dissolve", "double-exposure", "slide", "wipe"):
            self.assertIn(name, director.manifest()["transitions"])


if __name__ == "__main__":
    unittest.main()
