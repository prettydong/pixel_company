import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    base_dir: Path
    artifacts_dir: Path
    tasks_dir: Path
    runs_dir: Path
    web_dir: Path
    assets_dir: Path
    runtime_dir: Path
    host: str
    port: int
    poll_interval_ms: int
    use_mock_runner: bool
    mock_step_delay_seconds: float


def get_settings() -> Settings:
    artifacts_dir = BASE_DIR / "artifacts"
    tasks_dir = artifacts_dir / "tasks"
    runs_dir = artifacts_dir / "runs"
    web_dir = BASE_DIR / "app" / "web"
    assets_dir = BASE_DIR / "app" / "assets"
    runtime_dir = BASE_DIR / ".runtime"

    return Settings(
        base_dir=BASE_DIR,
        artifacts_dir=artifacts_dir,
        tasks_dir=tasks_dir,
        runs_dir=runs_dir,
        web_dir=web_dir,
        assets_dir=assets_dir,
        runtime_dir=runtime_dir,
        host=os.getenv("APP_HOST", "127.0.0.1"),
        port=int(os.getenv("APP_PORT", "8000")),
        poll_interval_ms=int(os.getenv("POLL_INTERVAL_MS", "2000")),
        use_mock_runner=_env_bool("USE_MOCK_RUNNER", False),
        mock_step_delay_seconds=float(os.getenv("MOCK_STEP_DELAY_SECONDS", "1.5")),
    )


def ensure_runtime_dirs(settings: Settings) -> None:
    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
    settings.tasks_dir.mkdir(parents=True, exist_ok=True)
    settings.runs_dir.mkdir(parents=True, exist_ok=True)
    settings.runtime_dir.mkdir(parents=True, exist_ok=True)
    (settings.runtime_dir / "xdg-data").mkdir(parents=True, exist_ok=True)


def configure_crewai_runtime(settings: Settings) -> None:
    ensure_runtime_dirs(settings)

    xdg_data_home = settings.runtime_dir / "xdg-data"
    os.environ.setdefault("XDG_DATA_HOME", str(xdg_data_home))

    api_base = os.getenv("OPENAI_API_BASE")
    if api_base and not os.getenv("OPENAI_BASE_URL"):
        os.environ["OPENAI_BASE_URL"] = api_base


def validate_model_environment() -> None:
    required = ("OPENAI_API_BASE", "OPENAI_API_KEY", "OPENAI_MODEL_NAME")
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        missing_list = ", ".join(missing)
        raise RuntimeError(
            f"Missing required environment variables: {missing_list}. "
            "Set them in your shell or .env before using the real runner."
        )
