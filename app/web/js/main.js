import { createRun, getMeta, getRun, getRuns } from "/static/js/api.js";
import { getViewFromHash, installRouter, navigate } from "/static/js/router.js";
import { getState, subscribe, updateState } from "/static/js/store.js";
import { renderApp } from "/static/js/views.js";
import { pickDefaultArtifact } from "/static/js/utils.js";

let pollingHandle = null;

function chooseSelectedJobId(runs, selectedJobId) {
  if (selectedJobId && runs.some((run) => run.job_id === selectedJobId)) {
    return selectedJobId;
  }
  return runs[0]?.job_id || null;
}

async function loadMeta() {
  const meta = await getMeta();
  updateState({ meta });
  restartPolling();
}

async function refreshRuns() {
  const runs = await getRuns();
  const nextSelectedJobId = chooseSelectedJobId(runs, getState().selectedJobId);
  updateState({
    runs,
    selectedJobId: nextSelectedJobId,
  });
}

async function refreshSelectedRun() {
  const { selectedJobId, activeArtifactId } = getState();
  if (!selectedJobId) {
    updateState({ selectedRun: null, activeArtifactId: null });
    return;
  }

  const run = await getRun(selectedJobId);
  updateState({
    selectedRun: run,
    activeArtifactId: pickDefaultArtifact(run, activeArtifactId),
  });
}

async function refreshAll() {
  try {
    const runs = await getRuns();
    const { selectedJobId, activeArtifactId } = getState();
    const nextSelectedJobId = chooseSelectedJobId(runs, selectedJobId);
    const selectedRun = nextSelectedJobId ? await getRun(nextSelectedJobId) : null;

    updateState({
      runs,
      selectedJobId: nextSelectedJobId,
      selectedRun,
      activeArtifactId: selectedRun ? pickDefaultArtifact(selectedRun, activeArtifactId) : null,
      error: null,
      lastRefreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    updateState({ error: error.message });
  }
}

function restartPolling() {
  if (pollingHandle) {
    window.clearInterval(pollingHandle);
  }

  const intervalMs = getState().meta?.poll_interval_ms || 2000;
  pollingHandle = window.setInterval(() => {
    void refreshAll();
  }, intervalMs);
}

async function handleSubmit(event) {
  event.preventDefault();
  const submitButton = document.getElementById("submitButton");
  const topicInput = document.getElementById("topic");
  const goalInput = document.getElementById("businessGoal");
  const targetAudienceInput = document.getElementById("targetAudience");
  const constraintsInput = document.getElementById("constraints");

  updateState({ isSubmitting: true });
  submitButton.disabled = true;
  submitButton.textContent = "正在发单...";

  try {
    const payload = {
      topic: topicInput.value.trim(),
      business_goal: goalInput.value.trim(),
      target_audience: targetAudienceInput.value.trim() || "自己",
      constraints: constraintsInput.value.trim() || "无",
      language: "zh-CN",
    };

    const response = await createRun(payload);
    document.getElementById("runForm").reset();
    updateState({
      selectedJobId: response.job_id,
      currentView: "board",
      openTaskPanelId: "mission",
    });
    navigate("board");
    await refreshAll();
  } catch (error) {
    updateState({ error: error.message });
    window.alert(error.message);
  } finally {
    updateState({ isSubmitting: false });
    submitButton.disabled = false;
    submitButton.textContent = "发布委托";
  }
}

function bindEvents() {
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.id !== "runForm") {
      return;
    }

    void handleSubmit(event);
  });

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-view], [data-job-id], [data-artifact-id], [data-office-id], [data-task-panel-id], [data-action]");
    if (!target) return;

    if (target.dataset.view) {
      navigate(target.dataset.view);
      return;
    }

    if (target.dataset.jobId) {
      updateState({
        selectedJobId: target.dataset.jobId,
        currentView: "board",
        openTaskPanelId: "mission",
      });
      navigate("board");
      void refreshSelectedRun();
      return;
    }

    if (target.dataset.officeId) {
      updateState({
        selectedOfficeId: target.dataset.officeId,
        currentView: "board",
      });
      navigate("board");
      return;
    }

    if (target.dataset.taskPanelId) {
      updateState({
        openTaskPanelId: target.dataset.taskPanelId,
        currentView: "board",
      });
      navigate("board");
      return;
    }

    if (target.dataset.action === "open-recruit-ceo") {
      updateState({
        selectedOfficeId: "dispatcher",
        currentView: "board",
        openTaskPanelId: "recruit",
      });
      navigate("board");
      return;
    }

    if (target.dataset.artifactId) {
      updateState({
        activeArtifactId: target.dataset.artifactId,
        currentView: "artifacts",
      });
      navigate("artifacts");
    }
  });
}

async function boot() {
  subscribe(renderApp);
  bindEvents();

  installRouter((view) => {
    updateState({ currentView: view });
  });

  updateState({ currentView: getViewFromHash() });

  await loadMeta();
  await refreshAll();
}

void boot();
