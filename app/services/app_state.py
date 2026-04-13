from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

from app.config import Settings
from app.services.artifacts import utc_now_iso


APP_STATE_VERSION = 1
APP_STATE_ALLOWED_VIEWS = {"board", "control", "artifacts", "market"}
APP_STATE_ALLOWED_PANEL_IDS = {"idle", "mission", "recruit", "queue", "compose", "feed", "report", "rooms"}
APP_STATE_ALLOWED_OFFICE_IDS = {
    "dispatcher",
    "strategist",
    "researcher",
    "producer",
    "reviewer",
    "reception",
    "archive",
    "breakroom",
}
DEFAULT_APP_STATE = {
    "currentView": "board",
    "selectedOfficeId": "dispatcher",
    "openTaskPanelId": "idle",
    "selectedRecruitCandidateId": None,
    "appointedChiefId": None,
    "appointedOfficeCharacterIds": {},
    "selectedTaskId": None,
    "selectedPlanId": None,
    "selectedJobId": None,
}


class AppStateStoreError(ValueError):
    """Raised when persisted app state is malformed."""


class AppStateStore:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._path = settings.artifacts_dir / "app-state.json"
        self._lock = threading.Lock()

    def get_state(self) -> dict[str, Any]:
        payload = self._read_payload()
        if payload is None:
            return self._default_payload()
        return payload

    def save_state(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise AppStateStoreError("App state payload must be a JSON object.")

        allowed_keys = {"version", "updated_at", "state"}
        unknown_keys = sorted(key for key in payload if key not in allowed_keys)
        if unknown_keys:
            raise AppStateStoreError(f"App state payload contains unknown fields: {', '.join(unknown_keys)}")

        version = payload.get("version")
        if version is not None and version != APP_STATE_VERSION:
            raise AppStateStoreError(f"Unsupported app state version: {version}")

        existing_payload = self._read_payload()
        existing_state = existing_payload["state"] if isinstance(existing_payload, dict) else None
        state = self._validate_state(payload.get("state"), existing_state=existing_state)
        stored = {
            "version": APP_STATE_VERSION,
            "updated_at": utc_now_iso(),
            "state": state,
        }
        self._write_json(self._path, stored)
        return stored

    def reset_state(self) -> dict[str, Any]:
        with self._lock:
            if self._path.exists():
                self._path.unlink()
        return self._default_payload()

    def _default_payload(self) -> dict[str, Any]:
        return {
            "version": APP_STATE_VERSION,
            "updated_at": None,
            "state": {
                **DEFAULT_APP_STATE,
                "appointedOfficeCharacterIds": dict(DEFAULT_APP_STATE["appointedOfficeCharacterIds"]),
            },
        }

    def _read_payload(self) -> dict[str, Any] | None:
        if not self._path.exists():
            return None

        try:
            payload = json.loads(self._path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise AppStateStoreError(f"Invalid app state JSON: {self._path}") from exc

        if not isinstance(payload, dict):
            raise AppStateStoreError("App state file must contain a JSON object.")

        version = payload.get("version")
        if version != APP_STATE_VERSION:
            raise AppStateStoreError(f"Unsupported app state version: {version}")

        updated_at = payload.get("updated_at")
        if updated_at is not None and not isinstance(updated_at, str):
            raise AppStateStoreError("App state updated_at must be a string or null.")

        return {
            "version": APP_STATE_VERSION,
            "updated_at": updated_at,
            "state": self._validate_state(payload.get("state")),
        }

    def _validate_state(self, state: Any, *, existing_state: dict[str, Any] | None = None) -> dict[str, Any]:
        if not isinstance(state, dict):
            raise AppStateStoreError("App state payload must include a 'state' object.")

        required_keys = {
            "currentView",
            "selectedOfficeId",
            "openTaskPanelId",
            "selectedRecruitCandidateId",
            "appointedChiefId",
            "selectedJobId",
        }
        optional_keys = {"appointedOfficeCharacterIds", "selectedTaskId", "selectedPlanId"}
        expected_keys = required_keys | optional_keys
        actual_keys = set(state)
        missing_keys = sorted(required_keys - actual_keys)
        unknown_keys = sorted(actual_keys - expected_keys)
        if missing_keys:
            raise AppStateStoreError(f"App state is missing required fields: {', '.join(missing_keys)}")
        if unknown_keys:
            raise AppStateStoreError(f"App state contains unknown fields: {', '.join(unknown_keys)}")

        current_view = self._require_string(state.get("currentView"), "currentView")
        if current_view not in APP_STATE_ALLOWED_VIEWS:
            raise AppStateStoreError(f"Invalid currentView: {current_view}")

        selected_office_id = self._require_string(state.get("selectedOfficeId"), "selectedOfficeId")
        if selected_office_id not in APP_STATE_ALLOWED_OFFICE_IDS:
            raise AppStateStoreError(f"Invalid selectedOfficeId: {selected_office_id}")

        open_task_panel_id = self._require_string(state.get("openTaskPanelId"), "openTaskPanelId")
        if open_task_panel_id not in APP_STATE_ALLOWED_PANEL_IDS:
            raise AppStateStoreError(f"Invalid openTaskPanelId: {open_task_panel_id}")

        existing_assignments = None
        if isinstance(existing_state, dict):
            existing_assignments = existing_state.get("appointedOfficeCharacterIds")

        appointed_chief_id = self._optional_string(state.get("appointedChiefId"), "appointedChiefId")
        appointed_office_character_ids = self._validate_appointed_office_character_ids(
            state.get("appointedOfficeCharacterIds") if "appointedOfficeCharacterIds" in state else existing_assignments,
            fallback_dispatcher_id=appointed_chief_id,
        )
        if not appointed_chief_id:
            appointed_office_character_ids.pop("dispatcher", None)

        return {
            "currentView": current_view,
            "selectedOfficeId": selected_office_id,
            "openTaskPanelId": open_task_panel_id,
            "selectedRecruitCandidateId": self._optional_string(state.get("selectedRecruitCandidateId"), "selectedRecruitCandidateId"),
            "appointedChiefId": appointed_chief_id,
            "appointedOfficeCharacterIds": appointed_office_character_ids,
            "selectedTaskId": self._optional_string(state.get("selectedTaskId"), "selectedTaskId"),
            "selectedPlanId": self._optional_string(state.get("selectedPlanId"), "selectedPlanId"),
            "selectedJobId": self._optional_string(state.get("selectedJobId"), "selectedJobId"),
        }

    def _validate_appointed_office_character_ids(
        self,
        value: Any,
        *,
        fallback_dispatcher_id: str | None,
    ) -> dict[str, str]:
        if value is None:
            assignments: dict[str, str] = {}
        else:
            if not isinstance(value, dict):
                raise AppStateStoreError("App state field 'appointedOfficeCharacterIds' must be an object or null.")

            assignments = {}
            for raw_office_id, raw_character_id in value.items():
                office_id = self._require_string(raw_office_id, "appointedOfficeCharacterIds.<officeId>")
                if office_id not in APP_STATE_ALLOWED_OFFICE_IDS:
                    raise AppStateStoreError(f"Invalid office id in appointedOfficeCharacterIds: {office_id}")
                character_id = self._optional_string(raw_character_id, f"appointedOfficeCharacterIds.{office_id}")
                if character_id:
                    assignments[office_id] = character_id

        if fallback_dispatcher_id and "dispatcher" not in assignments:
            assignments["dispatcher"] = fallback_dispatcher_id

        return assignments

    def _require_string(self, value: Any, field: str) -> str:
        if not isinstance(value, str):
            raise AppStateStoreError(f"App state field '{field}' must be a string.")

        compact = value.strip()
        if not compact:
            raise AppStateStoreError(f"App state field '{field}' must not be empty.")
        return compact

    def _optional_string(self, value: Any, field: str) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise AppStateStoreError(f"App state field '{field}' must be a string or null.")

        compact = value.strip()
        return compact or None

    def _write_json(self, path: Path, payload: Any) -> None:
        serialized = json.dumps(payload, ensure_ascii=False, indent=2)
        tmp_path = path.with_suffix(path.suffix + ".tmp")
        with self._lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path.write_text(serialized + "\n", encoding="utf-8")
            tmp_path.replace(path)
