import {
  createRun,
  getAssetCatalog,
  getMeta,
  getRun,
  getRuns,
  updateRoleAssetCard,
} from "/static/js/api.js";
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

function chooseActiveMarketSelection(assetCatalog, activeMarketKind, activeMarketId) {
  const registry = {
    character: assetCatalog?.characters || [],
    role: assetCatalog?.roles || [],
    room: assetCatalog?.rooms || [],
  };

  if (activeMarketKind && activeMarketId && (registry[activeMarketKind] || []).some((item) => item.id === activeMarketId)) {
    return {
      activeMarketKind,
      activeMarketId,
    };
  }

  const firstCharacter = registry.character[0];
  if (firstCharacter) {
    return {
      activeMarketKind: "character",
      activeMarketId: firstCharacter.id,
    };
  }

  const firstRole = registry.role[0];
  if (firstRole) {
    return {
      activeMarketKind: "role",
      activeMarketId: firstRole.id,
    };
  }

  const firstRoom = registry.room[0];
  if (firstRoom) {
    return {
      activeMarketKind: "room",
      activeMarketId: firstRoom.id,
    };
  }

  return {
    activeMarketKind: null,
    activeMarketId: null,
  };
}

function chooseSelectedRecruitCandidateId(assetCatalog, selectedRecruitCandidateId) {
  const candidates = assetCatalog?.characters || [];
  if (selectedRecruitCandidateId && candidates.some((candidate) => candidate.id === selectedRecruitCandidateId)) {
    return selectedRecruitCandidateId;
  }

  return candidates[0]?.id || null;
}

function splitTextareaLines(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function setMarketRoleFormStatus(form, message, tone = "muted") {
  const statusNode = form.querySelector("[data-market-role-status]");
  if (!statusNode) {
    return;
  }

  statusNode.textContent = message;
  statusNode.className = `market-form-status market-form-status-${tone}`;
}

function buildRoleAssetPayload(form) {
  const formData = new FormData(form);
  return {
    id: String(form.dataset.roleId || "").trim(),
    display_name: String(formData.get("display_name") || "").trim(),
    role_title: String(formData.get("role_title") || "").trim(),
    department: String(formData.get("department") || "").trim() || null,
    summary: String(formData.get("summary") || "").trim(),
    responsibilities: splitTextareaLines(formData.get("responsibilities")),
    tags: splitTextareaLines(formData.get("tags")),
    prompt: {
      role: String(formData.get("prompt_role") || "").trim(),
      goal: String(formData.get("prompt_goal") || "").trim(),
      backstory_seed: String(formData.get("prompt_backstory_seed") || "").trim() || null,
      operating_rules: splitTextareaLines(formData.get("prompt_operating_rules")),
      output_preferences: splitTextareaLines(formData.get("prompt_output_preferences")),
    },
  };
}

async function loadMeta() {
  const meta = await getMeta();
  updateState({ meta });
  restartPolling();
}

async function loadAssetCatalog() {
  try {
    const assetCatalog = await getAssetCatalog();
    const marketSelection = chooseActiveMarketSelection(
      assetCatalog,
      getState().activeMarketKind,
      getState().activeMarketId,
    );
    const selectedRecruitCandidateId = chooseSelectedRecruitCandidateId(
      assetCatalog,
      getState().selectedRecruitCandidateId,
    );

    updateState({
      assetCatalog,
      assetCatalogError: null,
      selectedRecruitCandidateId,
      ...marketSelection,
    });
  } catch (error) {
    updateState({
      assetCatalog: null,
      assetCatalogError: error.message,
      selectedRecruitCandidateId: null,
    });
  }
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

async function handleMarketRoleSubmit(event) {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) {
    return;
  }

  const roleId = String(form.dataset.roleId || "").trim();
  const submitButton = form.querySelector("[data-role-save-button]");
  if (!roleId || !(submitButton instanceof HTMLButtonElement)) {
    return;
  }

  const originalLabel = submitButton.textContent || "保存岗位卡";
  submitButton.disabled = true;
  submitButton.textContent = "保存中...";
  setMarketRoleFormStatus(form, `正在保存 ${roleId} 的岗位卡...`, "pending");

  try {
    await updateRoleAssetCard(roleId, buildRoleAssetPayload(form));
    await loadAssetCatalog();
    updateState({ error: null });
    window.alert(`${roleId} 岗位卡已保存。`);
  } catch (error) {
    updateState({ error: error.message });
    setMarketRoleFormStatus(form, error.message, "error");
    window.alert(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalLabel;
  }
}

function bindEvents() {
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) {
      return;
    }

    if (form.id === "marketRoleForm") {
      void handleMarketRoleSubmit(event);
      return;
    }

    if (form.id !== "runForm") {
      return;
    }

    void handleSubmit(event);
  });

  document.addEventListener("click", (event) => {
    const target = event.target.closest(
      "[data-view], [data-job-id], [data-artifact-id], [data-market-id], [data-office-id], [data-task-panel-id], [data-action], [data-recruit-nav], [data-recruit-candidate-id]",
    );
    if (!target) return;

    if (target.dataset.recruitCandidateId) {
      updateState({
        selectedRecruitCandidateId: target.dataset.recruitCandidateId,
        currentView: "board",
      });
      navigate("board");
      return;
    }

    if (target.dataset.recruitNav) {
      const candidates = getState().assetCatalog?.characters || [];
      if (!candidates.length) {
        return;
      }

      const currentId = chooseSelectedRecruitCandidateId(
        getState().assetCatalog,
        getState().selectedRecruitCandidateId,
      );
      const currentIndex = Math.max(0, candidates.findIndex((candidate) => candidate.id === currentId));
      const direction = target.dataset.recruitNav === "prev" ? -1 : 1;
      const nextIndex = (currentIndex + direction + candidates.length) % candidates.length;
      const nextCandidate = candidates[nextIndex];

      updateState({
        selectedRecruitCandidateId: nextCandidate?.id || null,
        currentView: "board",
      });
      navigate("board");
      return;
    }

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
        openTaskPanelId: "idle",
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

    if (target.dataset.action === "appoint-dispatcher-chief") {
      const appointedChiefId = chooseSelectedRecruitCandidateId(
        getState().assetCatalog,
        getState().selectedRecruitCandidateId,
      );
      if (!appointedChiefId) {
        return;
      }

      updateState({
        appointedChiefId,
        selectedOfficeId: "dispatcher",
        currentView: "board",
        openTaskPanelId: "idle",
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
      return;
    }

    if (target.dataset.marketId) {
      updateState({
        activeMarketKind: target.dataset.marketKind || null,
        activeMarketId: target.dataset.marketId,
        currentView: "market",
      });
      navigate("market");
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
  await Promise.all([refreshAll(), loadAssetCatalog()]);
}

void boot();
