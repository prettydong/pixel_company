import json
import unittest
from pathlib import Path
from typing import Any


BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = BASE_DIR / "app" / "assets"
CHARACTER_DIR = ASSETS_DIR / "character"
ROLE_DIR = ASSETS_DIR / "roles"


class AssetRoleCardTests(unittest.TestCase):
    def test_aniya_character_role_card_has_required_fields(self) -> None:
        role_card_path = CHARACTER_DIR / "aniya" / "role-card.json"
        payload = json.loads(role_card_path.read_text(encoding="utf-8"))

        for field in (
            "id",
            "display_name",
            "role_title",
            "office_id",
            "personality_traits",
            "summary",
            "assets",
            "prompt",
        ):
            self.assertIn(field, payload)

        self.assertEqual(payload["id"], "aniya")
        self.assertTrue(payload["personality_traits"])
        self.assertIn("full_body", payload["assets"])

    def test_character_role_card_asset_paths_exist(self) -> None:
        for role_card_path in CHARACTER_DIR.glob("*/role-card.json"):
            payload = json.loads(role_card_path.read_text(encoding="utf-8"))
            asset_paths = _flatten_asset_paths(payload.get("assets"))

            for relative_path in asset_paths:
                self.assertFalse(relative_path.startswith("/static/assets/"))
                self.assertTrue((ASSETS_DIR / relative_path).exists(), relative_path)

    def test_character_role_card_id_matches_directory_name(self) -> None:
        for role_card_path in CHARACTER_DIR.glob("*/role-card.json"):
            payload = json.loads(role_card_path.read_text(encoding="utf-8"))
            self.assertEqual(payload["id"], role_card_path.parent.name)

    def test_role_asset_cards_have_required_fields(self) -> None:
        for role_card_path in ROLE_DIR.glob("*/role-card.json"):
            payload = json.loads(role_card_path.read_text(encoding="utf-8"))

            for field in (
                "id",
                "display_name",
                "role_title",
                "summary",
                "responsibilities",
                "prompt",
            ):
                self.assertIn(field, payload)

            for prompt_field in ("role", "goal", "operating_rules", "output_preferences"):
                self.assertIn(prompt_field, payload["prompt"])

    def test_role_asset_card_id_matches_directory_name(self) -> None:
        for role_card_path in ROLE_DIR.glob("*/role-card.json"):
            payload = json.loads(role_card_path.read_text(encoding="utf-8"))
            self.assertEqual(payload["id"], role_card_path.parent.name)


def _flatten_asset_paths(node: Any) -> list[str]:
    if isinstance(node, str):
        return [node]
    if isinstance(node, dict):
        flattened: list[str] = []
        for value in node.values():
            flattened.extend(_flatten_asset_paths(value))
        return flattened
    if isinstance(node, list):
        flattened: list[str] = []
        for value in node:
            flattened.extend(_flatten_asset_paths(value))
        return flattened
    return []


if __name__ == "__main__":
    unittest.main()
