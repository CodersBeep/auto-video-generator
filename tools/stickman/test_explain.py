"""An animated explanation in a topic: compile, timing and gate (docs/plan-purulia-version-3.md part 5)."""
import compile_topic
import explainer_cards
import quality_gate
import shot_pacing


def topic(steps, subject="letter-race"):
    return {"version": 2, "meta": {"id": "explain", "title": "Explain", "series": "History Stories",
                                   "publish_at": "2099-01-01T00:00:00+05:30",
                                   "youtube": {"title": "Explain", "description": "A test.\n\nSource\nhttps://example.com"}},
            "chapters": [{"id": "race", "role": "chapter", "title": "The Race", "beats": [
                {"id": "race", "say": "The plane left Bulgaria. A warning left Delhi. The crates landed in Purulia, "
                                      "and only then did the letter arrive.",
                 "show": {"type": "explain", "subject": subject, "steps": steps}}]}]}


STEPS = [{"step": "plane", "at_word": "plane"}, {"step": "letter", "at_word": "warning"},
         {"step": "landed", "at_word": "crates"}, {"step": "arrived", "label": "The letter arrives", "at_word": "letter"}]


def test_an_explanation_compiles_its_steps_in_order_on_their_words():
    problems, parsed = compile_topic.schema_check(topic(STEPS))
    assert problems == []
    episode, _ = compile_topic.compile_topic(parsed, folder=None)
    scene = next(scene for scene in episode["scenes"] if scene.get("explain"))
    steps = scene["explain"]["steps"]
    assert [step["step"] for step in steps] == ["plane", "letter", "landed", "arrived"]
    assert steps[-1]["label"] == "The letter arrives"
    starts = [step["start"] for step in steps]
    assert starts == sorted(starts) and starts[0] >= explainer_cards.EXPLAIN_FIRST
    assert all(b - a >= explainer_cards.EXPLAIN_GAP - 0.005 for a, b in zip(starts, starts[1:]))
    assert explainer_cards.card_seconds(scene) == starts[-1] + explainer_cards.EXPLAIN_STEP + explainer_cards.READ_HOLD
    assert scene["duration"] >= explainer_cards.card_seconds(scene) - 0.01


def test_every_step_must_play_once_in_order():
    for steps in (["plane", "letter", "landed"], ["letter", "plane", "landed", "arrived"], ["plane", "plane", "x", "y"]):
        problems, _ = compile_topic.schema_check(topic(steps))
        assert problems, steps


def test_fit_moves_steps_onto_their_spoken_words():
    scene = {"id": "s", "explain": {"subject": "air-drop", "steps": [
        {"step": "plan", "start": 0.4, "at_word": "plan"}, {"step": "real", "start": 1.2, "at_word": "metres"}]},
        "words": [{"t": 0.2, "text": "The"}, {"t": 0.5, "text": "plan"}, {"t": 4.0, "text": "metres"}]}
    explainer_cards.fit(scene)
    assert [step["start"] for step in scene["explain"]["steps"]] == [0.4, 3.9]


def test_an_explanation_is_a_documentary_picture_held_up_to_its_own_limit():
    assert "explain" in quality_gate.DOCUMENTARY_PICTURES and "explain" in quality_gate.STEPPED
    assert shot_pacing.shot_limit("explain") >= 8.0 > shot_pacing.shot_limit("photo")


def test_a_real_page_opens_on_the_sentence_with_no_lead():
    # docs/plan-purulia-version-4.md part 2: no whole page and no camera move, so the marker follows the voice
    page = {"lines": ["it fell by parachutes at dawn"], "highlight": "parachutes", "start": 0, "at_word": "It",
            "real": {"src": "images/x.png"}}
    explainer_cards.time_page(page, [(0.2, 0.5, "it"), (0.5, 0.9, "fell"), (0.9, 1.1, "by"), (1.1, 1.8, "parachutes")])
    assert explainer_cards.REAL_PAGE_LEAD == 0
    assert page["start"] < 1.5
