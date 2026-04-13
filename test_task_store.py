import tempfile
import unittest
from pathlib import Path

from starlette.testclient import TestClient

from app.config import ensure_runtime_dirs
from app.server import create_app as create_server_app
from app.services.task_store import TaskStore
from test_app_state_store import build_test_settings


class TaskStoreTests(unittest.TestCase):
    def test_create_generate_and_approve_task(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = TaskStore(settings)

            created = store.create_task(
                {
                    "topic": "重做任务系统",
                    "business_goal": "先收口 Task / Plan / Run 三层模型",
                    "target_audience": "自己",
                    "constraints": "中文，简洁",
                    "language": "zh-CN",
                }
            )
            task_id = created["task"]["task_id"]

            self.assertEqual(created["task"]["status"], "draft")
            self.assertEqual(created["plan"]["status"], "missing")
            self.assertTrue((settings.tasks_dir / task_id / "task.json").exists())
            self.assertTrue((settings.tasks_dir / task_id / "timeline.jsonl").exists())

            planned = store.generate_plan(task_id)
            self.assertEqual(planned["task"]["status"], "awaiting_approval")
            self.assertEqual(planned["plan"]["status"], "ready")
            self.assertTrue(planned["plan"]["plan_id"])
            self.assertGreaterEqual(len(planned["plan"]["workstreams"]), 5)

            approved = store.approve_task(
                task_id,
                lambda payload: {
                    "job_id": "job_mock_123",
                    "status": "queued",
                    "task_id": payload["task_id"],
                    "plan_id": payload["plan_id"],
                },
            )
            self.assertEqual(approved["task"]["status"], "running")
            self.assertEqual(approved["task"]["active_run_id"], "job_mock_123")
            self.assertEqual(approved["approval"]["status"], "approved")
            self.assertEqual(approved["approval"]["approved_run_id"], "job_mock_123")
            self.assertEqual(store.list_task_runs(task_id, artifact_store=type("Stub", (), {"list_runs": lambda self: [{"job_id": "job_mock_123", "status": "queued"}]})()), [{"job_id": "job_mock_123", "status": "queued"}])

    def test_cancel_task_marks_status(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = TaskStore(settings)

            created = store.create_task(
                {
                    "topic": "取消前的任务",
                    "business_goal": "确认取消链路",
                    "target_audience": "自己",
                    "constraints": "无",
                    "language": "zh-CN",
                }
            )

            cancelled = store.cancel_task(created["task"]["task_id"])
            self.assertEqual(cancelled["task"]["status"], "cancelled")
            self.assertEqual(cancelled["approval"]["status"], "cancelled")


class TaskApiTests(unittest.TestCase):
    def test_task_api_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            app = create_server_app(settings)

            with TestClient(app) as client:
                create_response = client.post(
                    "/api/tasks",
                    json={
                        "topic": "做一个 CEO 驱动的任务工作台",
                        "business_goal": "先生成可确认开工的 Plan",
                        "target_audience": "自己",
                        "constraints": "中文",
                        "language": "zh-CN",
                    },
                )
                self.assertEqual(create_response.status_code, 201)
                task_id = create_response.json()["task"]["task_id"]

                plan_response = client.post(f"/api/tasks/{task_id}/plan", json={})
                self.assertEqual(plan_response.status_code, 200)
                self.assertEqual(plan_response.json()["task"]["status"], "awaiting_approval")

                approve_response = client.post(f"/api/tasks/{task_id}/approve", json={})
                self.assertEqual(approve_response.status_code, 200)
                self.assertEqual(approve_response.json()["task"]["status"], "running")
                self.assertTrue(approve_response.json()["run"]["job_id"])

                task_response = client.get(f"/api/tasks/{task_id}")
                self.assertEqual(task_response.status_code, 200)
                self.assertEqual(task_response.json()["task"]["task_id"], task_id)

                runs_response = client.get(f"/api/tasks/{task_id}/runs")
                self.assertEqual(runs_response.status_code, 200)
                self.assertGreaterEqual(len(runs_response.json()["runs"]), 1)


if __name__ == "__main__":
    unittest.main()
