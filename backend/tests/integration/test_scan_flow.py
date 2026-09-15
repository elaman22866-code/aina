"""Сквозной сценарий на настоящей PostgreSQL со загруженным словарём.

    SOSTAV_INTEGRATION=1 uv run pytest tests/integration

Нужны: применённые миграции и scripts/load_dictionary.py. Open Food Facts подменяется,
штрихкоды генерируются случайно — тест можно гонять повторно на dev-базе.
"""

import os
import random
import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.skipif(
    os.environ.get("SOSTAV_INTEGRATION") != "1", reason="нужна PostgreSQL: SOSTAV_INTEGRATION=1"
)

SAUSAGE_TEXT = (
    "Состав: свинина, шпик свиной, вода питьевая, соль поваренная пищевая, молоко сухое, "
    "усилитель вкуса и аромата глутамат натрия 1-замещенный, стабилизатор: трифосфаты, "
    "антиокислитель: аскорбат натрия, фиксатор окраски: нитрит натрия. "
    "Может содержать следы горчицы."
)


def random_ean13(prefix: str = "487") -> str:
    body = prefix + "".join(random.choices("0123456789", k=12 - len(prefix)))
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return body + str((10 - total % 10) % 10)


class FakeOff:
    def __init__(self):
        self.products = {}

    async def get_product(self, barcode):
        return self.products.get(barcode)

    async def aclose(self):
        pass


@pytest.fixture
def app_and_off():
    from app.api.deps import get_off_client
    from app.main import create_app

    fake = FakeOff()
    app = create_app()
    app.dependency_overrides[get_off_client] = lambda: fake
    with TestClient(app) as client:
        yield client, fake
        # У каждого TestClient свой цикл событий; соединения из пула к нему привязаны.
        from app.db import engine

        client.portal.call(engine.dispose)


def test_barcode_from_off_is_imported_and_classified(app_and_off):
    from app.services.off_client import OffProduct

    client, off = app_and_off
    barcode = random_ean13()
    off.products[barcode] = OffProduct(
        barcode=barcode,
        name={"ru": "Колбаса варёная «Докторская»"},
        brand="Тестовый мясокомбинат",
        quantity="400 г",
        countries=["KZ"],
        ingredients_text=SAUSAGE_TEXT,
        ingredients_lang="ru",
        image_front_url=None,
        image_ingredients_url=None,
        allergen_tags=["en:milk"],
    )

    card = client.get(f"/api/v1/products/barcode/{barcode}?lang=ru").json()
    c = card["classification"]
    assert c["overall"] == "red"
    assert c["highlights"][0]["key"] == "E250"
    assert c["coverage"] >= 0.8
    assert "milk" in card["allergens"]["contains"]
    assert "mustard" in card["allergens"]["may_contain"]
    names = {i["match"]["key"] for i in card["ingredients"] if i["match"]}
    assert {"pork", "E621", "E250", "E301"} <= names

    # Второй запрос идёт из своей базы, OFF больше не нужен.
    off.products.clear()
    again = client.get(f"/api/v1/products/barcode/{barcode}").json()
    assert again["id"] == card["id"]

    found = client.get("/api/v1/products/search", params={"q": "докторская"}).json()["items"]
    assert any(p["id"] == card["id"] for p in found)
    assert client.get("/api/v1/products/search", params={"q": barcode[:8]}).json()["items"]


def test_ocr_submission_moderation_and_history(app_and_off):
    from app.db import SessionLocal
    from app.models import ProductSubmission, StaffUser
    from app.services import moderation
    from app.services.auth import hash_password
    from app.services.lexicon_store import lexicon_store

    client, _ = app_and_off
    barcode = random_ean13()

    assert client.get(f"/api/v1/products/barcode/{barcode}").status_code == 404

    device = client.post("/api/v1/devices", json={"locale": "kk"}).json()
    headers = {"Authorization": f"Bearer {device['token']}"}

    ocr = "Құрамы: бидай ұны, қант, пальма майы, E322, Е330, тартразин"
    created = client.post(
        "/api/v1/submissions",
        headers=headers,
        json={"barcode": barcode, "proposed_name": "Печенье", "ocr_text": ocr, "ocr_confidence": 0.82, "lang": "kk"},
    )
    assert created.status_code == 201
    submission_id = created.json()["id"]
    preview = created.json()["preview"]
    assert preview["classification"]["overall"] == "yellow"
    assert "gluten" in preview["allergens"]["contains"]

    scan_id = str(uuid.uuid4())
    scan = {
        "id": scan_id,
        "submission_id": submission_id,
        "mode": "ocr",
        "barcode": barcode,
        "score_seen": preview["classification"]["score"],
        "risk_seen": "yellow",
        "recognition_ms": 1800,
        "scanned_at": datetime.now(UTC).isoformat(),
    }
    for _ in range(2):  # повторная синхронизация не создаёт дубль
        assert client.post("/api/v1/scans/sync", headers=headers, json={"scans": [scan]}).json() == {"synced": 1}

    pending = client.get(f"/api/v1/products/barcode/{barcode}")
    assert pending.status_code == 404 and pending.json()["pending_submission"] is True

    async def approve():
        async with SessionLocal() as session:
            staff = StaffUser(email=f"mod-{uuid.uuid4().hex[:8]}@test.kz", password_hash=hash_password("x" * 12))
            session.add(staff)
            await session.flush()
            submission = await session.get(ProductSubmission, uuid.UUID(submission_id))
            data = moderation.ApprovalInput(
                name="Печенье «Тест»", brand=None, barcode=barcode, ingredients_text=ocr, lang="kk"
            )
            return await moderation.approve(session, submission, staff, data, lexicon_store)

    # В цикле событий приложения: пул соединений SQLAlchemy привязан к нему.
    product = client.portal.call(approve)
    lexicon_store.invalidate()

    card = client.get(f"/api/v1/products/barcode/{barcode}?lang=kk").json()
    assert card["id"] == str(product.id)
    assert card["name"] == "Печенье «Тест»"
    assert card["classification"]["overall"] == "yellow"

    history = client.get("/api/v1/scans", headers=headers).json()["items"]
    assert [h["id"] for h in history] == [scan_id]
    assert history[0]["product_id"] == str(product.id)


def test_dictionary_export_supports_etag(app_and_off):
    client, _ = app_and_off
    first = client.get("/api/v1/dictionary/export")
    assert first.status_code == 200
    data = first.json()
    assert len(data["additives"]) > 600
    assert any(a["key"] == "E250" and a["risk"] == "red" for a in data["additives"])
    assert client.get("/api/v1/dictionary/export", headers={"If-None-Match": first.headers["ETag"]}).status_code == 304


def test_admin_pages_render_and_require_login(app_and_off):
    import re

    from app.db import SessionLocal
    from app.models import StaffUser
    from app.services.auth import hash_password

    client, _ = app_and_off
    assert client.get("/admin/submissions", follow_redirects=False).status_code == 303

    email, password = f"admin-{uuid.uuid4().hex[:8]}@test.kz", "correct horse battery"

    async def create_staff():
        async with SessionLocal() as session:
            session.add(StaffUser(email=email, password_hash=hash_password(password), role="admin"))
            await session.commit()

    client.portal.call(create_staff)

    bad = client.post("/admin/login", data={"email": email, "password": "wrong"})
    assert "Неверная почта или пароль" in bad.text
    assert client.post("/admin/login", data={"email": email, "password": password}).status_code == 200

    queue = client.get("/admin/submissions")
    assert queue.status_code == 200 and "Очередь заявок" in queue.text
    for path in ("/admin/additives/review", "/admin/unmatched"):
        page = client.get(path)
        assert page.status_code == 200, path

    review = client.get("/admin/additives/review").text
    assert "E250" in review  # красные добавки всегда на проверке

    link = re.search(r'href="(/admin/submissions/[0-9a-f-]{36})"', queue.text)
    if link:
        detail = client.get(link.group(1))
        assert detail.status_code == 200

    # Формы без CSRF-токена отклоняются.
    csrf_less = client.post("/admin/aliases", data={"csrf": "forged", "alias": "x", "target": "E330"})
    assert csrf_less.status_code == 403


def test_scan_sync_ignores_unknown_links_and_keeps_server_product(app_and_off):
    client, _ = app_and_off
    headers = {"Authorization": f"Bearer {client.post('/api/v1/devices', json={}).json()['token']}"}
    scan_id = str(uuid.uuid4())
    scan = {
        "id": scan_id,
        "product_id": str(uuid.uuid4()),  # такого продукта нет
        "submission_id": str(uuid.uuid4()),  # и такой заявки тоже
        "mode": "barcode",
        "barcode": random_ean13(),
        "scanned_at": datetime.now(UTC).isoformat(),
    }
    resp = client.post("/api/v1/scans/sync", headers=headers, json={"scans": [scan]})
    assert resp.status_code == 200, resp.text
    item = client.get("/api/v1/scans", headers=headers).json()["items"][0]
    assert (item["product_id"], item["submission_id"]) == (None, None)


def test_submission_requires_device_token(app_and_off):
    client, _ = app_and_off
    resp = client.post("/api/v1/submissions", json={"ocr_text": "сахар", "lang": "ru"})
    assert resp.status_code == 401
