import json
import tempfile
import unittest
from pathlib import Path

import episode_job

NACHIKETA = Path(__file__).resolve().parents[2] / "storage" / "temp" / "nachiketa" / "nachiketa-vibrant.episode.json"


def episode():
    return {"version": 1, "fps": 24, "format": "story", "cast": {"hero": {}},
            "scenes": [{"id": "s1", "narration": "  A boy   waited at Death's door. "}, {"id": "s2", "narration": ""}]}


def job(**changes):
    data = {"publish_at": "2026-12-12T18:00:00+05:30",
            "youtube": {"title": "Nachiketa and Yama", "description": "The Katha Upanishad.", "tags": ["myth", "yama"]},
            "episode": episode()}
    data.update(changes)
    return data


class HeaderTest(unittest.TestCase):
    def test_valid_job_has_no_header_problems(self):
        self.assertEqual(episode_job.header_problems(job()), [])

    def test_publish_time_needs_an_offset(self):
        self.assertIn("needs a UTC offset", " ".join(episode_job.header_problems(job(publish_at="2026-12-12T18:00:00"))))
        self.assertIn("not an ISO 8601", " ".join(episode_job.header_problems(job(publish_at="next friday"))))
        self.assertEqual(episode_job.publish_time("2026-12-12T12:30:00Z").utcoffset().total_seconds(), 0)

    def test_missing_and_unknown_keys(self):
        data = job(thumbnail="x.png")
        del data["youtube"]
        found = episode_job.header_problems(data)
        self.assertIn("Unknown top-level key 'thumbnail'", found)
        self.assertIn("Missing 'youtube'", found)

    def test_youtube_limits(self):
        def problems(**youtube):
            return " ".join(episode_job.header_problems(job(youtube={"title": "T", **youtube})))
        self.assertIn("allows 100", problems(title="x" * 101))
        self.assertIn("< or >", problems(title="Death <3"))
        self.assertIn("5000 bytes", problems(description="é" * 2501))
        self.assertIn("commas", problems(tags=["a,b"]))
        self.assertIn("500 characters", problems(tags=["x" * 30] * 20))
        self.assertIn("nonempty strings", problems(tags=["ok", " "]))
        self.assertEqual(problems(), "")  # description and tags may be left out

    def test_episode_must_be_staged_and_narrated(self):
        self.assertIn("nonempty scenes", " ".join(episode_job.header_problems(job(episode={"scenes": []}))))
        silent = {"cast": {}, "scenes": [{"id": "s1", "narration": " "}]}
        self.assertIn("no narrated scene", " ".join(episode_job.header_problems(job(episode=silent))))
        script = {"scenes": [{"id": "s1", "narration": "Words."}]}
        self.assertIn("no cast", " ".join(episode_job.header_problems(job(episode=script))))

    def test_not_an_object(self):
        self.assertEqual(episode_job.header_problems([]), ["The job must be a JSON object"])


class FileTest(unittest.TestCase):
    def test_load_raises_with_reasons(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "bad.json"
            path.write_text(json.dumps(job(publish_at="soon")), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "not an ISO 8601"):
                episode_job.load(path)
            path.write_text("{", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Cannot read"):
                episode_job.load(path)

    def test_shot_lines_hold_the_narrated_scenes(self):
        self.assertEqual(episode_job.shot_lines(episode()), "s1 | A boy waited at Death's door.\n")

    def test_check_command_reports_header_problems_as_json(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "job.json"
            path.write_text(json.dumps(job(publish_at="soon")), encoding="utf-8")
            from contextlib import redirect_stdout
            from io import StringIO
            out = StringIO()
            with redirect_stdout(out):
                code = episode_job.main(["check", str(path), "--no-draw"])
            self.assertEqual(code, 1)
            self.assertIn("not an ISO 8601", json.loads(out.getvalue())["problems"][0])


@unittest.skipUnless(NACHIKETA.is_file() and (episode_job.ANIMATOR / "node_modules").is_dir(),
                     "needs the Nachiketa episode and the installed animator")
class AnimatorTest(unittest.TestCase):
    def test_staged_episode_passes_and_broken_one_fails(self):
        staged = json.loads(NACHIKETA.read_text(encoding="utf-8"))
        self.assertEqual(episode_job.problems(job(episode=staged)), [])
        staged["scenes"][1]["setting"]["id"] = "no-such-place"
        self.assertTrue(episode_job.problems(job(episode=staged)))

    def test_make_writes_a_checked_job(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "queued" / "nachiketa.json"
            code = episode_job.main(["make", str(NACHIKETA), str(out), "--publish-at", "2026-12-12T18:00:00+05:30",
                                     "--title", "Nachiketa", "--tag", "myth"])
            self.assertEqual(code, 0)
            self.assertEqual(episode_job.load(out)["youtube"]["tags"], ["myth"])
            self.assertEqual([p.name for p in out.parent.iterdir()], ["nachiketa.json"])


class PackTest(unittest.TestCase):
    def test_pack_writes_a_self_contained_job_that_keeps_its_topic(self):
        topic = Path(__file__).with_name("topics") / "dog-over-paradise.json"
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "queued" / "dog.json"
            self.assertEqual(episode_job.main(["pack", str(topic), str(out)]), 0)
            packed = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(set(packed), episode_job.KEYS | {"topic"})
            self.assertEqual(episode_job.header_problems(packed), [])
            loaded = episode_job.load(out)
            self.assertIn("role", loaded["topic"]["chapters"][0])  # the schema's defaults, for the chapter list
            self.assertEqual(loaded["episode"]["scenes"], packed["episode"]["scenes"])
            self.assertFalse(Path(str(out) + ".part").exists())

    def test_a_packed_topic_must_be_a_topic(self):
        self.assertIn("topic must be the version 2 topic file the episode was compiled from",
                      episode_job.header_problems({**job(), "topic": {"version": 1}}))


if __name__ == "__main__":
    unittest.main()
