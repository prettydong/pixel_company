from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class RoleAssetCardError(ValueError):
    pass


class RoleAssetCardNotFoundError(RoleAssetCardError):
    pass


def load_role_asset_card(assets_dir: Path, role_id: str) -> dict[str, Any]:
    path = _role_card_path(assets_dir, role_id)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise RoleAssetCardNotFoundError(f"Role card not found: roles/{role_id}/role-card.json") from exc
    except json.JSONDecodeError as exc:
        raise RoleAssetCardError(f"Invalid JSON in roles/{role_id}/role-card.json") from exc

    if not isinstance(payload, dict):
        raise RoleAssetCardError(f"Role card must be a JSON object: roles/{role_id}/role-card.json")
    return payload


def save_role_asset_card(assets_dir: Path, role_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise RoleAssetCardError("Role card payload must be a JSON object.")

    current_payload: dict[str, Any] = {}
    current_path = _role_card_path(assets_dir, role_id)
    if current_path.exists():
        current_payload = load_role_asset_card(assets_dir, role_id)

    merged_payload = {**current_payload, **payload}
    merged_prompt = {}
    if isinstance(current_payload.get("prompt"), dict):
        merged_prompt.update(current_payload["prompt"])
    if isinstance(payload.get("prompt"), dict):
        merged_prompt.update(payload["prompt"])
    merged_payload["prompt"] = merged_prompt

    normalized_payload = _normalize_role_asset_card(merged_payload, role_id)

    current_path.parent.mkdir(parents=True, exist_ok=True)
    current_path.write_text(
        json.dumps(normalized_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return normalized_payload


def _role_card_path(assets_dir: Path, role_id: str) -> Path:
    return assets_dir / "roles" / role_id / "role-card.json"


def _normalize_role_asset_card(payload: dict[str, Any], role_id: str) -> dict[str, Any]:
    payload_id = _optional_string(payload.get("id")) or role_id
    if payload_id != role_id:
        raise RoleAssetCardError(f"Payload id '{payload_id}' does not match role id '{role_id}'.")

    prompt_payload = payload.get("prompt")
    if not isinstance(prompt_payload, dict):
        raise RoleAssetCardError("Field 'prompt' must be an object.")

    normalized_prompt: dict[str, Any] = {
        "role": _required_string(prompt_payload.get("role"), "prompt.role"),
        "goal": _required_string(prompt_payload.get("goal"), "prompt.goal"),
    }
    backstory_seed = _optional_string(prompt_payload.get("backstory_seed"))
    if backstory_seed is not None:
        normalized_prompt["backstory_seed"] = backstory_seed
    normalized_prompt["operating_rules"] = _required_string_list(
        prompt_payload.get("operating_rules"),
        "prompt.operating_rules",
    )
    normalized_prompt["output_preferences"] = _required_string_list(
        prompt_payload.get("output_preferences"),
        "prompt.output_preferences",
    )

    known_prompt_fields = {
        "role",
        "goal",
        "backstory_seed",
        "operating_rules",
        "output_preferences",
    }
    for key, value in prompt_payload.items():
        if key not in known_prompt_fields:
            normalized_prompt[key] = value

    normalized_payload: dict[str, Any] = {
        "id": role_id,
        "display_name": _required_string(payload.get("display_name"), "display_name"),
        "role_title": _required_string(payload.get("role_title"), "role_title"),
        "summary": _required_string(payload.get("summary"), "summary"),
        "responsibilities": _required_string_list(payload.get("responsibilities"), "responsibilities"),
        "prompt": normalized_prompt,
    }

    department = _optional_string(payload.get("department"))
    if department is not None:
        normalized_payload["department"] = department

    tags = _string_list(payload.get("tags"))
    if tags:
        normalized_payload["tags"] = tags

    status = _optional_string(payload.get("status"))
    if status is not None:
        normalized_payload["status"] = status

    version = _optional_string(payload.get("version"))
    if version is not None:
        normalized_payload["version"] = version

    notes = _optional_string(payload.get("notes"))
    if notes is not None:
        normalized_payload["notes"] = notes

    known_top_fields = {
        "id",
        "display_name",
        "role_title",
        "department",
        "summary",
        "responsibilities",
        "tags",
        "prompt",
        "status",
        "version",
        "notes",
    }
    for key, value in payload.items():
        if key not in known_top_fields:
            normalized_payload[key] = value

    return normalized_payload


def _required_string(value: Any, field: str) -> str:
    compact = _optional_string(value)
    if compact is None:
        raise RoleAssetCardError(f"Field '{field}' is required.")
    return compact


def _optional_string(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    compact = value.strip()
    return compact or None


def _string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item.strip() for item in value if isinstance(item, str) and item.strip()]


def _required_string_list(value: Any, field: str) -> list[str]:
    items = _string_list(value)
    if not items:
        raise RoleAssetCardError(f"Field '{field}' must contain at least one non-empty item.")
    return items
