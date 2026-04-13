import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from app.config import Settings


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ArtifactStore:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.Lock()

    def create_run(self, request_payload: dict[str, Any]) -> dict[str, Any]:
        job_id = f"job_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:8]}"
        job_dir = self._job_dir(job_id)
        job_dir.mkdir(parents=True, exist_ok=True)
        (job_dir / "steps").mkdir(parents=True, exist_ok=True)

        status = {
            "job_id": job_id,
            "status": "queued",
            "current_agent": "dispatcher",
            "current_step": "accepted",
            "progress": 0,
            "created_at": utc_now_iso(),
            "updated_at": utc_now_iso(),
            "service": "research_report",
            "topic": request_payload["topic"],
            "target_audience": request_payload["target_audience"],
            "task_id": request_payload.get("task_id"),
            "plan_id": request_payload.get("plan_id"),
            "error_message": None,
        }
        self._write_json(job_dir / "request.json", request_payload)
        self._write_json(job_dir / "status.json", status)
        self.append_event(job_id, "system", "任务已创建，等待执行。", level="info")
        return status

    def update_status(self, job_id: str, **fields: Any) -> dict[str, Any]:
        status_path = self._job_dir(job_id) / "status.json"
        status = self._read_json(status_path, {})
        status.update(fields)
        status["updated_at"] = utc_now_iso()
        self._write_json(status_path, status)
        return status

    def append_event(
        self,
        job_id: str,
        agent: str,
        message: str,
        *,
        level: str = "info",
        step_id: str | None = None,
    ) -> None:
        event = {
            "timestamp": utc_now_iso(),
            "agent": agent,
            "message": message,
            "level": level,
            "step_id": step_id,
        }
        event_path = self._job_dir(job_id) / "events.jsonl"
        with self._lock:
            with event_path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(event, ensure_ascii=False) + "\n")

    def save_step_output(self, job_id: str, step_id: str, content: str) -> str:
        step_path = self._job_dir(job_id) / "steps" / f"{step_id}.md"
        self._write_text(step_path, content)
        return str(step_path.relative_to(self.settings.base_dir))

    def write_result(self, job_id: str, report_markdown: str, step_files: dict[str, str]) -> dict[str, Any]:
        result = {
            "job_id": job_id,
            "completed_at": utc_now_iso(),
            "report_markdown": report_markdown,
            "step_files": step_files,
            "summary": self._summarize_markdown(report_markdown),
        }
        job_dir = self._job_dir(job_id)
        self._write_json(job_dir / "result.json", result)
        self._write_text(job_dir / "report.md", report_markdown)
        return result

    def write_error(self, job_id: str, error_text: str) -> None:
        self._write_text(self._job_dir(job_id) / "error.txt", error_text)

    def get_run(self, job_id: str) -> dict[str, Any] | None:
        job_dir = self._job_dir(job_id)
        if not job_dir.exists():
            return None

        result = self._read_json(job_dir / "result.json", None)

        return {
            "status": self._read_json(job_dir / "status.json", {}),
            "request": self._read_json(job_dir / "request.json", {}),
            "result": result,
            "events": self._read_events(job_dir / "events.jsonl"),
            "step_outputs": self._read_step_outputs(job_dir, result),
        }

    def list_runs(self) -> list[dict[str, Any]]:
        runs: list[dict[str, Any]] = []
        for job_dir in sorted(self.settings.runs_dir.glob("job_*")):
            status = self._read_json(job_dir / "status.json", None)
            if not status:
                continue
            request_payload = self._read_json(job_dir / "request.json", {})
            runs.append(
                {
                    **status,
                    "business_goal": request_payload.get("business_goal"),
                    "task_id": status.get("task_id") or request_payload.get("task_id"),
                    "plan_id": status.get("plan_id") or request_payload.get("plan_id"),
                    "has_result": (job_dir / "result.json").exists(),
                }
            )

        runs.sort(key=lambda item: item.get("created_at", ""), reverse=True)
        return runs

    def _job_dir(self, job_id: str) -> Path:
        return self.settings.runs_dir / job_id

    def _write_json(self, path: Path, payload: Any) -> None:
        serialized = json.dumps(payload, ensure_ascii=False, indent=2)
        self._write_text(path, serialized + "\n")

    def _write_text(self, path: Path, content: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = path.with_suffix(path.suffix + ".tmp")
        with self._lock:
            tmp_path.write_text(content, encoding="utf-8")
            tmp_path.replace(path)

    def _read_json(self, path: Path, default: Any) -> Any:
        if not path.exists():
            return default
        return json.loads(path.read_text(encoding="utf-8"))

    def _read_events(self, path: Path) -> list[dict[str, Any]]:
        if not path.exists():
            return []

        events: list[dict[str, Any]] = []
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line:
                    events.append(json.loads(line))
        return events

    def _read_step_outputs(self, job_dir: Path, result: dict[str, Any] | None) -> dict[str, dict[str, str]]:
        ordered_ids: list[str] = []
        step_files: dict[str, str] = {}

        if isinstance(result, dict):
            step_files = result.get("step_files", {}) or {}
            ordered_ids = list(step_files.keys())

        if not ordered_ids:
            ordered_ids = [path.stem for path in sorted((job_dir / "steps").glob("*.md"))]

        outputs: dict[str, dict[str, str]] = {}
        for step_id in ordered_ids:
            relative_path = step_files.get(step_id)
            if relative_path:
                step_path = self.settings.base_dir / relative_path
            else:
                step_path = job_dir / "steps" / f"{step_id}.md"

            if not step_path.exists():
                continue

            outputs[step_id] = {
                "path": str(step_path.relative_to(self.settings.base_dir)),
                "content": step_path.read_text(encoding="utf-8"),
            }

        return outputs

    def _summarize_markdown(self, report_markdown: str) -> str:
        compact = " ".join(report_markdown.split())
        return compact[:180] + ("..." if len(compact) > 180 else "")
