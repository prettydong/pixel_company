import os
from json import JSONDecodeError

from pydantic import ValidationError
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse
from starlette.routing import Route

from app.config import Settings, ensure_runtime_dirs, get_settings
from app.models import RunCreatePayload
from app.services.app_state import AppStateStore, AppStateStoreError
from app.services.artifacts import ArtifactStore
from app.services.asset_catalog import AssetCatalogError, build_asset_catalog
from app.services.job_runner import JobRunner, STEP_SEQUENCE
from app.services.role_asset_cards import (
    RoleAssetCardError,
    RoleAssetCardNotFoundError,
    load_role_asset_card,
    save_role_asset_card,
)


def create_app(settings: Settings | None = None) -> Starlette:
    settings = settings or get_settings()
    ensure_runtime_dirs(settings)

    app_state_store = AppStateStore(settings)
    artifact_store = ArtifactStore(settings)
    job_runner = JobRunner(settings, artifact_store)
    web_dev_url = os.getenv("WEB_DEV_URL", "http://127.0.0.1:3000").strip()

    async def index(_: Request) -> HTMLResponse:
        web_hint = f'<p><strong>前端开发页面：</strong><a href="{web_dev_url}">{web_dev_url}</a></p>'
        html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>API Service</title>
    <style>
      body {{
        font-family: monospace;
        background: #fff6d7;
        color: #24133f;
        padding: 24px;
      }}
      .box {{
        max-width: 720px;
        border: 4px solid #24133f;
        background: #fff;
        padding: 20px;
      }}
      a {{
        color: #c04b00;
      }}
      code {{
        background: #ffe9a6;
        padding: 2px 6px;
      }}
    </style>
  </head>
  <body>
    <div class="box">
      <h1>这是 API 服务，不是前端页面。</h1>
      <p>你现在打开的是 <code>API</code> 端口，所以之前会看到 <code>Not Found</code>。</p>
      {web_hint}
      <p>可用接口：</p>
      <ul>
        <li><code>/api/meta</code></li>
        <li><code>/api/app-state</code></li>
        <li><code>/api/assets</code></li>
        <li><code>/api/assets/roles/{{role_id}}</code></li>
        <li><code>/api/runs</code></li>
        <li><code>/api/runs/{{job_id}}</code></li>
      </ul>
    </div>
  </body>
</html>
"""
        return HTMLResponse(html)

    async def health(_: Request) -> JSONResponse:
        return JSONResponse({"ok": True})

    async def meta(_: Request) -> JSONResponse:
        return JSONResponse(
            {
                "app_name": "纸片人幻想无限公司 API",
                "poll_interval_ms": settings.poll_interval_ms,
                "use_mock_runner": settings.use_mock_runner,
                "steps": STEP_SEQUENCE,
            }
        )

    async def list_runs(_: Request) -> JSONResponse:
        return JSONResponse({"runs": artifact_store.list_runs()})

    async def get_app_state(_: Request) -> JSONResponse:
        try:
            return JSONResponse(app_state_store.get_state())
        except AppStateStoreError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    async def update_app_state(request: Request) -> JSONResponse:
        try:
            payload = await request.json()
        except JSONDecodeError:
            return JSONResponse({"error": "Request body must be valid JSON."}, status_code=400)

        try:
            return JSONResponse(app_state_store.save_state(payload))
        except AppStateStoreError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    async def reset_app_state(_: Request) -> JSONResponse:
        return JSONResponse(app_state_store.reset_state())

    async def list_assets(_: Request) -> JSONResponse:
        try:
            return JSONResponse(build_asset_catalog(settings.assets_dir))
        except AssetCatalogError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    async def get_role_asset(request: Request) -> JSONResponse:
        role_id = request.path_params["role_id"]
        try:
            role_card = load_role_asset_card(settings.assets_dir, role_id)
        except RoleAssetCardNotFoundError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        except RoleAssetCardError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return JSONResponse({"role_card": role_card})

    async def update_role_asset(request: Request) -> JSONResponse:
        role_id = request.path_params["role_id"]
        try:
            payload = await request.json()
        except JSONDecodeError:
            return JSONResponse({"error": "Request body must be valid JSON."}, status_code=400)

        try:
            role_card = save_role_asset_card(settings.assets_dir, role_id, payload)
        except RoleAssetCardError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return JSONResponse({"role_card": role_card})

    async def create_run(request: Request) -> JSONResponse:
        try:
            payload = RunCreatePayload.model_validate(await request.json())
        except JSONDecodeError:
            return JSONResponse({"error": "Request body must be valid JSON."}, status_code=400)
        except ValidationError as exc:
            return JSONResponse({"error": exc.errors()}, status_code=400)

        status = job_runner.submit(payload.model_dump())
        return JSONResponse({"job_id": status["job_id"], "status": status}, status_code=201)

    async def get_run(request: Request) -> JSONResponse:
        job_id = request.path_params["job_id"]
        run = artifact_store.get_run(job_id)
        if run is None:
            return JSONResponse({"error": f"Run {job_id} not found."}, status_code=404)
        return JSONResponse(run)

    middleware = [
        Middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_credentials=False,
            allow_methods=["*"],
            allow_headers=["*"],
        )
    ]

    routes = [
        Route("/", endpoint=index),
        Route("/healthz", endpoint=health),
        Route("/api/meta", endpoint=meta),
        Route("/api/app-state", endpoint=get_app_state, methods=["GET"]),
        Route("/api/app-state", endpoint=update_app_state, methods=["PUT"]),
        Route("/api/app-state", endpoint=reset_app_state, methods=["DELETE"]),
        Route("/api/assets", endpoint=list_assets, methods=["GET"]),
        Route("/api/assets/roles/{role_id:str}", endpoint=get_role_asset, methods=["GET"]),
        Route("/api/assets/roles/{role_id:str}", endpoint=update_role_asset, methods=["PUT"]),
        Route("/api/runs", endpoint=list_runs, methods=["GET"]),
        Route("/api/runs", endpoint=create_run, methods=["POST"]),
        Route("/api/runs/{job_id:str}", endpoint=get_run, methods=["GET"]),
    ]

    return Starlette(debug=True, routes=routes, middleware=middleware)


app = create_app()
