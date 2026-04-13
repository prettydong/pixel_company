import json
import tempfile
import unittest
from pathlib import Path

from app.config import get_settings
from app.services.asset_catalog import AssetCatalogError, build_asset_catalog
from app.server import create_app as create_server_app


class AssetCatalogTests(unittest.TestCase):
    def _write_event_bundle(self, assets_dir: Path, payload: dict) -> None:
        event_dir = assets_dir / "event"
        event_dir.mkdir(parents=True, exist_ok=True)
        (event_dir / "board-core.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    def test_asset_catalog_lists_characters_roles_and_rooms(self) -> None:
        catalog = build_asset_catalog(get_settings().assets_dir)

        character_ids = {entry["id"] for entry in catalog["characters"]}
        role_ids = {entry["id"] for entry in catalog["roles"]}
        room_ids = {entry["id"] for entry in catalog["rooms"]}

        self.assertIn("aniya", character_ids)
        self.assertIn("ceo", role_ids)
        self.assertIn("dispatcher", room_ids)

    def test_asset_catalog_returns_static_urls(self) -> None:
        catalog = build_asset_catalog(get_settings().assets_dir)
        aniya = next(entry for entry in catalog["characters"] if entry["id"] == "aniya")

        self.assertTrue(aniya["role_card_path"].startswith("character/"))
        self.assertTrue(aniya["preview_url"].startswith("/static/assets/"))
        self.assertTrue(all(file_entry["path"] for file_entry in aniya["asset_files"]))

    def test_asset_catalog_exposes_role_cards_and_prompt_fields(self) -> None:
        catalog = build_asset_catalog(get_settings().assets_dir)
        ceo = next(entry for entry in catalog["roles"] if entry["id"] == "ceo")

        self.assertEqual(ceo["display_name"], "CEO")
        self.assertEqual(ceo["prompt_role"], "CEO / Dispatcher")
        self.assertEqual(ceo["prompt"]["goal"], "把客户需求拆成清晰的内部执行任务。")
        self.assertTrue(ceo["role_card_path"].startswith("roles/"))

    def test_character_without_role_card_prefers_full_body_preview(self) -> None:
        catalog = build_asset_catalog(get_settings().assets_dir)
        conan = next(entry for entry in catalog["characters"] if entry["id"] == "conan")

        self.assertIn("full-body", conan["preview_path"])
        self.assertTrue(conan["preview_url"].startswith("/static/assets/"))

    def test_asset_catalog_exposes_board_event_bundle(self) -> None:
        catalog = build_asset_catalog(get_settings().assets_dir)
        board_core = catalog["events"]["board_core"]
        board_task = catalog["events"]["board_task"]
        event_ids = {entry["id"] for entry in board_core["events"]}
        task_event_ids = {entry["id"] for entry in board_task["events"]}

        self.assertEqual(board_core["version"], 1)
        self.assertEqual(board_core["event_set"], "board_core")
        self.assertEqual(board_task["event_set"], "board_task")
        self.assertIn("dispatcher-idle-unappointed", event_ids)
        self.assertIn("dispatcher-recruit-unappointed-idle", event_ids)
        self.assertIn("dispatcher-queue-plan-ready", task_event_ids)

    def test_asset_catalog_rejects_invalid_event_button_kind(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            assets_dir = Path(tmpdir)
            self._write_event_bundle(
                assets_dir,
                {
                    "version": 1,
                    "event_set": "board_core",
                    "events": [
                        {
                            "id": "dispatcher-idle-unappointed",
                            "match": {
                                "panel_id": "idle",
                                "office_id": "dispatcher",
                                "appointed_chief": False,
                                "office_empty": True,
                                "has_selected_run": False,
                            },
                            "speaker": {
                                "type": "lead",
                                "fallback_name": "阿尼亚",
                            },
                            "text": "总裁办还空着。",
                            "buttons": [
                                {
                                    "label": "先招 CEO",
                                    "kind": "launch",
                                    "target": "open-recruit-ceo",
                                },
                            ],
                        },
                    ],
                },
            )

            with self.assertRaisesRegex(AssetCatalogError, "Invalid event button kind"):
                build_asset_catalog(assets_dir)

    def test_asset_catalog_rejects_invalid_event_panel_id(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            assets_dir = Path(tmpdir)
            self._write_event_bundle(
                assets_dir,
                {
                    "version": 1,
                    "event_set": "board_core",
                    "events": [
                        {
                            "id": "dispatcher-invalid-panel",
                            "match": {
                                "panel_id": "launch",
                                "office_id": "dispatcher",
                            },
                            "speaker": {
                                "type": "lead",
                                "fallback_name": "阿尼亚",
                            },
                            "text": "测试事件。",
                            "buttons": [
                                {
                                    "label": "回到工作台",
                                    "kind": "panel",
                                    "target": "idle",
                                },
                            ],
                        },
                    ],
                },
            )

            with self.assertRaisesRegex(AssetCatalogError, "Invalid board event panel_id"):
                build_asset_catalog(assets_dir)

    def test_main_server_exposes_asset_catalog_routes(self) -> None:
        app = create_server_app()
        route_paths = [route.path for route in app.routes if hasattr(route, "path")]

        self.assertIn("/api/app-state", route_paths)
        self.assertIn("/api/assets", route_paths)
        self.assertIn("/api/assets/roles/{role_id:str}", route_paths)
        self.assertIn("/api/tasks", route_paths)


if __name__ == "__main__":
    unittest.main()
