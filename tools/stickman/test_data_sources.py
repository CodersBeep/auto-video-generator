import io
import json
from urllib.parse import parse_qs, urlparse

import pytest

import data_sources


def mock_http(monkeypatch, tmp_path, *payloads):
    requests = []
    responses = iter(payloads)

    def urlopen(request, timeout):
        assert timeout == 30
        assert request.get_header("User-agent") == "auto-video-generator/1.0 (documentary cards)"
        assert request.get_header("Accept") == "application/json"
        requests.append(urlparse(request.full_url))
        return io.BytesIO(json.dumps(next(responses)).encode())

    monkeypatch.setattr(data_sources, "urlopen", urlopen)
    monkeypatch.setattr(data_sources, "CACHE", tmp_path)
    return requests


def test_world_bank_samples_oldest_first_and_reuses_both_cached_pages(monkeypatch, tmp_path, capsys):
    requests = mock_http(monkeypatch, tmp_path,
                         [{"pages": 2}, [{"date": "2020", "value": 30}, {"date": "2010", "value": None}]],
                         [{"pages": 2}, [{"date": "2001", "value": 22}, {"date": "2000", "value": 0}]])
    args = ["worldbank", "in", "SP.POP.TOTL", "2000", "2020", "--every", "10"]
    expected = {"source": "World Bank", "series": [{"label": "2000", "value": 0}, {"label": "2020", "value": 30}]}
    for _ in range(2):
        assert data_sources.main(args) == 0
        assert json.loads(capsys.readouterr().out) == expected
    assert len(requests) == len(list(tmp_path.glob("worldbank-*.json"))) == 2
    assert requests[0].netloc == "api.worldbank.org"
    assert requests[0].path == "/v2/country/IN/indicator/SP.POP.TOTL"
    assert parse_qs(requests[0].query)["date"] == ["2000:2020"]
    assert parse_qs(requests[1].query)["page"] == ["2"]


def test_wikidata_select_cli_preserves_binding_rows_and_caches(monkeypatch, tmp_path, capsys):
    rows = [{"item": {"type": "uri", "value": "http://www.wikidata.org/entity/Q668"}}]
    requests = mock_http(monkeypatch, tmp_path, {"results": {"bindings": rows}})
    query = "SELECT ?item WHERE { VALUES ?item { wd:Q668 } }"
    file = tmp_path / "query.rq"
    file.write_text(query, encoding="utf-8")
    assert data_sources.main(["sparql", str(file)]) == 0
    assert json.loads(capsys.readouterr().out) == rows
    assert data_sources.sparql(query) == rows
    assert len(requests) == len(list(tmp_path.glob("wikidata-*.json"))) == 1
    assert (requests[0].netloc, requests[0].path) == ("query.wikidata.org", "/sparql")
    assert parse_qs(requests[0].query) == {"format": ["json"], "query": [query]}


def test_invalid_api_results_are_not_cached(monkeypatch, tmp_path):
    mock_http(monkeypatch, tmp_path, [{"message": [{"value": "Invalid indicator"}]}], {"boolean": True})
    with pytest.raises(ValueError, match="no observations"):
        data_sources.worldbank("IN", "BOGUS", 1960, 2020)
    with pytest.raises(ValueError, match="SELECT"):
        data_sources.sparql("ASK {}")
    assert not list(tmp_path.iterdir())
