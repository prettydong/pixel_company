export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

export function statusClass(status) {
  switch (status) {
    case "done":
      return "status-success";
    case "failed":
      return "status-error";
    case "running":
      return "status-running";
    case "queued":
      return "status-queued";
    default:
      return "status-muted";
  }
}

export function statusLabel(status) {
  switch (status) {
    case "done":
      return "DONE";
    case "failed":
      return "FAILED";
    case "running":
      return "RUNNING";
    case "queued":
      return "QUEUED";
    default:
      return "IDLE";
  }
}

export function stepVisualState(step, status) {
  if (!status) return "idle";
  if (status.status === "done") return "done";
  if (step.id === status.current_agent) return "active";
  return step.progress < (status.progress || 0) ? "done" : "idle";
}

export function pickDefaultArtifact(run, currentArtifactId) {
  const stepOutputs = run?.step_outputs || {};
  if (currentArtifactId && stepOutputs[currentArtifactId]) {
    return currentArtifactId;
  }
  return Object.keys(stepOutputs)[0] || null;
}

export function compactText(value, maxLength = 92) {
  if (!value) return "-";
  const singleLine = String(value).replace(/\s+/g, " ").trim();
  return singleLine.length > maxLength ? `${singleLine.slice(0, maxLength)}...` : singleLine;
}
