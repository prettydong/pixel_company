import unittest

from app.config import get_settings
from app.server import create_app as create_server_app
from app.web_dev_server import resolve_static_asset_path


class StaticAssetRoutingTests(unittest.TestCase):
    def test_main_server_mounts_assets_before_general_static(self) -> None:
        app = create_server_app()
        route_paths = [route.path for route in app.routes if hasattr(route, "path")]

        self.assertIn("/static/assets", route_paths)
        self.assertIn("/static", route_paths)
        self.assertLess(route_paths.index("/static/assets"), route_paths.index("/static"))

    def test_web_dev_server_resolves_assets_from_split_directory(self) -> None:
        settings = get_settings()

        css_path = resolve_static_asset_path(settings.web_dir, settings.assets_dir, "styles.css")
        asset_path = resolve_static_asset_path(
            settings.web_dir,
            settings.assets_dir,
            "assets/character/aniya/full-body-002-cutout.png",
        )

        self.assertEqual(css_path, settings.web_dir / "styles.css")
        self.assertEqual(asset_path, settings.assets_dir / "character" / "aniya" / "full-body-002-cutout.png")

    def test_web_dev_server_rejects_path_traversal(self) -> None:
        settings = get_settings()

        self.assertIsNone(resolve_static_asset_path(settings.web_dir, settings.assets_dir, "../README.md"))
        self.assertIsNone(resolve_static_asset_path(settings.web_dir, settings.assets_dir, "assets/../../README.md"))


if __name__ == "__main__":
    unittest.main()
