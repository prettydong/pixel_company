import json
import os
import threading
from pathlib import Path

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response
from starlette.routing import Route
from watchfiles import watch

from app.config import Settings, get_settings


NO_CACHE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
}


class WebAssetWatcher:
    def __init__(self, *paths: Path) -> None:
        self.paths = tuple(path for path in paths if path.exists())
        self._version = 0
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread = threading.Thread(target=self._watch_loop, daemon=True)
        self._thread.start()

    @property
    def version(self) -> int:
        with self._lock:
            return self._version

    def _bump(self) -> None:
        with self._lock:
            self._version += 1

    def _watch_loop(self) -> None:
        if not self.paths:
            return

        for _changes in watch(*self.paths, stop_event=self._stop_event):
            self._bump()


def _read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def resolve_static_asset_path(web_dir: Path, assets_dir: Path, path: str) -> Path | None:
    if path.startswith("assets/"):
        root_dir = assets_dir
        relative_path = path.removeprefix("assets/")
    else:
        root_dir = web_dir
        relative_path = path

    asset_path = (root_dir / relative_path).resolve()
    try:
        asset_path.relative_to(root_dir.resolve())
    except ValueError:
        return None

    if not asset_path.exists() or not asset_path.is_file():
        return None

    return asset_path


def _inject_dev_runtime(html: str, api_base: str) -> str:
    payload = (
        "<script>"
        f"window.__API_BASE__ = {json.dumps(api_base)};"
        "window.__WEB_DEV__ = true;"
        "</script>"
        '<script src="/__dev__/reload.js"></script>'
    )
    return html.replace("</body>", f"{payload}\n  </body>")


def create_app(settings: Settings | None = None) -> Starlette:
    settings = settings or get_settings()
    api_base = os.getenv("WEB_DEV_API_BASE", f"http://127.0.0.1:{settings.port}")
    watcher = WebAssetWatcher(settings.web_dir, settings.assets_dir)

    async def index(_: Request) -> HTMLResponse:
        html = _inject_dev_runtime(_read_text(settings.web_dir / "index.html"), api_base)
        return HTMLResponse(html, headers=NO_CACHE_HEADERS)

    async def version(_: Request) -> JSONResponse:
        return JSONResponse({"version": watcher.version}, headers=NO_CACHE_HEADERS)

    async def reload_js(_: Request) -> PlainTextResponse:
        script = """
const POLL_MS = 700;
let currentVersion = null;

async function checkVersion() {
  try {
    const response = await fetch("/__dev__/version", { cache: "no-store" });
    if (!response.ok) return;
    const payload = await response.json();
    if (currentVersion === null) {
      currentVersion = payload.version;
      return;
    }
    if (payload.version !== currentVersion) {
      window.location.reload();
    }
  } catch (_error) {
  }
}

window.setInterval(checkVersion, POLL_MS);
void checkVersion();
"""
        return PlainTextResponse(script.strip(), media_type="application/javascript", headers=NO_CACHE_HEADERS)

    async def static_asset(request: Request) -> Response:
        asset_path = resolve_static_asset_path(settings.web_dir, settings.assets_dir, request.path_params["path"])
        if asset_path is None:
            return PlainTextResponse("Not Found", status_code=404)
        return FileResponse(asset_path, headers=NO_CACHE_HEADERS)

    async def spa_fallback(_: Request) -> HTMLResponse:
        html = _inject_dev_runtime(_read_text(settings.web_dir / "index.html"), api_base)
        return HTMLResponse(html, headers=NO_CACHE_HEADERS)

    routes = [
        Route("/", endpoint=index),
        Route("/__dev__/version", endpoint=version),
        Route("/__dev__/reload.js", endpoint=reload_js),
        Route("/static/{path:path}", endpoint=static_asset),
        Route("/{path:path}", endpoint=spa_fallback),
    ]

    return Starlette(debug=True, routes=routes)


app = create_app()
