import unittest

from app.services.role_cards import ROLE_CARDS_BY_ID, STEP_DEFINITIONS, STEP_SEQUENCE


class RoleCardTests(unittest.TestCase):
    def test_step_sequence_matches_role_cards(self) -> None:
        self.assertEqual(
            [step["id"] for step in STEP_SEQUENCE],
            [step.id for step in STEP_DEFINITIONS],
        )

    def test_dispatcher_prompt_contains_request_snapshot(self) -> None:
        request_payload = {
            "topic": "CEO 招募方案",
            "business_goal": "给我一份可执行的招聘步骤",
            "target_audience": "创始人自己",
            "constraints": "中文，简洁",
            "language": "zh-CN",
        }

        prompt = STEP_DEFINITIONS[0].render_description(request_payload, {})

        self.assertIn("CEO 招募方案", prompt)
        self.assertIn("给我一份可执行的招聘步骤", prompt)
        self.assertIn("创始人自己", prompt)
        self.assertIn("中文，简洁", prompt)
        self.assertIn("内部执行 brief", prompt)

    def test_reviewer_prompt_contains_upstream_draft(self) -> None:
        request_payload = {
            "topic": "测试主题",
            "business_goal": "测试目标",
            "target_audience": "测试读者",
            "constraints": "",
            "language": "zh-CN",
        }

        prompt = STEP_DEFINITIONS[-1].render_description(
            request_payload,
            {"producer": "# Draft\n\n这里是一份草稿。"},
        )

        self.assertIn("Markdown Draft", prompt)
        self.assertIn("这里是一份草稿。", prompt)
        self.assertIn("只输出最终稿", prompt)

    def test_role_card_expands_backstory_with_rules(self) -> None:
        config = ROLE_CARDS_BY_ID["dispatcher"].as_agent_config()

        self.assertEqual(config["role"], "CEO / Dispatcher")
        self.assertIn("工作原则", config["backstory"])
        self.assertIn("输出偏好", config["backstory"])


if __name__ == "__main__":
    unittest.main()
