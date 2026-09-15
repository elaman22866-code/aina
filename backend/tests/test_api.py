"""API без базы: словарь подменяется фикстурой через dependency_overrides."""

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_store
from app.main import create_app


class FakeStore:
    def __init__(self, lexicon):
        self.lexicon = lexicon
        self.version_id = 1

    async def get(self, session):
        return self.lexicon


@pytest.fixture
def client(lexicon):
    app = create_app()
    app.dependency_overrides[get_store] = lambda: FakeStore(lexicon)
    with TestClient(app) as test_client:  # контекст запускает lifespan (клиент OFF)
        yield test_client


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_analyze_returns_colored_tree(client):
    resp = client.post(
        "/api/v1/analyze?lang=ru",
        json={"text": "Состав: свинина, соль, фиксатор окраски: нитрит натрия (E250), эмульгатор: лецитин соевый"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["classification"]["overall"] == "red"
    assert data["classification"]["highlights"][0]["name"] == "нитрит натрия"
    nitrite = next(i for i in data["ingredients"] if i["match"] and i["match"]["key"] == "E250")
    assert nitrite["risk"] == "red"
    assert nitrite["function_label"] == "фиксатор окраски"
    assert data["allergens"]["contains"] == ["soy"]


def test_analyze_compound_ingredient_has_no_own_risk(client):
    data = client.post("/api/v1/analyze", json={"text": "печенье (мука пшеничная, сахар)"}).json()
    cookie = data["ingredients"][0]
    assert cookie["risk"] is None
    assert [c["risk"] for c in cookie["children"]] == ["green", "yellow"]


def test_analyze_rejects_empty_text(client):
    assert client.post("/api/v1/analyze", json={"text": ""}).status_code == 422


def test_invalid_barcode_is_rejected_before_lookup(client):
    resp = client.get("/api/v1/products/barcode/4870000000001")  # неверная контрольная цифра
    assert resp.status_code == 422


def test_lang_from_accept_language(client):
    data = client.post("/api/v1/analyze", json={"text": "қант"}, headers={"Accept-Language": "kk-KZ,kk;q=0.9"}).json()
    assert data["ingredients"][0]["match"]["name"] == "сахар"  # в фикстуре нет kk — откат на ru
