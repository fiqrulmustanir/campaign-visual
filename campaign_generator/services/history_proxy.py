"""Server-side proxy to Google Apps Script with per-Sales ownership isolation."""

import json
import urllib.error
import urllib.parse
import urllib.request


class AppsScriptError(Exception):
    def __init__(self, message, status_code=502):
        super().__init__(message)
        self.status_code = status_code


class HistoryProxyService:
    def __init__(self, script_url, accounts_map=None):
        self.script_url = (script_url or "").strip()
        self.accounts_map = accounts_map or {}

    def _require_url(self):
        if not self.script_url:
            raise AppsScriptError("HISTORY_APPS_SCRIPT_URL belum dikonfigurasi.", status_code=400)

    def _request_json(self, url, payload=None):
        self._require_url()
        if payload is None:
            req = urllib.request.Request(url, method="GET")
        else:
            body = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(
                url,
                data=body,
                method="POST",
                headers={"Content-Type": "application/json"},
            )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as exc:
            raise AppsScriptError(f"Apps Script HTTP {exc.code}", status_code=502) from exc
        except urllib.error.URLError as exc:
            raise AppsScriptError("Tidak bisa terhubung ke Apps Script.", status_code=502) from exc

        try:
            data = json.loads(raw)
        except ValueError as exc:
            raise AppsScriptError("Respons Apps Script tidak valid.", status_code=502) from exc
        if not isinstance(data, dict):
            raise AppsScriptError("Format respons Apps Script tidak sesuai.", status_code=502)
        return data

    def _is_owner(self, item_or_campaign, username):
        owner = str((item_or_campaign or {}).get("created_by") or "").strip().lower()
        return bool(owner) and owner == username.strip().lower()

    def list_campaigns(self, user):
        data = self._request_json(f"{self.script_url}?action=list")
        if not data.get("success"):
            return data
        items = []
        for raw_item in (data.get("list") or []):
            item = dict(raw_item)
            owner = str(item.get("created_by") or "").strip()
            if owner and not item.get("created_by_name"):
                acct = self.accounts_map.get(owner.lower())
                if acct:
                    item["created_by_name"] = acct.name
            items.append(item)
        if user and user.get("role") == "sales":
            username = user.get("username", "")
            items = [item for item in items if self._is_owner(item, username)]
        return {"success": True, "list": items}

    def get_campaign(self, campaign_id, user):
        if not campaign_id:
            raise AppsScriptError("Parameter id wajib diisi.", status_code=400)
        url = f"{self.script_url}?action=get&id={urllib.parse.quote(str(campaign_id))}"
        data = self._request_json(url)
        if not data.get("success"):
            return data
        campaign = data.get("campaign") or {}
        if user and user.get("role") == "sales" and not self._is_owner(campaign, user.get("username", "")):
            raise AppsScriptError("Anda tidak memiliki akses ke campaign ini.", status_code=403)
        return data

    def save_campaign(self, payload, user):
        if not isinstance(payload, dict) or not isinstance(payload.get("campaignData"), dict):
            raise AppsScriptError("Data campaign tidak valid.", status_code=400)

        campaign_data = dict(payload["campaignData"])
        update_id = payload.get("updateId")
        username = (user or {}).get("username", "")
        role = (user or {}).get("role", "admin")

        if update_id:
            existing = self.get_campaign(update_id, user)
            existing_campaign = existing.get("campaign") if isinstance(existing, dict) else None
            if existing_campaign and existing_campaign.get("created_by"):
                campaign_data["created_by"] = existing_campaign["created_by"]
                if existing_campaign.get("created_by_name"):
                    campaign_data["created_by_name"] = existing_campaign["created_by_name"]
            elif role == "sales" and username:
                campaign_data["created_by"] = username
                campaign_data["created_by_name"] = (user or {}).get("name") or username
        elif username:
            campaign_data["created_by"] = username
            campaign_data["created_by_name"] = (user or {}).get("name") or username

        outgoing = dict(payload)
        outgoing["campaignData"] = campaign_data
        return self._request_json(self.script_url, payload=outgoing)

    def delete_campaign(self, delete_id, user):
        if not delete_id:
            raise AppsScriptError("Parameter deleteId wajib diisi.", status_code=400)
        if user and user.get("role") == "sales":
            self.get_campaign(delete_id, user)
        return self._request_json(self.script_url, payload={"deleteId": delete_id})

    def add_brand(self, brand):
        if not isinstance(brand, dict) or not str(brand.get("name") or "").strip() or not str(brand.get("mid") or "").strip():
            raise AppsScriptError("Nama Brand dan MID wajib diisi.", status_code=400)
        return self._request_json(self.script_url, payload={"action": "addBrand", "brand": brand})
