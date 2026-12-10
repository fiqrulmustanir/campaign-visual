"""HTTP adapters: validate requests and delegate work to services."""

from flask import Blueprint, Response, jsonify, render_template, request
from flask.views import MethodView

from .services.brands import BrandCsvParser, EmailCCParser
from .services.campaigns import CampaignExportService
from .services.email import EmailDraftService


def json_object():
    payload = request.get_json()
    if not isinstance(payload, dict):
        raise ValueError("Request harus berupa objek JSON.")
    return payload


class CampaignPageView(MethodView):
    def get(self):
        return render_template("index.html")


class BrandImportView(MethodView):
    def post(self):
        return jsonify(brands=BrandCsvParser().parse(json_object().get("csv")))


class EmailCCImportView(MethodView):
    def post(self):
        return jsonify(cc=EmailCCParser().parse(json_object().get("csv")))


class CampaignExportView(MethodView):
    def post(self):
        filename, content = CampaignExportService().export(json_object())
        return Response(content, mimetype="application/json", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


class EmailDraftView(MethodView):
    def post(self):
        payload = json_object()
        return jsonify(EmailDraftService().create(payload.get("campaign"), payload.get("pdf_link"), payload.get("cc_map", {})))


def register_views(app):
    app.add_url_rule("/", view_func=CampaignPageView.as_view("index"))
    api = Blueprint("api", __name__, url_prefix="/api")
    api.add_url_rule("/brands/parse", view_func=BrandImportView.as_view("brands"))
    api.add_url_rule("/email-cc/parse", view_func=EmailCCImportView.as_view("email_cc"))
    api.add_url_rule("/campaigns/export", view_func=CampaignExportView.as_view("export"))
    api.add_url_rule("/email/draft", view_func=EmailDraftView.as_view("email_draft"))
    app.register_blueprint(api)
