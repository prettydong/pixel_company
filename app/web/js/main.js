import {
  createRun,
  getAppState,
  getAssetCatalog,
  getMeta,
  getRun,
  getRuns,
  updateAppState,
  updateRoleAssetCard,
} from "/static/js/api.js";
import { getViewFromHash, hasViewHash, installRouter, navigate } from "/static/js/router.js";
import { getState, subscribe, updateState } from "/static/js/store.js";
import { renderApp } from "/static/js/views.js";
import { pickDefaultArtifact } from "/static/js/utils.js";

let pollingHandle = null;
let persistAppStateHandle = null;
let persistAppStateEnabled = false;
let lastPersistedAppStateJson = "";

const APP_STATE_VERSION = 1;
const APP_STATE_SAVE_DEBOUNCE_MS = 180;
const KNOWN_VIEWS = new Set(["board", "control", "artifacts", "market"]);
const KNOWN_OFFICE_IDS = new Set([
  "dispatcher",
  "strategist",
  "researcher",
  "producer",
  "reviewer",
  "reception",
  "archive",
  "breakroom",
]);
const KNOWN_PANEL_IDS = new Set(["idle", "mission", "recruit", "queue", "compose", "feed", "report", "rooms"]);
const JOB_BOUND_PANEL_IDS = new Set(["mission", "feed", "report"]);
const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "file",
  "color",
  "date",
  "datetime-local",
  "month",
  "week",
  "time",
  "hidden",
  "image",
]);

function getDefaultPersistentAppState() {
  return {
    currentView: "board",
    selectedOfficeId: "dispatcher",
    openTaskPanelId: "idle",
    selectedRecruitCandidateId: null,
    appointedChiefId: null,
    appointedOfficeCharacterIds: {},
    selectedJobId: null,
  };
}

function normalizeOptionalId(value) {
  const compact = String(value || "").trim();
  return compact || null;
}

function normalizeOfficeAssignments(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.entries(value).reduce((accumulator, [rawOfficeId, rawCharacterId]) => {
    const officeId = String(rawOfficeId || "").trim();
    const characterId = normalizeOptionalId(rawCharacterId);
    if (!officeId || !characterId || !KNOWN_OFFICE_IDS.has(officeId)) {
      return accumulator;
    }

    accumulator[officeId] = characterId;
    return accumulator;
  }, {});
}

function buildPersistentAppStateSnapshot(source) {
  const defaults = getDefaultPersistentAppState();
  const payload = source || {};
  const appointedOfficeCharacterIds = normalizeOfficeAssignments(payload.appointedOfficeCharacterIds);
  const appointedChiefId = normalizeOptionalId(payload.appointedChiefId) || appointedOfficeCharacterIds.dispatcher || null;
  if (appointedChiefId) {
    appointedOfficeCharacterIds.dispatcher = appointedChiefId;
  }

  return {
    currentView: String(payload.currentView || defaults.currentView).trim() || defaults.currentView,
    selectedOfficeId: String(payload.selectedOfficeId || defaults.selectedOfficeId).trim() || defaults.selectedOfficeId,
    openTaskPanelId: String(payload.openTaskPanelId || defaults.openTaskPanelId).trim() || defaults.openTaskPanelId,
    selectedRecruitCandidateId: normalizeOptionalId(payload.selectedRecruitCandidateId),
    appointedChiefId,
    appointedOfficeCharacterIds,
    selectedJobId: normalizeOptionalId(payload.selectedJobId),
  };
}

function buildPersistentAppStatePayload(source) {
  return {
    version: APP_STATE_VERSION,
    updated_at: null,
    state: buildPersistentAppStateSnapshot(source),
  };
}

function getExplicitHashView() {
  return hasViewHash() ? getViewFromHash() : null;
}

function chooseCurrentView(explicitHashView, currentView) {
  if (explicitHashView && KNOWN_VIEWS.has(explicitHashView)) {
    return explicitHashView;
  }

  return KNOWN_VIEWS.has(currentView) ? currentView : "board";
}

function chooseSelectedJobId(runs, selectedJobId) {
  if (!Array.isArray(runs)) {
    return normalizeOptionalId(selectedJobId);
  }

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
  if (!assetCatalog) {
    return normalizeOptionalId(selectedRecruitCandidateId);
  }

  const candidates = assetCatalog?.characters || [];
  if (selectedRecruitCandidateId && candidates.some((candidate) => candidate.id === selectedRecruitCandidateId)) {
    return selectedRecruitCandidateId;
  }

  return candidates[0]?.id || null;
}

function chooseAppointedChiefId(assetCatalog, appointedChiefId) {
  if (!assetCatalog) {
    return normalizeOptionalId(appointedChiefId);
  }

  const characters = assetCatalog?.characters || [];
  if (appointedChiefId && characters.some((character) => character.id === appointedChiefId)) {
    return appointedChiefId;
  }

  return null;
}

function chooseAppointedOfficeCharacterIds(assetCatalog, appointedOfficeCharacterIds, fallbackChiefId) {
  const rawAssignments = normalizeOfficeAssignments(appointedOfficeCharacterIds);
  const selectedCharacterIds = new Set((assetCatalog?.characters || []).map((character) => character.id));
  const assignments = Object.entries(rawAssignments).reduce((accumulator, [officeId, characterId]) => {
    if (!assetCatalog || selectedCharacterIds.has(characterId)) {
      accumulator[officeId] = characterId;
    }
    return accumulator;
  }, {});

  const appointedChiefId = chooseAppointedChiefId(assetCatalog, rawAssignments.dispatcher || fallbackChiefId);
  if (appointedChiefId) {
    assignments.dispatcher = appointedChiefId;
  } else {
    delete assignments.dispatcher;
  }

  return assignments;
}

function chooseSelectedOfficeId(assetCatalog, selectedOfficeId) {
  const roomIds = new Set((assetCatalog?.rooms || []).map((room) => room.id));
  const candidateOfficeId = String(selectedOfficeId || "").trim();

  if (candidateOfficeId && (roomIds.has(candidateOfficeId) || KNOWN_OFFICE_IDS.has(candidateOfficeId))) {
    return candidateOfficeId;
  }

  return "dispatcher";
}

function chooseOpenTaskPanelId(openTaskPanelId, selectedJobId) {
  const candidatePanelId = String(openTaskPanelId || "").trim();
  const nextPanelId = KNOWN_PANEL_IDS.has(candidatePanelId) ? candidatePanelId : "idle";

  if (!selectedJobId && JOB_BOUND_PANEL_IDS.has(nextPanelId)) {
    return "idle";
  }

  return nextPanelId;
}

function reconcilePersistentAppState(persistedState, runs, assetCatalog, explicitHashView = null) {
  const snapshot = buildPersistentAppStateSnapshot(persistedState);
  const selectedJobId = chooseSelectedJobId(runs, snapshot.selectedJobId);
  const appointedOfficeCharacterIds = chooseAppointedOfficeCharacterIds(
    assetCatalog,
    snapshot.appointedOfficeCharacterIds,
    snapshot.appointedChiefId,
  );
  const appointedChiefId = appointedOfficeCharacterIds.dispatcher || null;

  return {
    currentView: chooseCurrentView(explicitHashView, snapshot.currentView),
    selectedOfficeId: chooseSelectedOfficeId(assetCatalog, snapshot.selectedOfficeId),
    openTaskPanelId: chooseOpenTaskPanelId(snapshot.openTaskPanelId, selectedJobId),
    selectedRecruitCandidateId: chooseSelectedRecruitCandidateId(assetCatalog, snapshot.selectedRecruitCandidateId),
    appointedChiefId,
    appointedOfficeCharacterIds,
    selectedJobId,
  };
}

function schedulePersistedAppStateSave(state) {
  if (!persistAppStateEnabled) {
    return;
  }

  const nextSnapshotJson = JSON.stringify(buildPersistentAppStateSnapshot(state));
  if (nextSnapshotJson === lastPersistedAppStateJson) {
    return;
  }

  if (persistAppStateHandle) {
    window.clearTimeout(persistAppStateHandle);
  }

  persistAppStateHandle = window.setTimeout(async () => {
    persistAppStateHandle = null;
    const snapshot = buildPersistentAppStateSnapshot(getState());
    const snapshotJson = JSON.stringify(snapshot);
    if (snapshotJson === lastPersistedAppStateJson) {
      return;
    }

    try {
      await updateAppState(buildPersistentAppStatePayload(snapshot));
      lastPersistedAppStateJson = snapshotJson;
    } catch (error) {
      console.error("[app-state] Failed to persist workspace state.", error);
    }
  }, APP_STATE_SAVE_DEBOUNCE_MS);
}

function buildOfficeAppointmentPatch(state, officeId, characterId) {
  const assignments = {
    ...normalizeOfficeAssignments(state.appointedOfficeCharacterIds),
    [officeId]: characterId,
  };
  const appointedChiefId = officeId === "dispatcher"
    ? characterId
    : normalizeOptionalId(assignments.dispatcher || state.appointedChiefId);

  if (appointedChiefId) {
    assignments.dispatcher = appointedChiefId;
  } else {
    delete assignments.dispatcher;
  }

  return {
    appointedChiefId,
    appointedOfficeCharacterIds: assignments,
    selectedOfficeId: officeId,
    currentView: "board",
    openTaskPanelId: "idle",
  };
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
    const reconciledState = reconcilePersistentAppState(
      buildPersistentAppStateSnapshot(getState()),
      getState().runs,
      assetCatalog,
      getExplicitHashView(),
    );

    updateState({
      assetCatalog,
      assetCatalogError: null,
      ...marketSelection,
      ...reconciledState,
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
    const currentState = getState();
    const reconciledState = reconcilePersistentAppState(
      buildPersistentAppStateSnapshot(currentState),
      runs,
      currentState.assetCatalog,
      getExplicitHashView(),
    );
    const selectedRun = reconciledState.selectedJobId ? await getRun(reconciledState.selectedJobId) : null;

    updateState({
      runs,
      ...reconciledState,
      selectedRun,
      activeArtifactId: selectedRun ? pickDefaultArtifact(selectedRun, currentState.activeArtifactId) : null,
      error: null,
      lastRefreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    updateState({ error: error.message });
  }
}

async function hydratePersistedWorkspaceState() {
  const explicitHashView = getExplicitHashView();

  const [runsResult, assetCatalogResult, appStateResult] = await Promise.allSettled([
    getRuns(),
    getAssetCatalog(),
    getAppState(),
  ]);

  const runs = runsResult.status === "fulfilled" ? runsResult.value : null;
  const assetCatalog = assetCatalogResult.status === "fulfilled" ? assetCatalogResult.value : null;
  const appStatePayload = appStateResult.status === "fulfilled"
    ? appStateResult.value
    : buildPersistentAppStatePayload(getDefaultPersistentAppState());
  const persistedState = buildPersistentAppStateSnapshot(appStatePayload?.state);
  const reconciledState = reconcilePersistentAppState(
    persistedState,
    runs,
    assetCatalog,
    explicitHashView,
  );
  const selectedRun = reconciledState.selectedJobId ? await getRun(reconciledState.selectedJobId).catch(() => null) : null;
  const marketSelection = chooseActiveMarketSelection(
    assetCatalog,
    getState().activeMarketKind,
    getState().activeMarketId,
  );

  updateState({
    runs: runs || [],
    selectedRun,
    activeArtifactId: selectedRun ? pickDefaultArtifact(selectedRun, null) : null,
    assetCatalog,
    assetCatalogError: assetCatalogResult.status === "fulfilled" ? null : assetCatalogResult.reason?.message || "资产清单读取失败。",
    ...marketSelection,
    ...reconciledState,
    error: runsResult.status === "fulfilled" ? null : runsResult.reason?.message || "任务列表读取失败。",
    lastRefreshedAt: new Date().toISOString(),
  });

  lastPersistedAppStateJson = appStateResult.status === "fulfilled" ? JSON.stringify(persistedState) : "";
  persistAppStateEnabled = true;
  schedulePersistedAppStateSave(getState());

  if (!explicitHashView && reconciledState.currentView !== "board") {
    navigate(reconciledState.currentView);
  }
}

function restartPolling() {
  if (pollingHandle) {
    window.clearInterval(pollingHandle);
  }

  const intervalMs = getState().meta?.poll_interval_ms || 2000;
  pollingHandle = window.setInterval(() => {
    if (shouldDeferAutoRefresh()) {
      return;
    }

    void refreshAll();
  }, intervalMs);
}

function isTextEntryElement(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly;
  }

  if (element instanceof HTMLInputElement) {
    return !element.disabled && !element.readOnly && !NON_TEXT_INPUT_TYPES.has(element.type);
  }

  if (element instanceof HTMLSelectElement) {
    return !element.disabled;
  }

  return element.isContentEditable;
}

function shouldDeferAutoRefresh() {
  const activeElement = document.activeElement;
  if (!isTextEntryElement(activeElement)) {
    return false;
  }

  return Boolean(
    activeElement.closest("#runForm")
    || activeElement.closest("#marketRoleForm")
    || activeElement.closest("[data-market-preview-host]")
    || activeElement.closest("[data-board-dialogue-slot]"),
  );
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

    if (target.dataset.action === "appoint-dispatcher-chief" || target.dataset.action === "appoint-selected-office-character") {
      const characterId = chooseSelectedRecruitCandidateId(
        getState().assetCatalog,
        getState().selectedRecruitCandidateId,
      );
      if (!characterId) {
        return;
      }

      const officeId = target.dataset.action === "appoint-dispatcher-chief"
        ? "dispatcher"
        : chooseSelectedOfficeId(getState().assetCatalog, getState().selectedOfficeId);

      updateState(buildOfficeAppointmentPatch(getState(), officeId, characterId));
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
  subscribe((state) => {
    schedulePersistedAppStateSave(state);
  });
  bindEvents();

  installRouter((view) => {
    updateState({ currentView: view });
  });

  if (hasViewHash()) {
    updateState({ currentView: getViewFromHash() });
  }

  await loadMeta();
  await hydratePersistedWorkspaceState();
}

void boot();
