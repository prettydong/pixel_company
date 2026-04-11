from json import JSONDecodeError
from pathlib import Path

from pydantic import ValidationError
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from app.config import Settings, ensure_runtime_dirs, get_settings
from app.models import RunCreatePayload
from app.services.artifacts import ArtifactStore
from app.services.job_runner import JobRunner, STEP_SEQUENCE


def create_app(settings: Settings | None = None) -> Starlette:
    settings = settings or get_settings()
    ensure_runtime_dirs(settings)

    artifact_store = ArtifactStore(settings)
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
