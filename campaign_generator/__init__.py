"""Flask application factory. No server starts during import."""

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from .config import Config
from .services.history_proxy import AppsScriptError


def create_app(config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if config:
        app.config.update(config)
    app.json.ensure_ascii = False

    from .views import register_views

    register_views(app)

    @app.errorhandler(ValueError)
    def invalid_input(error):
        return jsonify(error=str(error)), 400

    @app.errorhandler(AppsScriptError)
    def apps_script_error(error):
        return jsonify(success=False, error=str(error)), error.status_code

    @app.errorhandler(HTTPException)
    def http_error(error):
        if request.path.startswith("/api/"):
            return jsonify(error=error.description), error.code
        return error

    return app
