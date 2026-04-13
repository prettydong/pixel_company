import unittest

from app.services.prompt_composer import (
    PromptCompositionError,
    compose_prompt_profile,
    compose_role_card,
    load_character_asset_card,
    load_role_asset_card,
)
from app.services.role_cards import RoleCard


class PromptComposerTests(unittest.TestCase):
    def test_load_character_asset_card(self) -> None:
        character = load_character_asset_card("aniya")

        self.assertEqual(character.id, "aniya")
        self.assertEqual(character.display_name, "阿尼亚")
        self.assertIn("软萌", character.personality_traits)
        self.assertIn("轻撒娇", character.tone or "")
        self.assertTrue(character.prompt_operating_rules)

    def test_load_role_asset_card(self) -> None:
        role = load_role_asset_card("ceo")

        self.assertEqual(role.id, "ceo")
        self.assertEqual(role.prompt_role, "CEO / Dispatcher")
        self.assertIn("把客户需求拆成清晰的内部执行任务。", role.prompt_goal)

    def test_compose_prompt_profile_merges_character_and_role(self) -> None:
        profile = compose_prompt_profile("aniya", "ceo")

        self.assertEqual(profile.id, "aniya__ceo")
        self.assertEqual(profile.role, "CEO / Dispatcher")
        self.assertIn("阿尼亚", profile.backstory)
        self.assertIn("首席执行官 / Dispatcher", profile.backstory)
        self.assertTrue(any(rule.startswith("避免：") for rule in profile.operating_rules))
        self.assertTrue(any("保持角色语气" in rule for rule in profile.output_rules))
        self.assertTrue(any("轻撒娇" in rule for rule in profile.output_rules))
        self.assertTrue(any("先贴近用户" in rule for rule in profile.operating_rules))

    def test_different_roles_keep_character_voice_but_change_job(self) -> None:
        ceo_profile = compose_prompt_profile("aniya", "ceo")
        hr_profile = compose_prompt_profile("aniya", "hr")

        self.assertNotEqual(ceo_profile.goal, hr_profile.goal)
        self.assertIn("阿尼亚", hr_profile.backstory)
        self.assertIn("人力与组织负责人 / Strategist", hr_profile.backstory)
        self.assertTrue(any("软萌" in rule for rule in hr_profile.output_rules))
        self.assertTrue(any("先贴近用户" in rule for rule in hr_profile.operating_rules))

    def test_compose_role_card_returns_runtime_role_card(self) -> None:
        role_card = compose_role_card("aniya", "researcher")

        self.assertIsInstance(role_card, RoleCard)
        self.assertEqual(role_card.id, "aniya__researcher")
        self.assertEqual(role_card.role, "Researcher")
        self.assertIn("阿尼亚", role_card.backstory)

    def test_missing_role_raises(self) -> None:
        with self.assertRaises(PromptCompositionError):
            compose_prompt_profile("aniya", "missing-role")


if __name__ == "__main__":
    unittest.main()
