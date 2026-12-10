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


def test_email_draft_accepts_meta_without_optional_ads(client):
    response = client.post("/api/email/draft", json={
        "campaign": {"campaign_type": "Kuponku Meta", "brand_name": "Test", "meta_ads": None},
        "pdf_link": "https://example.com/campaign.pdf",
    })
    assert response.status_code == 200
    assert "Kuponku Meta" in response.json["subject"]


def test_api_rejects_malformed_json_and_large_requests(client):
    assert client.post("/api/brands/parse", data="{", content_type="application/json").status_code == 400
    assert client.post("/api/brands/parse", data="a" * (8 * 1024 * 1024 + 1), content_type="application/json").status_code == 413
