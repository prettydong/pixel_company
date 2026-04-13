import tempfile
import unittest
from pathlib import Path

from starlette.testclient import TestClient

from app.config import Settings, ensure_runtime_dirs, get_settings
from app.server import create_app as create_server_app
from app.services.app_state import AppStateStore, AppStateStoreError


def build_test_settings(base_dir: Path) -> Settings:
    current = get_settings()
    artifacts_dir = base_dir / "artifacts"
    return Settings(
        base_dir=base_dir,
        artifacts_dir=artifacts_dir,
        tasks_dir=artifacts_dir / "tasks",
        runs_dir=artifacts_dir / "runs",
        web_dir=current.web_dir,
        assets_dir=current.assets_dir,
        runtime_dir=base_dir / ".runtime",
        host="127.0.0.1",
        port=8000,
        poll_interval_ms=2000,
        use_mock_runner=True,
        mock_step_delay_seconds=0.01,
    )


class AppStateStoreTests(unittest.TestCase):
    def test_get_state_returns_default_when_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            payload = store.get_state()

            self.assertEqual(payload["version"], 1)
            self.assertIsNone(payload["updated_at"])
            self.assertEqual(payload["state"]["currentView"], "board")
            self.assertEqual(payload["state"]["selectedOfficeId"], "dispatcher")
            self.assertEqual(payload["state"]["openTaskPanelId"], "idle")
            self.assertEqual(payload["state"]["appointedOfficeCharacterIds"], {})
            self.assertIsNone(payload["state"]["selectedTaskId"])
            self.assertIsNone(payload["state"]["selectedPlanId"])

    def test_save_state_persists_json_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            saved = store.save_state(
                {
                    "state": {
                        "currentView": "market",
                        "selectedOfficeId": "researcher",
                        "openTaskPanelId": "queue",
                        "selectedRecruitCandidateId": "conan",
                        "appointedChiefId": "conan",
                        "appointedOfficeCharacterIds": {
                            "dispatcher": "conan",
                            "strategist": "aniya",
                        },
                        "selectedTaskId": "task_123",
                        "selectedPlanId": "plan_123",
                        "selectedJobId": "job_123",
                    }
                }
            )

            self.assertIsInstance(saved["updated_at"], str)
            self.assertEqual(saved["state"]["currentView"], "market")
            self.assertEqual((settings.artifacts_dir / "app-state.json").exists(), True)
            self.assertEqual(store.get_state()["state"]["appointedChiefId"], "conan")
            self.assertEqual(store.get_state()["state"]["appointedOfficeCharacterIds"]["strategist"], "aniya")
            self.assertEqual(store.get_state()["state"]["selectedTaskId"], "task_123")
            self.assertEqual(store.get_state()["state"]["selectedPlanId"], "plan_123")

    def test_save_state_rejects_invalid_view(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            with self.assertRaisesRegex(AppStateStoreError, "Invalid currentView"):
                store.save_state(
                    {
                        "state": {
                            "currentView": "studio",
                            "selectedOfficeId": "dispatcher",
                            "openTaskPanelId": "idle",
                            "selectedRecruitCandidateId": None,
                            "appointedChiefId": None,
                            "appointedOfficeCharacterIds": {},
                            "selectedJobId": None,
                        }
                    }
                )

    def test_reset_state_clears_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "dispatcher",
                        "openTaskPanelId": "idle",
                        "selectedRecruitCandidateId": "aniya",
                        "appointedChiefId": "aniya",
                        "appointedOfficeCharacterIds": {
                            "dispatcher": "aniya",
                            "researcher": "conan",
                        },
                        "selectedJobId": "job_123",
                    }
                }
            )

            payload = store.reset_state()

            self.assertEqual(payload["state"]["appointedChiefId"], None)
            self.assertEqual(payload["state"]["appointedOfficeCharacterIds"], {})
            self.assertFalse((settings.artifacts_dir / "app-state.json").exists())

    def test_save_state_backfills_dispatcher_assignment_from_appointed_chief(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            saved = store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "dispatcher",
                        "openTaskPanelId": "idle",
                        "selectedRecruitCandidateId": None,
                        "appointedChiefId": "conan",
                        "selectedJobId": None,
                    }
                }
            )

            self.assertEqual(saved["state"]["appointedOfficeCharacterIds"]["dispatcher"], "conan")

    def test_save_state_preserves_existing_room_assignments_when_optional_map_omitted(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "producer",
                        "openTaskPanelId": "idle",
                        "selectedRecruitCandidateId": "yuki",
                        "appointedChiefId": "conan",
                        "appointedOfficeCharacterIds": {
                            "dispatcher": "conan",
                            "producer": "yuki",
                            "archive": "aniya",
                        },
                        "selectedJobId": None,
                    }
                }
            )

            saved = store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "archive",
                        "openTaskPanelId": "recruit",
                        "selectedRecruitCandidateId": "yuki",
                        "appointedChiefId": "conan",
                        "selectedJobId": "job_123",
                    }
                }
            )

            self.assertEqual(saved["state"]["appointedOfficeCharacterIds"]["producer"], "yuki")
            self.assertEqual(saved["state"]["appointedOfficeCharacterIds"]["archive"], "aniya")
            self.assertEqual(saved["state"]["appointedOfficeCharacterIds"]["dispatcher"], "conan")

    def test_save_state_drops_dispatcher_assignment_when_appointed_chief_cleared(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            ensure_runtime_dirs(settings)
            store = AppStateStore(settings)

            store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "producer",
                        "openTaskPanelId": "idle",
                        "selectedRecruitCandidateId": "yuki",
                        "appointedChiefId": "conan",
                        "appointedOfficeCharacterIds": {
                            "dispatcher": "conan",
                            "producer": "yuki",
                        },
                        "selectedJobId": None,
                    }
                }
            )

            saved = store.save_state(
                {
                    "state": {
                        "currentView": "board",
                        "selectedOfficeId": "producer",
                        "openTaskPanelId": "idle",
                        "selectedRecruitCandidateId": "yuki",
                        "appointedChiefId": None,
                        "selectedJobId": None,
                    }
                }
            )

            self.assertNotIn("dispatcher", saved["state"]["appointedOfficeCharacterIds"])
            self.assertEqual(saved["state"]["appointedOfficeCharacterIds"]["producer"], "yuki")


class AppStateApiTests(unittest.TestCase):
    def test_app_state_api_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            app = create_server_app(settings)

            with TestClient(app) as client:
                default_payload = client.get("/api/app-state")
                self.assertEqual(default_payload.status_code, 200)
                self.assertEqual(default_payload.json()["state"]["currentView"], "board")

                put_response = client.put(
                    "/api/app-state",
                    json={
                        "state": {
                            "currentView": "control",
                            "selectedOfficeId": "producer",
                            "openTaskPanelId": "compose",
                            "selectedRecruitCandidateId": "conan",
                            "appointedChiefId": "conan",
                            "appointedOfficeCharacterIds": {
                                "dispatcher": "conan",
                                "producer": "aniya",
                            },
                            "selectedJobId": "job_123",
                        }
                    },
                )
                self.assertEqual(put_response.status_code, 200)
                self.assertEqual(put_response.json()["state"]["currentView"], "control")

                get_response = client.get("/api/app-state")
                self.assertEqual(get_response.status_code, 200)
                self.assertEqual(get_response.json()["state"]["appointedChiefId"], "conan")
                self.assertEqual(get_response.json()["state"]["appointedOfficeCharacterIds"]["producer"], "aniya")

                delete_response = client.delete("/api/app-state")
                self.assertEqual(delete_response.status_code, 200)
                self.assertEqual(delete_response.json()["state"]["currentView"], "board")

    def test_app_state_api_rejects_invalid_panel(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            settings = build_test_settings(Path(tmpdir))
            app = create_server_app(settings)

            with TestClient(app) as client:
                response = client.put(
                    "/api/app-state",
                    json={
                        "state": {
                            "currentView": "board",
                            "selectedOfficeId": "dispatcher",
                            "openTaskPanelId": "launch",
                            "selectedRecruitCandidateId": None,
                            "appointedChiefId": None,
                            "appointedOfficeCharacterIds": {},
                            "selectedJobId": None,
                        }
                    },
                )

                self.assertEqual(response.status_code, 400)
                self.assertIn("Invalid openTaskPanelId", response.json()["error"])


if __name__ == "__main__":
    unittest.main()
