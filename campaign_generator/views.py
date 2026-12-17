"""HTTP adapters: validate requests, enforce session auth, and delegate to services."""

from flask import Blueprint, Response, current_app, jsonify, redirect, render_template, request, session, url_for
from flask.views import MethodView

from .config import read_dotenv
from .services.auth import AuthService
from .services.brands import BrandCsvParser, EmailCCParser
from .services.campaigns import CampaignExportService
from .services.email import EmailDraftService
from .services.history_proxy import HistoryProxyService
from .services.images import ImageProxyService


def json_object():
    payload = request.get_json()
    if not isinstance(payload, dict):
        raise ValueError("Request harus berupa objek JSON.")
    return payload


def _current_user():
    if current_app.config.get("AUTH_DISABLED"):
        return session.get("user") or {"username": "dev", "role": "admin", "name": "Dev"}
    accounts = session.get("accounts") or {}
    requested = (request.headers.get("X-Account-User") or request.args.get("as") or "").strip().lower()
    if requested and requested in accounts:
        return accounts[requested]
    active = (session.get("active") or "").strip().lower()
    if active and active in accounts:
        return accounts[active]
    if accounts:
        return next(iter(accounts.values()))
    return session.get("user")


def _require_api_user():
    user = _current_user()
    if not user:
        return None, (jsonify(error="Sesi berakhir. Silakan login kembali."), 401)
    return user, None


class LoginView(MethodView):
    def get(self):
        if not request.args.get("add") and _current_user() and not current_app.config.get("AUTH_DISABLED"):
            return redirect(url_for("index", **{"as": _current_user()["username"].lower()}))
        return render_template("login.html", error=None, username="")

    def post(self):
        is_json = request.is_json
        data = request.get_json(silent=True) if is_json else request.form
        username = (data or {}).get("username", "")
        password = (data or {}).get("password", "")

        auth_config = dict(current_app.config)
        if not auth_config.get("TESTING"):
            auth_config.update(read_dotenv())
        account = AuthService(auth_config).authenticate(username, password)
        if not account:
            msg = "Username atau password salah."
            if is_json:
                return jsonify(error=msg), 401
            return render_template("login.html", error=msg, username=username), 401

        accounts = dict(session.get("accounts") or {})
        user_dict = account.to_session_dict()
        key = account.username.lower()
        accounts[key] = user_dict
        session["accounts"] = accounts
        session["active"] = key
        session["user"] = user_dict
        session.permanent = True

        if is_json:
            return jsonify(success=True, user=user_dict)
        return redirect(url_for("index", **{"as": key}))


class LogoutView(MethodView):
    def _do_logout(self):
        target = (request.args.get("as") or request.headers.get("X-Account-User") or "").strip().lower()
        accounts = dict(session.get("accounts") or {})
        if target and target in accounts:
            accounts.pop(target, None)
            if accounts:
                session["accounts"] = accounts
                next_key = next(iter(accounts))
                session["active"] = next_key
                session["user"] = accounts[next_key]
            else:
                session.clear()
        else:
            session.clear()

    def get(self):
        self._do_logout()
        return redirect(url_for("login", add=1))

    def post(self):
        self._do_logout()
        if request.is_json:
            return jsonify(success=True)
        return redirect(url_for("login", add=1))


class CampaignPageView(MethodView):
    def get(self):
        user = _current_user()
        if not user:
            return redirect(url_for("login"))

        auth_locked = not current_app.config.get("AUTH_DISABLED")
        history_url = current_app.config.get("HISTORY_APPS_SCRIPT_URL", "")
        app_config = {
            "sheetsUrl": current_app.config.get("GOOGLE_SHEETS_URL", ""),
            "historyUrl": history_url,
            "useHistoryProxy": bool(history_url),
            "user": user if auth_locked else None,
            "authLocked": auth_locked,
        }
        return render_template("index.html", app_config=app_config, current_user=user, auth_locked=auth_locked)


class BrandImportView(MethodView):
    def post(self):
        _, err = _require_api_user()
        if err:
            return err
        return jsonify(brands=BrandCsvParser().parse(json_object().get("csv")))


class BrandAddView(MethodView):
    def post(self):
        _, err = _require_api_user()
        if err:
            return err
        proxy = HistoryProxyService(current_app.config.get("HISTORY_APPS_SCRIPT_URL", ""))
        return jsonify(proxy.add_brand(json_object().get("brand")))


class EmailCCImportView(MethodView):
    def post(self):
        _, err = _require_api_user()
        if err:
            return err
        return jsonify(cc=EmailCCParser().parse(json_object().get("csv")))


class CampaignExportView(MethodView):
    def post(self):
        _, err = _require_api_user()
        if err:
            return err
        filename, content = CampaignExportService().export(json_object())
        return Response(content, mimetype="application/json", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


class EmailDraftView(MethodView):
    def post(self):
        _, err = _require_api_user()
        if err:
            return err
        payload = json_object()
        return jsonify(EmailDraftService().create(payload.get("campaign"), payload.get("pdf_link"), payload.get("cc_map", {})))


class HistoryListSaveView(MethodView):
    def _accounts_map(self):
        auth_config = dict(current_app.config)
        if not auth_config.get("TESTING"):
            auth_config.update(read_dotenv())
        return AuthService(auth_config).accounts

    def get(self):
        user, err = _require_api_user()
        if err:
            return err
        proxy = HistoryProxyService(current_app.config.get("HISTORY_APPS_SCRIPT_URL", ""), self._accounts_map())
        return jsonify(proxy.list_campaigns(user))

    def post(self):
        user, err = _require_api_user()
        if err:
            return err
        proxy = HistoryProxyService(current_app.config.get("HISTORY_APPS_SCRIPT_URL", ""), self._accounts_map())
        return jsonify(proxy.save_campaign(json_object(), user))


class HistoryGetView(MethodView):
    def get(self):
        user, err = _require_api_user()
        if err:
            return err
        proxy = HistoryProxyService(current_app.config.get("HISTORY_APPS_SCRIPT_URL", ""))
        return jsonify(proxy.get_campaign(request.args.get("id", ""), user))


class HistoryDeleteView(MethodView):
    def post(self):
        user, err = _require_api_user()
        if err:
            return err
        proxy = HistoryProxyService(current_app.config.get("HISTORY_APPS_SCRIPT_URL", ""))
        return jsonify(proxy.delete_campaign(json_object().get("deleteId"), user))


class ImageProxyView(MethodView):
    def get(self):
        _, err = _require_api_user()
        if err:
            return err
        content, content_type = ImageProxyService().fetch(request.args.get("url", ""))
        return Response(content, mimetype=content_type, headers={"Cache-Control": "public, max-age=300"})


def register_views(app):
    app.add_url_rule("/login", view_func=LoginView.as_view("login"))
    app.add_url_rule("/logout", view_func=LogoutView.as_view("logout"))
    app.add_url_rule("/", view_func=CampaignPageView.as_view("index"))
    api = Blueprint("api", __name__, url_prefix="/api")
    api.add_url_rule("/brands/parse", view_func=BrandImportView.as_view("brands"))
    api.add_url_rule("/brands/add", view_func=BrandAddView.as_view("brands_add"))
    api.add_url_rule("/email-cc/parse", view_func=EmailCCImportView.as_view("email_cc"))
    api.add_url_rule("/campaigns/export", view_func=CampaignExportView.as_view("export"))
    api.add_url_rule("/email/draft", view_func=EmailDraftView.as_view("email_draft"))
    api.add_url_rule("/history", view_func=HistoryListSaveView.as_view("history"))
    api.add_url_rule("/history/get", view_func=HistoryGetView.as_view("history_get"))
    api.add_url_rule("/history/delete", view_func=HistoryDeleteView.as_view("history_delete"))
    api.add_url_rule("/image-proxy", view_func=ImageProxyView.as_view("image_proxy"))
    app.register_blueprint(api)
