from json import JSONDecodeError
from pathlib import Path

from pydantic import ValidationError
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from app.config import Settings, ensure_runtime_dirs, get_settings
from app.models import RunCreatePayload, TaskCreatePayload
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
from app.services.task_store import TaskStore, TaskStoreError


def create_app(settings: Settings | None = None) -> Starlette:
    settings = settings or get_settings()
    ensure_runtime_dirs(settings)

    app_state_store = AppStateStore(settings)
    artifact_store = ArtifactStore(settings)
    task_store = TaskStore(settings)
    job_runner = JobRunner(settings, artifact_store)

    async def index(_: Request) -> FileResponse:
        return FileResponse(settings.web_dir / "index.html")

    async def health(_: Request) -> JSONResponse:
        return JSONResponse({"ok": True})

    async def meta(_: Request) -> JSONResponse:
        return JSONResponse(
            {
                "app_name": "纸片人幻想无限公司",
                "poll_interval_ms": settings.poll_interval_ms,
                "use_mock_runner": settings.use_mock_runner,
                "steps": STEP_SEQUENCE,
            }
        )

    async def list_runs(_: Request) -> JSONResponse:
        return JSONResponse({"runs": artifact_store.list_runs()})

    def task_store_error_response(exc: TaskStoreError) -> JSONResponse:
        status_code = 404 if "not found" in str(exc).lower() else 400
        return JSONResponse({"error": str(exc)}, status_code=status_code)

    async def list_tasks(_: Request) -> JSONResponse:
        return JSONResponse({"tasks": task_store.list_tasks(artifact_store=artifact_store)})

    async def get_task(request: Request) -> JSONResponse:
        task_id = request.path_params["task_id"]
        task = task_store.get_task(task_id, artifact_store=artifact_store)
        if task is None:
            return JSONResponse({"error": f"Task {task_id} not found."}, status_code=404)
        return JSONResponse(task)

    async def create_task(request: Request) -> JSONResponse:
        try:
            payload = TaskCreatePayload.model_validate(await request.json())
        except JSONDecodeError:
            return JSONResponse({"error": "Request body must be valid JSON."}, status_code=400)
        except ValidationError as exc:
            return JSONResponse({"error": exc.errors()}, status_code=400)

        try:
            task = task_store.create_task(payload.model_dump())
        except TaskStoreError as exc:
            return task_store_error_response(exc)
        return JSONResponse(task, status_code=201)

    async def generate_task_plan(request: Request) -> JSONResponse:
        task_id = request.path_params["task_id"]
        try:
            task = task_store.generate_plan(task_id)
        except TaskStoreError as exc:
            return task_store_error_response(exc)
        return JSONResponse(task)

    async def approve_task(request: Request) -> JSONResponse:
        task_id = request.path_params["task_id"]
        try:
            task = task_store.approve_task(task_id, job_runner.submit)
        except TaskStoreError as exc:
            return task_store_error_response(exc)
        return JSONResponse(task)

    async def cancel_task(request: Request) -> JSONResponse:
        task_id = request.path_params["task_id"]
        try:
            task = task_store.cancel_task(task_id)
        except TaskStoreError as exc:
            return task_store_error_response(exc)
        return JSONResponse(task)

    async def list_task_runs(request: Request) -> JSONResponse:
        task_id = request.path_params["task_id"]
        try:
            runs = task_store.list_task_runs(task_id, artifact_store)
        except TaskStoreError as exc:
            return task_store_error_response(exc)
        return JSONResponse({"runs": runs})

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
        Route("/api/tasks", endpoint=list_tasks, methods=["GET"]),
        Route("/api/tasks", endpoint=create_task, methods=["POST"]),
        Route("/api/tasks/{task_id:str}", endpoint=get_task, methods=["GET"]),
        Route("/api/tasks/{task_id:str}/plan", endpoint=generate_task_plan, methods=["POST"]),
        Route("/api/tasks/{task_id:str}/approve", endpoint=approve_task, methods=["POST"]),
        Route("/api/tasks/{task_id:str}/cancel", endpoint=cancel_task, methods=["POST"]),
        Route("/api/tasks/{task_id:str}/runs", endpoint=list_task_runs, methods=["GET"]),
        Route("/api/runs", endpoint=list_runs, methods=["GET"]),
        Route("/api/runs", endpoint=create_run, methods=["POST"]),
        Route("/api/runs/{job_id:str}", endpoint=get_run, methods=["GET"]),
        Mount(
            "/static/assets",
            app=StaticFiles(directory=str(Path(settings.assets_dir))),
            name="static-assets",
        ),
        Mount(
            "/static",
            app=StaticFiles(directory=str(Path(settings.web_dir))),
            name="static",
        ),
    ]

    return Starlette(debug=True, routes=routes)


app = create_app()
