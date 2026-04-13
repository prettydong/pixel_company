const KNOWN_VIEWS = new Set(["board", "control", "artifacts", "market"]);

export function hasViewHash() {
  return window.location.hash.replace("#", "").trim().length > 0;
}

export function getViewFromHash() {
  const hash = window.location.hash.replace("#", "").trim();
  return KNOWN_VIEWS.has(hash) ? hash : "board";
}

export function navigate(view) {
  const next = KNOWN_VIEWS.has(view) ? view : "board";
  if (window.location.hash !== `#${next}`) {
    window.location.hash = next;
  }
}

export function installRouter(onChange) {
  const handleChange = () => onChange(getViewFromHash());
  window.addEventListener("hashchange", handleChange);
  handleChange();
  return () => window.removeEventListener("hashchange", handleChange);
}
