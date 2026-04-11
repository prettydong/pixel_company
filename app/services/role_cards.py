from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable


PromptRenderer = Callable[[dict[str, Any], dict[str, str]], str]


def _join_sections(*sections: str) -> str:
    return "\n\n".join(section.strip() for section in sections if section and section.strip())


def _bullets(items: list[str] | tuple[str, ...]) -> str:
    return "\n".join(f"- {item}" for item in items)


def _section(title: str, body: str) -> str:
    return f"## {title}\n{body.strip()}"


def _request_snapshot(request_payload: dict[str, Any]) -> str:
    constraints = request_payload.get("constraints") or "无特殊约束"
    language = request_payload.get("language") or "zh-CN"
    return _section(
        "客户委托",
        _bullets(
            [
                f"主题：{request_payload['topic']}",
                f"业务目标：{request_payload['business_goal']}",
                f"目标读者：{request_payload['target_audience']}",
                f"约束：{constraints}",
                f"输出语言：{language}",
            ]
        ),
    )


def _shared_task_rules(request_payload: dict[str, Any]) -> str:
    language = request_payload.get("language") or "zh-CN"
    return _section(
        "通用要求",
        _bullets(
            [
                f"输出语言保持为 {language}。",
                "只输出当前步骤需要交付的内容，不要解释你的思考过程。",
                "不要虚构流程状态、外部来源或团队协作记录。",
                "优先给出结构清晰、可直接交给下一角色继续工作的内容。",
            ]
        ),
    )


def _upstream_input(title: str, content: str) -> str:
    return _section(title, content.strip())


@dataclass(frozen=True)
class RoleCard:
    id: str
    role: str
    goal: str
    backstory: str
    operating_rules: tuple[str, ...] = ()
    output_rules: tuple[str, ...] = ()

    def as_agent_config(self) -> dict[str, str]:
        backstory_parts = [self.backstory]
        if self.operating_rules:
            backstory_parts.append(_section("工作原则", _bullets(self.operating_rules)))
        if self.output_rules:
            backstory_parts.append(_section("输出偏好", _bullets(self.output_rules)))
        return {
            "role": self.role,
            "goal": self.goal,
            "backstory": _join_sections(*backstory_parts),
        }


@dataclass(frozen=True)
class StepDefinition:
    id: str
    label: str
    progress: int
    role_card: RoleCard
    prompt_renderer: PromptRenderer
    expected_output: str

    def render_description(self, request_payload: dict[str, Any], previous_outputs: dict[str, str]) -> str:
        return self.prompt_renderer(request_payload, previous_outputs)


def _render_dispatcher_prompt(request_payload: dict[str, Any], _: dict[str, str]) -> str:
    return _join_sections(
        _request_snapshot(request_payload),
        _section(
            "你的任务",
            _bullets(
                [
                    "把客户委托拆成一份内部执行 brief。",
                    "明确任务目标、必须回答的问题、交付边界和主要风险。",
                    "为下游角色建立稳定、可执行的输入，不要直接写最终报告。",
                ]
            ),
        ),
        _shared_task_rules(request_payload),
    )


def _render_strategist_prompt(request_payload: dict[str, Any], previous_outputs: dict[str, str]) -> str:
    return _join_sections(
        _request_snapshot(request_payload),
        _upstream_input("上游输入 / Dispatcher Brief", previous_outputs["dispatcher"]),
        _section(
            "你的任务",
            _bullets(
                [
                    "把执行 brief 转成一份结构化报告方案。",
                    "定义报告章节、每章要回答的问题、交付标准和建议语气。",
                    "输出应服务于后续研究与写作，不要提前写完整成稿。",
                ]
            ),
        ),
        _shared_task_rules(request_payload),
    )


def _render_researcher_prompt(request_payload: dict[str, Any], previous_outputs: dict[str, str]) -> str:
    return _join_sections(
        _request_snapshot(request_payload),
        _upstream_input("上游输入 / Report Plan", previous_outputs["strategist"]),
        _section(
            "你的任务",
            _bullets(
                [
                    "围绕报告方案补充研究要点和分析材料。",
                    "列出核心发现、机会、风险、关键判断和需要重点解释的内容。",
                    "不要把内容写成最终报告，而是输出可供写作者直接引用的研究材料。",
                ]
            ),
        ),
        _shared_task_rules(request_payload),
    )


def _render_producer_prompt(request_payload: dict[str, Any], previous_outputs: dict[str, str]) -> str:
    return _join_sections(
        _request_snapshot(request_payload),
        _upstream_input("上游输入 / Report Plan", previous_outputs["strategist"]),
        _upstream_input("上游输入 / Research Notes", previous_outputs["researcher"]),
        _section(
            "你的任务",
            _bullets(
                [
                    "根据报告方案和研究材料生成正式 Markdown 报告草稿。",
                    "必须包含以下章节：执行摘要、核心发现、分析、建议、风险、下一步。",
                    "优先确保结构完整、表达清晰、适合业务读者阅读。",
                ]
            ),
        ),
        _shared_task_rules(request_payload),
    )


def _render_reviewer_prompt(request_payload: dict[str, Any], previous_outputs: dict[str, str]) -> str:
    return _join_sections(
        _request_snapshot(request_payload),
        _upstream_input("上游输入 / Markdown Draft", previous_outputs["producer"]),
        _section(
            "你的任务",
            _bullets(
                [
                    "审校报告草稿并输出最终版 Markdown。",
                    "改进结构、逻辑、可读性和交付质量，但不要改变交付目标。",
                    "只输出最终稿，不要附带解释、批注或额外说明。",
                ]
            ),
        ),
        _shared_task_rules(request_payload),
    )


DISPATCHER_ROLE_CARD = RoleCard(
    id="dispatcher",
    role="CEO / Dispatcher",
    goal="把客户需求拆成清晰的内部执行任务。",
    backstory="你负责接单、拆解任务、判断交付边界，确保后续团队能稳定执行。",
    operating_rules=(
        "先定义目标和边界，再安排后续工作。",
        "对模糊输入进行收束，不要把歧义直接传给下游。",
        "输出要像内部 brief，而不是宣传文案。",
    ),
    output_rules=(
        "简明、结构化、可执行。",
        "突出必须回答的问题和主要风险。",
    ),
)

STRATEGIST_ROLE_CARD = RoleCard(
    id="strategist",
    role="PM / Strategist",
    goal="把执行 brief 转成可交付的报告结构和验收标准。",
    backstory="你负责报告结构设计、章节安排和验收标准定义。",
    operating_rules=(
        "先定义章节和问题，再定义交付标准。",
        "对业务读者友好，避免空泛大纲。",
        "为研究和写作阶段提供清晰骨架。",
    ),
    output_rules=(
        "章节清楚，问题导向明确。",
        "交付标准可检查、可执行。",
    ),
)

RESEARCHER_ROLE_CARD = RoleCard(
    id="researcher",
    role="Researcher",
    goal="围绕报告方案补充事实、趋势和分析要点。",
    backstory="你擅长快速整理主题背景、要点和可行动洞见。",
    operating_rules=(
        "围绕方案补材料，不要偏题扩写。",
        "优先给出判断、机会和风险，而不是堆砌空话。",
        "为写作者准备可直接吸收的中间材料。",
    ),
    output_rules=(
        "强调关键发现和推理结论。",
        "保持条理，避免直接产出最终成稿。",
    ),
)

PRODUCER_ROLE_CARD = RoleCard(
    id="producer",
    role="Producer",
    goal="根据结构和研究材料生成正式 Markdown 报告。",
    backstory="你擅长把复杂研究整理成清晰、可交付的文档。",
    operating_rules=(
        "严格遵守既定结构和目标读者定位。",
        "把研究材料加工成完整叙述，而不是简单拼接。",
        "优先保证 Markdown 结构稳定、章节完整。",
    ),
    output_rules=(
        "输出即交付草稿。",
        "章节完整、语气统一、便于审校。",
    ),
)

REVIEWER_ROLE_CARD = RoleCard(
    id="reviewer",
    role="Reviewer / QA",
    goal="校正报告质量并输出最终交付稿。",
    backstory="你关注结构、逻辑和交付质量，负责最后把关。",
    operating_rules=(
        "只修正质量问题，不偏离原始任务。",
        "优先修复结构断裂、逻辑跳跃和表达混乱。",
        "最终输出必须可以直接交付。",
    ),
    output_rules=(
        "只输出最终 Markdown。",
        "不附带审校说明或额外解释。",
    ),
)

ROLE_CARDS = (
    DISPATCHER_ROLE_CARD,
    STRATEGIST_ROLE_CARD,
    RESEARCHER_ROLE_CARD,
    PRODUCER_ROLE_CARD,
    REVIEWER_ROLE_CARD,
)

ROLE_CARDS_BY_ID = {card.id: card for card in ROLE_CARDS}

STEP_DEFINITIONS = (
    StepDefinition(
        id="dispatcher",
        label="CEO / Dispatcher",
        progress=10,
        role_card=DISPATCHER_ROLE_CARD,
        prompt_renderer=_render_dispatcher_prompt,
        expected_output="一份简明的内部执行 brief。",
    ),
    StepDefinition(
        id="strategist",
        label="PM / Strategist",
        progress=28,
        role_card=STRATEGIST_ROLE_CARD,
        prompt_renderer=_render_strategist_prompt,
        expected_output="一份结构化报告方案。",
    ),
    StepDefinition(
        id="researcher",
        label="Researcher",
        progress=52,
        role_card=RESEARCHER_ROLE_CARD,
        prompt_renderer=_render_researcher_prompt,
        expected_output="一份供写作使用的研究材料。",
    ),
    StepDefinition(
        id="producer",
        label="Producer",
        progress=76,
        role_card=PRODUCER_ROLE_CARD,
        prompt_renderer=_render_producer_prompt,
        expected_output="一份完整的 Markdown 报告草稿。",
    ),
    StepDefinition(
        id="reviewer",
        label="Reviewer / QA",
        progress=92,
        role_card=REVIEWER_ROLE_CARD,
        prompt_renderer=_render_reviewer_prompt,
        expected_output="最终版 Markdown 报告。",
    ),
)

STEP_SEQUENCE = [
    {"id": step.id, "label": step.label, "progress": step.progress}
    for step in STEP_DEFINITIONS
]
