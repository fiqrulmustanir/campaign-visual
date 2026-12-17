import json

import pytest

from campaign_generator.models import Campaign


def test_home_uses_templates_and_separate_assets(client):
    response = client.get("/")
    assert response.status_code == 200
    assert b'/static/js/app.js' in response.data
    assert b'data:font/woff2' not in response.data
    assert b'jsPDF - PDF Document' not in response.data
    assert response.data.count(b'id="performax-panel"') == 1
    assert client.get("/static/fonts/outfit-regular.woff2").status_code == 200


def test_brand_csv_handles_bom_quotes_commas_and_multiline(client):
    csv = '\ufeffNama Brand,MID,Nama PT,Brand Display,Brand Masking,Logo\r\n"Kopi, \"\"Enak\"\"",001,"PT Kopi\nIndonesia",Kopi,KOPI,https://example.com/logo.png\r\n'
    response = client.post("/api/brands/parse", json={"csv": csv})
    assert response.status_code == 200
    assert response.json["brands"] == [{
        "name": 'Kopi, "Enak"', "mid": "001", "pt": "PT Kopi\nIndonesia",
        "display": "Kopi", "masking": "KOPI", "logoUrl": "https://example.com/logo.png",
    }]


def test_brand_csv_retains_positional_layout(client):
    response = client.post("/api/brands/parse", json={"csv": "a,b,c,d,e,f,g\n1,PT Contoh,Contoh,0001,Display,logo,MASK\n"})
    assert response.json["brands"][0]["name"] == "Contoh"
    assert response.json["brands"][0]["mid"] == "0001"


@pytest.mark.parametrize("csv", [None, 1, "", "\ufeff", "\ufeff  \n", "\ufeff<html>Login</html>", "<html>Login</html>", 'Nama Brand\n"unclosed'])
def test_invalid_csv_returns_actionable_error(client, csv):
    response = client.post("/api/brands/parse", json={"csv": csv})
    assert response.status_code == 400
    assert response.json["error"]


def test_email_cc_parser(client):
    response = client.post("/api/email-cc/parse", json={"csv": 'Campaign Type,Email CC\nWhatsApp LBA/TGT,"ops@example.com; sales@example.com, media@example.com"'})
    assert response.json["cc"] == {"whatsapp lba/tgt": ["ops@example.com", "sales@example.com", "media@example.com"]}


@pytest.mark.parametrize("kind", Campaign.TYPES)
def test_export_preserves_channel_fields_and_unicode(client, kind):
    data = {"campaign_type": kind, "brand_name": "Kopi ☕", "mid": "001", "campaign_contents": [{"wording": "Promo\nDiskon"}], "custom_field": {"enabled": True}}
    response = client.post("/api/campaigns/export", json=data)
    assert response.status_code == 200
    assert json.loads(response.data) == data
    assert 'attachment; filename="' in response.headers["Content-Disposition"]


@pytest.mark.parametrize("data", [[], {}, {"campaign_type": []}, {"campaign_type": "Unknown", "brand_name": "Test"}])
def test_invalid_campaign(client, data):
    response = client.post("/api/campaigns/export", json=data)
    assert response.status_code == 400


def test_email_draft_normalizes_whatsapp_and_keeps_visual_links(client):
    response = client.post("/api/email/draft", json={
        "campaign": {"campaign_type": "WhatsApp Targeted", "brand_name": "Contoh", "campaign_period": "07/12/2026 - 10/12/2026", "format": "Carrousel", "cards": [{"image": "https://example.com/card.png"}]},
        "pdf_link": "https://example.com/campaign.pdf",
        "cc_map": {"whatsapp lba/tgt": ["ops@example.com"]},
    })
    assert response.status_code == 200
    assert response.json["subject"].startswith("Campaign Visual - WhatsApp LBA/TGT - Contoh")
    assert "Card 1 Image : https://example.com/card.png" in response.json["body"]
    assert response.json["cc"] == ["ops@example.com"]
    assert response.json["mailto"].startswith("mailto:?subject=")


@pytest.mark.parametrize("field,value", [("pdf_link", "javascript:alert(1)"), ("cc_map", []), ("campaign", None)])
def test_invalid_email_draft(client, field, value):
    data = {"campaign": {"campaign_type": "Kuponku SMS", "brand_name": "Test"}, "pdf_link": "https://example.com/a.pdf", "cc_map": {}}
    data[field] = value
    assert client.post("/api/email/draft", json=data).status_code == 400


def test_kuponku_meta_is_removed_from_supported_types(client):
    assert "Kuponku Meta" not in Campaign.TYPES
    response = client.post("/api/campaigns/export", json={"campaign_type": "Kuponku Meta", "brand_name": "Test"})
    assert response.status_code == 400


def test_email_draft_skips_inline_data_urls_for_kuponku_sms_and_whatsapp(client):
    response = client.post("/api/email/draft", json={
        "campaign": {
            "campaign_type": "Kuponku SMS",
            "brand_name": "Test",
            "campaign_contents": [
                {"url_key_visual": "data:image/png;base64,AAAA"},
                {"url_key_visual": "https://example.com/kv2.jpg"},
            ],
        },
        "pdf_link": "https://example.com/campaign.pdf",
    })
    assert response.status_code == 200
    assert "data:image" not in response.json["body"]
    assert "Key Visual Content 2 : https://example.com/kv2.jpg" in response.json["body"]

    wa_resp = client.post("/api/email/draft", json={
        "campaign": {
            "campaign_type": "WhatsApp LBA",
            "brand_name": "Test",
            "format": "Reguler",
            "key_visual": "data:image/png;base64,BBBB",
        },
        "pdf_link": "https://example.com/wa.pdf",
    })
    assert wa_resp.status_code == 200
    assert "data:image" not in wa_resp.json["body"]


def test_api_rejects_malformed_json_and_large_requests(client):
    assert client.post("/api/brands/parse", data="{", content_type="application/json").status_code == 400
    assert client.post("/api/brands/parse", data="a" * (8 * 1024 * 1024 + 1), content_type="application/json").status_code == 413


@pytest.mark.parametrize("url", ["", "ftp://example.com/a.png", "http://127.0.0.1/a.png", "http://localhost:5000/a.png"])
def test_image_proxy_rejects_invalid_or_local_urls(client, url):
    response = client.get("/api/image-proxy", query_string={"url": url})
    assert response.status_code == 400
    assert response.json["error"]


def test_image_proxy_streams_remote_image(client, monkeypatch):
    from campaign_generator.services.images import ImageProxyService

    monkeypatch.setattr(ImageProxyService, "fetch", lambda self, url: (b"\x89PNG\r\n\x1a\nfake", "image/png"))
    response = client.get("/api/image-proxy", query_string={"url": "https://drive.google.com/file/d/abc123/view"})
    assert response.status_code == 200
    assert response.mimetype == "image/png"
    assert response.data.startswith(b"\x89PNG")


def test_image_proxy_candidate_urls_rewrites_drive_links():
    from campaign_generator.services.images import ImageProxyService

    service = ImageProxyService()
    candidates = service.candidate_urls("https://drive.google.com/file/d/FileId_123/view?usp=sharing")
    assert candidates[0] == "https://drive.google.com/thumbnail?id=FileId_123&sz=w1600"
    assert "https://lh3.googleusercontent.com/d/FileId_123=w1600" in candidates
    assert "https://drive.google.com/uc?export=download&id=FileId_123" in candidates


def test_auth_service_and_sales_history_isolation(monkeypatch):
    from campaign_generator import create_app
    from campaign_generator.services.auth import AuthService
    from campaign_generator.services.history_proxy import HistoryProxyService

    auth = AuthService({
        "ADMIN_ACCOUNT": "admin:secret1:Super Admin,admin2:secret2:Admin Dua",
        "SALES_ACCOUNTS": "budi:pass1:Budi,siti:pass2:Siti",
    })
    assert auth.authenticate("admin", "secret1").role == "admin"
    assert auth.authenticate("admin2", "secret2").name == "Admin Dua"
    assert auth.authenticate("budi", "pass1").name == "Budi"
    assert auth.authenticate("budi", "wrong") is None

    app = create_app({
        "TESTING": True,
        "AUTH_DISABLED": False,
        "SECRET_KEY": "test-secret",
        "ADMIN_ACCOUNT": "admin:secret1:Super Admin",
        "SALES_ACCOUNTS": "budi:pass1:Budi,siti:pass2:Siti",
        "HISTORY_APPS_SCRIPT_URL": "https://script.google.com/macros/s/fake/exec",
    })

    fake_rows = [
        {"id": "1", "brand_name": "Brand Budi", "campaign_type": "Performax", "created_by": "budi"},
        {"id": "2", "brand_name": "Brand Siti", "campaign_type": "Medsos", "created_by": "siti"},
        {"id": "3", "brand_name": "Legacy Admin", "campaign_type": "Kuponku SMS", "created_by": ""},
    ]
    saved_payloads = []

    def fake_request(self, url, payload=None):
        if payload is None and "action=list" in url:
            return {"success": True, "list": list(fake_rows)}
        if payload is None and "action=get" in url:
            cid = url.split("id=")[-1]
            row = next((r for r in fake_rows if r["id"] == cid), None)
            return {"success": True, "campaign": dict(row)} if row else {"success": False, "error": "Not found"}
        saved_payloads.append(payload)
        return {"success": True, "id": "new-id", "pdfLink": ""}

    monkeypatch.setattr(HistoryProxyService, "_request_json", fake_request)

    client = app.test_client()
    assert client.get("/").status_code == 302
    assert client.get("/api/history").status_code == 401

    # Login as budi (Sales): sees only budi's rows, blocked from siti's row
    assert client.post("/login", json={"username": "budi", "password": "pass1"}).status_code == 200
    hist = client.get("/api/history").get_json()
    assert [r["id"] for r in hist["list"]] == ["1"]
    assert hist["list"][0]["created_by_name"] == "Budi"
    assert client.get("/api/history/get", query_string={"id": "2"}).status_code == 403
    assert client.post("/api/history/delete", json={"deleteId": "2"}).status_code == 403

    # Saving as budi stamps created_by = "budi" and created_by_name = "Budi"
    assert client.post("/api/history", json={"campaignData": {"brand_name": "New", "campaign_type": "Medsos"}}).status_code == 200
    assert saved_payloads[-1]["campaignData"]["created_by"] == "budi"
    assert saved_payloads[-1]["campaignData"]["created_by_name"] == "Budi"

    # Login as admin: sees all 3 rows
    client.post("/logout")
    assert client.post("/login", json={"username": "admin", "password": "secret1"}).status_code == 200
    admin_hist = client.get("/api/history").get_json()
    assert len(admin_hist["list"]) == 3
