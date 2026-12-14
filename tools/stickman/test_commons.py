"""Commons API contract and cached image downloads without network access."""
from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import pytest

import commons

# Recorded imageinfo response, reduced to the fields used here and with the contributor's identity anonymized.
RESPONSE = json.loads((Path(__file__).parent / "fixtures" / "commons-ellora-imageinfo.json").read_text())
PAGE = RESPONSE["query"]["pages"][0]
TITLE = PAGE["title"]
JPEG = b"\xff\xd8\xffmock jpeg"


def test_download_stages_jpeg_and_metadata_and_get_reuses_it_offline(tmp_path, monkeypatch):
    monkeypatch.setattr(commons, "CACHE", tmp_path / "cache")
    with patch.object(commons, "urlopen", side_effect=[BytesIO(json.dumps(RESPONSE).encode()), BytesIO(JPEG)]) as http:
        image, credit = commons.get(TITLE)
    assert image.read_bytes() == JPEG
    assert credit.author == "Archive contributor & collection"
    assert credit.licence == "CC BY 4.0"
    assert credit.licence_url.startswith("https://creativecommons.org/")
    assert json.loads(image.with_suffix(".json").read_text())["file_url"] == credit.file_url
    api, thumb = [call.args[0] for call in http.call_args_list]
    assert all(request.get_header("User-agent") == commons.USER_AGENT for request in (api, thumb))
    query = parse_qs(urlsplit(api.full_url).query)
    assert query["titles"] == [TITLE]
    assert query["prop"] == ["imageinfo"]
    assert query["iiprop"] == ["url|extmetadata|size"]
    assert query["iiurlwidth"] == ["1920"]
    assert urlsplit(thumb.full_url).query == ""
    with patch.object(commons, "urlopen", side_effect=AssertionError("called the network")):
        assert commons.get(TITLE.replace(" ", "_")) == (image, credit)


@pytest.mark.parametrize("licence", ["Fair use", "CC BY-NC 4.0", "CC BY-ND 4.0", "CC BY 4.0 NC", "Unknown", ""])
def test_restricted_or_unknown_licences_are_rejected_before_thumbnail_download(tmp_path, monkeypatch, licence):
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    response = deepcopy(RESPONSE)
    response["query"]["pages"][0]["imageinfo"][0]["extmetadata"]["LicenseShortName"]["value"] = licence
    with patch.object(commons, "urlopen", return_value=BytesIO(json.dumps(response).encode())) as http:
        with pytest.raises(commons.CommonsError, match="licence .* is not allowed"):
            commons.get(TITLE)
    assert http.call_count == 1
    assert list(tmp_path.iterdir()) == []


def test_search_ranks_eligible_photos_and_gives_rejection_reasons():
    pages = []
    for name, licence, size in (
        ("small", "CC0", (800, 500)),
        ("tall", "PD-old-100", (1400, 1800)),
        ("large", "CC BY-SA 2.5", (1600, 1000)),
        ("blocked", "CC BY-SA-NC 3.0", (1920, 1400)),
    ):
        page = deepcopy(PAGE)
        page["title"] = f"File:{name}.jpg"
        info = page["imageinfo"][0]
        info["width"], info["height"] = size
        info["extmetadata"]["LicenseShortName"]["value"] = licence
        info["extmetadata"].pop("LicenseUrl", None)
        pages.append(page)
    with patch.object(commons, "urlopen", return_value=BytesIO(json.dumps({"query": {"pages": pages}}).encode())) as http:
        accepted, rejected = commons.search("Ellora Kailasa")
    assert [item.credit.title for item in accepted] == ["File:large.jpg", "File:tall.jpg", "File:small.jpg"]
    assert "File:blocked.jpg" in rejected[0]
    request = parse_qs(urlsplit(http.call_args.args[0].full_url).query)
    assert request["gsrsearch"] == ["Ellora Kailasa"]
    assert request["gsrnamespace"] == ["6"]


def test_split_photo_search_caches_only_successful_queries_and_rejects_flagged_images(tmp_path, monkeypatch):
    monkeypatch.setattr(commons, "CACHE", tmp_path)
    photo = deepcopy(PAGE)
    photo["imageinfo"][0]["mediatype"] = "BITMAP"
    generated = deepcopy(photo)
    generated["title"] = "File:AI-generated temple.jpg"
    illustration = deepcopy(photo)
    illustration["title"] = "File:Illustration.svg"
    illustration["imageinfo"][0]["mediatype"] = "DRAWING"
    response = json.dumps({"query": {"pages": [photo, generated, illustration]}}).encode()
    with patch.object(commons, "urlopen", return_value=BytesIO(response)) as http:
        accepted, rejected = commons.search("Ellora", photos_only=True)
    assert [item.credit.title for item in accepted] == [TITLE]
    assert ["AI-generated images" in text for text in rejected] == [True, False]
    assert "expected a bitmap photo" in rejected[1]
    assert http.call_args.args[0].get_header("User-agent") == commons.USER_AGENT
    with patch.object(commons, "urlopen", side_effect=AssertionError("called the network")):
        assert commons.search("Ellora", photos_only=True) == (accepted, rejected)



def test_doubled_template_text_is_printed_once():
    assert commons._undoubled("Unknown authorUnknown author") == "Unknown author"
    assert commons._undoubled("Henry Hardy Cole") == "Henry Hardy Cole"


def test_host_screen_and_name_card_faces_are_staged_and_credited():
    import clips
    beside, screen, face, clip = ({"src": f"images/{n}.jpg"} for n in ("beside", "screen", "face", "clip"))
    assert commons.photos({"host": {"beside": {"photo": beside}, "screen": {"photo": screen}}}) == (beside, screen)
    assert commons.photos({"host": {"screen": {"photo": screen}}}) == (screen,)
    assert commons.photos({"person": {"name": "A", "photo": face}}) == (face,)
    assert commons.photos({"person": {"name": "A", "silhouette": "front"}}) == ()
    assert clips.scene_clip({"host": {"screen": {"clip": clip}}}) is clip
