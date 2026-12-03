import unittest
from unittest.mock import patch

import ai_episode
import vision

NVIDIA = {"SCRIPT_GENERATION_ENDPOINT": "https://integrate.api.nvidia.com/v1/chat/completions",
          "SCRIPT_GENERATION_API_KEY": "nv-key", "SCRIPT_GENERATION_MODEL": "nvidia/nemotron",
          "ANTHROPIC_API_KEY": "sk-ant-test"}


def settings(**extra):
    return patch.object(ai_episode, "local_settings", return_value={**NVIDIA, **extra})


class RoutingTests(unittest.TestCase):
    def test_claude_model_names_go_to_anthropic_and_the_rest_stay_put(self):
        with settings():
            self.assertEqual(NVIDIA["SCRIPT_GENERATION_ENDPOINT"], ai_episode.provider_settings()[0])
            self.assertEqual(ai_episode.provider_settings(), ai_episode.director_settings())
        with settings(SCRIPT_GENERATION_MODEL="claude-haiku-5-5", DIRECTOR_MODEL="claude-sonnet-5-5"):
            self.assertEqual(("anthropic", "sk-ant-test", "claude-haiku-5-5"), ai_episode.provider_settings())
            self.assertEqual(("anthropic", "sk-ant-test", "claude-sonnet-5-5"), ai_episode.director_settings())

    def test_a_claude_model_needs_the_anthropic_key(self):
        with settings(SCRIPT_GENERATION_MODEL="claude-haiku-5-5", ANTHROPIC_API_KEY=""):
            with self.assertRaisesRegex(ValueError, "ANTHROPIC_API_KEY"):
                ai_episode.provider_settings()

    def test_vision_follows_its_own_model_setting(self):
        with settings(VISION_MODEL="claude-haiku-5-5"), patch.dict("os.environ", {"VISION_CHECK": ""}):
            self.assertEqual(("anthropic", "sk-ant-test", "claude-haiku-5-5"), vision.settings())

    def test_claude_replies_are_read_as_json(self):
        reply = ('Sure:\n{"beats": []}', "end_turn")
        with patch.object(ai_episode, "claude_call", return_value=reply) as call:
            out = ai_episode.complete(("anthropic", "k", "claude-haiku-5-5"),
                                      [{"role": "system", "content": "Rules."}, {"role": "user", "content": "Go."}],
                                      response_format={"type": "json_object"})
        self.assertEqual({"beats": []}, out)
        self.assertEqual("Rules.", call.call_args.args[2])

    def test_a_cut_off_claude_reply_asks_for_more_room(self):
        with patch.object(ai_episode, "claude_call", return_value=('{"beats": [', "max_tokens")):
            with self.assertRaises(ai_episode.OutputLimitError):
                ai_episode.complete(("anthropic", "k", "claude-haiku-5-5"), [{"role": "user", "content": "Go."}])




class BridgeTests(unittest.TestCase):
    def test_bridge_writes_the_request_and_returns_the_written_reply(self):
        import ai_episode, base64, tempfile, threading, json as js
        folder = tempfile.mkdtemp()
        def answer():
            import time
            from pathlib import Path
            for _ in range(100):
                requests = sorted(Path(folder).glob("req-*.json"))
                if requests and js.loads(requests[0].read_text()).get("reply_file"):
                    request = js.loads(requests[0].read_text())
                    Path(request["reply_file"]).write_text('{"ok": true}')
                    return
                time.sleep(0.05)
        threading.Thread(target=answer).start()
        image = {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                             "data": base64.b64encode(b"jpg").decode()}}
        with patch.dict("os.environ", {"MODEL_BRIDGE": folder}):
            text, stop = ai_episode.claude_call("k", "claude-haiku-5-5", "sys", [image, {"type": "text", "text": "hi"}], 100)
        self.assertEqual(('{"ok": true}', "end_turn"), (text, stop))
        request = js.loads((__import__("pathlib").Path(folder) / "req-0001.json").read_text())
        self.assertEqual(("sys", "hi", "claude-haiku-5-5"), (request["system"], request["user"], request["model"]))
        self.assertEqual(b"jpg", __import__("pathlib").Path(request["images"][0]).read_bytes())


if __name__ == "__main__":
    unittest.main()
