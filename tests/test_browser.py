"""Exercise the real Flask UI; external Google services use test responses."""
import json
import os

import pytest
from playwright.sync_api import sync_playwright

pytestmark = pytest.mark.browser


@pytest.fixture
def page(live_url):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.errors = []
        page.dialogs = []
        page.on("pageerror", lambda error: page.errors.append(str(error)))
        page.on("dialog", lambda dialog: (page.dialogs.append(dialog.message), dialog.dismiss()))
        page.route("https://**/*", lambda route: route.abort())
        page.goto(live_url)
        page.wait_for_function("typeof window.generatePerformaxCampaign === 'function'")
        yield page
        browser.close()


def set_fields(page, fields):
    page.evaluate("""fields => {
        for (const [selector, value] of Object.entries(fields)) {
            const field = document.querySelector(selector);
            if (!field) throw new Error('Missing field: ' + selector);
            field.value = value;
            field.dispatchEvent(new Event('input', {bubbles:true}));
        }
    }""", fields)


def test_tabs_and_dynamic_content(page):
    for tab, panel in [
        ("kuponku-sms", "kuponku-sms-form"), ("kuponku-meta", "kuponku-meta-form"),
        ("sms-lba", "sms-lba-form"), ("medsos", "medsos-form"),
        ("whatsapp-lba", "whatsapp-lba-form"), ("performax", "performax-panel"),
        ("history", "history-tab"), ("database", "database-tab"),
    ]:
        page.locator("#btn-" + tab).click()
        assert page.locator("#" + panel).is_visible()
    page.locator("#btn-kuponku-sms").click()
    page.evaluate("addContentSection()")
    assert page.locator("#campaignContentList .content-section").count() == 2
    page.evaluate("duplicateContentSection(1)")
    assert page.locator("#campaignContentList .content-section").count() == 3
    page.evaluate("removeContentSection(3)")
    assert page.locator("#campaignContentList .content-section").count() == 2
    assert not page.errors


CASES = [
    ("kuponku-sms", "sms", "generateCampaign", "campaignData", "downloadJSON", {
        "#brandName": "Contoh", "#mid": "001", "#brandMasking": "CONTOH",
        ".cc-wordingSms": "Promo hari ini", ".cc-syaratKetentuan": "Berlaku hari ini", ".cc-outlet": "Semua outlet",
    }),
    ("kuponku-meta", "meta", "generateCampaignMeta", "metaCampaignData", "downloadJSONMeta", {
        "#metaBrandName": "Contoh", "#metaMid": "001", "#metaBrandMasking": "CONTOH", "#metaWaWording": "Promo hari ini",
    }),
    ("sms-lba", "lba", "generateCampaignLba", "lbaCampaignData", "downloadJSONLba", {
        "#lbaBrandName": "Contoh", "#lbaMid": "001", ".lc-sender": "CONTOH", ".lc-wording": "Promo hari ini",
    }),
    ("medsos", "medsos", "generateCampaignMedsos", "medsosCampaignData", "downloadJSONMedsos", {
        "#medsosBrandName": "Contoh", "#medsosMid": "001", ".mc-linkContent": "https://example.com/promo",
    }),
    ("whatsapp-lba", "wl", "generateCampaignWl", "wlCampaignData", "downloadJSONWl", {
        "#wlBrandName": "Contoh", "#wlMid": "001", ".wl-wording": "Promo hari ini",
        ".wl-date-input": "07/12/2026", ".wl-keyVisual": "/static/pdf/kuponku_logo.png",
    }),
    ("performax", "performax", "generatePerformaxCampaign", "performaxCampaignData", None, {
        "#performaxBrandName": "Contoh", "#performaxMid": "001", "#performaxStartDate": "07/12/2026",
        "#performaxEndDate": "10/12/2026", "#performaxSmsWording": "Promo hari ini",
    }),
]


@pytest.mark.parametrize("tab,kind,generate,data_name,download,fields", CASES, ids=[case[0] for case in CASES])
def test_generate_pdf_and_export(page, tmp_path, tab, kind, generate, data_name, download, fields):
    page.locator("#btn-" + tab).click()
    set_fields(page, fields)
    if kind == "performax":
        page.locator('#performax-panel input[type=checkbox][value=sms]').check()
        page.locator('#performaxPaymentMethod').select_option(index=1)
    page.locator(f'button[onclick="{generate}()"]').click()
    assert not page.dialogs, page.dialogs
    page.wait_for_function("kind => !!window.pdfBlobUrl[kind]", arg=kind, timeout=60000)
    pdf = page.evaluate("""async kind => {
        const response = await fetch(window.pdfBlobUrl[kind]);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return {header: String.fromCharCode(...bytes.slice(0,5)), size: bytes.length};
    }""", kind)
    assert pdf["header"] == "%PDF-"
    assert pdf["size"] > 1000
    campaign = page.evaluate("name => window[name]", data_name)
    assert campaign["brand_name"] == "Contoh"
    if download:
        with page.expect_download() as info:
            page.evaluate("name => window[name]()", download)
        path = tmp_path / info.value.suggested_filename
        info.value.save_as(path)
        assert json.loads(path.read_text(encoding="utf-8")) == campaign
    else:
        response = page.request.post(page.url + 'api/campaigns/export', data=campaign)
        assert response.status == 200
        assert response.json() == campaign
    # Loading existing history data must restore the same brand and channel.
    page.evaluate("campaign => loadCampaignIntoForm(campaign, 'test-history-id')", campaign)
    assert page.evaluate("kind => window.editingHistoryId[kind]", kind) == "test-history-id"
    assert not page.errors, page.errors


def test_sheet_import_uses_python_and_selects_brand(page):
    def sheet_response(route):
        csv = 'Campaign Type,Email CC\nKuponku SMS,ops@example.com' if 'Email%20CC' in route.request.url else 'Nama Brand,MID,Nama PT,Brand Display,Brand Masking,Logo\nKopi Contoh,001,PT Contoh,Kopi,CONTOH,'
        route.fulfill(status=200, content_type="text/csv", body=csv, headers={"Access-Control-Allow-Origin": "*"})
    page.route("https://docs.google.com/**", sheet_response)
    page.locator("#btn-database").click()
    page.locator("#sheetsUrl").fill("https://docs.google.com/spreadsheets/d/test-sheet/edit")
    page.evaluate("connectGoogleSheets()")
    assert "1 brand(s)" in page.locator("#sheetsStatusText").inner_text()
    page.locator("#btn-kuponku-sms").click()
    page.locator("#brandSearchInput").fill("Kopi")
    page.evaluate("selectBrand(0)")
    assert page.locator("#brandName").input_value() == "Kopi Contoh"
    assert page.locator("#mid").input_value() == "001"
    assert not page.errors
