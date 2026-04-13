from __future__ import annotations

import json
from json import JSONDecodeError
from pathlib import Path
from typing import Any


IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
BOARD_EVENT_PANEL_IDS = {"idle", "recruit", "rooms", "queue", "compose", "mission", "feed", "report"}
BOARD_EVENT_OFFICE_GROUPS = {"core", "support", "any"}
BOARD_EVENT_SPEAKER_TYPES = {"character", "lead"}
BOARD_EVENT_BUTTON_KINDS = {"panel", "action", "office", "recruit_nav"}
BOARD_EVENT_TASK_STATUSES = {"draft", "planning", "awaiting_approval", "approved", "running", "done", "failed", "cancelled", "missing"}
BOARD_EVENT_PLAN_STATUSES = {"missing", "generating", "ready", "superseded"}
ROOM_LABELS = {
    "dispatcher": "总裁办",
    "strategist": "HR办",
    "researcher": "RD办公",
    "producer": "市场办",
    "reviewer": "测试室",
    "reception": "前台",
    "archive": "档案室",
    "breakroom": "休息区",
}


class AssetCatalogError(ValueError):
    """Raised when an asset payload is malformed."""


def build_asset_catalog(assets_dir: Path) -> dict[str, Any]:
    characters = _list_characters(assets_dir)
    roles = _list_roles(assets_dir)
    rooms = _list_room_assets(assets_dir)
    events = _list_event_sets(assets_dir)
    asset_file_count = sum(len(entry["asset_files"]) for entry in characters) + len(roles) + len(rooms)

    return {
        "characters": characters,
        "roles": roles,
        "rooms": rooms,
        "events": events,
        "stats": {
            "character_count": len(characters),
            "role_card_count": sum(1 for entry in characters if entry["has_role_card"]),
            "position_count": len(roles),
            "room_count": len(rooms),
            "asset_file_count": asset_file_count,
        },
    }


def _list_characters(assets_dir: Path) -> list[dict[str, Any]]:
    character_root = assets_dir / "character"
    if not character_root.exists():
        return []

    entries: list[dict[str, Any]] = []
    for character_dir in sorted(path for path in character_root.iterdir() if path.is_dir()):
        entries.append(_build_character_entry(assets_dir, character_dir))
    return entries


def _build_character_entry(assets_dir: Path, character_dir: Path) -> dict[str, Any]:
    role_card_path = character_dir / "role-card.json"
    role_card: dict[str, Any] = {}
    role_card_error: str | None = None

    if role_card_path.exists():
        try:
            role_card = json.loads(role_card_path.read_text(encoding="utf-8"))
        except (JSONDecodeError, OSError) as exc:
            role_card_error = str(exc)

    asset_files = [
        _build_file_entry(assets_dir, path)
        for path in _iter_character_asset_files(character_dir)
    ]
    declared_assets = _build_declared_assets(assets_dir, role_card)
    preview_path = _pick_character_preview(asset_files, declared_assets)

    display_name = _safe_string(role_card.get("display_name")) or _humanize_id(character_dir.name)
    role_title = (
        _safe_string(role_card.get("role_title"))
        or _safe_string(role_card.get("prompt", {}).get("role"))
        or "未定义角色"
    )
    summary = _safe_string(role_card.get("summary")) or "暂无角色摘要。"

    return {
        "id": character_dir.name,
        "display_name": display_name,
        "ui_label": _safe_string(role_card.get("ui_label")) or display_name,
        "role_title": role_title,
        "summary": summary,
        "office_id": _safe_string(role_card.get("office_id")),
        "accent": _safe_string(role_card.get("accent")) or "paper",
        "personality_traits": _safe_string_list(role_card.get("personality_traits")),
        "has_role_card": role_card_path.exists(),
        "role_card_valid": role_card_path.exists() and role_card_error is None,
        "role_card_path": _relative_path(role_card_path, assets_dir) if role_card_path.exists() else None,
        "role_card_error": role_card_error,
        "preview_path": preview_path,
        "preview_url": _to_static_asset_url(preview_path) if preview_path else None,
        "asset_files": asset_files,
        "declared_assets": declared_assets,
        "missing_declared_assets": [entry["path"] for entry in declared_assets if not entry["exists"]],
    }


def _iter_character_asset_files(character_dir: Path) -> list[Path]:
    files: list[Path] = []
    for path in character_dir.rglob("*"):
        if not path.is_file():
            continue
        if path.name == "role-card.json":
            continue
        files.append(path)
    return sorted(files, key=lambda path: path.relative_to(character_dir).as_posix())


def _build_declared_assets(assets_dir: Path, role_card: dict[str, Any]) -> list[dict[str, Any]]:
    asset_entries = _flatten_declared_asset_paths(role_card.get("assets"))
    declared_assets: list[dict[str, Any]] = []
    for key, relative_path in asset_entries:
        asset_path = assets_dir / relative_path
        exists = asset_path.exists() and asset_path.is_file()
        declared_assets.append(
            {
                "key": key,
                "path": relative_path,
                "url": _to_static_asset_url(relative_path),
                "exists": exists,
            }
        )
    return declared_assets


def _flatten_declared_asset_paths(node: Any, prefix: str = "") -> list[tuple[str, str]]:
    if isinstance(node, str):
        return [(prefix or "value", node)]

    if isinstance(node, dict):
        flattened: list[tuple[str, str]] = []
        for key in sorted(node):
            next_prefix = f"{prefix}.{key}" if prefix else key
            flattened.extend(_flatten_declared_asset_paths(node[key], next_prefix))
        return flattened

    if isinstance(node, list):
        flattened: list[tuple[str, str]] = []
        for index, item in enumerate(node):
            next_prefix = f"{prefix}[{index}]" if prefix else f"[{index}]"
            flattened.extend(_flatten_declared_asset_paths(item, next_prefix))
        return flattened

    return []


def _pick_character_preview(
    asset_files: list[dict[str, Any]],
    declared_assets: list[dict[str, Any]],
) -> str | None:
    declared_preview = next(
        (entry["path"] for entry in declared_assets if entry["key"] == "full_body" and entry["exists"]),
        None,
    )
    if declared_preview:
        return declared_preview

    preferred_full_body = next(
        (entry["path"] for entry in asset_files if entry["type"] == "image" and "full-body" in entry["path"]),
        None,
    )
    if preferred_full_body:
        return preferred_full_body

    first_image = next((entry["path"] for entry in asset_files if entry["type"] == "image"), None)
    return first_image


def _list_roles(assets_dir: Path) -> list[dict[str, Any]]:
    role_root = assets_dir / "roles"
    if not role_root.exists():
        return []

    entries: list[dict[str, Any]] = []
    for role_dir in sorted(path for path in role_root.iterdir() if path.is_dir()):
        entries.append(_build_role_entry(assets_dir, role_dir))
    return entries


def _build_role_entry(assets_dir: Path, role_dir: Path) -> dict[str, Any]:
    role_card_path = role_dir / "role-card.json"
    role_card: dict[str, Any] = {}
    role_card_error: str | None = None

    if role_card_path.exists():
        try:
            role_card = json.loads(role_card_path.read_text(encoding="utf-8"))
        except (JSONDecodeError, OSError) as exc:
            role_card_error = str(exc)

    prompt = role_card.get("prompt") if isinstance(role_card.get("prompt"), dict) else {}
    display_name = _safe_string(role_card.get("display_name")) or _humanize_id(role_dir.name)

    return {
        "id": role_dir.name,
        "display_name": display_name,
        "role_title": _safe_string(role_card.get("role_title")) or display_name,
        "department": _safe_string(role_card.get("department")),
        "summary": _safe_string(role_card.get("summary")) or "暂无岗位摘要。",
        "responsibilities": _safe_string_list(role_card.get("responsibilities")),
        "tags": _safe_string_list(role_card.get("tags")),
        "status": _safe_string(role_card.get("status")) or "draft",
        "version": _safe_string(role_card.get("version")) or "-",
        "notes": _safe_string(role_card.get("notes")),
        "prompt": {
            "role": _safe_string(prompt.get("role")) or "",
            "goal": _safe_string(prompt.get("goal")) or "",
            "backstory_seed": _safe_string(prompt.get("backstory_seed")) or "",
            "operating_rules": _safe_string_list(prompt.get("operating_rules")),
            "output_preferences": _safe_string_list(prompt.get("output_preferences")),
        },
        "prompt_role": _safe_string(prompt.get("role")),
        "prompt_goal": _safe_string(prompt.get("goal")),
        "role_card_valid": role_card_path.exists() and role_card_error is None,
        "role_card_path": _relative_path(role_card_path, assets_dir) if role_card_path.exists() else None,
        "role_card_error": role_card_error,
    }


def _list_room_assets(assets_dir: Path) -> list[dict[str, Any]]:
    room_root = assets_dir / "rooms"
    if not room_root.exists():
        return []

    room_entries: list[dict[str, Any]] = []
    for path in sorted(file_path for file_path in room_root.iterdir() if file_path.is_file()):
        relative_path = _relative_path(path, assets_dir)
        room_id = path.stem
        room_entries.append(
            {
                "id": room_id,
                "label": ROOM_LABELS.get(room_id, _humanize_id(room_id)),
                "path": relative_path,
                "url": _to_static_asset_url(relative_path),
                "type": _classify_file(path),
            }
        )
    return room_entries


def _list_event_sets(assets_dir: Path) -> dict[str, dict[str, Any]]:
    event_root = assets_dir / "event"
    if not event_root.exists():
        return {}

    event_sets: dict[str, dict[str, Any]] = {}
    for event_path in sorted(path for path in event_root.iterdir() if path.is_file() and path.suffix.lower() == ".json"):
        bundle = _load_event_bundle(assets_dir, event_path)
        event_set = bundle["event_set"]
        if event_set in event_sets:
            raise AssetCatalogError(
                f"Duplicate event_set '{event_set}' found in event assets: "
                f"{_relative_path(event_path, assets_dir)}"
            )
        event_sets[event_set] = bundle
    return event_sets


def _load_event_bundle(assets_dir: Path, event_path: Path) -> dict[str, Any]:
    relative_path = _relative_path(event_path, assets_dir)
    try:
        payload = json.loads(event_path.read_text(encoding="utf-8"))
    except (JSONDecodeError, OSError) as exc:
        raise AssetCatalogError(f"Invalid event asset JSON: {relative_path} ({exc})") from exc

    if not isinstance(payload, dict):
        raise AssetCatalogError(f"Event asset must be a JSON object: {relative_path}")

    version = payload.get("version")
    if isinstance(version, bool) or not isinstance(version, int):
        raise AssetCatalogError(f"Event asset version must be an integer: {relative_path}")

    event_set = _require_string(payload.get("event_set"), f"{relative_path}:event_set")
    events = payload.get("events")
    if not isinstance(events, list):
        raise AssetCatalogError(f"Event asset events must be an array: {relative_path}")

    return {
        "version": version,
        "event_set": event_set,
        "events": [
            _validate_board_event_definition(event, relative_path, index)
            for index, event in enumerate(events)
        ],
    }


def _validate_board_event_definition(event: Any, relative_path: str, index: int) -> dict[str, Any]:
    if not isinstance(event, dict):
        raise AssetCatalogError(f"Event definition must be an object: {relative_path}:events[{index}]")

    allowed_keys = {"id", "match", "speaker", "text", "buttons"}
    unknown_keys = sorted(key for key in event if key not in allowed_keys)
    if unknown_keys:
        raise AssetCatalogError(
            f"Unknown event definition fields in {relative_path}:events[{index}]: {', '.join(unknown_keys)}"
        )

    return {
        "id": _require_string(event.get("id"), f"{relative_path}:events[{index}].id"),
        "match": _validate_board_event_match(event.get("match"), relative_path, index),
        "speaker": _validate_board_event_speaker(event.get("speaker"), relative_path, index),
        "text": _require_string(event.get("text"), f"{relative_path}:events[{index}].text"),
        "buttons": _validate_board_event_buttons(event.get("buttons"), relative_path, index),
    }


def _validate_board_event_match(match: Any, relative_path: str, index: int) -> dict[str, Any]:
    path = f"{relative_path}:events[{index}].match"
    if not isinstance(match, dict):
        raise AssetCatalogError(f"Event match must be an object: {path}")

    allowed_keys = {
        "panel_id",
        "office_id",
        "office_group",
        "appointed_chief",
        "office_empty",
        "has_selected_run",
        "has_active_task",
        "has_active_run",
        "task_status",
        "plan_status",
        "selected_task_id",
        "selected_plan_id",
    }
    unknown_keys = sorted(key for key in match if key not in allowed_keys)
    if unknown_keys:
        raise AssetCatalogError(f"Unknown event match fields in {path}: {', '.join(unknown_keys)}")

    validated: dict[str, Any] = {}
    if "panel_id" in match:
        panel_id = _require_string(match.get("panel_id"), f"{path}.panel_id")
        if panel_id not in BOARD_EVENT_PANEL_IDS:
            raise AssetCatalogError(f"Invalid board event panel_id in {path}.panel_id: {panel_id}")
        validated["panel_id"] = panel_id

    if "office_id" in match:
        validated["office_id"] = _require_string(match.get("office_id"), f"{path}.office_id")

    if "office_group" in match:
        office_group = _require_string(match.get("office_group"), f"{path}.office_group")
        if office_group not in BOARD_EVENT_OFFICE_GROUPS:
            raise AssetCatalogError(f"Invalid board event office_group in {path}.office_group: {office_group}")
        validated["office_group"] = office_group

    for key in ("appointed_chief", "office_empty", "has_selected_run"):
        if key in match:
            validated[key] = _validate_board_event_match_flag(match.get(key), f"{path}.{key}")

    for key, allowed_values in (
        ("task_status", BOARD_EVENT_TASK_STATUSES),
        ("plan_status", BOARD_EVENT_PLAN_STATUSES),
    ):
        if key in match:
            validated[key] = _validate_board_event_match_enum(match.get(key), f"{path}.{key}", allowed_values)

    for key in ("has_active_task", "has_active_run"):
        if key in match:
            validated[key] = _validate_board_event_match_flag(match.get(key), f"{path}.{key}")

    for key in ("selected_task_id", "selected_plan_id"):
        if key in match:
            validated[key] = _validate_board_event_match_string(match.get(key), f"{path}.{key}")

    return validated


def _validate_board_event_match_flag(value: Any, path: str) -> bool | str:
    if value == "any":
        return "any"
    if isinstance(value, bool):
        return value
    raise AssetCatalogError(f"Event match field must be true, false, or 'any': {path}")


def _validate_board_event_match_enum(value: Any, path: str, allowed_values: set[str]) -> str:
    compact = _require_string(value, path)
    if compact == "any":
        return compact
    if compact not in allowed_values:
        raise AssetCatalogError(f"Invalid event match value in {path}: {compact}")
    return compact


def _validate_board_event_match_string(value: Any, path: str) -> str:
    compact = _require_string(value, path)
    return compact


def _validate_board_event_speaker(speaker: Any, relative_path: str, index: int) -> dict[str, Any]:
    path = f"{relative_path}:events[{index}].speaker"
    if not isinstance(speaker, dict):
        raise AssetCatalogError(f"Event speaker must be an object: {path}")

    allowed_keys = {"type", "character_id", "fallback_name"}
    unknown_keys = sorted(key for key in speaker if key not in allowed_keys)
    if unknown_keys:
        raise AssetCatalogError(f"Unknown event speaker fields in {path}: {', '.join(unknown_keys)}")

    speaker_type = _require_string(speaker.get("type"), f"{path}.type")
    if speaker_type not in BOARD_EVENT_SPEAKER_TYPES:
        raise AssetCatalogError(f"Invalid event speaker type in {path}.type: {speaker_type}")

    validated = {"type": speaker_type}
    if speaker_type == "character":
        validated["character_id"] = _require_string(speaker.get("character_id"), f"{path}.character_id")
    elif "character_id" in speaker:
        validated["character_id"] = _require_string(speaker.get("character_id"), f"{path}.character_id")

    fallback_name = _safe_string(speaker.get("fallback_name"))
    if fallback_name:
        validated["fallback_name"] = fallback_name

    return validated


def _validate_board_event_buttons(buttons: Any, relative_path: str, index: int) -> list[dict[str, str]]:
    path = f"{relative_path}:events[{index}].buttons"
    if not isinstance(buttons, list):
        raise AssetCatalogError(f"Event buttons must be an array: {path}")

    return [
        _validate_board_event_button(button, path, button_index)
        for button_index, button in enumerate(buttons)
    ]


def _validate_board_event_button(button: Any, path: str, index: int) -> dict[str, str]:
    button_path = f"{path}[{index}]"
    if not isinstance(button, dict):
        raise AssetCatalogError(f"Event button must be an object: {button_path}")

    allowed_keys = {"label", "kind", "target"}
    unknown_keys = sorted(key for key in button if key not in allowed_keys)
    if unknown_keys:
        raise AssetCatalogError(f"Unknown event button fields in {button_path}: {', '.join(unknown_keys)}")

    kind = _require_string(button.get("kind"), f"{button_path}.kind")
    if kind not in BOARD_EVENT_BUTTON_KINDS:
        raise AssetCatalogError(f"Invalid event button kind in {button_path}.kind: {kind}")

    return {
        "label": _require_string(button.get("label"), f"{button_path}.label"),
        "kind": kind,
        "target": _require_string(button.get("target"), f"{button_path}.target"),
    }


def _build_file_entry(assets_dir: Path, path: Path) -> dict[str, str]:
    relative_path = _relative_path(path, assets_dir)
    return {
        "name": path.name,
        "path": relative_path,
        "url": _to_static_asset_url(relative_path),
        "type": _classify_file(path),
    }


def _classify_file(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix in IMAGE_SUFFIXES:
        return "image"
    if suffix == ".md":
        return "doc"
    if suffix == ".json":
        return "metadata"
    return "other"


def _relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def _to_static_asset_url(relative_path: str) -> str:
    return f"/static/assets/{relative_path}"


def _humanize_id(value: str) -> str:
    return value.replace("-", " ").replace("_", " ").strip().title() or value


def _safe_string(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    compact = value.strip()
    return compact or None


def _require_string(value: Any, path: str) -> str:
    compact = _safe_string(value)
    if compact is None:
        raise AssetCatalogError(f"Expected non-empty string at {path}")
    return compact


def _safe_string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item.strip() for item in value if isinstance(item, str) and item.strip()]
