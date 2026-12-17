import threading

import pytest
from werkzeug.serving import make_server

from campaign_generator import create_app


@pytest.fixture
def app():
    return create_app({
        "TESTING": True,
        "AUTH_DISABLED": True,
        "GOOGLE_SHEETS_URL": "",
        "HISTORY_APPS_SCRIPT_URL": "",
    })


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def live_url(app):
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
    thread.join()
    server.server_close()
