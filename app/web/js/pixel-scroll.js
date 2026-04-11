const instances = new WeakMap();
let resizeHookInstalled = false;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getMetrics(viewport) {
  const scrollRange = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const ratio = viewport.clientHeight / Math.max(viewport.scrollHeight, 1);
  const trackHeight = Math.max(0, viewport.clientHeight - 40);
  const thumbHeight = scrollRange <= 0 ? trackHeight : clamp(Math.round(trackHeight * ratio), 28, trackHeight);
  const travel = Math.max(0, trackHeight - thumbHeight);
  return { scrollRange, trackHeight, thumbHeight, travel };
}

function syncThumb(instance) {
  const { viewport, thumb, shell } = instance;
  if (!viewport.isConnected || !shell.isConnected) {
    return;
  }

  const metrics = getMetrics(viewport);
  const atTop = viewport.scrollTop <= 0;
  const atBottom = viewport.scrollTop >= metrics.scrollRange - 1;
  const offset = metrics.scrollRange <= 0 ? 0 : Math.round((viewport.scrollTop / metrics.scrollRange) * metrics.travel);

  thumb.style.height = `${metrics.thumbHeight}px`;
  thumb.style.transform = `translateY(${offset}px)`;
  thumb.dataset.offset = String(offset);
  shell.classList.toggle("pixel-scroll-shell-disabled", metrics.scrollRange <= 0);
  shell.dataset.scrollTop = atTop ? "true" : "false";
  shell.dataset.scrollBottom = atBottom ? "true" : "false";
}

function bindInstance(instance) {
  const { viewport, track, thumb, upButton, downButton } = instance;
  let dragState = null;

  viewport.addEventListener("scroll", () => {
    syncThumb(instance);
  });

  upButton.addEventListener("click", () => {
    viewport.scrollBy({ top: -96, behavior: "auto" });
  });

  downButton.addEventListener("click", () => {
    viewport.scrollBy({ top: 96, behavior: "auto" });
  });

  track.addEventListener("click", (event) => {
    if (event.target === thumb) {
      return;
    }

    const rect = track.getBoundingClientRect();
    const clickOffset = event.clientY - rect.top;
    const metrics = getMetrics(viewport);
    const thumbTop = parseFloat(thumb.dataset.offset || "0");
    const pageStep = Math.max(60, viewport.clientHeight * 0.82);

    viewport.scrollBy({
      top: clickOffset < thumbTop ? -pageStep : pageStep,
      behavior: "auto",
    });
  });

  thumb.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const metrics = getMetrics(viewport);
    dragState = {
      startY: event.clientY,
      startScrollTop: viewport.scrollTop,
      travel: metrics.travel,
      scrollRange: metrics.scrollRange,
    };
    thumb.setPointerCapture(event.pointerId);
    thumb.classList.add("pixel-scroll-thumb-dragging");
  });

  thumb.addEventListener("pointermove", (event) => {
    if (!dragState) {
      return;
    }

    if (dragState.scrollRange <= 0 || dragState.travel <= 0) {
      return;
    }

    const deltaY = event.clientY - dragState.startY;
    const scrollDelta = (deltaY / dragState.travel) * dragState.scrollRange;
    viewport.scrollTop = clamp(dragState.startScrollTop + scrollDelta, 0, dragState.scrollRange);
  });

  const stopDrag = (event) => {
    if (!dragState) {
      return;
    }

    dragState = null;
    thumb.classList.remove("pixel-scroll-thumb-dragging");
    if (thumb.hasPointerCapture(event.pointerId)) {
      thumb.releasePointerCapture(event.pointerId);
    }
  };

  thumb.addEventListener("pointerup", stopDrag);
  thumb.addEventListener("pointercancel", stopDrag);
}

function createInstance(viewport) {
  const shell = document.createElement("div");
  shell.className = "pixel-scroll-shell";

  const controls = document.createElement("div");
  controls.className = "pixel-scroll-controls";
  controls.innerHTML = `
    <button type="button" class="pixel-scroll-btn pixel-scroll-btn-up" aria-label="Scroll up"></button>
    <div class="pixel-scroll-track">
      <div class="pixel-scroll-thumb"></div>
    </div>
    <button type="button" class="pixel-scroll-btn pixel-scroll-btn-down" aria-label="Scroll down"></button>
  `;

  const parent = viewport.parentNode;
  if (!parent) {
    return null;
  }

  parent.insertBefore(shell, viewport);
  shell.appendChild(viewport);
  shell.appendChild(controls);

  viewport.classList.add("pixel-scroll-viewport");

  const instance = {
    shell,
    viewport,
    controls,
    track: controls.querySelector(".pixel-scroll-track"),
    thumb: controls.querySelector(".pixel-scroll-thumb"),
    upButton: controls.querySelector(".pixel-scroll-btn-up"),
    downButton: controls.querySelector(".pixel-scroll-btn-down"),
  };

  bindInstance(instance);
  instances.set(viewport, instance);
  return instance;
}

function ensureResizeHook() {
  if (resizeHookInstalled) {
    return;
  }

  resizeHookInstalled = true;
  window.addEventListener("resize", () => {
    document.querySelectorAll("[data-pixel-scroll].pixel-scroll-viewport").forEach((viewport) => {
      const instance = instances.get(viewport);
      if (instance) {
        syncThumb(instance);
      }
    });
  });
}

export function syncPixelScrollbars(root = document) {
  ensureResizeHook();

  root.querySelectorAll("[data-pixel-scroll]").forEach((viewport) => {
    let instance = instances.get(viewport);

    if (!instance) {
      if (viewport.parentElement?.classList.contains("pixel-scroll-shell")) {
        instance = {
          shell: viewport.parentElement,
          viewport,
          controls: viewport.parentElement.querySelector(".pixel-scroll-controls"),
          track: viewport.parentElement.querySelector(".pixel-scroll-track"),
          thumb: viewport.parentElement.querySelector(".pixel-scroll-thumb"),
          upButton: viewport.parentElement.querySelector(".pixel-scroll-btn-up"),
          downButton: viewport.parentElement.querySelector(".pixel-scroll-btn-down"),
        };
        instances.set(viewport, instance);
      } else {
        instance = createInstance(viewport);
      }
    }

    if (instance) {
      syncThumb(instance);
    }
  });
}
