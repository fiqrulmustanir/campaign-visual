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
    assert page.locator("#btn-kuponku-meta").count() == 0
    assert page.locator("#kuponku-meta-form").count() == 0
    for tab, panel in [
        ("kuponku-sms", "kuponku-sms-form"),
        ("sms-lba", "sms-lba-form"), ("medsos", "medsos-form"),
        ("whatsapp-lba", "whatsapp-lba-form"), ("performax", "performax-panel"),
        ("add-brand", "add-brand-tab"), ("history", "history-tab"),
    ]:
        page.locator("#btn-" + tab).click()
        assert page.locator("#" + panel).is_visible()
    assert page.locator("#btn-database").count() == 0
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
        "#brandName": "Contoh", "#mid": "001", "#brandMasking": "CONTOH", "#price": "Rp. 5.000/redeem",
        ".cc-wordingSms": "Promo hari ini", ".cc-syaratKetentuan": "Berlaku hari ini", ".cc-outlet": "Semua outlet",
    }),
    ("sms-lba", "lba", "generateCampaignLba", "lbaCampaignData", "downloadJSONLba", {
        "#lbaBrandName": "Contoh", "#lbaMid": "001", "#lbaInvoiceNumber": "INV-001", "#lbaPriceImpression": "Rp 150",
        ".lc-sender": "CONTOH", ".lc-wording": "Promo hari ini",
    }),
    ("medsos", "medsos", "generateCampaignMedsos", "medsosCampaignData", "downloadJSONMedsos", {
        "#medsosBrandName": "Contoh", "#medsosMid": "001", "#medsosInvoiceNumber": "INV-002",
        ".mc-linkContent": "https://example.com/promo", ".mc-budget": "Rp 5.000.000",
    }),
    ("whatsapp-lba", "wl", "generateCampaignWl", "wlCampaignData", "downloadJSONWl", {
        "#wlBrandName": "Contoh", "#wlMid": "001", "#wlInvoiceNumber": "INV-003", "#wlPriceImpression": "Rp 200",
        ".wl-wording": "Promo hari ini", ".wl-date-input": "07/12/2026", ".wl-keyVisual": "/static/pdf/kuponku_logo.png",
    }),
    ("performax", "performax", "generatePerformaxCampaign", "performaxCampaignData", None, {
        "#performaxBrandName": "Contoh", "#performaxMid": "001", "#performaxStartDate": "07/12/2026",
        "#performaxEndDate": "10/12/2026", "#performaxPrice": "Rp. 5.000/redeem", "#performaxSmsWording": "Promo hari ini",
    }),
]


@pytest.mark.parametrize("tab,kind,generate,data_name,download,fields", CASES, ids=[case[0] for case in CASES])
def test_generate_pdf_and_export(page, tmp_path, tab, kind, generate, data_name, download, fields):
    page.locator("#btn-" + tab).click()
    set_fields(page, fields)
    if kind == "sms":
        page.locator("#smsServiceLandingPage").click()
    elif kind == "performax":
        page.locator('#performax-panel input[type=checkbox][value=sms]').check()
        page.locator('#performaxPaymentMethod').select_option(index=1)
    page.locator(f'button[onclick="{generate}()"]').click()
    assert not page.dialogs, page.dialogs
    page.wait_for_function("kind => !!window.pdfBlobUrl[kind]", arg=kind, timeout=60000)
    pdf = page.evaluate("""async kind => {
        const response = await fetch(window.pdfBlobUrl[kind]);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const text = new TextDecoder('latin1').decode(bytes);
        return {
            header: String.fromCharCode(...bytes.slice(0,5)),
            size: bytes.length,
            hasArial: text.includes('/FontName /Arial'),
            hasOutfit: /Outfit/i.test(text),
        };
    }""", kind)
    assert pdf["header"] == "%PDF-"
    assert pdf["size"] > 1000
    assert pdf["hasArial"]
    assert not pdf["hasOutfit"]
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


def connect_test_brands(page):
    csv_body = (
        "Nama Brand,MID,Nama PT,Brand Display,Brand Masking,Logo\n"
        "Contoh,001,PT Contoh,Contoh,CONTOH,\n"
        "AdminBrand,101,PT Admin,AdminBrand,ADMINBRAND,\n"
        "ContohWA,202,PT WA,ContohWA,CONTOHWA,\n"
        "Kopi Contoh,001,PT Kopi,Kopi,CONTOH,\n"
    )
    def sheet_response(route):
        csv = 'Campaign Type,Email CC\nKuponku SMS,ops@example.com' if 'Email%20CC' in route.request.url else csv_body
        route.fulfill(status=200, content_type="text/csv", body=csv, headers={"Access-Control-Allow-Origin": "*"})
    page.route("https://docs.google.com/**", sheet_response)
    page.evaluate("async () => await connectGoogleSheets(false, 'https://docs.google.com/spreadsheets/d/test-sheet/edit')")


def test_sheet_import_uses_python_and_selects_brand(page):
    connect_test_brands(page)
    for pt_id in ("#performaxPtName", "#ptName", "#lbaPtName", "#medsosPtName", "#wlPtName"):
        assert page.locator(pt_id).count() == 1

    page.locator("#btn-kuponku-sms").click()
    assert page.locator("#brandSearchInput").count() == 0
    assert page.locator("#performaxBrandSearchInput").count() == 0

    # Search remains based on Brand (not Nama PT).
    page.locator("#brandName").fill("PT Kopi")
    assert page.locator("#brandSearchResults .brand-result-item").count() == 0

    page.locator("#brandName").fill("Kopi")
    assert page.locator("#brandSearchResults .brand-result-item").count() >= 1
    page.locator("#brandSearchResults .brand-result-item").first.click()
    assert page.locator("#brandName").input_value() == "Kopi Contoh"
    assert page.locator("#ptName").input_value() == "PT Kopi"
    assert page.locator("#mid").input_value() == "001"
    assert page.locator("#brandMasking").input_value() == "CONTOH"
    assert not page.errors


def test_sales_role_all_platforms_and_mobile_layout(page):
    connect_test_brands(page)
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#roleBtn-sales").click()
    assert page.locator("#workspace-role-badge").count() == 0
    assert page.evaluate("() => document.body.classList.contains('role-sales')")
    assert not page.locator("#btn-sales-submissions").is_visible()
    assert page.locator("#btn-add-brand").is_visible()
    assert page.locator("#btn-history").is_visible()
    assert page.locator("#btn-history").inner_text().strip().endswith("Riwayat Submit")
    assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")

    # Verify Tambah Brand form works in Sales mode (logo optional).
    page.route("https://script.google.com/**", lambda route: route.fulfill(
        status=200, content_type="application/json", body='{"success": true, "no": 241}',
        headers={"Access-Control-Allow-Origin": "*"}
    ))
    page.evaluate("() => connectHistory(true, 'https://script.google.com/macros/s/test/exec')")
    page.locator("#btn-add-brand").click()
    assert page.locator("#add-brand-tab").is_visible()
    page.locator("#newBrandPt").fill("PT Baru")
    page.locator("#newBrandName").fill("Brand Baru")
    page.locator("#newBrandMid").fill("ID-999")
    page.locator("#newBrandDisplay").fill("BRAND BARU")
    page.locator("#newBrandMasking").fill("BRANDBARU")
    page.locator("#saveNewBrandBtn").click()
    page.wait_for_function("() => document.getElementById('newBrandName').value === ''")

    min_dates = page.evaluate("""() => {
        const start = getSalesMinStartDate();
        const end = new Date(start.utcMs + 3 * 86400000);
        const d = String(end.getUTCDate()).padStart(2, '0');
        const m = String(end.getUTCMonth() + 1).padStart(2, '0');
        const y = end.getUTCFullYear();
        return { start: start.formatted, end: `${d}/${m}/${y}` };
    }""")

    for tab, kind, generate, data_name, _download, fields in CASES:
        page.locator("#btn-" + tab).click()
        set_fields(page, fields)
        if kind == "sms":
            page.locator("#smsServiceLandingPage").click()
            set_fields(page, {"#startDate": min_dates["start"], "#endDate": min_dates["end"]})
        elif kind == "lba":
            set_fields(page, {".lc-deliveryDate": min_dates["start"], ".lc-location": "Jakarta Selatan"})
        elif kind == "medsos":
            set_fields(page, {"#medsosStartDate": min_dates["start"], "#medsosEndDate": min_dates["end"], "#medsosLinkFanpage": "https://facebook.com/contoh"})
        elif kind == "wl":
            set_fields(page, {".wl-date-input": min_dates["start"]})
        elif kind == "performax":
            set_fields(page, {
                "#performaxBrandMasking": "CONTOH",
                "#performaxStartDate": min_dates["start"],
                "#performaxEndDate": min_dates["end"],
            })
            page.locator('#performax-panel input[type=checkbox][value=sms]').check()
            page.locator('#performaxPaymentMethod').select_option(index=1)
        submit_btn = page.locator(f'button[onclick="{generate}()"]')
        assert submit_btn.inner_text().strip() == "Simpan & Kirim Brief"
        submit_btn.click()
        assert not page.errors, page.errors
        assert not page.dialogs, page.dialogs
        assert page.locator("#salesBriefResult").is_visible()
        assert page.locator("#salesResultBrand").inner_text() == "Contoh"
        assert page.evaluate("name => window[name].brand_name", data_name) == "Contoh"
        assert page.evaluate("kind => window.pdfBlobUrl[kind]", kind) is None
        assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")

    page.screenshot(path="test-results/sales-mobile.png", full_page=False)
    page.locator("#roleBtn-admin").click()
    assert page.evaluate("() => document.body.classList.contains('role-admin')")
    assert page.locator("#btn-sales-submissions").is_visible()
    assert page.locator("#btn-history").is_visible()
    assert not page.errors, page.errors


def test_login_session_and_role_locking():
    import threading
    from werkzeug.serving import make_server
    from campaign_generator import create_app

    auth_app = create_app({
        "TESTING": True,
        "AUTH_DISABLED": False,
        "SECRET_KEY": "test-secret",
        "ADMIN_ACCOUNT": "admin:adminpass:Admin Utama",
        "SALES_ACCOUNTS": "budi:budipass:Budi Sales,siti:sitipass:Siti Sales",
        "GOOGLE_SHEETS_URL": "",
        "HISTORY_APPS_SCRIPT_URL": "",
    })
    server = make_server("127.0.0.1", 0, auth_app, threaded=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{server.server_port}"

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
            page = browser.new_page(viewport={"width": 390, "height": 844})
            page.route("https://**/*", lambda route: route.abort())

            page.goto(base_url + "/")
            assert page.url.endswith("/login")

            page.locator("#loginUsername").fill("budi")
            page.locator("#loginPassword").fill("salah")
            page.locator("button[type=submit]").click()
            assert page.locator(".login-error").is_visible()

            page.locator("#loginUsername").fill("budi")
            page.locator("#loginPassword").fill("budipass")
            page.locator("button[type=submit]").click()
            page.wait_for_function("typeof window.setUserRole === 'function'")

            assert page.evaluate("() => document.body.classList.contains('role-sales')")
            assert page.locator("#sessionUserName").inner_text() == "Budi Sales"
            assert page.locator("#roleBtn-admin").count() == 0

            # Session persists across reload
            page.reload()
            page.wait_for_function("typeof window.setUserRole === 'function'")
            assert page.locator("#sessionUserName").inner_text() == "Budi Sales"
            assert page.evaluate("() => document.body.classList.contains('role-sales')")

            # Second tab in the same browser can log in as Admin without kicking Budi out
            admin_page = browser.new_page(viewport={"width": 1280, "height": 800})
            admin_page.context.add_cookies(page.context.cookies())
            admin_page.goto(base_url + "/login?add=1")
            admin_page.locator("#loginUsername").fill("admin")
            admin_page.locator("#loginPassword").fill("adminpass")
            admin_page.locator("button[type=submit]").click()
            admin_page.wait_for_function("typeof window.setUserRole === 'function'")
            assert admin_page.evaluate("() => document.body.classList.contains('role-admin')")
            assert admin_page.locator("#sessionUserName").inner_text() == "Admin Utama"

            # Reloading Budi's tab still keeps Budi logged in!
            page.reload()
            page.wait_for_function("typeof window.setUserRole === 'function'")
            assert page.locator("#sessionUserName").inner_text() == "Budi Sales"
            assert page.evaluate("() => document.body.classList.contains('role-sales')")

            # Logout Budi's tab
            page.locator("#logoutBtn").click()
            assert "/login" in page.url
            admin_page.close()

            browser.close()
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


def test_performax_sales_specific_rules_do_not_affect_admin(page):
    connect_test_brands(page)
    # 1. Verify Admin retains all fields, 160-char SMS limit, and Google Ads requiredness.
    page.locator("#roleBtn-admin").click()
    page.locator("#btn-performax").click()
    for ch in ("sms", "meta-ads", "tiktok-ads", "google-ads", "openai-ads"):
        page.locator(f'#performax-panel input[type=checkbox][value={ch}]').check()
    page.locator("#performaxScheme").select_option("Click")

    assert page.locator("#performaxSmsBroadcastField").is_visible()
    assert page.locator("#performaxSmsBroadcastStart").input_value() == "06:00"
    assert page.locator("#performaxSmsBroadcastEnd").input_value() == "20:00"
    assert page.locator("#performaxSmsWordingCount").inner_text() == "0/160"
    assert page.locator("#performaxMetaMockupInstagramName").is_visible()
    assert page.locator("#performaxTiktokKeyVisual").is_visible()
    assert page.locator("#performaxTiktokAccountName").is_visible()
    assert page.locator("#performaxGoogleWebsiteName").is_visible()
    assert page.locator("#performaxOpenaiKeyVisual").is_visible()
    assert page.locator("#performaxJourneyKeyVisual").is_visible()
    assert page.locator("#performaxClickMockupField").is_visible()
    assert "Gambar halaman tujuan (HP ke-4 di journey Click)" in page.locator("#performaxClickMockupField").inner_text()

    # Admin still rejects Google Ads with missing headlines.
    set_fields(page, {
        "#performaxBrandName": "AdminBrand",
        "#performaxMid": "101",
        "#performaxStartDate": "07/12/2026",
        "#performaxEndDate": "10/12/2026",
        "#performaxPrice": "Rp. 5.000/redeem",
    })
    page.locator("#performaxPaymentMethod").select_option(index=1)
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("Google Ads" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Admin can submit SMS even with Jam Tayang cleared (no restrictions for Admin).
    page.locator('#performax-panel input[type=checkbox][value=google-ads]').uncheck()
    set_fields(page, {"#performaxSmsBroadcastStart": "", "#performaxSmsBroadcastEnd": ""})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.evaluate("() => window.performaxCampaignData.sms.broadcast_time") == ""
    assert "Jam Tayang" in page.locator("#performaxPreview").inner_text()
    page.locator('#performax-panel input[type=checkbox][value=google-ads]').check()
    set_fields(page, {"#performaxSmsBroadcastStart": "06:00", "#performaxSmsBroadcastEnd": "20:00"})

    # 2. Switch to Sales and verify business-day + 12:00 WITA helper across weekdays & weekends.
    page.locator("#roleBtn-sales").click()
    schedule_cases = page.evaluate("""() => ({
        monBeforeNoon: getPerformaxMinStartDate(new Date('2026-12-14T03:59:00Z')).formatted, // Mon 11:59 WITA -> Wed 16/12
        monAtNoon: getPerformaxMinStartDate(new Date('2026-12-14T04:00:00Z')).formatted,     // Mon 12:00 WITA -> Thu 17/12
        thuBeforeNoon: getPerformaxMinStartDate(new Date('2026-12-17T03:00:00Z')).formatted, // Thu 11:00 WITA -> Mon 21/12
        thuAfterNoon: getPerformaxMinStartDate(new Date('2026-12-17T05:00:00Z')).formatted,  // Thu 13:00 WITA -> Tue 22/12
        friBeforeNoon: getPerformaxMinStartDate(new Date('2026-12-18T03:00:00Z')).formatted, // Fri 11:00 WITA -> Tue 22/12
        friAfterNoon: getPerformaxMinStartDate(new Date('2026-12-18T05:00:00Z')).formatted,  // Fri 13:00 WITA -> Wed 23/12
        sat: getPerformaxMinStartDate(new Date('2026-12-19T02:00:00Z')).formatted,           // Sat -> Wed 23/12
        sun: getPerformaxMinStartDate(new Date('2026-12-20T02:00:00Z')).formatted,           // Sun -> Wed 23/12
    })""")
    assert schedule_cases == {
        "monBeforeNoon": "16/12/2026",
        "monAtNoon": "17/12/2026",
        "thuBeforeNoon": "21/12/2026",
        "thuAfterNoon": "22/12/2026",
        "friBeforeNoon": "22/12/2026",
        "friAfterNoon": "23/12/2026",
        "sat": "23/12/2026",
        "sun": "23/12/2026",
    }

    # Verify Sales field visibility & defaults.
    assert page.locator("#performaxSmsBroadcastField").is_visible()
    assert page.locator("#performaxSmsBroadcastStart").input_value() == "06:00"
    assert page.locator("#performaxSmsBroadcastEnd").input_value() == "20:00"
    assert page.locator("#performaxSmsWordingCount").inner_text() == "0/130"
    assert not page.locator("#performaxMetaMockupInstagramName").is_visible()
    assert not page.locator("#performaxMetaMockupKeyVisual").is_visible()
    assert not page.locator("#performaxMetaMockupCaption").is_visible()
    assert not page.locator("#performaxTiktokKeyVisual").is_visible()
    assert page.locator("#performaxTiktokCaption").is_visible()
    assert not page.locator("#performaxTiktokAccountName").is_visible()
    assert not page.locator("#performaxTiktokMockupImage").is_visible()
    assert not page.locator("#performaxGoogleWebsiteName").is_visible()
    assert not page.locator("#performaxOpenaiKeyVisual").is_visible()
    assert not page.locator("#performaxJourneyKeyVisual").is_visible()
    assert page.locator("#performaxClickCtaUrl").is_visible()
    assert not page.locator("#performaxClickMockupField").is_visible()
    assert "Gambar halaman tujuan" not in page.locator("#performax-panel").inner_text()

    # Prevent typing month 20 in Sales date field.
    start_input = page.locator("#performaxStartDate")
    start_input.fill("")
    start_input.type("15202026")
    assert "/20/" not in start_input.input_value()
    assert start_input.input_value() == "15/2"

    # Brand Masking is required in Sales.
    page.evaluate("() => { document.getElementById('performaxBrandMasking').value = ''; }")
    min_dates = page.evaluate("""() => {
        const minStart = getPerformaxMinStartDate();
        const prev = new Date(minStart.utcMs - 86400000);
        const end = new Date(minStart.utcMs + 4 * 86400000);
        const fmt = d => `${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`;
        return { prev: fmt(prev), start: minStart.formatted, end: fmt(end) };
    }""")
    set_fields(page, {
        "#performaxStartDate": min_dates["start"],
        "#performaxEndDate": min_dates["end"],
        "#performaxSmsWording": "Wording valid",
        "#performaxMetaCaption": "Caption meta",
        "#performaxTiktokCaption": "Caption tiktok",
    })
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("Informasi brand" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Invalid calendar date (31/02/2026) is rejected.
    set_fields(page, {"#performaxBrandMasking": "ADMINBRAND", "#performaxStartDate": "31/02/2026"})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("kalender" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Start date earlier than minStartDate is rejected.
    set_fields(page, {"#performaxStartDate": min_dates["prev"]})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("minimal" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Start date later than End date is rejected.
    set_fields(page, {"#performaxStartDate": min_dates["end"], "#performaxEndDate": min_dates["start"]})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("lebih jauh" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Restore valid dates, test SMS wording > 130 chars rejected.
    set_fields(page, {
        "#performaxStartDate": min_dates["start"],
        "#performaxEndDate": min_dates["end"],
        "#performaxSmsWording": "a" * 131,
    })
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("130" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Test empty Meta caption rejected.
    set_fields(page, {"#performaxSmsWording": "a" * 130, "#performaxMetaCaption": ""})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("Meta Ads" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Test empty TikTok caption rejected.
    set_fields(page, {"#performaxMetaCaption": "Caption meta valid", "#performaxTiktokCaption": ""})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert any("TikTok Ads" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Complete required Sales fields (Google Ads completely empty -> still succeeds!).
    set_fields(page, {"#performaxTiktokCaption": "Caption tiktok valid"})
    page.locator('button[onclick="generatePerformaxCampaign()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.locator("#salesBriefResult").is_visible()
    submitted = page.evaluate("() => window.performaxCampaignData")
    assert submitted["sms"]["broadcast_time"] == "06:00 - 20:00 WITA"
    assert submitted["google_ads"]["headlines"] == []
    assert submitted["meta_ads"]["mockup_instagram_name"] == ""
    assert submitted["tiktok_ads"]["key_visual"] == ""
    assert submitted["openai_ads"]["key_visual"] == ""
    assert submitted["customer_journey"]["key_visual"] == ""
    assert submitted["customer_journey"]["mockup_url"] == ""
    assert not page.errors, page.errors


def test_kuponku_sms_key_visual_upload_and_sales_rules(page):
    connect_test_brands(page)
    # 1. Admin: Key Visual supports URL or upload, S&K stays required, wording >130 & <=160 allowed.
    page.locator("#roleBtn-admin").click()
    page.locator("#btn-kuponku-sms").click()
    assert page.locator("#content-section-1 label").first.inner_text().strip() == "Key Visual"
    assert page.locator("#content-section-1 .cc-urlKeyVisual").is_visible()
    assert page.locator("#content-section-1 .cc-uploadKeyVisualBtn").is_visible()
    assert page.locator("#content-section-1 .cc-charCountDisplay").inner_text() == "0/160"

    set_fields(page, {
        "#brandName": "Contoh",
        "#mid": "001",
        "#brandMasking": "CONTOH",
        "#price": "Rp. 5.000/redeem",
        ".cc-wordingSms": "x" * 145,
        ".cc-outlet": "All Store",
    })
    # Must select Landing Page or SMS OAuth first.
    page.locator("#smsServiceLandingPage").click()
    # Missing S&K must fail in Admin.
    page.locator('button[onclick="generateCampaign()"]').click()
    assert any("Syarat" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Upload an image in Admin and fill S&K -> PDF generates cleanly.
    page.locator("#content-section-1 .cc-keyVisualFile").set_input_files("campaign_generator/static/pdf/favicon.png")
    page.wait_for_function("() => document.querySelector('#content-section-1 .cc-keyVisualDataUrl').value.startsWith('data:image/')")
    assert page.locator("#content-section-1 .cc-keyVisualUploadPreview").is_visible()
    set_fields(page, {".cc-syaratKetentuan": "Berlaku di semua outlet"})
    page.locator('button[onclick="generateCampaign()"]').click()
    assert not page.dialogs, page.dialogs
    page.wait_for_function("() => !!window.pdfBlobUrl.sms", timeout=60000)
    assert page.evaluate("() => window.campaignData.campaign_contents[0].url_key_visual.startsWith('data:image/')")

    # 2. Sales: Key Visual URL/upload works, S&K is optional, wording max 130.
    page.locator("#roleBtn-sales").click()
    assert page.locator("#content-section-1 .cc-charCountDisplay").inner_text() == "145/130"
    assert page.locator("#content-section-1 .cc-uploadKeyVisualBtn").is_visible()

    # Clear S&K and fill valid Sales dates, then try 131 chars -> rejected because of wording > 130.
    min_dates = page.evaluate("""() => {
        const start = getSalesMinStartDate();
        const end = new Date(start.utcMs + 3 * 86400000);
        const fmt = d => `${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`;
        return { start: start.formatted, end: fmt(end) };
    }""")
    set_fields(page, {
        "#startDate": min_dates["start"],
        "#endDate": min_dates["end"],
        ".cc-syaratKetentuan": "",
        ".cc-wordingSms": "y" * 131,
    })
    page.locator('button[onclick="generateCampaign()"]').click()
    assert any("130" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Typing URL clears uploaded Data URL; empty S&K + 130-char wording + valid Sales dates succeed.
    set_fields(page, {
        ".cc-urlKeyVisual": "https://example.com/kv.jpg",
        ".cc-wordingSms": "y" * 130,
    })
    assert page.evaluate("() => document.querySelector('#content-section-1 .cc-keyVisualDataUrl').value") == ""
    page.locator('button[onclick="generateCampaign()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.locator("#salesBriefResult").is_visible()
    assert page.evaluate("() => window.campaignData.campaign_contents[0].url_key_visual") == "https://example.com/kv.jpg"
    assert page.evaluate("() => window.campaignData.campaign_contents[0].syarat_ketentuan") == ""
    assert not page.errors, page.errors


def test_whatsapp_and_all_platforms_sales_date_rules(page):
    connect_test_brands(page)
    dates = page.evaluate("""() => {
        const minStart = getSalesMinStartDate();
        const prev = new Date(minStart.utcMs - 86400000);
        const end = new Date(minStart.utcMs + 4 * 86400000);
        const fmt = d => `${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`;
        return { prev: fmt(prev), start: minStart.formatted, end: fmt(end) };
    }""")

    # 1. Admin WhatsApp LBA/TGT: Tipe Campaign stays active across tab switches, Agama & Key Visual upload work, 980-char limit.
    page.locator("#roleBtn-admin").click()
    page.locator("#btn-whatsapp-lba").click()
    assert "active" in (page.locator("#btn-wl-type-LBA").get_attribute("class") or "")
    assert "active" in (page.locator("#btn-wl-format-Reguler").get_attribute("class") or "")
    page.locator("#btn-performax").click()
    page.locator("#btn-whatsapp-lba").click()
    assert "active" in (page.locator("#btn-wl-type-LBA").get_attribute("class") or "")
    assert "active" in (page.locator("#btn-wl-format-Reguler").get_attribute("class") or "")

    # Profiling is visible even on LBA (not restricted to Targeted), and UAT/Whitelist support multi-line lists via Enter.
    assert page.locator("#wlProfilingSection").is_visible()
    assert page.locator("#wlProfilingReligion").is_visible()
    uat_box = page.locator("#wlUatNumber")
    uat_box.click()
    uat_box.type("08123456789")
    uat_box.press("Enter")
    uat_box.type("08987654321")
    assert uat_box.input_value() == "08123456789\n08987654321"

    wl_box = page.locator("#wlWhitelistNumber")
    page.locator("#whatsapp-lba-form .field", has=wl_box).locator('button[title="Numbered list"]').click()
    wl_box.type("08111111111")
    wl_box.press("Enter")
    wl_box.type("08222222222")
    assert wl_box.input_value() == "1. 08111111111\n2. 08222222222"

    page.locator("#btn-wl-type-Targeted").click()
    assert page.locator("#wlProfilingSection").is_visible()
    page.locator("#btn-wl-type-LBA").click()
    assert page.locator("#wlProfilingSection").is_visible()
    assert page.locator("#wl-content-section-1 .wl-wordingCount").inner_text() == "0/980"
    assert page.locator("#wl-content-section-1 .wl-uploadKeyVisualBtn").is_visible()

    page.locator("#wl-content-section-1 .wl-keyVisualFile").set_input_files("campaign_generator/static/pdf/favicon.png")
    page.wait_for_function("() => document.querySelector('#wl-content-section-1 .wl-keyVisualDataUrl').value.startsWith('data:image/')")
    set_fields(page, {
        "#wlBrandName": "ContohWA",
        "#wlMid": "202",
        "#wlInvoiceNumber": "INV-WA-1",
        "#wlPriceImpression": "Rp 200",
        "#wlProfilingReligion": "Islam",
        "#wl-content-section-1 .wl-wording": "w" * 520,
        "#wl-content-section-1 .wl-date-input": "07/12/2026",
    })
    page.locator('button[onclick="generateCampaignWl()"]').click()
    assert not page.dialogs, page.dialogs
    page.wait_for_function("() => !!window.pdfBlobUrl.wl", timeout=60000)
    assert page.evaluate("() => window.wlCampaignData.wl_type") == "LBA"
    assert page.evaluate("() => window.wlCampaignData.profiling.religion") == "Islam"
    assert page.evaluate("() => window.wlCampaignData.uat_number") == "08123456789\n08987654321"
    assert page.evaluate("() => window.wlCampaignData.whitelist_number") == "1. 08111111111\n2. 08222222222"
    assert page.evaluate("() => window.wlCampaignData.campaign_contents[0].key_visual.startsWith('data:image/')")
    assert "Agama" in page.locator("#wlPreview").inner_text()

    # 2. Switch to Sales: WhatsApp wording max 480 & individual date rules apply.
    page.locator("#roleBtn-sales").click()
    assert page.locator("#wl-content-section-1 .wl-wordingCount").inner_text() == "520/480"
    page.locator('button[onclick="generateCampaignWl()"]').click()
    assert any("480" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Fix wording to 480, check past date rejected on WhatsApp.
    set_fields(page, {"#wl-content-section-1 .wl-wording": "w" * 480})
    page.locator('button[onclick="generateCampaignWl()"]').click()
    assert any("minimal" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Month 20 blocked in WhatsApp date input; valid Sales date succeeds.
    wl_date = page.locator("#wl-content-section-1 .wl-date-input")
    wl_date.fill("")
    wl_date.type("15202026")
    assert "/20/" not in wl_date.input_value()
    set_fields(page, {"#wl-content-section-1 .wl-date-input": dates["start"]})
    page.locator('button[onclick="generateCampaignWl()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.locator("#salesBriefResult").is_visible()

    # 3. Sales date rules on Kuponku SMS (range), Medsos (range), and SMS LBA/TGT (delivery date).
    page.locator("#btn-kuponku-sms").click()
    page.locator("#smsServiceLandingPage").click()
    set_fields(page, {
        "#brandName": "Contoh", "#mid": "001", "#brandMasking": "CONTOH", "#price": "Rp. 5.000/redeem",
        ".cc-wordingSms": "Promo", ".cc-outlet": "All Store",
        "#startDate": dates["end"], "#endDate": dates["start"],
    })
    page.locator('button[onclick="generateCampaign()"]').click()
    assert any("lebih jauh" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    page.locator("#btn-medsos").click()
    set_fields(page, {
        "#medsosBrandName": "Contoh", "#medsosMid": "001", "#medsosInvoiceNumber": "INV-MED-1",
        ".mc-linkContent": "https://example.com/promo", ".mc-budget": "Rp 5.000.000",
        "#medsosStartDate": "31/02/2026", "#medsosEndDate": dates["end"],
        "#medsosLinkFanpage": "https://facebook.com/contoh",
    })
    page.locator('button[onclick="generateCampaignMedsos()"]').click()
    assert any("kalender" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Medsos Sales: Link Fanpage required, Customer Journey hidden & omitted.
    assert not page.locator("#medsos-content-section-1 .mc-instagramName").is_visible()
    assert not page.locator("#medsos-content-section-1 .mc-keyVisual").is_visible()
    assert not page.locator("#medsos-content-section-1 .mc-caption").is_visible()
    set_fields(page, {"#medsosStartDate": dates["start"], "#medsosLinkFanpage": ""})
    page.locator('button[onclick="generateCampaignMedsos()"]').click()
    assert any("Fanpage" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()
    set_fields(page, {"#medsosLinkFanpage": "https://facebook.com/contoh"})
    page.locator('button[onclick="generateCampaignMedsos()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.evaluate("() => window.medsosCampaignData.campaign_contents[0].instagram_name") == ""
    assert page.evaluate("() => window.medsosCampaignData.campaign_contents[0].key_visual") == ""

    # SMS LBA/TGT Sales: wording has no character limit, Location is required, and brand must come from spreadsheet.
    page.locator("#btn-sms-lba").click()
    assert not page.locator("#lba-content-section-1 .lc-wordingCount").is_visible()
    assert page.locator("#lba-content-section-1 .lc-wording").get_attribute("maxlength") is None
    set_fields(page, {
        "#lbaBrandName": "Brand Ngasal", "#lbaMid": "999", "#lbaInvoiceNumber": "INV-LBA-1", "#lbaPriceImpression": "Rp 150",
        ".lc-sender": "CONTOH", ".lc-wording": "x" * 620,
        ".lc-location": "Jakarta", ".lc-deliveryDate": dates["start"],
    })
    page.locator('button[onclick="generateCampaignLba()"]').click()
    assert any("spreadsheet" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Select brand from spreadsheet autocomplete, leave Location empty -> rejected.
    page.locator("#lbaBrandName").fill("Contoh")
    page.locator("#lbaBrandSearchResults .brand-result-item").first.click()
    set_fields(page, {".lc-location": "", ".lc-deliveryDate": dates["prev"]})
    page.locator('button[onclick="generateCampaignLba()"]').click()
    assert any("Location" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Past Delivery Date rejected; valid Delivery Date + Location + 620-char wording succeeds in Sales.
    set_fields(page, {".lc-location": "Bandung"})
    page.locator('button[onclick="generateCampaignLba()"]').click()
    assert any("minimal" in d.lower() for d in page.dialogs), page.dialogs
    page.dialogs.clear()
    set_fields(page, {".lc-deliveryDate": dates["start"]})
    page.locator('button[onclick="generateCampaignLba()"]').click()
    assert not page.dialogs, page.dialogs
    assert page.locator("#salesBriefResult").is_visible()
    assert page.evaluate("() => window.lbaCampaignData.campaign_contents[0].wording_length") == 620

    # Admin keeps SMS LBA/TGT 160-char rule & Medsos Customer Journey.
    page.locator("#roleBtn-admin").click()
    assert page.locator("#lba-content-section-1 .lc-wordingCount").is_visible()
    assert page.locator("#lba-content-section-1 .lc-wording").get_attribute("maxlength") == "500"
    page.locator("#btn-medsos").click()
    assert page.locator("#medsos-content-section-1 .mc-instagramName").is_visible()
    assert page.locator("#medsos-content-section-1 .mc-keyVisual").is_visible()
    assert page.locator("#medsos-content-section-1 .mc-caption").is_visible()
    assert not page.errors, page.errors


def test_kuponku_sms_oauth_mockup_and_pdf_image_proxy(page):
    from pathlib import Path

    favicon_bytes = Path("campaign_generator/static/pdf/favicon.png").read_bytes()
    page.route("https://cdn.example.com/**", lambda route: route.abort())
    page.route("**/api/image-proxy**", lambda route: route.fulfill(
        status=200, content_type="image/png", body=favicon_bytes
    ))

    long_url = "https://example.com/promo/very-long-campaign-link-that-wraps-across-multiple-lines-in-pdf/1234567890/detail-lengkap-sekali"
    page.locator("#roleBtn-admin").click()
    page.locator("#btn-kuponku-sms").click()
    set_fields(page, {
        "#brandName": "Contoh",
        "#mid": "001",
        "#brandMasking": "CONTOH",
        "#price": "Rp. 5.000/redeem",
        ".cc-urlKeyVisual": "https://cdn.example.com/key-visual.png",
        ".cc-wordingSms": "Promo spesial hari ini",
        ".cc-syaratKetentuan": f"Berlaku di semua outlet, info lengkap di {long_url}",
        ".cc-outlet": "All Store",
    })

    # Generating without selecting Landing Page or SMS OAuth must be rejected.
    page.locator('button[onclick="generateCampaign()"]').click()
    assert any("SMS OAuth" in d for d in page.dialogs), page.dialogs
    page.dialogs.clear()

    # Selecting SMS OAuth renders the 8-phone customer journey and generates PDF via /api/image-proxy.
    page.locator("#smsServiceOAuth").click()
    page.locator('button[onclick="generateCampaign()"]').click()
    assert not page.dialogs, page.dialogs
    page.wait_for_function("() => !!window.pdfBlobUrl.sms", timeout=60000)

    assert page.locator("#preview .mockup-scroll .phone").count() == 8
    preview_text = page.locator("#preview").inner_text()
    assert "AMBIL KUPON" in preview_text
    assert "BAGIKAN KUPON" in preview_text
    assert "Login OAuth" in preview_text
    assert "TUKAR KUPON" in preview_text
    assert page.locator("#preview .lp-visual-missing").count() == 0

    assert page.evaluate("() => window.campaignData.service_type") == "SMS OAuth"

    pdf_info = page.evaluate("""async longUrl => {
        const res = await fetch(window.pdfBlobUrl.sms);
        const bytes = new Uint8Array(await res.arrayBuffer());
        const text = new TextDecoder('latin1').decode(bytes);
        const uriToken = '/URI (' + longUrl + ')';
        return {
            header: String.fromCharCode(...bytes.slice(0, 5)),
            size: bytes.length,
            imageCount: (text.match(/\\/Subtype \\/Image/g) || []).length,
            fullUriCount: text.split(uriToken).length - 1,
        };
    }""", long_url)
    assert pdf_info["header"] == "%PDF-"
    assert pdf_info["size"] > 1000
    assert pdf_info["imageCount"] >= 4
    assert pdf_info["fullUriCount"] >= 2
    assert not page.errors, page.errors


def test_admin_submit_sales_and_pdf_only_history(page):
    mock_items = [
        {
            "id": "brief-1",
            "timestamp": "2026-12-17T03:00:00.000Z",
            "brand_name": "Brand Pending Sales",
            "campaign_type": "Performax",
            "campaign_period": "20/12/2026 - 25/12/2026",
            "pdf_link": "",
            "created_by": "budi",
            "created_by_name": "Budi Sales",
        },
        {
            "id": "brief-2",
            "timestamp": "2026-12-17T02:30:00.000Z",
            "brand_name": "Brand Kedua Sales",
            "campaign_type": "Medsos",
            "campaign_period": "21/12/2026 - 26/12/2026",
            "pdf_link": "",
            "created_by": "siti",
            "created_by_name": "Siti Sales",
        },
        {
            "id": "cv-1",
            "timestamp": "2026-12-17T02:00:00.000Z",
            "brand_name": "Brand Sudah PDF",
            "campaign_type": "Kuponku SMS",
            "campaign_period": "18/12/2026 - 22/12/2026",
            "pdf_link": "https://drive.google.com/file/d/cv-1/view",
            "created_by": "budi",
            "created_by_name": "Budi Sales",
        },
    ]
    page.route("https://script.google.com/**", lambda route: route.fulfill(
        status=200,
        content_type="application/json",
        body=json.dumps({"success": True, "list": mock_items}),
        headers={"Access-Control-Allow-Origin": "*"},
    ))
    page.evaluate("() => connectHistory(true, 'https://script.google.com/macros/s/test/exec')")
    page.wait_for_function("() => document.getElementById('salesSubmissionsBadge').textContent === '2'")

    # Admin Submit Sales shows only briefs without PDF, with sender badge and yellowish unread highlight
    page.locator("#btn-sales-submissions").click()
    assert page.locator("#sales-submissions-tab").is_visible()
    sub_text = page.locator("#salesSubmissionsListContainer").inner_text()
    assert "Brand Pending Sales" in sub_text
    assert "Oleh: Budi Sales (budi)" in sub_text
    assert "Brand Sudah PDF" not in sub_text

    card1 = page.locator('#salesSubmissionsListContainer .campaign-list-card[data-campaign-id="brief-1"]')
    card2 = page.locator('#salesSubmissionsListContainer .campaign-list-card[data-campaign-id="brief-2"]')
    assert "brief-unread" in (card1.get_attribute("class") or "")
    assert "brief-unread" in (card2.get_attribute("class") or "")

    # Pinning brief-2 moves it to the top while keeping unread until opened
    card2.locator(".pin-btn").click()
    first_card_id = page.locator("#salesSubmissionsListContainer .campaign-list-card").first.get_attribute("data-campaign-id")
    assert first_card_id == "brief-2"
    assert "is-pinned" in (card2.get_attribute("class") or "")
    assert "brief-unread" in (card2.get_attribute("class") or "")

    # Clicking brief-1 clears its yellowish unread highlight
    card1.locator(".campaign-list-main").click()
    assert "brief-unread" not in (card1.get_attribute("class") or "")

    # Admin Riwayat campaign shows only CV with generated PDF, and supports Pin
    page.locator("#btn-history").click()
    assert page.locator("#history-tab").is_visible()
    hist_text = page.locator("#historyListContainer").inner_text()
    assert "Brand Sudah PDF" in hist_text
    assert "Brand Pending Sales" not in hist_text
    cv_card = page.locator('#historyListContainer .campaign-list-card[data-campaign-id="cv-1"]')
    cv_card.locator(".pin-btn").click()
    assert "is-pinned" in (cv_card.get_attribute("class") or "")

    # Sales Riwayat Submit still keeps all of that Sales user's submissions
    page.locator("#roleBtn-sales").click()
    page.locator("#btn-history").click()
    sales_hist_text = page.locator("#historyListContainer").inner_text()
    assert "Brand Pending Sales" in sales_hist_text
    assert "Brand Sudah PDF" in sales_hist_text
    assert not page.errors, page.errors


def test_tab_persists_across_reload(page):
    page.locator("#btn-kuponku-sms").click()
    assert "active" in (page.locator("#btn-kuponku-sms").get_attribute("class") or "")
    page.reload()
    page.wait_for_function("() => document.getElementById('btn-kuponku-sms')?.classList.contains('active')")
    assert "active" in (page.locator("#btn-kuponku-sms").get_attribute("class") or "")
    assert "active" not in (page.locator("#btn-performax").get_attribute("class") or "")
    assert not page.errors, page.errors


def test_required_price_and_invoice_across_roles(page):
    connect_test_brands(page)
    # Performax includes Rp. 5.000/redeem option
    page.locator("#btn-performax").click()
    options = page.locator("#performaxPricePreset option").all_inner_texts()
    assert "Rp. 5.000/redeem" in options

    min_dates = page.evaluate("""() => {
        const start = getSalesMinStartDate();
        const end = new Date(start.utcMs + 3 * 86400000);
        const fmt = d => `${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`;
        return { start: start.formatted, end: fmt(end) };
    }""")

    for role in ("admin", "sales"):
        page.locator(f"#roleBtn-{role}").click()

        # 1. Performax requires Harga
        page.locator("#btn-performax").click()
        set_fields(page, {
            "#performaxBrandName": "Contoh", "#performaxMid": "001", "#performaxBrandMasking": "CONTOH",
            "#performaxStartDate": min_dates["start"], "#performaxEndDate": min_dates["end"],
            "#performaxPrice": "",
        })
        page.locator("#performaxPaymentMethod").select_option(index=1)
        page.locator("#performax-panel input[type=checkbox][value=sms]").check()
        page.locator('button[onclick="generatePerformaxCampaign()"]').click()
        assert any("Harga" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()

        # 2. Kuponku SMS requires Harga
        page.locator("#btn-kuponku-sms").click()
        page.locator("#smsServiceLandingPage").click()
        set_fields(page, {
            "#brandName": "Contoh", "#mid": "001", "#brandMasking": "CONTOH", "#price": "",
            "#startDate": min_dates["start"], "#endDate": min_dates["end"],
        })
        page.locator('button[onclick="generateCampaign()"]').click()
        assert any("Harga" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()

        # 3. SMS LBA/TGT requires Nomor Invoice & Harga Impression
        page.locator("#btn-sms-lba").click()
        set_fields(page, {"#lbaBrandName": "Contoh", "#lbaMid": "001", "#lbaInvoiceNumber": "", "#lbaPriceImpression": "Rp 150"})
        page.locator('button[onclick="generateCampaignLba()"]').click()
        assert any("Invoice" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()
        set_fields(page, {"#lbaInvoiceNumber": "INV-1", "#lbaPriceImpression": ""})
        page.locator('button[onclick="generateCampaignLba()"]').click()
        assert any("Harga Impression" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()

        # 4. WhatsApp LBA/TGT requires Nomor Invoice & Harga Per Impression
        page.locator("#btn-whatsapp-lba").click()
        set_fields(page, {"#wlBrandName": "Contoh", "#wlMid": "001", "#wlInvoiceNumber": "", "#wlPriceImpression": "Rp 200"})
        page.locator('button[onclick="generateCampaignWl()"]').click()
        assert any("Invoice" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()
        set_fields(page, {"#wlInvoiceNumber": "INV-2", "#wlPriceImpression": ""})
        page.locator('button[onclick="generateCampaignWl()"]').click()
        assert any("Harga Per Impression" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()

        # 5. Medsos requires Nomor Invoice & Budget
        page.locator("#btn-medsos").click()
        set_fields(page, {
            "#medsosBrandName": "Contoh", "#medsosMid": "001", "#medsosInvoiceNumber": "",
            "#medsosStartDate": min_dates["start"], "#medsosEndDate": min_dates["end"],
            "#medsosLinkFanpage": "https://facebook.com/contoh",
            ".mc-linkContent": "https://example.com/promo", ".mc-budget": "Rp 5.000.000",
        })
        page.locator('button[onclick="generateCampaignMedsos()"]').click()
        assert any("Invoice" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()
        set_fields(page, {"#medsosInvoiceNumber": "INV-3", ".mc-budget": ""})
        page.locator('button[onclick="generateCampaignMedsos()"]').click()
        assert any("Budget" in d for d in page.dialogs), (role, page.dialogs)
        page.dialogs.clear()

    assert not page.errors, page.errors


def test_button_label_and_whatsapp_auto_budget(page):
    page.locator("#roleBtn-admin").click()
    for fn in (
        "generatePerformaxCampaign()",
        "generateCampaign()",
        "generateCampaignLba()",
        "generateCampaignMedsos()",
        "generateCampaignWl()",
    ):
        assert page.locator(f'button[onclick="{fn}"]').inner_text().strip() == "Buat preview & generate CV"

    page.locator("#btn-whatsapp-lba").click()
    set_fields(page, {"#wlPriceImpression": "150", "#wlImpression": "100000"})
    assert page.locator("#wlBudget").input_value() == "Rp 15.000.000"
    set_fields(page, {"#wlImpression": "2000"})
    assert page.locator("#wlBudget").input_value() == "Rp 300.000"
    set_fields(page, {"#wlImpression": ""})
    assert page.locator("#wlBudget").input_value() == ""
    assert not page.errors, page.errors
