from __future__ import annotations

import json
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Callable
from uuid import uuid4

from app.config import Settings
from app.services.artifacts import utc_now_iso
from app.services.role_cards import STEP_SEQUENCE


TASK_STATUS_VALUES = {
    "draft",
    "planning",
    "awaiting_approval",
    "approved",
    "running",
    "done",
    "failed",
    "cancelled",
}
PLAN_STATUS_VALUES = {"missing", "generating", "ready", "superseded"}
APPROVAL_STATUS_VALUES = {"pending", "approved", "cancelled"}
STEP_OWNER_LABELS = {
    "dispatcher": "CEO / Dispatcher",
    "strategist": "PM / Strategist",
    "researcher": "Researcher",
    "producer": "Producer",
    "reviewer": "Reviewer / QA",
}


class TaskStoreError(ValueError):
    """Raised when task persistence fails or receives invalid input."""


class TaskStore:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.Lock()

    def list_tasks(self, artifact_store: Any | None = None) -> list[dict[str, Any]]:
        tasks: list[dict[str, Any]] = []
        for task_dir in sorted(self.settings.tasks_dir.glob("task_*")):
            bundle = self._read_bundle(task_dir.name)
            tasks.append(self._finalize_bundle(bundle, artifact_store=artifact_store, persist=True))

        tasks.sort(key=lambda bundle: bundle["task"].get("created_at", ""), reverse=True)
        return tasks

    def get_task(self, task_id: str, artifact_store: Any | None = None) -> dict[str, Any] | None:
        task_id = self._normalize_id(task_id, "task_id")
        task_dir = self._task_dir(task_id)
        if not task_dir.exists():
            return None

        bundle = self._read_bundle(task_id)
        return self._finalize_bundle(bundle, artifact_store=artifact_store, persist=True)

    def create_task(self, request_payload: dict[str, Any]) -> dict[str, Any]:
        task_id = self._build_task_id()
        task_dir = self._task_dir(task_id)
        task_dir.mkdir(parents=True, exist_ok=True)
        (task_dir / "runs").mkdir(parents=True, exist_ok=True)

        now = utc_now_iso()
        constraints = self._normalize_optional_text(request_payload.get("constraints")) or "无"
        language = self._normalize_optional_text(request_payload.get("language")) or "zh-CN"
        task = {
            "task_id": task_id,
            "status": "draft",
            "created_at": now,
            "updated_at": now,
            "topic": self._normalize_required_text(request_payload.get("topic"), "topic"),
            "business_goal": self._normalize_required_text(request_payload.get("business_goal"), "business_goal"),
            "target_audience": self._normalize_required_text(request_payload.get("target_audience"), "target_audience"),
            "constraints": constraints,
            "language": language,
            "latest_plan_id": None,
            "latest_run_id": None,
            "active_run_id": None,
        }
        plan = self._build_missing_plan(task_id)
        approval = self._build_default_approval(task_id)
        runs_index = {"task_id": task_id, "run_ids": []}

        self._write_json(task_dir / "task.json", task)
        self._write_json(task_dir / "plan.json", plan)
        self._write_json(task_dir / "approval.json", approval)
        self._write_json(task_dir / "runs" / "index.json", runs_index)
        self._append_timeline(task_id, "task_created", f"任务《{task['topic']}》已创建。", {"status": "draft"})
        return self.get_task(task_id) or {"task": task, "plan": plan, "approval": approval, "runs": []}

    def generate_plan(self, task_id: str) -> dict[str, Any]:
        bundle = self._require_bundle(task_id)
        task = bundle["task"]
        if task["status"] in {"running", "done", "failed", "cancelled"}:
            raise TaskStoreError(f"Task {task_id} cannot generate a new plan from status '{task['status']}'.")

        now = utc_now_iso()
        plan_id = self._build_plan_id()
        plan = self._build_plan(task, plan_id, now)
        approval = {
            **bundle["approval"],
            "status": "pending",
            "approved_at": None,
            "approved_run_id": None,
            "cancelled_at": None,
            "updated_at": now,
        }
        task = {
            **task,
            "status": "awaiting_approval",
            "latest_plan_id": plan_id,
            "updated_at": now,
        }

        self._write_json(self._task_dir(task_id) / "task.json", task)
        self._write_json(self._task_dir(task_id) / "plan.json", plan)
        self._write_json(self._task_dir(task_id) / "approval.json", approval)
        self._append_timeline(
            task_id,
            "plan_ready",
            f"CEO 已生成 Plan《{plan['headline']}》，等待确认开工。",
            {"plan_id": plan_id, "status": "awaiting_approval"},
        )
        return self.get_task(task_id) or {"task": task, "plan": plan, "approval": approval, "runs": []}

    def approve_task(self, task_id: str, run_creator: Callable[[dict[str, Any]], dict[str, Any]]) -> dict[str, Any]:
        bundle = self._require_bundle(task_id)
        task = bundle["task"]
        plan = bundle["plan"]
        approval = bundle["approval"]

        if plan.get("status") != "ready" or not plan.get("plan_id"):
            raise TaskStoreError(f"Task {task_id} does not have a ready plan.")
        if task["status"] in {"running", "done", "failed", "cancelled"}:
            raise TaskStoreError(f"Task {task_id} cannot be approved from status '{task['status']}'.")

        run_request = {
            "topic": task["topic"],
            "business_goal": task["business_goal"],
            "target_audience": task["target_audience"],
            "constraints": task["constraints"],
            "language": task["language"],
            "task_id": task_id,
            "plan_id": plan["plan_id"],
            "plan_headline": plan["headline"],
        }
        run_status = run_creator(run_request)
        run_id = self._normalize_required_text(run_status.get("job_id"), "job_id")
        now = utc_now_iso()

        approval = {
            **approval,
            "status": "approved",
            "approved_at": now,
            "approved_run_id": run_id,
            "cancelled_at": None,
            "updated_at": now,
        }
        task = {
            **task,
            "status": "running",
            "latest_run_id": run_id,
            "active_run_id": run_id,
            "updated_at": now,
        }
        runs_index = bundle["runs_index"]
        run_ids = [entry for entry in runs_index.get("run_ids", []) if entry != run_id]
        run_ids.insert(0, run_id)
        runs_index = {"task_id": task_id, "run_ids": run_ids}

        self._write_json(self._task_dir(task_id) / "task.json", task)
        self._write_json(self._task_dir(task_id) / "approval.json", approval)
        self._write_json(self._task_dir(task_id) / "runs" / "index.json", runs_index)
        self._append_timeline(
            task_id,
            "task_approved",
            f"Plan 已确认开工，执行单 {run_id} 已创建。",
            {"plan_id": plan["plan_id"], "run_id": run_id, "status": "running"},
        )

        finalized = self.get_task(task_id) or {"task": task, "plan": plan, "approval": approval, "runs": []}
        finalized["run"] = run_status
        return finalized

    def cancel_task(self, task_id: str) -> dict[str, Any]:
        bundle = self._require_bundle(task_id)
        task = bundle["task"]
        if task["status"] in {"running", "done", "failed"}:
            raise TaskStoreError(f"Task {task_id} cannot be cancelled from status '{task['status']}'.")

        now = utc_now_iso()
        approval = {
            **bundle["approval"],
            "status": "cancelled",
            "cancelled_at": now,
            "updated_at": now,
        }
        task = {
            **task,
            "status": "cancelled",
            "active_run_id": None,
            "updated_at": now,
        }

        self._write_json(self._task_dir(task_id) / "task.json", task)
        self._write_json(self._task_dir(task_id) / "approval.json", approval)
        self._append_timeline(task_id, "task_cancelled", "任务已取消。", {"status": "cancelled"})
        return self.get_task(task_id) or {"task": task, "plan": bundle["plan"], "approval": approval, "runs": []}

    def list_task_runs(self, task_id: str, artifact_store: Any) -> list[dict[str, Any]]:
        bundle = self._require_bundle(task_id)
        return self._collect_linked_runs(bundle["runs_index"], artifact_store)

    def _require_bundle(self, task_id: str) -> dict[str, Any]:
        normalized_task_id = self._normalize_id(task_id, "task_id")
        task_dir = self._task_dir(normalized_task_id)
        if not task_dir.exists():
            raise TaskStoreError(f"Task {task_id} not found.")
        return self._read_bundle(normalized_task_id)

    def _read_bundle(self, task_id: str) -> dict[str, Any]:
        task_dir = self._task_dir(task_id)
        task = self._read_json(task_dir / "task.json", None)
        if not isinstance(task, dict):
            raise TaskStoreError(f"Task file is missing or invalid: {task_id}/task.json")

        plan = self._read_json(task_dir / "plan.json", self._build_missing_plan(task_id))
        approval = self._read_json(task_dir / "approval.json", self._build_default_approval(task_id))
        runs_index = self._read_json(task_dir / "runs" / "index.json", {"task_id": task_id, "run_ids": []})
        if not isinstance(runs_index, dict):
            raise TaskStoreError(f"Task runs index is invalid: {task_id}/runs/index.json")

        return {
            "task": task,
            "plan": plan,
            "approval": approval,
            "runs_index": runs_index,
            "timeline": self._read_timeline(task_dir / "timeline.jsonl"),
        }

    def _finalize_bundle(
        self,
        bundle: dict[str, Any],
        *,
        artifact_store: Any | None = None,
        persist: bool = False,
    ) -> dict[str, Any]:
        task = dict(bundle["task"])
        plan = dict(bundle["plan"])
        approval = dict(bundle["approval"])
        runs_index = dict(bundle["runs_index"])
        timeline = list(bundle["timeline"])
        linked_runs = self._collect_linked_runs(runs_index, artifact_store) if artifact_store else []

        next_status = task.get("status")
        active_run_id = task.get("active_run_id")
        latest_run_id = task.get("latest_run_id")

        if linked_runs:
            current_run = linked_runs[0]
            current_run_id = current_run.get("job_id")
            current_run_status = current_run.get("status")
            latest_run_id = current_run_id or latest_run_id

            if current_run_status in {"queued", "running"}:
                next_status = "running"
                active_run_id = current_run_id
            elif current_run_status == "done":
                next_status = "done"
                active_run_id = None
            elif current_run_status == "failed":
                next_status = "failed"
                active_run_id = None
        elif artifact_store and task.get("status") == "running":
            next_status = "approved"
            active_run_id = None

        changed = (
            next_status != task.get("status")
            or active_run_id != task.get("active_run_id")
            or latest_run_id != task.get("latest_run_id")
        )
        if changed:
            task["status"] = next_status
            task["active_run_id"] = active_run_id
            task["latest_run_id"] = latest_run_id
            task["updated_at"] = utc_now_iso()
            if persist:
                self._write_json(self._task_dir(task["task_id"]) / "task.json", task)

        return {
            "task": task,
            "plan": plan,
            "approval": approval,
            "runs": linked_runs,
            "timeline": timeline,
            "active_run_id": active_run_id,
        }

    def _collect_linked_runs(self, runs_index: dict[str, Any], artifact_store: Any) -> list[dict[str, Any]]:
        if not artifact_store:
            return []

        run_ids = [
            self._normalize_optional_text(run_id)
            for run_id in runs_index.get("run_ids", [])
            if self._normalize_optional_text(run_id)
        ]
        if not run_ids:
            return []

        runs_by_id = {run.get("job_id"): run for run in artifact_store.list_runs()}
        return [runs_by_id[run_id] for run_id in run_ids if run_id in runs_by_id]

    def _build_plan(self, task: dict[str, Any], plan_id: str, now: str) -> dict[str, Any]:
        constraints = task.get("constraints") or "无特殊约束"
        objective = task["business_goal"]
        topic = task["topic"]

        return {
            "task_id": task["task_id"],
            "plan_id": plan_id,
            "status": "ready",
            "generated_at": now,
            "updated_at": now,
            "headline": f"{topic} 执行 Plan",
            "objective": objective,
            "target_audience": task["target_audience"],
            "language": task["language"],
            "constraints": constraints,
            "success_criteria": [
                "围绕任务主题输出一份结构完整、可交付的最终报告。",
                "执行链条保持 5 角色顺序交接，所有中间产物可回溯。",
                "最终建议必须能支撑业务下一步决策或落地动作。",
            ],
            "launch_checklist": [
                "确认任务主题、目标和目标读者已经冻结。",
                "确认 CEO Plan 已审核，可以进入正式执行。",
                "确认当前办公室任命和汇报链可追踪。",
            ],
            "workstreams": [
                {
                    "id": step["id"],
                    "label": step["label"],
                    "owner": STEP_OWNER_LABELS.get(step["id"], step["label"]),
                    "objective": self._plan_objective_for_step(step["id"], task),
                }
                for step in STEP_SEQUENCE
            ],
            "risk_notes": [
                "如果输入边界不清，后续所有角色都会被迫补猜。",
                "如果在未确认 Plan 前直接开工，最终报告容易偏离业务目标。",
                "如果没有持续汇报入口，执行中问题会被拖到最终交付阶段才暴露。",
            ],
        }

    def _plan_objective_for_step(self, step_id: str, task: dict[str, Any]) -> str:
        topic = task["topic"]
        if step_id == "dispatcher":
            return f"把《{topic}》的目标、边界和交付要求拆成内部执行 brief。"
        if step_id == "strategist":
            return "基于 brief 设计结构化 Plan、章节与验收标准。"
        if step_id == "researcher":
            return "围绕 Plan 生成研究判断、风险和关键材料。"
        if step_id == "producer":
            return "将结构和材料整合为正式 Markdown 报告草稿。"
        return "对最终交付稿做质量审校，产出可直接交付的最终版。"

    def _build_missing_plan(self, task_id: str) -> dict[str, Any]:
        return {
            "task_id": task_id,
            "plan_id": None,
            "status": "missing",
            "generated_at": None,
            "updated_at": None,
            "headline": None,
            "objective": None,
            "target_audience": None,
            "language": None,
            "constraints": None,
            "success_criteria": [],
            "launch_checklist": [],
            "workstreams": [],
            "risk_notes": [],
        }

    def _build_default_approval(self, task_id: str) -> dict[str, Any]:
        return {
            "task_id": task_id,
            "status": "pending",
            "approved_at": None,
            "approved_run_id": None,
            "cancelled_at": None,
            "updated_at": None,
        }

    def _append_timeline(self, task_id: str, event_type: str, message: str, payload: dict[str, Any] | None = None) -> None:
        event = {
            "timestamp": utc_now_iso(),
            "type": event_type,
            "message": message,
            "payload": payload or {},
        }
        path = self._task_dir(task_id) / "timeline.jsonl"
        with self._lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(event, ensure_ascii=False) + "\n")

    def _read_timeline(self, path: Path) -> list[dict[str, Any]]:
        if not path.exists():
            return []

        events: list[dict[str, Any]] = []
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line:
                    events.append(json.loads(line))
        return events

    def _task_dir(self, task_id: str) -> Path:
        return self.settings.tasks_dir / task_id

    def _build_task_id(self) -> str:
        return f"task_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:8]}"

    def _build_plan_id(self) -> str:
        return f"plan_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:8]}"

    def _normalize_id(self, value: Any, field: str) -> str:
        compact = self._normalize_required_text(value, field)
        if "/" in compact or compact.startswith("."):
            raise TaskStoreError(f"Invalid {field}: {compact}")
        return compact

    def _normalize_required_text(self, value: Any, field: str) -> str:
        compact = self._normalize_optional_text(value)
        if compact is None:
            raise TaskStoreError(f"Task field '{field}' must be a non-empty string.")
        return compact

    def _normalize_optional_text(self, value: Any) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise TaskStoreError("Task payload fields must be strings or null.")
        compact = value.strip()
        return compact or None

    def _read_json(self, path: Path, default: Any) -> Any:
        if not path.exists():
            return default
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise TaskStoreError(f"Invalid task JSON: {path}") from exc

    def _write_json(self, path: Path, payload: Any) -> None:
        serialized = json.dumps(payload, ensure_ascii=False, indent=2)
        tmp_path = path.with_suffix(path.suffix + ".tmp")
        with self._lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path.write_text(serialized + "\n", encoding="utf-8")
            tmp_path.replace(path)
