import json
import tempfile
import unittest
from pathlib import Path

from app.config import get_settings
from app.services.role_asset_cards import load_role_asset_card, save_role_asset_card


class RoleAssetCardServiceTests(unittest.TestCase):
    def test_load_role_asset_card(self) -> None:
        role_card = load_role_asset_card(get_settings().assets_dir, "ceo")

        self.assertEqual(role_card["id"], "ceo")
        self.assertEqual(role_card["prompt"]["role"], "CEO / Dispatcher")

    def test_save_role_asset_card_merges_with_existing_prompt_fields(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            assets_dir = Path(tmpdir)
            role_dir = assets_dir / "roles" / "ceo"
            role_dir.mkdir(parents=True, exist_ok=True)
            role_path = role_dir / "role-card.json"
            role_path.write_text(
                json.dumps(
                    {
                        "id": "ceo",
                        "display_name": "CEO",
                        "role_title": "首席执行官",
                        "summary": "旧摘要",
                        "responsibilities": ["旧职责"],
                        "prompt": {
                            "role": "CEO / Dispatcher",
                            "goal": "旧目标",
                            "backstory_seed": "旧背景",
                            "operating_rules": ["旧规则"],
                            "output_preferences": ["旧偏好"],
                        },
                        "status": "active",
                        "version": "v1",
                    },
                    ensure_ascii=False,
                    indent=2,
                ) + "\n",
                encoding="utf-8",
            )

            saved = save_role_asset_card(
                assets_dir,
                "ceo",
                {
                    "display_name": "CEO",
                    "role_title": "首席执行官 / Dispatcher",
                    "summary": "新摘要",
                    "responsibilities": ["新职责一", "新职责二"],
                    "prompt": {
                        "role": "CEO / Dispatcher",
                        "goal": "新目标",
                        "operating_rules": ["新规则"],
                        "output_preferences": ["新偏好"],
                    },
                },
            )

            self.assertEqual(saved["summary"], "新摘要")
            self.assertEqual(saved["prompt"]["goal"], "新目标")
            self.assertEqual(saved["prompt"]["backstory_seed"], "旧背景")
            self.assertEqual(saved["status"], "active")
            self.assertEqual(saved["version"], "v1")


if __name__ == "__main__":
    unittest.main()
