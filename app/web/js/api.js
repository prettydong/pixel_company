const API_BASE = String(globalThis.__API_BASE__ || "").replace(/\/$/, "");

function buildUrl(path) {
  return `${API_BASE}${path}`;
}

async function fetchJson(url, options = {}) {
  const response = await fetch(buildUrl(url), {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(typeof payload.error === "string" ? payload.error : JSON.stringify(payload.error));
  }

  return response.json();
}

export function getMeta() {
  return fetchJson("/api/meta");
}

export function getAppState() {
  return fetchJson("/api/app-state");
}

export function updateAppState(payload) {
  return fetchJson("/api/app-state", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function resetAppState() {
  return fetchJson("/api/app-state", {
    method: "DELETE",
  });
}

export function getAssetCatalog() {
  return fetchJson("/api/assets");
}

export function updateRoleAssetCard(roleId, payload) {
  return fetchJson(`/api/assets/roles/${encodeURIComponent(roleId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function getTasks() {
  const payload = await fetchJson("/api/tasks");
  return payload.tasks || [];
}

export function getTask(taskId) {
  return fetchJson(`/api/tasks/${encodeURIComponent(taskId)}`);
}

export function createTask(payload) {
  return fetchJson("/api/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function generateTaskPlan(taskId) {
  return fetchJson(`/api/tasks/${encodeURIComponent(taskId)}/plan`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function approveTask(taskId) {
  return fetchJson(`/api/tasks/${encodeURIComponent(taskId)}/approve`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function cancelTask(taskId) {
  return fetchJson(`/api/tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getTaskRuns(taskId) {
  const payload = await fetchJson(`/api/tasks/${encodeURIComponent(taskId)}/runs`);
  return payload.runs || [];
}

export async function getRuns() {
  const payload = await fetchJson("/api/runs");
  return payload.runs || [];
}

export function getRun(jobId) {
  return fetchJson(`/api/runs/${jobId}`);
}

export async function createRun(payload) {
  return fetchJson("/api/runs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
