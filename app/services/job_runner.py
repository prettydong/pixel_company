import os
import threading
import time
import traceback
from typing import Any

from app.config import Settings, configure_crewai_runtime, validate_model_environment
from app.services.artifacts import ArtifactStore
from app.services.role_cards import STEP_DEFINITIONS, STEP_SEQUENCE


class JobRunner:
    def __init__(self, settings: Settings, artifact_store: ArtifactStore) -> None:
        self.settings = settings
        self.artifact_store = artifact_store

    def submit(self, request_payload: dict[str, Any]) -> dict[str, Any]:
        status = self.artifact_store.create_run(request_payload)
        thread = threading.Thread(
            target=self._execute,
            args=(status["job_id"], request_payload),
            daemon=True,
        )
        thread.start()
        return status

    def _execute(self, job_id: str, request_payload: dict[str, Any]) -> None:
        self.artifact_store.append_event(job_id, "system", "任务开始执行。", step_id="dispatcher")
        self.artifact_store.update_status(job_id, status="running", current_agent="dispatcher", current_step="starting")

        try:
            if self.settings.use_mock_runner:
                self._run_mock(job_id, request_payload)
            else:
                self._run_real(job_id, request_payload)
        except Exception as exc:  # noqa: BLE001
            error_text = traceback.format_exc()
            self.artifact_store.write_error(job_id, error_text)
            self.artifact_store.append_event(job_id, "system", f"任务失败：{exc}", level="error")
            self.artifact_store.update_status(
                job_id,
                status="failed",
                current_step="error",
                error_message=str(exc),
                progress=100,
            )

    def _run_mock(self, job_id: str, request_payload: dict[str, Any]) -> None:
        outputs: dict[str, str] = {}
        step_files: dict[str, str] = {}

        for step in STEP_SEQUENCE:
            self.artifact_store.update_status(
                job_id,
                status="running",
                current_agent=step["id"],
                current_step=step["label"],
                progress=step["progress"],
            )
            self.artifact_store.append_event(job_id, step["id"], f"{step['label']} 开始工作。", step_id=step["id"])
            time.sleep(self.settings.mock_step_delay_seconds)

            output = self._mock_step_output(step["id"], request_payload, outputs)
            step_files[step["id"]] = self.artifact_store.save_step_output(job_id, step["id"], output)
            outputs[step["id"]] = output
            self.artifact_store.append_event(job_id, step["id"], f"{step['label']} 已完成。", step_id=step["id"])

        final_markdown = outputs["reviewer"]
        result = self.artifact_store.write_result(job_id, final_markdown, step_files)
        self.artifact_store.update_status(
            job_id,
            status="done",
            current_agent="reviewer",
            current_step="completed",
            progress=100,
        )
        self.artifact_store.append_event(job_id, "system", "任务已完成，可以查看最终报告。")
        self.artifact_store.append_event(job_id, "system", result["summary"])

    def _run_real(self, job_id: str, request_payload: dict[str, Any]) -> None:
        validate_model_environment()
        configure_crewai_runtime(self.settings)

        outputs: dict[str, str] = {}
        step_files: dict[str, str] = {}

        for step in STEP_DEFINITIONS:
            self.artifact_store.update_status(
                job_id,
                status="running",
                current_agent=step.id,
                current_step=step.label,
                progress=step.progress,
            )
            self.artifact_store.append_event(job_id, step.id, f"{step.label} 开始工作。", step_id=step.id)

            description = step.render_description(request_payload, outputs)
            output = self._run_crewai_step(step.role_card.as_agent_config(), description, step.expected_output)

            step_files[step.id] = self.artifact_store.save_step_output(job_id, step.id, output)
            outputs[step.id] = output
            self.artifact_store.append_event(job_id, step.id, f"{step.label} 已完成。", step_id=step.id)

        final_markdown = outputs["reviewer"]
        result = self.artifact_store.write_result(job_id, final_markdown, step_files)
        self.artifact_store.update_status(
            job_id,
            status="done",
            current_agent="reviewer",
            current_step="completed",
            progress=100,
        )
        self.artifact_store.append_event(job_id, "system", "任务已完成，可以查看最终报告。")
        self.artifact_store.append_event(job_id, "system", result["summary"])

    def _run_crewai_step(self, agent_config: dict[str, str], description: str, expected_output: str) -> str:
        from crewai import Agent, Crew, Process, Task

        agent = Agent(
            role=agent_config["role"],
            goal=agent_config["goal"],
            backstory=agent_config["backstory"],
            verbose=True,
            allow_delegation=False,
        )

        task = Task(
            description=description,
            expected_output=expected_output,
            agent=agent,
        )

        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True,
        )

        result = crew.kickoff()
        raw = getattr(result, "raw", None)
        return raw if isinstance(raw, str) and raw.strip() else str(result)

    def _mock_step_output(self, step_id: str, request_payload: dict[str, Any], outputs: dict[str, str]) -> str:
        topic = request_payload["topic"]
        goal = request_payload["business_goal"]
        audience = request_payload["target_audience"]
        constraints = request_payload.get("constraints") or "无特殊约束"

        if step_id == "dispatcher":
            return (
                f"# 内部执行 Brief\n\n"
                f"- 主题：{topic}\n"
                f"- 业务目标：{goal}\n"
                f"- 目标读者：{audience}\n"
                f"- 约束：{constraints}\n\n"
                "## 必答问题\n"
                "1. 这个主题为什么值得关注\n"
                "2. 当前主要趋势与变化\n"
                "3. 可执行建议是什么\n"
            )

        if step_id == "strategist":
            return (
                "# 报告结构方案\n\n"
                "## 章节\n"
                "1. 执行摘要\n"
                "2. 核心发现\n"
                "3. 分析\n"
                "4. 建议\n"
                "5. 风险\n"
                "6. 下一步\n\n"
                "## 交付标准\n"
                "- 结构清晰\n"
                "- 面向业务读者\n"
                "- 结论可执行\n"
            )

        if step_id == "researcher":
            return (
                f"# 研究材料\n\n"
                f"围绕 `{topic}`，当前可聚焦三个判断：\n\n"
                "- 市场和技术都在快速演进，决策窗口期较短。\n"
                "- 对业务方来说，最有价值的是把趋势转成具体应用路径。\n"
                "- 风险主要集中在成本、可靠性和落地流程上。\n"
            )

        if step_id == "producer":
            return (
                f"# {topic} 研究报告草稿\n\n"
                "## 执行摘要\n"
                f"本报告围绕“{topic}”展开，目标是帮助 {audience} 理解现状并支撑 `{goal}`。\n\n"
                "## 核心发现\n"
                "- 趋势正在加速形成。\n"
                "- 市场机会和执行风险并存。\n"
                "- 需要优先聚焦高价值场景。\n\n"
                "## 分析\n"
                f"{outputs['researcher']}\n\n"
                "## 建议\n"
                "- 先小范围验证\n"
                "- 再逐步扩大投入\n\n"
                "## 风险\n"
                "- 成本不确定\n"
                "- 质量波动\n\n"
                "## 下一步\n"
                "- 明确试点范围\n"
                "- 建立复盘机制\n"
            )

        return (
            f"# {topic} 最终报告\n\n"
            "## 执行摘要\n"
            f"本报告服务于 `{goal}`，面向 `{audience}`，输出一份可直接用于讨论的研究结论。\n\n"
            "## 核心发现\n"
            "- 主题具备现实价值，值得纳入下一阶段计划。\n"
            "- 应优先选择低阻力、高反馈的试点方向。\n"
            "- 需要同步建立风险和质量控制机制。\n\n"
            "## 分析\n"
            f"{outputs['researcher']}\n\n"
            "## 建议\n"
            "- 从一个高价值场景启动\n"
            "- 建立固定输入输出模板\n"
            "- 用小规模验证代替大而全规划\n\n"
            "## 风险\n"
            "- 外部信息质量不足时，结论会受影响\n"
            "- 交付标准不清会导致反复修改\n"
            "- 没有复盘机制时，流程难以稳定优化\n\n"
            "## 下一步\n"
            "- 固化任务输入 schema\n"
            "- 建立 artifact 追踪\n"
            "- 将本次报告纳入后续评测样本\n"
        )
