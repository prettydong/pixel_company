from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.config import Settings, get_settings
from app.services.role_cards import RoleCard


class PromptCompositionError(RuntimeError):
    """Raised when asset-backed prompt composition cannot be completed."""


@dataclass(frozen=True)
class CharacterAssetCard:
    id: str
    display_name: str
    role_title: str
    summary: str
    archetype: str | None
    tone: str | None
    speaking_style: str | None
    motivations: tuple[str, ...]
    taboos: tuple[str, ...]
    personality_traits: tuple[str, ...]
    responsibilities: tuple[str, ...]
    prompt_role: str | None
    prompt_goal: str | None
    prompt_backstory_seed: str | None
    prompt_operating_rules: tuple[str, ...]
    prompt_output_preferences: tuple[str, ...]


@dataclass(frozen=True)
class RoleAssetCard:
    id: str
    display_name: str
    role_title: str
    department: str | None
    summary: str
    responsibilities: tuple[str, ...]
    prompt_role: str
    prompt_goal: str
    prompt_backstory_seed: str | None
    prompt_operating_rules: tuple[str, ...]
    prompt_output_preferences: tuple[str, ...]


@dataclass(frozen=True)
class ComposedPromptProfile:
    id: str
    character_id: str
    role_id: str
    role: str
    goal: str
    backstory: str
    operating_rules: tuple[str, ...]
    output_rules: tuple[str, ...]
    character_card: CharacterAssetCard
    role_card: RoleAssetCard

    def as_role_card(self) -> RoleCard:
        return RoleCard(
            id=self.id,
            role=self.role,
            goal=self.goal,
            backstory=self.backstory,
            operating_rules=self.operating_rules,
            output_rules=self.output_rules,
        )


def load_character_asset_card(
    character_id: str,
    settings: Settings | None = None,
) -> CharacterAssetCard:
    payload = _load_json_card(_character_card_path(character_id, settings))
    prompt = _ensure_dict(payload.get("prompt"), "character.prompt", character_id)
    return CharacterAssetCard(
        id=_required_string(payload, "id", character_id),
        display_name=_required_string(payload, "display_name", character_id),
        role_title=_required_string(payload, "role_title", character_id),
        summary=_required_string(payload, "summary", character_id),
        archetype=_optional_string(payload.get("archetype")),
        tone=_optional_string(payload.get("tone")),
        speaking_style=_optional_string(payload.get("speaking_style")),
        motivations=_string_tuple(payload.get("motivations")),
        taboos=_string_tuple(payload.get("taboos")),
        personality_traits=_string_tuple(payload.get("personality_traits")),
        responsibilities=_string_tuple(payload.get("responsibilities")),
        prompt_role=_optional_string(prompt.get("role")),
        prompt_goal=_optional_string(prompt.get("goal")),
        prompt_backstory_seed=_optional_string(prompt.get("backstory_seed")),
        prompt_operating_rules=_string_tuple(prompt.get("operating_rules")),
        prompt_output_preferences=_string_tuple(prompt.get("output_preferences")),
    )


def load_role_asset_card(
    role_id: str,
    settings: Settings | None = None,
) -> RoleAssetCard:
    payload = _load_json_card(_role_card_path(role_id, settings))
    prompt = _ensure_dict(payload.get("prompt"), "role.prompt", role_id)
    return RoleAssetCard(
        id=_required_string(payload, "id", role_id),
        display_name=_required_string(payload, "display_name", role_id),
        role_title=_required_string(payload, "role_title", role_id),
        department=_optional_string(payload.get("department")),
        summary=_required_string(payload, "summary", role_id),
        responsibilities=_string_tuple(payload.get("responsibilities")),
        prompt_role=_required_string(prompt, "role", role_id),
        prompt_goal=_required_string(prompt, "goal", role_id),
        prompt_backstory_seed=_optional_string(prompt.get("backstory_seed")),
        prompt_operating_rules=_string_tuple(prompt.get("operating_rules")),
        prompt_output_preferences=_string_tuple(prompt.get("output_preferences")),
    )


def compose_prompt_profile(
    character_id: str,
    role_id: str,
    settings: Settings | None = None,
) -> ComposedPromptProfile:
    character_card = load_character_asset_card(character_id, settings=settings)
    role_card = load_role_asset_card(role_id, settings=settings)

    operating_rules = _dedupe(
        [
            *character_card.prompt_operating_rules,
            *[f"避免：{taboo}" for taboo in character_card.taboos],
            *role_card.prompt_operating_rules,
        ]
    )
    output_rules = _dedupe(
        [
            *role_card.prompt_output_preferences,
            *character_card.prompt_output_preferences,
            *([f"保持角色语气：{character_card.tone}"] if character_card.tone else []),
            *(
                [f"保持角色说话方式：{character_card.speaking_style}"]
                if character_card.speaking_style
                else []
            ),
        ]
    )

    return ComposedPromptProfile(
        id=f"{character_id}__{role_id}",
        character_id=character_card.id,
        role_id=role_card.id,
        role=role_card.prompt_role,
        goal=role_card.prompt_goal,
        backstory=_compose_backstory(character_card, role_card),
        operating_rules=operating_rules,
        output_rules=output_rules,
        character_card=character_card,
        role_card=role_card,
    )


def compose_role_card(
    character_id: str,
    role_id: str,
    settings: Settings | None = None,
) -> RoleCard:
    return compose_prompt_profile(
        character_id=character_id,
        role_id=role_id,
        settings=settings,
    ).as_role_card()


def _compose_backstory(
    character_card: CharacterAssetCard,
    role_card: RoleAssetCard,
) -> str:
    character_lines = [
        f"角色：{character_card.display_name}",
        f"人物定位：{character_card.role_title}",
        f"角色摘要：{character_card.summary}",
    ]
    if character_card.archetype:
        character_lines.append(f"角色原型：{character_card.archetype}")
    if character_card.personality_traits:
        character_lines.append(f"性格特质：{', '.join(character_card.personality_traits)}")
    if character_card.tone:
        character_lines.append(f"语气：{character_card.tone}")
    if character_card.speaking_style:
        character_lines.append(f"说话方式：{character_card.speaking_style}")
    if character_card.motivations:
        character_lines.append(f"角色动机：{'; '.join(character_card.motivations)}")
    if character_card.responsibilities:
        character_lines.append(f"角色职责：{'; '.join(character_card.responsibilities)}")
    if character_card.prompt_backstory_seed:
        character_lines.append(f"角色种子：{character_card.prompt_backstory_seed}")

    role_lines = [
        f"当前岗位：{role_card.display_name}",
        f"岗位称呼：{role_card.role_title}",
        f"岗位摘要：{role_card.summary}",
    ]
    if role_card.department:
        role_lines.append(f"所属部门：{role_card.department}")
    if role_card.responsibilities:
        role_lines.append(f"岗位职责：{'; '.join(role_card.responsibilities)}")
    if role_card.prompt_backstory_seed:
        role_lines.append(f"岗位种子：{role_card.prompt_backstory_seed}")

    return "\n\n".join(
        [
            "你不是抽象的岗位模板，而是一个带明确人物感的公司成员。",
            "\n".join(character_lines),
            "\n".join(role_lines),
            "生成最终 Prompt 时，角色表达风格由 character 负责，工作目标和职责边界由 role 负责。",
        ]
    )


def _character_card_path(character_id: str, settings: Settings | None) -> Path:
    resolved_settings = settings or get_settings()
    return resolved_settings.assets_dir / "character" / character_id / "role-card.json"


def _role_card_path(role_id: str, settings: Settings | None) -> Path:
    resolved_settings = settings or get_settings()
    return resolved_settings.assets_dir / "roles" / role_id / "role-card.json"


def _load_json_card(path: Path) -> dict[str, Any]:
    try:
        raw = path.read_text(encoding="utf-8")
    except FileNotFoundError as exc:
        raise PromptCompositionError(f"Missing asset card: {path}") from exc

    try:
        payload = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise PromptCompositionError(f"Invalid JSON in asset card: {path}") from exc

    if not isinstance(payload, dict):
        raise PromptCompositionError(f"Asset card must be a JSON object: {path}")
    return payload


def _required_string(node: dict[str, Any], field: str, card_id: str) -> str:
    value = _optional_string(node.get(field))
    if value is None:
        raise PromptCompositionError(f"Missing field '{field}' in asset card '{card_id}'")
    return value


def _optional_string(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    compact = value.strip()
    return compact or None


def _string_tuple(value: Any) -> tuple[str, ...]:
    if not isinstance(value, list):
        return ()
    cleaned = [item.strip() for item in value if isinstance(item, str) and item.strip()]
    return tuple(cleaned)


def _ensure_dict(value: Any, field: str, card_id: str) -> dict[str, Any]:
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    raise PromptCompositionError(f"Field '{field}' in asset card '{card_id}' must be an object")


def _dedupe(items: list[str]) -> tuple[str, ...]:
    deduped: list[str] = []
    seen: set[str] = set()
    for item in items:
        compact = item.strip()
        if not compact or compact in seen:
            continue
        deduped.append(compact)
        seen.add(compact)
    return tuple(deduped)
