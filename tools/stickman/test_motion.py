import unittest

import director
import motion

CATALOG = director.manifest()
CAST = {"hanuman": {"rig": "man", "head": "monkey"}, "indra": {"rig": "large"}, "boy": {"rig": "child"},
        "jambavan": {"rig": "elder"}, "wolf": {"rig": "wolf"}}


def stage(line, who, place="sky", duration=6.0):
    raw = {"actors": [{"id": c, "at": s} for c, s in zip(who, ("center-left", "center-right"))], "setting": place}
    return director.normalise(raw, "s1", line, duration, {}, CAST, "ancient", CATALOG)


def dos(scene):
    return [(a["do"], a.get("kind") or a.get("pose")) for a in scene["timeline"]]


class MotionTests(unittest.TestCase):
    def test_the_catalog_offers_the_action_poses_and_effects(self):
        for pose in ("fly", "leap", "fall", "hurl", "reach-up", "grow"):
            self.assertIn(pose, CATALOG["poses"])
        for kind in ("lightning-strike", "sun-disc", "motion-trail"):
            self.assertIn(kind, CATALOG["effects"])
        for kind in ("giant-wolf", "world-serpent", "nidhogg", "ship-of-nails"):
            self.assertIn(kind, CATALOG["props"])

    def test_a_flight_is_a_level_flyer_with_a_trail_not_a_standing_figure(self):
        scene = stage("Hanuman launched himself into the sky, arms wide, tail flying.", ["hanuman"])
        actor, = scene["actors"]
        self.assertEqual(("fly", "fast"), (actor["pose"], actor["flight"]))
        self.assertIsInstance(actor["at"], dict)
        self.assertIn(("effect", "motion-trail"), dos(scene))
        self.assertEqual("hanuman", scene["camera"][0]["on"])

    def test_crossing_the_sky_over_the_sea_keeps_the_actor(self):
        scene = stage("With one great spring he crossed the sky, and beneath him lay the ocean.", ["hanuman"], "sea")
        self.assertEqual("fly", scene["actors"][0]["pose"])

    def test_a_leap_for_the_sun_draws_the_sun_as_a_fruit(self):
        scene = stage("The boy saw the sun as a ripe red fruit and leapt for it.", ["boy"], "mountains")
        sun, = [a for a in scene["timeline"] if a.get("kind") == "sun-disc"]
        self.assertEqual("fruit", sun["look"])
        self.assertIn(("pose", "leap"), dos(scene))
        self.assertIn(("effect", "motion-trail"), dos(scene))

    def test_a_thunderbolt_hurled_at_someone_strikes_them_with_a_flash(self):
        scene = stage("Indra raised his thunderbolt and hurled it at the boy.", ["indra", "boy"])
        self.assertIn(("pose", "hurl"), dos(scene))
        strike, = [a for a in scene["timeline"] if a.get("kind") == "lightning-strike"]
        self.assertEqual(("indra.hand", "boy"), (strike["from"], strike["to"]))
        self.assertIn("flash", [a["do"] for a in scene["timeline"]])
        boy, = [a for a in scene["actors"] if a["id"] == "boy"]
        self.assertIsInstance(boy["at"], dict, "nothing to stand on in open sky")

    def test_a_fall_tumbles_from_high_in_the_frame(self):
        scene = stage("The boy fell from the sky, tumbling toward a rocky mountain.", ["boy"])
        boy, = scene["actors"]
        self.assertEqual("fall", boy["pose"])
        self.assertLess(boy["at"]["y"], 0.3)
        move, = [a for a in scene["timeline"] if a["do"] == "move"]
        self.assertEqual(("fall", True), (move["path"], abs(move["spin"]) > 90))

    def test_growing_scales_the_actor_and_pulls_the_camera_back(self):
        scene = stage("Hanuman's body grew taller, until he stood like a mountain over Jambavan.",
                      ["hanuman", "jambavan"], "mountains")
        grow, = [a for a in scene["timeline"] if a["do"] == "grow"]
        self.assertGreater(grow["scale"], 2)
        self.assertEqual("extreme-wide", scene["camera"][-1]["shot"])
        self.assertIn(("look-at", None), dos(scene))

    def test_figures_of_speech_things_and_creatures_do_not_act(self):
        for line, who in (("Pandora grows tired of waiting.", ["boy"]),
                          ("The farmers grow wheat on the hill.", ["boy"]),
                          ("He must decide whether to leap.", ["boy"]),
                          ("The arrow flew past Hanuman.", ["hanuman"]),
                          ("The wolf leapt at the gate.", ["wolf"])):
            with self.subTest(line=line):
                scene = stage(line, who, "mountains")
                self.assertFalse({"fly", "leap", "fall", "hurl", "reach-up", "grow"} & {a.get("pose") for a in scene["actors"]},
                                 line)
                self.assertNotIn("grow", [a["do"] for a in scene["timeline"]])

    def test_a_fall_to_the_knees_is_left_to_the_everyday_verbs(self):
        self.assertIsNone(motion.find("The boy falls to his knees.", {"actors": [{"id": "boy", "at": "left"}]}, CAST, {}))


if __name__ == "__main__":
    unittest.main()
