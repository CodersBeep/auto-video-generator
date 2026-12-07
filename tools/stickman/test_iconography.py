import unittest
from unittest.mock import patch

import director
import gods
import verbs


class IconographyTests(unittest.TestCase):
    catalog = director.manifest()

    def test_cast_resolves_every_name_and_alias(self):
        for name, entry in gods.ICONOGRAPHY.items():
            for alias in [name, *entry["aliases"]]:
                with self.subTest(name=name, alias=alias):
                    answer = {"era": "ancient", "cast": {alias: {"rig": "child", "outfit": "casual"}}}
                    with patch.object(director, "ask", return_value=answer):
                        _, cast = director.cast_for(None, entry["tradition"] + " myth", "", [], [], self.catalog)
                    look = cast[gods.name_key(alias)]
                    if name == "jormungandr":
                        self.assertEqual("world-serpent", look["creature"])
                    else:
                        self.assertEqual(name, look["iconography"])
                        self.assertEqual(entry["tradition"], look["tradition"])
                        if item := entry.get("item"):
                            self.assertEqual(item, look["item"])

    def test_deities_and_generic_roles_pick_the_animators_front_view_presets(self):
        options = self.catalog["rig_options"]
        for name, preset in (("vishnu", "vishnu"), ("lord-shiva", "shiva"), ("indra", "indra"), ("lakshmi", "lakshmi"),
                             ("dhanvantari", "dhanvantari"), ("durvasa", "sage"), ("asuras", "asura")):
            with self.subTest(name=name):
                look = gods.apply(name, {"rig": "man"}, options, "indian")
                self.assertEqual(preset, look.get("preset"))
                self.assertIn(preset, options["presets"])
        self.assertEqual("deva", gods.apply("guard", {"rig": "man", "role": "a deva of heaven"}, options, "indian")["preset"])
        # A sage in a Greek story is not an Indian sage.
        self.assertNotIn("preset", gods.apply("old-sage", {"rig": "elder", "role": "wise sage"}, options, "greek"))
        self.assertEqual("zeus", gods.apply("zeus", {"rig": "elder"}, options, "greek")["preset"])

    def test_vishnu_sits_under_shesha_when_the_script_names_the_serpent(self):
        cast = {"vishnu": gods.apply("vishnu", {"rig": "man"}, self.catalog["rig_options"], "indian")}
        gods.plot_items(cast, ["Vishnu rests on Shesha above the ocean of milk."])
        self.assertEqual("vishnu-shesha", cast["vishnu"]["preset"])

    def test_vishnu_holds_the_discus_and_conch_on_his_raised_hands(self):
        self.assertEqual("mace", gods.ICONOGRAPHY["vishnu"]["item"])
        self.assertEqual(["shankha", "chakra"], gods.ICONOGRAPHY["vishnu"]["extra_items"])

    def test_epithets_find_existing_cast_members(self):
        cast = {"lord-shiva": gods.apply("lord-shiva", {"rig": "man"}),
                "odin": gods.apply("odin", {"rig": "man"})}
        self.assertEqual(["lord-shiva", "odin"], verbs.mentions("Mahadeva greets the Allfather.", cast))
        self.assertEqual("zeus", gods.iconography_id("the thunderer", "greek"))
        self.assertEqual("thor", gods.iconography_id("the thunderer", "norse"))

    def test_named_humans_keep_their_disguise_until_the_reveal(self):
        cases = (("indra", "Indra as a brahmin waits.", "robe"),
                 ("odin", "Odin disguises himself as a wanderer.", "coat"))
        for cid, line, outfit in cases:
            with self.subTest(cid=cid):
                cast = {cid: gods.apply(cid, {"rig": "man"}, self.catalog["rig_options"])}
                scenes = [{"id": f"s{i}", "narration": text, "actors": [{"id": cid, "at": "center"}],
                           "props": [], "timeline": []}
                          for i, text in enumerate((line, "He waits at the gate.", f"{cid.title()} drops his disguise."))]
                gods.stage_iconography(scenes, cast, self.catalog["props"])
                for scene in scenes[:2]:
                    self.assertTrue(scene["looks"][cid]["disguised"])
                    self.assertEqual(outfit, scene["looks"][cid]["outfit"])
                    self.assertNotIn("holding", scene["actors"][0])
                self.assertNotIn(cid, scenes[-1]["looks"])
                self.assertIn("holding", scenes[-1]["actors"][0])

    def test_iconic_mount_uses_existing_rider_system(self):
        cast = {"indra": gods.apply("indra", {"rig": "man"})}
        scene = {"narration": "Indra rides Airavata.", "actors": [{"id": "indra", "at": "center"}]}
        gods.stage_iconography([scene], cast, self.catalog["props"])
        actor = scene["actors"][0]
        mount = next(prop for prop in scene["props"] if prop["id"] == actor["on"])
        self.assertEqual("airavata", mount["kind"])
        self.assertEqual("sit", actor["pose"])

    def test_garuda_mount_only_appears_for_vishnu_riding(self):
        cast = {name: gods.apply(name, {"rig": "man"}) for name in ("vishnu", "garuda")}
        for line, riding in (("Garuda spreads his wings.", False),
                             ("Vishnu greets Garuda.", False),
                             ("Vishnu rides Garuda.", True)):
            with self.subTest(line=line):
                vishnu = {"id": "vishnu", "at": "center"}
                garuda = {"id": "garuda", "at": "right"}
                actors = [vishnu, garuda] if "Vishnu" in line else [garuda]
                scene = {"narration": line, "actors": actors}
                gods.stage_iconography([scene], cast, self.catalog["props"])
                mounts = [prop for prop in scene["props"] if prop["kind"] == "garuda-mount"]
                self.assertEqual(int(riding), len(mounts))
                self.assertEqual(riding, garuda.get("hidden", False))
                if riding:
                    self.assertEqual(mounts[0]["id"], vishnu["on"])

    def test_plot_prop_is_not_installed_again_as_regalia(self):
        cast = {"vishnu": gods.apply("vishnu", {"rig": "man"})}
        gods.plot_items(cast, ["He hands the lotus to Lakshmi."])
        scene = {"narration": "Vishnu waits.", "actors": [{"id": "vishnu", "at": "center"}]}
        gods.stage_iconography([scene], cast, self.catalog["props"])
        self.assertNotIn("lotus", [prop["kind"] for prop in scene["props"]])
        self.assertIn("shankha", [prop["kind"] for prop in scene["props"]])

    def test_vajra_pickup_keeps_the_story_prop_and_action(self):
        actor = {"id": "indra", "at": "center"}
        prop = {"id": "storm-gift", "kind": "lightning", "at": "right"}
        pick_up = {"do": "pick-up", "who": "indra", "target": prop["id"], "t": 1}
        scene = {"narration": "Indra picks up the vajra.", "actors": [actor], "props": [prop], "timeline": [pick_up]}
        cast = {"indra": gods.apply("indra", {"rig": "man"})}
        gods.stage_iconography([scene], cast, self.catalog["props"])
        self.assertEqual([pick_up], scene["timeline"])
        self.assertEqual([{"id": "storm-gift", "kind": "vajra", "at": "right"}], scene["props"])
        self.assertNotIn("holding", actor)

    def test_display_name_resolves_without_duplicating_the_cast(self):
        answer = {"era": "ancient", "cast": {"wanderer": {"name": "Allfather", "rig": "man"}}}
        with patch.object(director, "ask", return_value=answer):
            _, cast = director.cast_for(None, "Norse myth", "", ["Odin travels alone."], [], self.catalog)
        self.assertEqual(["wanderer"], list(cast))
        self.assertEqual("odin", cast["wanderer"]["iconography"])
