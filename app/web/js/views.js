import {
  compactText,
  escapeHtml,
  formatTime,
  pickDefaultArtifact,
  statusClass,
  statusLabel,
  stepVisualState,
} from "/static/js/utils.js";
import { syncPixelScrollbars } from "/static/js/pixel-scroll.js";

const refs = {
  primaryNav: document.getElementById("primaryNav"),
  consoleLayout: document.getElementById("consoleLayout"),
  runnerMode: document.getElementById("runnerMode"),
  pollInterval: document.getElementById("pollInterval"),
  totalRuns: document.getElementById("totalRuns"),
  signalStatus: document.getElementById("signalStatus"),
  footerOffice: document.getElementById("footerOffice"),
  footerMission: document.getElementById("footerMission"),
  footerAgent: document.getElementById("footerAgent"),
  footerRefresh: document.getElementById("footerRefresh"),
  officeNavList: document.getElementById("officeNavList"),
  viewBoard: document.getElementById("viewBoard"),
  viewControl: document.getElementById("viewControl"),
  viewArtifacts: document.getElementById("viewArtifacts"),
  viewMarket: document.getElementById("viewMarket"),
  errorBanner: document.getElementById("errorBanner"),
};

const OFFICE_TEAM = [
  {
    id: "dispatcher",
    name: "Momo",
    role: "CEO / Dispatcher",
    zone: "Corner Office",
    vibe: "老板位",
    accent: "sun",
    perk: "派单加速",
    level: "Lv.9",
  },
  {
    id: "strategist",
    name: "Nia",
    role: "PM / Strategist",
    zone: "Planning Desk",
    vibe: "产品策划",
    accent: "sky",
    perk: "方案成型",
    level: "Lv.7",
  },
  {
    id: "researcher",
    name: "Bo",
    role: "Researcher",
    zone: "Research Bay",
    vibe: "情报研究",
    accent: "leaf",
    perk: "资料暴击",
    level: "Lv.6",
  },
  {
    id: "producer",
    name: "Rin",
    role: "Producer",
    zone: "Production Pod",
    vibe: "文稿制作",
    accent: "peach",
    perk: "成稿连击",
    level: "Lv.8",
  },
  {
    id: "reviewer",
    name: "Mei",
    role: "Reviewer / QA",
    zone: "QA Booth",
    vibe: "审校质控",
    accent: "violet",
    perk: "终审校准",
    level: "Lv.7",
  },
];

const SUPPORT_ROOMS = [
  {
    id: "reception",
    title: "Reception",
    label: "前台",
    detail: "接收新委托和访客需求。",
    footer: "bell",
  },
  {
    id: "archive",
    title: "Archive",
    label: "档案室",
    detail: "保存报告、草稿和产物。",
    footer: "vault",
  },
  {
    id: "breakroom",
    title: "Break Room",
    label: "休息区",
    detail: "员工补给和短暂停留区。",
    footer: "coffee",
  },
];

const OFFICE_DIRECTORY = [
  { id: "dispatcher", name: "总裁办", tone: "sun", morale: "昂扬" },
  { id: "strategist", name: "HR办", tone: "sky", morale: "专注" },
  { id: "researcher", name: "RD办公", tone: "leaf", morale: "沉浸" },
  { id: "producer", name: "市场办", tone: "peach", morale: "疲惫" },
  { id: "reviewer", name: "测试室", tone: "violet", morale: "严谨" },
  { id: "reception", name: "前台", tone: "paper", morale: "机灵" },
  { id: "archive", name: "档案室", tone: "paper", morale: "安静" },
  { id: "breakroom", name: "休息区", tone: "paper", morale: "松弛" },
];

const RECRUITMENT_LEAD = {
  name: "阿尼亚",
  role: "看板娘 / 招募引导员",
  mood: "兴奋待命",
  note: "总裁办还空着，我先陪你把 CEO 聘到位。",
};

const RECRUITMENT_OPENINGS = [
  { id: "dispatcher", office: "总裁办", role: "CEO / Founder", status: "优先招募" },
  { id: "strategist", office: "HR办", role: "PM / Strategist", status: "排队中" },
  { id: "researcher", office: "RD办公", role: "Researcher", status: "排队中" },
  { id: "producer", office: "市场办", role: "Producer", status: "排队中" },
  { id: "reviewer", office: "测试室", role: "Reviewer / QA", status: "排队中" },
];

const OFFICE_SCENE_SRC = {
  dispatcher: "/static/assets/rooms/dispatcher.png",
  strategist: "/static/assets/rooms/strategist.png",
  researcher: "/static/assets/rooms/researcher.png",
  producer: "/static/assets/rooms/producer.png",
  reviewer: "/static/assets/rooms/reviewer.png",
  reception: "/static/assets/rooms/reception.png",
  archive: "/static/assets/rooms/archive.png",
  breakroom: "/static/assets/rooms/breakroom.png",
};

const CHARACTER_ASSET_SRC = {
  aniyaStand: "/static/assets/character/aniya/full-body-001-cutout.png",
  conanStand: "/static/assets/character/conan/full-body-001-cutout.png",
};

const STORY_DIALOGUE_CHAR_INTERVAL_MS = 28;
const STORY_SCENE_TRANSITION_MS = 220;

let storyDialogueTimer = null;
let storySceneTransitionPhaseTimer = null;
let storySceneTransitionCleanupTimer = null;
const marketRegistryScrollOffsets = new Map();
let storyRecruitLayoutResizeHookInstalled = false;
let storyRecruitLayoutFrame = 0;

function setInnerHtmlIfChanged(node, html) {
  if (node && node.innerHTML !== html) {
    node.innerHTML = html;
  }
}

function syncStoryRecruitDetailLayout(recruitShell) {
  if (!(recruitShell instanceof HTMLElement)) {
    return;
  }

  const header = recruitShell.querySelector(".story-recruit-header");
  const selector = recruitShell.querySelector(".story-recruit-selector");
  const pagination = recruitShell.querySelector(".story-recruit-pagination");
  const detail = recruitShell.querySelector(".story-recruit-detail");
  if (
    !(header instanceof HTMLElement)
    || !(selector instanceof HTMLElement)
    || !(pagination instanceof HTMLElement)
    || !(detail instanceof HTMLElement)
  ) {
    recruitShell.style.removeProperty("--story-recruit-detail-available-block-size");
    return;
  }

  const shellStyles = getComputedStyle(recruitShell);
  const detailStyles = getComputedStyle(detail);
  const shellRect = recruitShell.getBoundingClientRect();
  const rowGap = parseFloat(shellStyles.rowGap || shellStyles.gap) || 0;
  const paddingBlockStart = parseFloat(shellStyles.paddingTop) || 0;
  const paddingBlockEnd = parseFloat(shellStyles.paddingBottom) || 0;
  const detailPaddingBlockSize = (parseFloat(detailStyles.paddingTop) || 0)
    + (parseFloat(detailStyles.paddingBottom) || 0)
    + (parseFloat(detailStyles.borderTopWidth) || 0)
    + (parseFloat(detailStyles.borderBottomWidth) || 0);
  const detailRemainingBlockSize = shellRect.height
    - paddingBlockStart
    - paddingBlockEnd
    - header.getBoundingClientRect().height
    - selector.getBoundingClientRect().height
    - pagination.getBoundingClientRect().height
    - (rowGap * 3);
  const detailMinimumBlockSize = Math.max(0, Math.min(detailPaddingBlockSize, detailRemainingBlockSize));

  /*
    介绍框和外层浮层一样，按当前真实 DOM 尺寸实时计算：
    剩余高度 = 当前浮层总高 - 上下 padding - header - selector - pagination - 三段 row gap
    最终介绍框高度 = 当前剩余高度。
    这样窗口缩放时会重新收缩，而多出来的空间优先给底部介绍栏，而不是继续放大上面的角色卡。
  */
  const detailAvailableBlockSize = Math.max(
    detailMinimumBlockSize,
    detailRemainingBlockSize,
  );

  recruitShell.style.setProperty("--story-recruit-detail-available-block-size", `${detailAvailableBlockSize}px`);
}

function syncStoryRecruitLayout() {
  const boardView = refs.viewBoard;
  if (!boardView) {
    return;
  }

  const stagePanel = boardView.querySelector(".story-stage-panel");
  const dialoguePanel = boardView.querySelector(".story-dialogue-panel");
  const recruitSlot = boardView.querySelector("[data-story-recruit-slot]");

  if (!(stagePanel instanceof HTMLElement) || !(dialoguePanel instanceof HTMLElement) || !(recruitSlot instanceof HTMLElement)) {
    return;
  }

  if (!recruitSlot.firstElementChild) {
    recruitSlot.style.removeProperty("--story-recruit-available-block-size");
    return;
  }

  const rootStyles = getComputedStyle(document.documentElement);
  const recruitGap = parseFloat(rootStyles.getPropertyValue("--story-recruit-gap-to-dialogue")) || 12;
  const stageRect = stagePanel.getBoundingClientRect();
  const dialogueRect = dialoguePanel.getBoundingClientRect();
  const availableBlockSize = Math.max(0, dialogueRect.top - stageRect.top - recruitGap);

  recruitSlot.style.setProperty("--story-recruit-available-block-size", `${availableBlockSize}px`);

  const recruitShell = recruitSlot.querySelector("[data-story-recruit-shell]");
  syncStoryRecruitDetailLayout(recruitShell);
}

function scheduleStoryRecruitLayoutSync() {
  if (storyRecruitLayoutFrame) {
    window.cancelAnimationFrame(storyRecruitLayoutFrame);
  }

  storyRecruitLayoutFrame = window.requestAnimationFrame(() => {
    storyRecruitLayoutFrame = 0;
    syncStoryRecruitLayout();
  });
}

function ensureStoryRecruitLayoutResizeHook() {
  if (storyRecruitLayoutResizeHookInstalled) {
    return;
  }

  storyRecruitLayoutResizeHookInstalled = true;
  window.addEventListener("resize", () => {
    scheduleStoryRecruitLayoutSync();
  });
}

function rememberMarketRegistryScroll() {
  const viewport = refs.viewMarket?.querySelector(".market-registry-scroll[data-market-scroll-kind]");
  if (!(viewport instanceof HTMLElement)) {
    return;
  }

  const kind = String(viewport.dataset.marketScrollKind || "").trim();
  if (!kind) {
    return;
  }

  marketRegistryScrollOffsets.set(kind, viewport.scrollTop);
}

function restoreMarketRegistryScroll(kind) {
  const applyScroll = () => {
    const viewport = refs.viewMarket?.querySelector(".market-registry-scroll[data-market-scroll-kind]");
    if (!(viewport instanceof HTMLElement)) {
      return;
    }

    const nextTop = marketRegistryScrollOffsets.get(kind) || 0;
    viewport.scrollTop = nextTop;
  };

  applyScroll();
  window.requestAnimationFrame(applyScroll);
}

function stopStoryDialogueAnimation() {
  if (storyDialogueTimer) {
    window.clearTimeout(storyDialogueTimer);
    storyDialogueTimer = null;
  }
}

function stopStorySceneTransition() {
  if (storySceneTransitionPhaseTimer) {
    window.clearTimeout(storySceneTransitionPhaseTimer);
    storySceneTransitionPhaseTimer = null;
  }

  if (storySceneTransitionCleanupTimer) {
    window.clearTimeout(storySceneTransitionCleanupTimer);
    storySceneTransitionCleanupTimer = null;
  }
}

function createStoryDialogueMarkup(text, revealAll = false) {
  return Array.from(text)
    .map((character) => {
      if (character === "\n") {
        return "<br />";
      }

      const visibleClass = revealAll ? " story-letter-visible" : "";
      const safeChar = character === " " ? "&nbsp;" : escapeHtml(character);
      return `<span class="story-letter${visibleClass}">${safeChar}</span>`;
    })
    .join("");
}

function setStoryDialogueText(textNode, text, options = {}) {
  const { revealAll = false } = options;

  if (!textNode) {
    return;
  }

  textNode.innerHTML = createStoryDialogueMarkup(text, revealAll);
}

function revealStoryDialogueControls(shell, choicesNode) {
  shell.classList.remove("story-textbox-shell-typing");
  shell.classList.add("story-textbox-shell-ready");
  choicesNode?.classList.remove("story-choice-row-hidden");
}

function startStoryDialogueAnimation(shell, textNode, choicesNode, text) {
  stopStoryDialogueAnimation();

  shell.classList.add("story-textbox-shell-typing");
  shell.classList.remove("story-textbox-shell-ready");
  choicesNode?.classList.add("story-choice-row-hidden");

  setStoryDialogueText(textNode, text);

  const letters = Array.from(textNode?.querySelectorAll(".story-letter") || []);
  if (!letters.length) {
    setStoryDialogueText(textNode, text, { revealAll: true });
    revealStoryDialogueControls(shell, choicesNode);
    return;
  }

  let letterIndex = 0;

  const revealNextLetter = () => {
    if (!shell.isConnected) {
      stopStoryDialogueAnimation();
      return;
    }

    if (letterIndex >= letters.length) {
      revealStoryDialogueControls(shell, choicesNode);
      stopStoryDialogueAnimation();
      return;
    }

    letters[letterIndex].classList.add("story-letter-visible");
    letterIndex += 1;
    storyDialogueTimer = window.setTimeout(revealNextLetter, STORY_DIALOGUE_CHAR_INTERVAL_MS);
  };

  revealNextLetter();
}

function ensureStoryDialogueShell(dialogueSlot) {
  let shell = dialogueSlot.querySelector("[data-story-dialogue-shell]");
  if (!shell) {
    dialogueSlot.innerHTML = `
      <div class="story-dialogue-stack" data-story-dialogue-stack>
        <div data-story-recruit-slot></div>
        <div class="story-textbox-shell" data-story-dialogue-shell>
          <div class="story-nameplate">阿尼亚</div>
          <div class="story-speech">
            <p data-story-dialogue-text></p>
          </div>
          <div data-story-dialogue-body></div>
          <div class="story-choice-row story-choice-row-hidden" data-story-dialogue-choices></div>
        </div>
      </div>
    `;
    shell = dialogueSlot.querySelector("[data-story-dialogue-shell]");
  }

  return {
    shell,
    recruitNode: dialogueSlot.querySelector("[data-story-recruit-slot]"),
    nameplateNode: shell?.querySelector(".story-nameplate"),
    textNode: shell?.querySelector("[data-story-dialogue-text]"),
    bodyNode: shell?.querySelector("[data-story-dialogue-body]"),
    choicesNode: shell?.querySelector("[data-story-dialogue-choices]"),
  };
}

function ensureBoardShell() {
  if (refs.viewBoard.querySelector("[data-board-stage-slot]")) {
    return;
  }

  refs.viewBoard.innerHTML = `
    <section class="view-shell story-view-shell">
      <article class="panel story-stage-panel">
        <div data-board-stage-slot></div>
      </article>
      <section class="panel story-dialogue-panel">
        <div data-board-dialogue-slot></div>
      </section>
    </section>
  `;
}

function getOfficeStageSignature(state) {
  return [
    state.selectedOfficeId || "none",
    getAppointedOfficeCharacterId(state, state.selectedOfficeId) || "board-lead",
  ].join("::");
}

function renderOfficeStageWithTransition(stageSlot, state) {
  if (!stageSlot) {
    return;
  }

  const nextSignature = getOfficeStageSignature(state);
  const currentSignature = stageSlot.dataset.stageSignature || "";
  if (!currentSignature) {
    setInnerHtmlIfChanged(stageSlot, renderOfficeStage(state));
    stageSlot.dataset.stageSignature = nextSignature;
    return;
  }

  if (currentSignature === nextSignature) {
    return;
  }

  stopStorySceneTransition();
  stageSlot.classList.remove("story-stage-slot-enter", "story-stage-slot-leave");
  void stageSlot.offsetWidth;
  stageSlot.classList.add("story-stage-slot-leave");

  storySceneTransitionPhaseTimer = window.setTimeout(() => {
    setInnerHtmlIfChanged(stageSlot, renderOfficeStage(state));
    stageSlot.dataset.stageSignature = nextSignature;
    stageSlot.classList.remove("story-stage-slot-leave");
    void stageSlot.offsetWidth;
    stageSlot.classList.add("story-stage-slot-enter");

    storySceneTransitionCleanupTimer = window.setTimeout(() => {
      stageSlot.classList.remove("story-stage-slot-enter");
      storySceneTransitionCleanupTimer = null;
    }, STORY_SCENE_TRANSITION_MS);

    storySceneTransitionPhaseTimer = null;
  }, STORY_SCENE_TRANSITION_MS);
}

function getAppointedOfficeAssignments(state) {
  const assignments = state?.appointedOfficeCharacterIds;
  if (!assignments || typeof assignments !== "object" || Array.isArray(assignments)) {
    const appointedChiefId = normalizeOptionalValue(state?.appointedChiefId);
    return appointedChiefId ? { dispatcher: appointedChiefId } : {};
  }

  const normalizedAssignments = Object.entries(assignments).reduce((accumulator, [rawOfficeId, rawCharacterId]) => {
    const officeId = String(rawOfficeId || "").trim();
    const characterId = normalizeOptionalValue(rawCharacterId);
    if (!officeId || !characterId) {
      return accumulator;
    }

    accumulator[officeId] = characterId;
    return accumulator;
  }, {});

  const appointedChiefId = normalizeOptionalValue(state?.appointedChiefId);
  if (appointedChiefId && !normalizedAssignments.dispatcher) {
    normalizedAssignments.dispatcher = appointedChiefId;
  }

  return normalizedAssignments;
}

function normalizeOptionalValue(value) {
  const compact = String(value || "").trim();
  return compact || null;
}

function getFallbackOfficeRoleTitle(officeId) {
  const officeMember = OFFICE_TEAM.find((member) => member.id === officeId);
  if (officeMember) {
    return officeMember.role || officeMember.zone || "团队成员";
  }

  const supportRoom = SUPPORT_ROOMS.find((room) => room.id === officeId);
  if (supportRoom) {
    return `${supportRoom.label} / 常驻成员`;
  }

  return "团队成员";
}

function getAppointedOfficeCharacterId(state, officeId) {
  const normalizedOfficeId = String(officeId || "").trim();
  if (!normalizedOfficeId) {
    return null;
  }

  const assignments = getAppointedOfficeAssignments(state);
  return normalizeOptionalValue(assignments[normalizedOfficeId]);
}

function getAppointedOfficeCharacter(state, officeId) {
  const appointedCharacterId = getAppointedOfficeCharacterId(state, officeId);
  if (!appointedCharacterId) {
    return null;
  }

  const catalogMatch = (state.assetCatalog?.characters || []).find((candidate) => candidate.id === appointedCharacterId);
  if (catalogMatch) {
    return catalogMatch;
  }

  return {
    id: appointedCharacterId,
    display_name: appointedCharacterId,
    ui_label: appointedCharacterId,
    role_title: getFallbackOfficeRoleTitle(officeId),
  };
}

function getAppointedChief(state) {
  return getAppointedOfficeCharacter(state, "dispatcher");
}

function resolveBoardDialogueSpeaker(state, selectedOffice, panelId) {
  const appointedOfficeCharacter = getAppointedOfficeCharacter(state, selectedOffice?.id);
  if (panelId !== "recruit" && appointedOfficeCharacter) {
    return {
      kind: selectedOffice?.id === "dispatcher" ? "chief" : "appointed",
      name: appointedOfficeCharacter.display_name || appointedOfficeCharacter.ui_label || appointedOfficeCharacter.id || "同事",
      role: appointedOfficeCharacter.role_title || getFallbackOfficeRoleTitle(selectedOffice?.id),
    };
  }

  return {
    kind: "aniya",
    name: RECRUITMENT_LEAD.name,
    role: RECRUITMENT_LEAD.role,
  };
}

function isOfficeStaffed(state, officeId) {
  return Boolean(getAppointedOfficeCharacterId(state, officeId));
}

function renderOfficeNav(state) {
  refs.officeNavList.innerHTML = OFFICE_DIRECTORY.map((room) => {
    const activeClass = room.id === state.selectedOfficeId ? " office-nav-btn-active" : "";
    const isCoreOffice = OFFICE_TEAM.some((member) => member.id === room.id);
    const badge = isOfficeStaffed(state, room.id)
      ? room.id === "dispatcher"
        ? "CEO已就任"
        : room.morale
      : room.id === "dispatcher"
        ? "待招 CEO"
        : isCoreOffice
          ? "待招募"
          : "空置";
    return `
      <button type="button" class="office-nav-btn${activeClass}" data-office-id="${escapeHtml(room.id)}">
        <span class="office-nav-name">${escapeHtml(room.name)}</span>
        <span class="office-nav-tag office-nav-tag-${escapeHtml(room.tone)}">${escapeHtml(badge)}</span>
      </button>
    `;
  }).join("");
}

function renderPrimaryNav(state) {
  refs.consoleLayout?.classList.toggle("console-layout-market", state.currentView === "market");
  const navButtons = Array.from(refs.primaryNav?.closest(".studio-brand-row")?.querySelectorAll("[data-view]") || []);
  navButtons.forEach((button) => {
    button.classList.toggle("nav-btn-active", button.dataset.view === state.currentView);
  });
}

function renderHud(state) {
  const meta = state.meta;
  refs.runnerMode.textContent = meta ? (meta.use_mock_runner ? "MOCK BOT" : "CREWAI LIVE") : "LOADING";
  refs.pollInterval.textContent = meta ? `${meta.poll_interval_ms} ms` : "-";
  refs.totalRuns.textContent = String(state.runs.length);
  refs.signalStatus.textContent = state.error ? "ALERT" : "SYNC OK";
}

function renderError(state) {
  if (state.error) {
    refs.errorBanner.textContent = state.error;
    refs.errorBanner.classList.remove("hidden");
  } else {
    refs.errorBanner.textContent = "";
    refs.errorBanner.classList.add("hidden");
  }
}

function renderFooter(state) {
  const selectedOffice = getSelectedOffice(state.selectedOfficeId);
  const selectedRun = state.selectedRun;
  const selectedTask = state.selectedTask?.task || state.activeTask?.task || null;
  const activeAgent = selectedRun?.status?.current_agent;
  const activeMember = OFFICE_TEAM.find((member) => member.id === activeAgent);

  refs.footerOffice.textContent = selectedOffice?.label || "-";
  refs.footerMission.textContent = compactText(
    selectedTask?.topic || selectedRun?.request?.topic || selectedRun?.status?.job_id || "-",
    28,
  );
  refs.footerAgent.textContent = activeMember?.name || activeAgent || "-";
  refs.footerRefresh.textContent = state.lastRefreshedAt ? formatTime(state.lastRefreshedAt) : "-";
}

function getSelectedTaskBundle(state) {
  return state.selectedTask || state.activeTask || null;
}

function getSelectedTaskRecord(state) {
  return getSelectedTaskBundle(state)?.task || null;
}

function getSelectedPlanRecord(state) {
  return getSelectedTaskBundle(state)?.plan || state.activePlan || null;
}

function getSelectedTaskRunSummary(state) {
  const taskBundle = getSelectedTaskBundle(state);
  const preferredRunId = state.selectedJobId || taskBundle?.task?.active_run_id || taskBundle?.active_run_id || null;
  if (preferredRunId) {
    const matchedRun = (taskBundle?.runs || []).find((run) => run.job_id === preferredRunId);
    if (matchedRun) {
      return matchedRun;
    }
  }

  return taskBundle?.runs?.[0] || null;
}

function getTaskStatusLabel(status) {
  const labels = {
    draft: "草稿",
    planning: "立案中",
    awaiting_approval: "待确认开工",
    approved: "已批准",
    running: "执行中",
    done: "已完成",
    failed: "已失败",
    cancelled: "已取消",
  };

  return labels[status] || status || "-";
}

function getPlanStatusLabel(status) {
  const labels = {
    missing: "未生成",
    generating: "生成中",
    ready: "可确认",
    superseded: "已替换",
  };

  return labels[status] || status || "-";
}

function renderBoardView(state) {
  ensureBoardShell();

  const stageSlot = refs.viewBoard.querySelector("[data-board-stage-slot]");
  const dialogueSlot = refs.viewBoard.querySelector("[data-board-dialogue-slot]");

  if (stageSlot?.dataset.stageSignature !== getOfficeStageSignature(state)) {
    renderOfficeStageWithTransition(stageSlot, state);
  }

  renderStoryDialogue(state, dialogueSlot);
}

function getSelectedOffice(selectedOfficeId) {
  const member = OFFICE_TEAM.find((item) => item.id === selectedOfficeId);
  if (member) {
    const directoryLabel = OFFICE_DIRECTORY.find((item) => item.id === selectedOfficeId)?.name || member.zone;
    return {
      ...member,
      type: "employee",
      label: directoryLabel,
      summary: `${member.name} 负责 ${member.role}`,
    };
  }

  const room = SUPPORT_ROOMS.find((item) => item.id === selectedOfficeId) || SUPPORT_ROOMS[0];
  return {
    ...room,
    type: "support",
    zone: room.title,
    vibe: room.label,
    accent: "paper",
    summary: room.detail,
  };
}

function resolveDialoguePanel(state) {
  const selectedRun = state.selectedRun;
  const selectedTask = getSelectedTaskBundle(state);
  const preferredPanel = state.openTaskPanelId || (selectedRun ? "mission" : "idle");

  const panels = {
    idle: { label: "工作台", body: "" },
    mission: { label: "当前执行", body: renderMissionPanel(selectedRun, selectedTask) },
    recruit: { label: "人员招募", body: "" },
    queue: { label: "当前 Plan", body: renderTaskQueue(selectedTask, state.tasks || [], state.selectedTaskId, state.isSubmitting) },
    compose: {
      label: "新建任务",
      body: `<div class="story-compose-box">${renderCreateForm(state.isSubmitting)}</div>`,
    },
    feed: { label: "运行日志", body: renderFeedPanel(selectedRun) },
    report: { label: "最终报告", body: renderReportPanel(selectedRun, selectedTask) },
    rooms: { label: "房间切换", body: renderRoomPanel(state.selectedOfficeId) },
  };

  return panels[preferredPanel] ? { id: preferredPanel, ...panels[preferredPanel] } : { id: "idle", ...panels.idle };
}

function getRecruitmentOpeningByOffice(officeId) {
  return RECRUITMENT_OPENINGS.find((opening) => opening.id === officeId) || null;
}

function isRecruitmentFilled(statusText) {
  const status = String(statusText || "").trim();
  if (!status) {
    return false;
  }

  return ["已入职", "已到岗", "已就位", "已招聘"].some((keyword) => status.includes(keyword));
}

function isEmptyOfficeForRecruitPrompt(state, selectedOffice) {
  if (!selectedOffice) {
    return false;
  }

  if (getAppointedOfficeCharacter(state, selectedOffice.id)) {
    return false;
  }

  if (selectedOffice.type === "support") {
    return true;
  }

  if (selectedOffice.id === "dispatcher") {
    return !getAppointedChief(state);
  }

  const opening = getRecruitmentOpeningByOffice(selectedOffice.id);
  if (!opening) {
    return false;
  }

  return !isRecruitmentFilled(opening.status);
}

function shouldUseEmptyOfficeRecruitChoices(panelId) {
  return !["rooms", "queue", "compose"].includes(panelId);
}

function getEmptyOfficeRecruitPrompt(selectedOffice) {
  if (!selectedOffice) {
    return "这里还空空的呢。我先陪你去招人，把团队慢慢补起来。";
  }

  if (selectedOffice.id === "dispatcher") {
    return "总裁办还空着呀。先把 CEO 接进来，这家公司才算真的开张。";
  }

  if (selectedOffice.type === "support") {
    return `${selectedOffice.label} 现在还没人常驻。先把团队补齐一点，这里就会慢慢热闹起来。`;
  }

  return `${selectedOffice.label} 还空着呢。我先陪你招来第一位同事，把这个位子补上。`;
}

function getRecruitCandidates(state) {
  return state.assetCatalog?.characters || [];
}

function resolveRecruitCandidate(state) {
  const candidates = getRecruitCandidates(state);
  if (!candidates.length) {
    return {
      candidates,
      candidate: null,
      index: -1,
    };
  }

  const preferredId = state.selectedRecruitCandidateId;
  const selectedIndex = preferredId ? candidates.findIndex((candidate) => candidate.id === preferredId) : -1;
  const nextIndex = selectedIndex >= 0 ? selectedIndex : 0;

  return {
    candidates,
    candidate: candidates[nextIndex],
    index: nextIndex,
  };
}

function getRecruitCandidateStatus(state, selectedOffice, candidate) {
  const appointedCharacterId = getAppointedOfficeCharacterId(state, selectedOffice?.id);
  if (appointedCharacterId && appointedCharacterId === candidate?.id) {
    return {
      label: selectedOffice?.id === "dispatcher" ? "CEO已就任" : `${selectedOffice?.label || "该房间"}已就任`,
      tone: "success",
    };
  }

  if (!candidate?.has_role_card) {
    return { label: "素材候选", tone: "muted" };
  }

  if (!candidate.role_card_valid) {
    return { label: "角色卡异常", tone: "error" };
  }

  return { label: "角色卡已接入", tone: "success" };
}

function getOfficeDirectoryName(officeId) {
  if (!officeId) {
    return "未分配房间";
  }

  return OFFICE_DIRECTORY.find((room) => room.id === officeId)?.name || officeId;
}

function renderRecruitEmptyState(message, tone = "muted") {
  return `
    <div class="story-recruit-shell story-recruit-shell-empty" data-story-recruit-shell>
      <div class="story-recruit-header">
        <div>
          <p class="story-recruit-kicker">Recruit Select</p>
          <strong>招募候选</strong>
        </div>
      </div>
      <div class="story-recruit-empty story-recruit-empty-${tone}">
        ${escapeHtml(message)}
      </div>
    </div>
  `;
}

function renderRecruitSelector(state, panelId) {
  if (panelId !== "recruit") {
    return "";
  }

  if (state.assetCatalogError) {
    return renderRecruitEmptyState(`候选档案读取失败：${state.assetCatalogError}`, "error");
  }

  if (!state.assetCatalog) {
    return renderRecruitEmptyState("正在整理候选档案...", "muted");
  }

  const { candidates, candidate, index } = resolveRecruitCandidate(state);
  const selectedOffice = getSelectedOffice(state.selectedOfficeId);
  if (!candidate) {
    return renderRecruitEmptyState("当前还没有可展示的候选资产。", "muted");
  }

  const status = getRecruitCandidateStatus(state, selectedOffice, candidate);
  const summary = candidate.summary || "这位候选人暂时还没有更多资料。";
  const officeLabel = getOfficeDirectoryName(candidate.office_id);
  const traits = (candidate.personality_traits || []).slice(0, 4);
  const assetCount = Array.isArray(candidate.asset_files) ? candidate.asset_files.length : 0;
  const showNav = candidates.length > 1;
  const dotMarkup = candidates.map((entry, dotIndex) => {
    const activeClass = dotIndex === index ? " story-recruit-dot-active" : "";
    return `
      <button
        type="button"
        class="story-recruit-dot${activeClass}"
        data-recruit-candidate-id="${escapeHtml(entry.id)}"
        aria-label="切换到 ${escapeHtml(entry.display_name || entry.id)}"
      ></button>
    `;
  }).join("");
  const traitMarkup = traits.length
    ? traits.map((trait) => `<span class="story-recruit-chip">${escapeHtml(trait)}</span>`).join("")
    : '<span class="story-recruit-chip">资料整理中</span>';

  return `
    <div class="story-recruit-shell" data-story-recruit-shell>
      <div class="story-recruit-header">
        <div>
          <p class="story-recruit-kicker">Recruit Select</p>
          <strong>招募候选</strong>
        </div>
        <span class="story-recruit-counter">${escapeHtml(`${index + 1} / ${candidates.length}`)}</span>
      </div>

      <div class="story-recruit-selector">
        <button
          type="button"
          class="story-recruit-nav story-recruit-nav-prev"
          data-recruit-nav="prev"
          aria-label="上一个候选人"
          ${showNav ? "" : "disabled"}
        >
          &lt;
        </button>

        <div class="story-recruit-stage" data-story-recruit-stage>
          <div class="story-recruit-portrait-frame">
            ${candidate.preview_url
              ? `<img src="${escapeHtml(candidate.preview_url)}" alt="${escapeHtml(candidate.display_name || candidate.id)}" class="story-recruit-portrait" />`
              : '<div class="story-recruit-portrait story-recruit-portrait-empty">NO PREVIEW</div>'}
          </div>

          <div class="story-recruit-stage-copy">
            <p class="story-recruit-stage-kicker">Candidate</p>
            <strong>${escapeHtml(candidate.display_name || candidate.id)}</strong>
            <span>${escapeHtml(candidate.role_title || "未定义角色")}</span>
            <span class="story-recruit-status story-recruit-status-${escapeHtml(status.tone)}">${escapeHtml(status.label)}</span>
          </div>
        </div>

        <button
          type="button"
          class="story-recruit-nav story-recruit-nav-next"
          data-recruit-nav="next"
          aria-label="下一个候选人"
          ${showNav ? "" : "disabled"}
        >
          &gt;
        </button>
      </div>

      <div class="story-recruit-pagination">
        ${dotMarkup}
      </div>

      <div class="story-recruit-detail">
        <div class="story-recruit-detail-scroll" data-pixel-scroll>
          <p class="story-recruit-summary">${escapeHtml(summary)}</p>

          <div class="story-recruit-chip-row">
            ${traitMarkup}
          </div>

          <div class="story-recruit-meta">
            <span>房间 ${escapeHtml(officeLabel)}</span>
            <span>资产 ${escapeHtml(String(assetCount))}</span>
            <span>${escapeHtml(candidate.ui_label || candidate.display_name || candidate.id)}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function getRecruitDialogueCopy(state, selectedOffice) {
  const { candidates, candidate } = resolveRecruitCandidate(state);
  const count = candidates.length;
  const candidateName = candidate?.display_name || candidate?.id || "这位候选人";
  const appointedOfficeCharacter = getAppointedOfficeCharacter(state, selectedOffice.id);
  const appointedOfficeCharacterName = appointedOfficeCharacter?.display_name || appointedOfficeCharacter?.id || "这位同事";

  if (!count) {
    return selectedOffice.id === "dispatcher"
      ? "我刚去翻了一圈档案，不过眼下还没有能摆上来的 CEO 候选。你先让我再找找。"
      : `我先去替 ${selectedOffice.label} 翻候选档案，不过现在还没有整理好的名单。`;
  }

  if (state.selectedRun) {
    return `这边委托继续跑着，我先把 ${count} 位候选人找来了。现在轮到 ${candidateName}，你慢慢看，我在旁边继续记。`;
  }

  if (selectedOffice.id === "dispatcher") {
    if (appointedOfficeCharacter?.id === candidate?.id) {
      return `${candidateName} 现在先按 CEO 记下来了。你要是还想换人，我也可以陪你继续挑。`;
    }

    if (appointedOfficeCharacter) {
      return `总裁办现在先由 ${appointedOfficeCharacterName} 顶着。你要是改主意了，再挑一位我也替你记。`;
    }

    return `我先把 ${count} 位 CEO 候选请过来了。现在看到的是 ${candidateName}，你先挑一圈，我替你记着。`;
  }

  if (appointedOfficeCharacter?.id === candidate?.id) {
    return `${candidateName} 现在先记在 ${selectedOffice.label} 这里了。你要是想换人，我就继续陪你往下挑。`;
  }

  if (appointedOfficeCharacter) {
    return `${selectedOffice.label} 现在先由 ${appointedOfficeCharacterName} 顶着。你要是想换人，我就把候选人继续翻给你看。`;
  }

  return `这间要补人手的话，我先把 ${count} 位候选人翻出来了。现在轮到 ${candidateName}，你先看看合不合适。`;
}

function createPanelChoice(label, panelId) {
  return { kind: "panel", label, panelId };
}

function createOfficeChoice(label, officeId) {
  return { kind: "office", label, officeId };
}

function createJobChoice(label, jobId) {
  return { kind: "job", label, jobId };
}

function createActionChoice(label, actionId) {
  return { kind: "action", label, actionId };
}

function createRecruitNavChoice(label, direction) {
  return { kind: "recruit-nav", label, direction };
}

function getDialogueChoiceAttrs(choice) {
  if (choice.kind === "panel") {
    return `data-task-panel-id="${escapeHtml(choice.panelId)}"`;
  }

  if (choice.kind === "office") {
    return `data-office-id="${escapeHtml(choice.officeId)}"`;
  }

  if (choice.kind === "job") {
    return `data-job-id="${escapeHtml(choice.jobId)}"`;
  }

  if (choice.kind === "action") {
    return `data-action="${escapeHtml(choice.actionId)}"`;
  }

  if (choice.kind === "recruit-nav") {
    return `data-recruit-nav="${escapeHtml(choice.direction)}"`;
  }

  return "";
}

function isDialogueChoiceActive(choice, state, panelId) {
  if (choice.kind === "panel") {
    return choice.panelId === panelId;
  }

  if (choice.kind === "office") {
    return choice.officeId === state.selectedOfficeId;
  }

  return false;
}

function renderDialogueChoiceButtons(state, panelId, choices) {
  return choices
    .map((choice) => {
      const activeClass = isDialogueChoiceActive(choice, state, panelId) ? " story-choice-btn-active" : "";
      const attrs = getDialogueChoiceAttrs(choice);
      return `<button type="button" class="story-choice-btn${activeClass}" ${attrs}>${escapeHtml(choice.label)}</button>`;
    })
    .join("");
}

function getDefaultBoardReturnPanelId(state) {
  return state.selectedRun ? "mission" : "idle";
}

function buildRecruitDialogueChoices(state, selectedOffice) {
  const { candidates } = resolveRecruitCandidate(state);
  const choices = [];

  if (candidates.length > 1) {
    choices.push(createRecruitNavChoice("上一位候选", "prev"));
    choices.push(createRecruitNavChoice("下一位候选", "next"));
  }

  if (candidates.length) {
    choices.push(createActionChoice("就是他了", "appoint-selected-office-character"));
  } else if (state.selectedRun) {
    choices.push(createPanelChoice("听你汇报", "mission"));
  } else {
    choices.push(createPanelChoice("回到工作台", "idle"));
  }

  choices.push(createPanelChoice("换个房间", "rooms"));

  return choices;
}

function getBoardEventBundles(state) {
  const events = state.assetCatalog?.events || {};
  return [events.board_task, events.board_core].filter(Boolean);
}

function getBoardOfficeGroup(selectedOffice) {
  return selectedOffice.type === "support" ? "support" : "core";
}

function buildBoardEventContext(state, selectedOffice, panelId) {
  const { candidates, candidate } = resolveRecruitCandidate(state);
  const appointedChief = getAppointedChief(state);
  const appointedOfficeCharacter = getAppointedOfficeCharacter(state, selectedOffice.id);
  const selectedTask = getSelectedTaskRecord(state);
  const selectedPlan = getSelectedPlanRecord(state);
  const activeRun = state.selectedRun || null;

  return {
    panel_id: panelId,
    selected_office_id: selectedOffice.id,
    office_group: getBoardOfficeGroup(selectedOffice),
    office_empty: isEmptyOfficeForRecruitPrompt(state, selectedOffice),
    appointed_chief: Boolean(appointedChief),
    has_selected_run: Boolean(activeRun),
    has_active_task: Boolean(selectedTask),
    has_active_run: Boolean(activeRun),
    task_status: selectedTask?.status || "missing",
    plan_status: selectedPlan?.status || "missing",
    selected_task_id: selectedTask?.task_id || "",
    selected_plan_id: selectedPlan?.plan_id || "",
    task_topic: selectedTask?.topic || "",
    plan_headline: selectedPlan?.headline || "",
    selected_candidate_id: candidate?.id || "",
    candidate_count: candidates.length,
    office_label: selectedOffice.label,
    candidate_name: candidate?.display_name || candidate?.ui_label || candidate?.id || "这位候选人",
    appointed_chief_name: appointedChief?.display_name || appointedChief?.ui_label || appointedChief?.id || "CEO",
    appointed_office_character_name:
      appointedOfficeCharacter?.display_name
      || appointedOfficeCharacter?.ui_label
      || appointedOfficeCharacter?.id
      || "这位同事",
    task_status_label: getTaskStatusLabel(selectedTask?.status),
    plan_status_label: getPlanStatusLabel(selectedPlan?.status),
  };
}

function matchesBoardEventRule(ruleValue, actualValue) {
  if (ruleValue === undefined || ruleValue === "any") {
    return true;
  }
  return ruleValue === actualValue;
}

function matchesBoardEvent(eventDefinition, context) {
  const match = eventDefinition.match || {};
  return matchesBoardEventRule(match.panel_id, context.panel_id)
    && matchesBoardEventRule(match.office_id, context.selected_office_id)
    && matchesBoardEventRule(match.office_group, context.office_group)
    && matchesBoardEventRule(match.appointed_chief, context.appointed_chief)
    && matchesBoardEventRule(match.office_empty, context.office_empty)
    && matchesBoardEventRule(match.has_selected_run, context.has_selected_run)
    && matchesBoardEventRule(match.has_active_task, context.has_active_task)
    && matchesBoardEventRule(match.has_active_run, context.has_active_run)
    && matchesBoardEventRule(match.task_status, context.task_status)
    && matchesBoardEventRule(match.plan_status, context.plan_status)
    && matchesBoardEventRule(match.selected_task_id, context.selected_task_id)
    && matchesBoardEventRule(match.selected_plan_id, context.selected_plan_id);
}

function interpolateBoardEventText(template, context) {
  return String(template || "").replace(
    /\{(office_label|candidate_name|candidate_count|appointed_chief_name|appointed_office_character_name|task_topic|plan_headline|task_status_label|plan_status_label)\}/g,
    (_, key) => {
    const value = context[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

function resolveBoardEventSpeaker(state, speakerDefinition) {
  if (!speakerDefinition || speakerDefinition.type === "lead") {
    return {
      kind: "lead",
      name: RECRUITMENT_LEAD.name,
      role: RECRUITMENT_LEAD.role,
    };
  }

  const characterId = String(speakerDefinition.character_id || "").trim();
  if (characterId === "appointed_chief") {
    const appointedChief = getAppointedChief(state);
    if (appointedChief) {
      return {
        kind: "character",
        name: appointedChief.display_name || appointedChief.ui_label || appointedChief.id || speakerDefinition.fallback_name || "CEO",
        role: appointedChief.role_title || "CEO / Founder",
      };
    }
  }

  if (characterId === "appointed_office_character") {
    const appointedOfficeCharacter = getAppointedOfficeCharacter(state, state.selectedOfficeId);
    if (appointedOfficeCharacter) {
      return {
        kind: "character",
        name:
          appointedOfficeCharacter.display_name
          || appointedOfficeCharacter.ui_label
          || appointedOfficeCharacter.id
          || speakerDefinition.fallback_name
          || "成员",
        role: appointedOfficeCharacter.role_title || getFallbackOfficeRoleTitle(state.selectedOfficeId),
      };
    }
  }

  const matchedCharacter = (state.assetCatalog?.characters || []).find((candidate) => candidate.id === characterId);
  if (matchedCharacter) {
    return {
      kind: "character",
      name: matchedCharacter.display_name || matchedCharacter.ui_label || matchedCharacter.id,
      role: matchedCharacter.role_title || "",
    };
  }

  return {
    kind: "character",
    name: speakerDefinition.fallback_name || characterId || RECRUITMENT_LEAD.name,
    role: "",
  };
}

function resolveBoardEventChoices(eventDefinition, context) {
  return (eventDefinition.buttons || [])
    .map((button) => {
      if (button.kind === "recruit_nav" && context.candidate_count <= 1) {
        return null;
      }

      if (button.kind === "panel") {
        return createPanelChoice(button.label, button.target);
      }

      if (button.kind === "action") {
        return createActionChoice(button.label, button.target);
      }

      if (button.kind === "office") {
        return createOfficeChoice(button.label, button.target);
      }

      if (button.kind === "recruit_nav") {
        return createRecruitNavChoice(button.label, button.target);
      }

      return null;
    })
    .filter(Boolean);
}

function resolveBoardEvent(state, selectedOffice, panelId) {
  const bundles = getBoardEventBundles(state);
  if (!bundles.length) {
    return null;
  }

  const context = buildBoardEventContext(state, selectedOffice, panelId);
  if (panelId === "recruit" && context.candidate_count <= 0) {
    return null;
  }

  for (const bundle of bundles) {
    const matchedEvent = (bundle.events || []).find((eventDefinition) => matchesBoardEvent(eventDefinition, context));
    if (matchedEvent) {
      return {
        id: matchedEvent.id,
        text: interpolateBoardEventText(matchedEvent.text, context),
        choices: resolveBoardEventChoices(matchedEvent, context),
        speaker: resolveBoardEventSpeaker(state, matchedEvent.speaker),
      };
    }
  }

  console.warn(`[board-events] No event matched panel=${panelId} office=${selectedOffice.id}`);
  return null;
}

function buildDialogueStateModel(state, selectedOffice, panelId) {
  const selectedTask = getSelectedTaskRecord(state);
  const selectedPlan = getSelectedPlanRecord(state);
  const selectedRun = state.selectedRun;
  const officeLabel = selectedOffice.label;
  const isCoreOffice = OFFICE_TEAM.some((member) => member.id === selectedOffice.id);
  const isEmptyOffice = isEmptyOfficeForRecruitPrompt(state, selectedOffice);
  const appointedChief = getAppointedChief(state);
  const appointedOfficeCharacter = getAppointedOfficeCharacter(state, selectedOffice.id);
  const dialogueSpeaker = resolveBoardDialogueSpeaker(state, selectedOffice, panelId);
  const isAssignedSpeaker = dialogueSpeaker.kind === "chief" || dialogueSpeaker.kind === "appointed";
  const latestEvents = (selectedRun?.events || []).slice(-2);
  const reportExcerpt = compactText((selectedRun?.result?.report_markdown || "").replace(/\s+/g, " "), 100);
  const defaultReturnPanelId = getDefaultBoardReturnPanelId(state);

  const boardEvent = resolveBoardEvent(state, selectedOffice, panelId);
  if (boardEvent) {
    return boardEvent;
  }

  if (panelId === "rooms") {
    return {
      id: "rooms",
      text: isAssignedSpeaker
        ? "你想换地方的话，点下面的房间名就行。我带你过去看。"
        : `先看看 ${officeLabel} 吧。想换地方的话，点下面的房间名就好。`,
      choices: [
        ...OFFICE_DIRECTORY.map((room) => createOfficeChoice(room.name, room.id)),
        createPanelChoice(selectedRun ? "回到汇报" : "回到工作台", defaultReturnPanelId),
      ],
    };
  }

  if (panelId === "queue") {
    return {
      id: selectedTask ? "queue-task-active" : "queue-task-idle",
      text: state.tasks.length
        ? isAssignedSpeaker
          ? `现在手里有 ${state.tasks.length} 张任务单。你点下面的名字，我带你切到当前 Plan。`
          : `现在手里有 ${state.tasks.length} 张任务单呢。你点一下，我就带你切到对应 Plan。`
        : isAssignedSpeaker
          ? "现在还没有任务单。你要开第一单的话，我这边随时接。"
          : "现在还没有任务单。你想的话，我可以陪你先开第一单。",
      choices: [
        ...(selectedTask && selectedPlan?.status === "ready" ? [createActionChoice("确认开工", "approve-selected-task")] : []),
        ...(selectedTask && !["running", "done", "failed", "cancelled"].includes(selectedTask.status)
          ? [createActionChoice("放弃这单", "cancel-selected-task")]
          : []),
        createPanelChoice(selectedRun ? "回到汇报" : "回到工作台", defaultReturnPanelId),
      ],
    };
  }

  if (panelId === "compose") {
    return {
      id: selectedTask ? "compose-task-active" : "compose-idle",
      text: selectedTask
        ? isAssignedSpeaker
          ? "要再立一单也行。你把主题和目标写给我，我来先生成下一份 Plan。"
          : "想再立一单也可以。你把主题和目标写给我，我来帮你先生成 Plan。"
        : isAssignedSpeaker
          ? "你想做什么就写在下面吧。我先接住，再把它立成一张任务单和一份 CEO Plan。"
          : "想做什么就写在下面吧。我先帮你接住，再把它立成一张任务单和一份 CEO Plan。",
      choices: [
        createPanelChoice("先不发", defaultReturnPanelId),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  if (panelId === "recruit") {
    return {
      id: selectedOffice.id === "dispatcher" ? "recruit-dispatcher" : `recruit-${selectedOffice.id}`,
      text: getRecruitDialogueCopy(state, selectedOffice),
      choices: buildRecruitDialogueChoices(state, selectedOffice),
    };
  }

  if (panelId !== "recruit" && isEmptyOffice && shouldUseEmptyOfficeRecruitChoices(panelId)) {
    const recruitChoice = selectedOffice.id === "dispatcher"
      ? createActionChoice("先招 CEO", "open-recruit-ceo")
      : createPanelChoice(selectedOffice.type === "support" ? "先补团队" : "给这间招人", "recruit");

    return {
      id: selectedOffice.id === "dispatcher"
        ? "idle-empty-dispatcher"
        : selectedOffice.type === "support"
          ? `idle-empty-support-${selectedOffice.id}`
          : `idle-empty-office-${selectedOffice.id}`,
      text: getEmptyOfficeRecruitPrompt(selectedOffice),
      choices: [
        recruitChoice,
        createPanelChoice("看招募", "recruit"),
        createPanelChoice("看其他房间", "rooms"),
      ],
    };
  }

  if (!selectedRun) {
    if (selectedOffice.id === "dispatcher") {
      if (appointedChief) {
        const chiefName = appointedChief.display_name || appointedChief.id;
        return {
          id: "idle-chief-appointed",
          text: `我是 ${chiefName}。总裁办这边我先接手。现在最顺的两步，是先起一份新 Plan，或者先把当前计划排布过一遍。`,
          choices: [
            createPanelChoice("下新 Plan", "compose"),
            createPanelChoice("看当前 Plan", "queue"),
            createPanelChoice("看招募", "recruit"),
            createPanelChoice("换个房间", "rooms"),
          ],
        };
      }

      return {
        id: "idle-no-run-dispatcher",
        text: "总裁办还空着，我先替你物色 CEO。等他入职了，这家公司就算真的开张啦。",
        choices: [
          createActionChoice("先招 CEO", "open-recruit-ceo"),
          createPanelChoice("看招募", "recruit"),
          createPanelChoice("换个房间", "rooms"),
        ],
      };
    }

    if (appointedOfficeCharacter) {
      const appointedOfficeCharacterName = appointedOfficeCharacter.display_name || appointedOfficeCharacter.id || "这位同事";
      return {
        id: `idle-office-appointed-${selectedOffice.id}`,
        text: `我是 ${appointedOfficeCharacterName}。${officeLabel} 这边我先接住了。你要继续补人、回总裁办看任务，还是先看看别的房间？`,
        choices: [
          createPanelChoice("看招募", "recruit"),
          createOfficeChoice("回总裁办", "dispatcher"),
          createPanelChoice("换个房间", "rooms"),
        ],
      };
    }

    if (isCoreOffice) {
      if (appointedChief) {
        return {
          id: `idle-no-run-core-appointed-${selectedOffice.id}`,
          text: `${officeLabel} 现在还空着，不过 CEO 已经到位啦。你要继续给这间补人，或者先回总裁办看任务，都可以。`,
          choices: [
            createPanelChoice("给这间招人", "recruit"),
            createOfficeChoice("回总裁办", "dispatcher"),
            createPanelChoice("换个房间", "rooms"),
          ],
        };
      }

      return {
        id: `idle-no-run-core-${selectedOffice.id}`,
        text: `${officeLabel} 现在还没人。等 CEO 到位，我就替你把这间的第一位同事招进来。`,
        choices: [
          createActionChoice("先招 CEO", "open-recruit-ceo"),
          createPanelChoice("看招募", "recruit"),
          createPanelChoice("换个房间", "rooms"),
        ],
      };
    }

    if (appointedChief) {
      return {
        id: `idle-no-run-support-appointed-${selectedOffice.id}`,
        text: `${officeLabel} 先空着也没关系。CEO 已经在位了，任务和 Plan 还是先在总裁办统筹，我后面再陪你把这些房间补齐。`,
        choices: [
          createPanelChoice("看招募", "recruit"),
          createOfficeChoice("回总裁办", "dispatcher"),
          createPanelChoice("换个房间", "rooms"),
        ],
      };
    }

    return {
      id: `idle-no-run-support-${selectedOffice.id}`,
      text: `${officeLabel} 先空着也没关系。我会一边盯 CEO，一边陪你把这些房间慢慢填满。`,
      choices: [
        createActionChoice("先招 CEO", "open-recruit-ceo"),
        createPanelChoice("看招募", "recruit"),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  if (panelId === "idle" && selectedOffice.id === "dispatcher" && appointedChief) {
    const chiefName = appointedChief.display_name || appointedChief.id;
    return {
      id: "idle-chief-appointed-active",
      text: `我是 ${chiefName}。总裁办这边我先接手。现在有三件事可以立刻推进：起一份新 Plan、查看当前 Plan，或者直接听这单的进度汇报。你来定。`,
      choices: [
        createPanelChoice("下新 Plan", "compose"),
        createPanelChoice("看当前 Plan", "queue"),
        createPanelChoice("听进度汇报", "mission"),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  const activeAgent = selectedRun.status?.current_agent;
  const activeMember = OFFICE_TEAM.find((member) => member.id === activeAgent);
  const progress = selectedRun.status?.progress || 0;
  const statusPanelChoice = createPanelChoice(
    selectedRun.status?.status === "done" ? "看报告" : "看日志",
    selectedRun.status?.status === "done" ? "report" : "feed",
  );

  if (panelId === "mission") {
    return {
      id: "mission",
      text: activeMember
        ? isAssignedSpeaker
          ? `《${selectedRun.request?.topic || selectedRun.status?.job_id}》这单我在 ${officeLabel} 盯着。当前大概 ${progress}% ，现在主要由 ${activeMember.name} 在处理 ${selectedRun.status?.current_step || "当前步骤"}。`
          : `这单叫《${selectedRun.request?.topic || selectedRun.status?.job_id}》。现在大概 ${progress}% ，主要是 ${activeMember.name} 在处理 ${selectedRun.status?.current_step || "当前步骤"}。`
        : isAssignedSpeaker
          ? "这单我先看着。进度一有变化，我会直接告诉你。"
          : "这单我还在盯着呢。进度一有变化，我就先告诉你。",
      choices: [
        createPanelChoice("听你汇报", "mission"),
        createPanelChoice("看最近委托", "queue"),
        statusPanelChoice,
        createPanelChoice("再开一单", "compose"),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  if (panelId === "report") {
    return {
      id: "report",
      text: reportExcerpt
        ? isAssignedSpeaker
          ? `这单已经出结果了。我先把重点给你过一遍：${reportExcerpt}`
          : `这单已经出结果啦。我先轻轻念给你听重点：${reportExcerpt}`
        : isAssignedSpeaker
          ? "这单已经出结果了，不过报告摘要还没整理完。"
          : "这单已经出结果啦，不过报告还没整理成能直接念的摘要。",
      choices: [
        createPanelChoice("听你汇报", "mission"),
        createPanelChoice("看最近委托", "queue"),
        createPanelChoice("看报告", "report"),
        createPanelChoice("再开一单", "compose"),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  if (panelId === "feed") {
    return {
      id: "feed",
      text: latestEvents.length
        ? isAssignedSpeaker
          ? `我刚看过现场记录。最近两条是：${latestEvents.map((event) => `${event.agent} 说“${compactText(event.message, 24)}”`).join("；")}。`
          : `最近两条动静是：${latestEvents.map((event) => `${event.agent} 说“${compactText(event.message, 24)}”`).join("；")}。我还在旁边盯着。`
        : isAssignedSpeaker
          ? "现场记录我也在看，不过这单暂时还没有新的更新。"
          : "过程这边我也帮你盯着，不过这单暂时还没有新的现场记录。",
      choices: [
        createPanelChoice("听你汇报", "mission"),
        createPanelChoice("看最近委托", "queue"),
        createPanelChoice("看日志", "feed"),
        createPanelChoice("再开一单", "compose"),
        createPanelChoice("换个房间", "rooms"),
      ],
    };
  }

  return {
    id: "active-default",
    text: isAssignedSpeaker
      ? `${officeLabel} 这边我先看着。你想先推进哪一步，直接点给我。`
      : `${officeLabel} 这边我会继续盯着。你想看下一步什么，点给我就好。`,
    choices: [
      createPanelChoice("听你汇报", "mission"),
      createPanelChoice("看最近委托", "queue"),
      statusPanelChoice,
      createPanelChoice("再开一单", "compose"),
      createPanelChoice("换个房间", "rooms"),
    ],
  };
}

function buildStoryDialogueModel(state) {
  const dialoguePanel = resolveDialoguePanel(state);
  const selectedOffice = getSelectedOffice(state.selectedOfficeId);
  const dialogueState = buildDialogueStateModel(state, selectedOffice, dialoguePanel.id);
  const dialogueSpeaker = dialogueState.speaker || resolveBoardDialogueSpeaker(state, selectedOffice, dialoguePanel.id);

  return {
    panelId: dialoguePanel.id,
    stateId: dialogueState.id,
    speakerName: dialogueSpeaker.name,
    text: dialogueState.text,
    body: dialoguePanel.body || "",
    choices: renderDialogueChoiceButtons(state, dialoguePanel.id, dialogueState.choices || []),
  };
}

function buildStoryDialogueAnimationKey(state, model) {
  return [
    state.selectedOfficeId,
    model.panelId,
    model.stateId || "default",
    model.speakerName || "speaker",
    state.selectedTaskId || "none",
    state.selectedPlanId || "none",
    state.selectedJobId || "none",
    state.selectedRecruitCandidateId || "none",
  ].join("::");
}

function renderStoryDialogue(state, dialogueSlot) {
  ensureStoryRecruitLayoutResizeHook();
  const model = buildStoryDialogueModel(state);
  const { shell, recruitNode, nameplateNode, textNode, bodyNode, choicesNode } = ensureStoryDialogueShell(dialogueSlot);
  if (!shell || !recruitNode || !nameplateNode || !textNode || !bodyNode || !choicesNode) {
    return;
  }

  if (nameplateNode.textContent !== model.speakerName) {
    nameplateNode.textContent = model.speakerName;
  }
  setInnerHtmlIfChanged(recruitNode, renderRecruitSelector(state, model.panelId));
  setInnerHtmlIfChanged(bodyNode, model.body);
  setInnerHtmlIfChanged(choicesNode, model.choices);
  scheduleStoryRecruitLayoutSync();

  const nextAnimationKey = buildStoryDialogueAnimationKey(state, model);
  const previousAnimationKey = shell.dataset.dialogueAnimationKey || "";
  const previousText = shell.dataset.dialogueText || "";

  shell.dataset.dialogueAnimationKey = nextAnimationKey;
  shell.dataset.dialogueText = model.text;

  if (previousAnimationKey !== nextAnimationKey) {
    startStoryDialogueAnimation(shell, textNode, choicesNode, model.text);
    return;
  }

  if (previousText !== model.text) {
    stopStoryDialogueAnimation();
    setStoryDialogueText(textNode, model.text, { revealAll: true });
    revealStoryDialogueControls(shell, choicesNode);
    return;
  }

  if (!shell.classList.contains("story-textbox-shell-typing")) {
    revealStoryDialogueControls(shell, choicesNode);
  }
}

function resolveOfficeStageCharacter(state, selectedOfficeId) {
  const appointedOfficeCharacter = getAppointedOfficeCharacter(state, selectedOfficeId);
  if (!appointedOfficeCharacter) {
    return {
      src: CHARACTER_ASSET_SRC.aniyaStand,
      alt: "看板娘阿尼亚",
    };
  }

  const knownCharacterSrc = {
    aniya: CHARACTER_ASSET_SRC.aniyaStand,
    conan: CHARACTER_ASSET_SRC.conanStand,
  };
  const characterSrc =
    appointedOfficeCharacter.preview_url
    || knownCharacterSrc[appointedOfficeCharacter.id]
    || CHARACTER_ASSET_SRC.aniyaStand;
  const characterName =
    appointedOfficeCharacter.display_name
    || appointedOfficeCharacter.ui_label
    || appointedOfficeCharacter.id
    || "团队成员";
  const characterRole = appointedOfficeCharacter.role_title || getFallbackOfficeRoleTitle(selectedOfficeId);

  return {
    src: characterSrc,
    alt: `${characterName}，${characterRole}`,
  };
}

function renderOfficeStage(state) {
  const selectedOfficeId = state.selectedOfficeId;
  const selectedOffice = getSelectedOffice(selectedOfficeId);
  const sceneSrc = OFFICE_SCENE_SRC[selectedOfficeId] || OFFICE_SCENE_SRC.dispatcher;
  const stageCharacter = resolveOfficeStageCharacter(state, selectedOfficeId);

  return `
    <div class="story-scene-shell">
      <div class="story-scene-image">
        <img src="${sceneSrc}" alt="${escapeHtml(selectedOffice.label)}" class="story-scene-bg" />
        <div class="story-scene-dim"></div>
        <div class="story-scene-ui">
          <div class="story-room-label">${escapeHtml(selectedOffice.label)}</div>
        </div>
      </div>
      <img src="${escapeHtml(stageCharacter.src)}" alt="${escapeHtml(stageCharacter.alt)}" class="story-scene-character" />
    </div>
  `;
}

function renderRoomActor(member, employeeState) {
  return `
    <div class="room-actor room-actor-${escapeHtml(employeeState)}">
      <div class="room-actor-shadow"></div>
      <div class="room-actor-sprite sprite sprite-${escapeHtml(member.id)}"></div>
    </div>
  `;
}

function renderSpotlightCard(selectedOffice, selectedRun) {
  if (selectedOffice.type === "support") {
    return `
      <article class="spotlight-card spotlight-card-support">
        <div class="spotlight-head">
          <div>
            <p class="panel-kicker">Support Room</p>
            <h3>${escapeHtml(selectedOffice.title)}</h3>
          </div>
          <span class="status-pill status-muted">NPC</span>
        </div>
        <div class="spotlight-scene support-scene support-scene-${escapeHtml(selectedOffice.id)}">
          <span class="support-counter"></span>
          <span class="support-crate"></span>
          <span class="support-monitor"></span>
          <span class="support-npc"></span>
        </div>
        <p class="spotlight-copy">${escapeHtml(selectedOffice.detail)}</p>
        <div class="spotlight-meta">
          <span>${escapeHtml(selectedOffice.label)}</span>
          <strong>${escapeHtml(selectedOffice.footer.toUpperCase())}</strong>
        </div>
      </article>
    `;
  }

  const employeeState = getEmployeeState(selectedOffice.id, selectedRun?.status);
  const bubble = getEmployeeBubble(selectedOffice.id, selectedRun, employeeState);
  const meter = getEmployeeMeter(selectedOffice.id, selectedRun?.status, employeeState);
  const stepOutput = selectedRun?.step_outputs?.[selectedOffice.id];

  return `
    <article class="spotlight-card spotlight-card-${escapeHtml(selectedOffice.accent)}">
      <div class="spotlight-head">
        <div>
          <p class="panel-kicker">Selected Desk</p>
          <h3>${escapeHtml(selectedOffice.name)}</h3>
        </div>
        <span class="status-pill ${statusClass(employeeState === "done" ? "done" : employeeState === "active" ? "running" : "queued")}">
          ${escapeHtml(employeeState.toUpperCase())}
        </span>
      </div>
      <div class="spotlight-scene room-scene room-scene-${escapeHtml(selectedOffice.id)}">
        <span class="room-window"></span>
        <span class="room-door"></span>
        <span class="room-rug"></span>
        <span class="room-desk"></span>
        <span class="room-monitor"></span>
        <span class="room-seat"></span>
        <span class="room-prop room-prop-a"></span>
        <span class="room-prop room-prop-b"></span>
        <span class="room-lamp room-lamp-${employeeState}"></span>
        <span class="room-figure sprite-${escapeHtml(selectedOffice.id)}"></span>
      </div>
      <div class="spotlight-copy-block">
        <p class="spotlight-copy">${escapeHtml(bubble)}</p>
        <div class="spotlight-tags">
          <span class="room-badge">${escapeHtml(selectedOffice.role)}</span>
          <span class="artifact-flag">${escapeHtml(stepOutput ? "FILE READY" : selectedOffice.perk)}</span>
        </div>
      </div>
      <div class="spotlight-meter room-meter">
        <span style="width: ${meter}%"></span>
      </div>
      <div class="spotlight-meta">
        <span>${escapeHtml(selectedOffice.zone)}</span>
        <strong>${escapeHtml(`${meter}%`)}</strong>
      </div>
    </article>
  `;
}

function renderStaffTile(member, selectedRun, selectedOfficeId) {
  const employeeState = getEmployeeState(member.id, selectedRun?.status);
  const activeClass = selectedOfficeId === member.id ? " staff-tile-active" : "";
  const bubble = getEmployeeBubble(member.id, selectedRun, employeeState);

  return `
    <button type="button" class="staff-tile${activeClass} staff-tile-${employeeState}" data-office-id="${escapeHtml(member.id)}">
      <div class="staff-tile-head">
        <div class="roster-avatar sprite-${escapeHtml(member.id)}"></div>
        <div class="staff-tile-copy">
          <strong>${escapeHtml(member.name)}</strong>
          <span>${escapeHtml(member.role)}</span>
        </div>
      </div>
      <p class="staff-tile-note">${escapeHtml(compactText(bubble, 46))}</p>
    </button>
  `;
}

function renderTaskSection(panelId, title, openPanelId, content) {
  const active = panelId === openPanelId;
  return `
    <section class="task-section${active ? " task-section-active" : ""}">
      <button type="button" class="task-section-head" data-task-panel-id="${escapeHtml(panelId)}">
        <span>${escapeHtml(title)}</span>
        <strong>${active ? "OPEN" : "OPEN +"}</strong>
      </button>
      <div class="task-section-body${active ? "" : " hidden"}">
        ${content}
      </div>
    </section>
  `;
}

function renderMissionPanel(selectedRun, selectedTask) {
  const task = selectedTask?.task || null;

  if (!selectedRun) {
    return `
      <div class="story-brief-list">
        <div class="story-brief-row">
          <span>当前任务</span>
          <strong>${escapeHtml(compactText(task?.topic || "还没有执行中的任务", 22))}</strong>
        </div>
        <p class="story-brief-note">先把 Plan 确认开工，执行链才会从 CEO / Dispatcher 正式跑起来。</p>
      </div>
    `;
  }

  const request = selectedRun.request || {};
  const status = selectedRun.status || {};
  const progress = `${status.progress || 0}%`;
  const updatedAt = formatTime(status.updated_at);

  return `
    <div class="story-brief-list">
      <div class="story-brief-row">
        <span>任务</span>
        <strong>${escapeHtml(compactText(task?.topic || request.topic || status.job_id || "-", 22))}</strong>
      </div>
      <div class="story-brief-row">
        <span>进度</span>
        <strong>${escapeHtml(progress)}</strong>
      </div>
      <div class="story-brief-row">
        <span>当前</span>
        <strong>${escapeHtml(status.current_agent || "-")}</strong>
      </div>
      <div class="story-brief-row">
        <span>步骤</span>
        <strong>${escapeHtml(status.current_step || "-")}</strong>
      </div>
      <div class="story-brief-row">
        <span>更新</span>
        <strong>${escapeHtml(updatedAt)}</strong>
      </div>
    </div>
  `;
}

function renderRecruitmentPanel() {
  return `
    <div class="story-brief-list">
      <div class="story-brief-row">
        <span>负责人</span>
        <strong>${escapeHtml(RECRUITMENT_LEAD.name)}</strong>
      </div>
      ${RECRUITMENT_OPENINGS.slice(0, 4)
        .map(
          (opening) => `
            <div class="story-brief-row">
              <span>${escapeHtml(opening.office)}</span>
              <strong>${escapeHtml(opening.status)}</strong>
            </div>
          `
        )
        .join("")}
      <p class="story-brief-note">${escapeHtml(RECRUITMENT_LEAD.note)}</p>
    </div>
  `;
}

function renderTaskQueue(selectedTask, tasks, selectedTaskId, isSubmitting) {
  if (!tasks.length) {
    return '<div class="story-brief-empty">现在还没有任务单。先在下面写一单，CEO 才能开始立 Plan。</div>';
  }

  const taskRecord = selectedTask?.task || null;
  const planRecord = selectedTask?.plan || null;
  const latestRun = selectedTask?.runs?.[0] || null;
  const checklist = (planRecord?.launch_checklist || []).slice(0, 3);

  return `
    <div class="story-brief-list">
      <div class="story-brief-row">
        <span>当前任务</span>
        <strong>${escapeHtml(compactText(taskRecord?.topic || "未选中任务", 24))}</strong>
      </div>
      <div class="story-brief-row">
        <span>任务状态</span>
        <strong>${escapeHtml(getTaskStatusLabel(taskRecord?.status))}</strong>
      </div>
      <div class="story-brief-row">
        <span>Plan 状态</span>
        <strong>${escapeHtml(getPlanStatusLabel(planRecord?.status))}</strong>
      </div>
      <div class="story-brief-row">
        <span>最近执行</span>
        <strong>${escapeHtml(latestRun?.job_id || "-")}</strong>
      </div>
      ${taskRecord?.business_goal
        ? `
          <div class="story-brief-row">
            <span>目标</span>
            <strong>${escapeHtml(compactText(taskRecord.business_goal, 24))}</strong>
          </div>
        `
        : ""}
      ${planRecord?.headline
        ? `<p class="story-brief-note">${escapeHtml(planRecord.headline)}</p>`
        : '<p class="story-brief-note">当前还没有 CEO Plan。</p>'}
      ${checklist.length
        ? `
          <div class="story-feed-list">
            ${checklist
              .map(
                (item) => `
                  <div class="story-feed-row">
                    <strong>Checklist</strong>
                    <p>${escapeHtml(compactText(item, 52))}</p>
                  </div>
                `,
              )
              .join("")}
          </div>
        `
        : ""}
      <p class="story-brief-note">${isSubmitting ? "系统正在处理当前动作，先别重复点。" : "下面是最近的任务单；点任一条，就能切到对应 Plan。"}
      </p>
    </div>
    <div class="story-queue-list">
      ${tasks
        .slice(0, 4)
        .map((taskBundle) => {
          const itemTask = taskBundle.task || {};
          const itemPlan = taskBundle.plan || {};
          const activeClass = itemTask.task_id === selectedTaskId ? " story-queue-item-active" : "";
          return `
            <button type="button" class="story-queue-item${activeClass}" data-task-id="${escapeHtml(itemTask.task_id || "")}">
              <strong>${escapeHtml(compactText(itemTask.topic || itemTask.task_id || "-", 24))}</strong>
              <span>${escapeHtml(getTaskStatusLabel(itemTask.status))} · ${escapeHtml(getPlanStatusLabel(itemPlan.status))}</span>
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderCreateForm(isSubmitting) {
  return `
    <form id="runForm" class="run-form story-run-form">
      <label>
        <span>任务主题</span>
        <input id="topic" name="topic" placeholder="例如：梳理下一阶段任务系统设计方案" required />
      </label>
      <label>
        <span>你想达成什么</span>
        <textarea id="businessGoal" name="business_goal" rows="2" placeholder="例如：先生成一份可确认开工的 CEO Plan" required></textarea>
      </label>
      <div class="story-form-inline">
        <label>
          <span>面向谁</span>
          <input id="targetAudience" name="target_audience" placeholder="默认：自己" />
        </label>
        <label>
          <span>限制条件</span>
          <input id="constraints" name="constraints" placeholder="例如：中文，简洁" />
        </label>
      </div>
      <div class="story-form-actions">
        <button type="submit" id="submitButton" class="pixel-btn pixel-btn-primary">${isSubmitting ? "CEO 正在立 Plan..." : "生成 Plan"}</button>
      </div>
    </form>
  `;
}

function renderFeedPanel(selectedRun) {
  const recentEvents = (selectedRun?.events || []).slice(-3).reverse();

  if (!recentEvents.length) {
    return '<div class="story-brief-empty">还没有新的记录。</div>';
  }

  return `
    <div class="story-feed-list">
      ${recentEvents
        .map(
          (event) => `
            <div class="story-feed-row">
              <strong>${escapeHtml(event.agent)}</strong>
              <p>${escapeHtml(compactText(event.message, 52))}</p>
            </div>
          `
        )
        .join("")}
    </div>
  `;
}

function renderReportPanel(selectedRun, selectedTask) {
  if (!selectedRun) {
    return `<p class="story-report-excerpt">${escapeHtml(selectedTask?.plan?.headline || "当前还没有最终报告。先让 CEO Plan 开工，执行完成后这里会展示交付摘要。")}</p>`;
  }

  const report = selectedRun.result?.report_markdown || "任务尚未产出最终报告。";
  return `<p class="story-report-excerpt">${escapeHtml(compactText(report.replace(/\s+/g, " "), 220))}</p>`;
}

function renderRoomPanel(selectedOfficeId) {
  const selectedOffice = getSelectedOffice(selectedOfficeId);
  return `
    <div class="story-brief-list">
      <div class="story-brief-row">
        <span>当前房间</span>
        <strong>${escapeHtml(selectedOffice.label)}</strong>
      </div>
      <p class="story-brief-note">点下面的房间名就能直接切过去，不会再跳到别的面板。</p>
    </div>
  `;
}

function renderControlView(state) {
  const selectedRun = state.selectedRun;
  const status = selectedRun?.status;
  const steps = state.meta?.steps || [];

  if (!selectedRun) {
    refs.viewControl.innerHTML = `
      <section class="view-shell">
        <div class="pixel-empty tall">先从左侧选择一个任务，再进入控制台视图。</div>
      </section>
    `;
    return;
  }

  refs.viewControl.innerHTML = `
    <section class="view-shell">
      <div class="detail-topbar panel">
        <div>
          <p class="panel-kicker">Control Room</p>
          <h2>${escapeHtml(selectedRun.request.topic || selectedRun.status.job_id)}</h2>
          <p class="detail-copy">${escapeHtml(selectedRun.request.business_goal || "-")}</p>
        </div>
        <div class="cta-row">
          <span class="status-pill ${statusClass(status.status)}">${statusLabel(status.status)}</span>
          <button type="button" class="pixel-btn" data-view="artifacts">View Artifacts</button>
        </div>
      </div>

      <div class="detail-grid">
        <article class="panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Flow</p>
              <h2>Agent Chain</h2>
            </div>
          </div>
      <div class="flow-grid" data-pixel-scroll>
        ${steps.map((step) => renderFlowNode(step, status)).join("")}
      </div>
        </article>

        <article class="panel terminal-panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Logs</p>
              <h2>Signal Feed</h2>
            </div>
          </div>
          <div class="terminal-feed" data-pixel-scroll>
            ${(selectedRun.events || []).length
              ? selectedRun.events.slice().reverse().map(renderEventRow).join("")
              : '<div class="pixel-empty small">还没有事件。</div>'}
          </div>
        </article>

        <article class="panel report-panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Deliverable</p>
              <h2>Final Report</h2>
            </div>
          </div>
          <pre class="report-paper" data-pixel-scroll>${escapeHtml(selectedRun.result?.report_markdown || "任务尚未产出最终报告。")}</pre>
        </article>
      </div>
    </section>
  `;
}

function renderArtifactsView(state) {
  const selectedRun = state.selectedRun;

  if (!selectedRun) {
    refs.viewArtifacts.innerHTML = `
      <section class="view-shell">
        <div class="pixel-empty tall">选中一个任务后，这里会显示每个 step 的中间产物。</div>
      </section>
    `;
    return;
  }

  const stepOutputs = selectedRun.step_outputs || {};
  const activeArtifactId = pickDefaultArtifact(selectedRun, state.activeArtifactId);
  const activeArtifact = activeArtifactId ? stepOutputs[activeArtifactId] : null;
  const request = selectedRun.request || {};

  refs.viewArtifacts.innerHTML = `
    <section class="view-shell">
      <div class="artifact-grid">
        <article class="panel artifact-list-panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Artifacts</p>
              <h2>Step Outputs</h2>
            </div>
          </div>
          <div class="artifact-list" data-pixel-scroll>
            ${Object.keys(stepOutputs).length
              ? Object.entries(stepOutputs)
                  .map(
                    ([stepId, output]) => `
                      <button type="button" class="artifact-tab${stepId === activeArtifactId ? " artifact-tab-active" : ""}" data-artifact-id="${escapeHtml(stepId)}">
                        <strong>${escapeHtml(stepId)}</strong>
                        <span>${escapeHtml(output.path)}</span>
                      </button>
                    `
                  )
                  .join("")
              : '<div class="pixel-empty small">当前还没有 step 产物。</div>'}
          </div>
        </article>

        <article class="panel artifact-preview-panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Preview</p>
              <h2>${escapeHtml(activeArtifactId || "No Artifact")}</h2>
            </div>
            ${activeArtifact ? `<span class="pixel-path">${escapeHtml(activeArtifact.path)}</span>` : ""}
          </div>
          <pre class="artifact-paper" data-pixel-scroll>${escapeHtml(activeArtifact?.content || "选择左侧 step 产物进行预览。")}</pre>
        </article>

        <article class="panel request-panel">
          <div class="section-head">
            <div>
              <p class="panel-kicker">Mission Spec</p>
              <h2>Input Snapshot</h2>
            </div>
          </div>
          <dl class="spec-grid">
            <div>
              <dt>Topic</dt>
              <dd>${escapeHtml(request.topic || "-")}</dd>
            </div>
            <div>
              <dt>Audience</dt>
              <dd>${escapeHtml(request.target_audience || "-")}</dd>
            </div>
            <div>
              <dt>Goal</dt>
              <dd>${escapeHtml(request.business_goal || "-")}</dd>
            </div>
            <div>
              <dt>Constraints</dt>
              <dd>${escapeHtml(request.constraints || "-")}</dd>
            </div>
          </dl>
        </article>
      </div>
    </section>
  `;
}

function renderMarketSummary(definitions) {
  return `
    <div class="market-stat-grid">
      ${definitions.map((definition) => {
        const targetId = definition.entries[0]?.id || "";
        const disabledAttr = targetId ? "" : " disabled";
        const dataAttrs = targetId
          ? ` data-market-kind="${escapeHtml(definition.kind)}" data-market-id="${escapeHtml(targetId)}"`
          : ` data-market-kind="${escapeHtml(definition.kind)}"`;

        return `
          <button type="button" class="market-stat-card market-stat-card-button"${dataAttrs}${disabledAttr}>
            <span>${escapeHtml(definition.title)}</span>
            <strong>${escapeHtml(String(definition.entries.length))}</strong>
          </button>
        `;
      }).join("")}
    </div>
  `;
}

function renderMarketRegistryItem(kind, entry) {
  let title = "";
  let meta = "";
  let badge = "";

  if (kind === "character") {
    title = entry.display_name;
    meta = `${entry.role_title || "未定义角色"} / ${entry.office_id || "未分配房间"}`;
    badge = entry.has_role_card ? (entry.role_card_valid ? "ROLE CARD" : "CARD ERROR") : "DIR ONLY";
  } else if (kind === "role") {
    title = entry.display_name;
    meta = `${entry.role_title || "未定义岗位"} / ${entry.department || "未分配部门"}`;
    badge = entry.role_card_valid ? "PROMPT ROLE" : "CARD ERROR";
  } else {
    title = entry.label;
    meta = entry.path;
    badge = "ROOM";
  }

  return `
    <button
      type="button"
      class="market-registry-item"
      data-market-kind="${escapeHtml(kind)}"
      data-market-id="${escapeHtml(entry.id)}"
    >
      <span class="market-registry-item-head">
        <span class="market-registry-title">${escapeHtml(title)}</span>
        <span class="market-registry-badge">${escapeHtml(badge)}</span>
      </span>
      <span class="market-registry-meta">${escapeHtml(meta)}</span>
    </button>
  `;
}

function getMarketRegistryEntries(catalog, kind) {
  if (kind === "character") {
    return catalog.characters || [];
  }

  if (kind === "role") {
    return catalog.roles || [];
  }

  return catalog.rooms || [];
}

function getMarketRegistryDefinition(catalog, kind) {
  if (kind === "character") {
    return {
      kind,
      title: "角色",
      emptyText: "当前没有角色目录。",
      entries: getMarketRegistryEntries(catalog, kind),
    };
  }

  if (kind === "role") {
    return {
      kind,
      title: "职位",
      emptyText: "当前没有职位卡。",
      entries: getMarketRegistryEntries(catalog, kind),
    };
  }

  return {
    kind,
    title: "场景",
    emptyText: "当前没有场景资源。",
    entries: getMarketRegistryEntries(catalog, kind),
  };
}

function resolveActiveMarketRegistryKind(state, catalog) {
  const orderedKinds = ["character", "role", "room"];
  if (state.activeMarketKind && getMarketRegistryEntries(catalog, state.activeMarketKind).length) {
    return state.activeMarketKind;
  }

  return orderedKinds.find((kind) => getMarketRegistryEntries(catalog, kind).length) || "character";
}

function renderMarketRegistryShell() {
  return `
    <article class="panel market-registry-panel" data-market-registry-host>
      <div class="section-head">
        <div>
          <p class="panel-kicker">Asset Registry</p>
          <h2>资产总表</h2>
          <span class="market-summary-help" tabindex="0" aria-label="资产总表说明">
            ?
            <span class="market-summary-tooltip">左边列出当前 <code>app/assets</code> 里的角色、岗位和场景资产；点中职位后，右边可以直接维护 prompt。</span>
          </span>
        </div>
      </div>
      <div data-market-summary-slot></div>
      <div class="market-registry-scroll" data-pixel-scroll data-market-scroll-kind="">
        <div class="market-registry-list" data-market-registry-list></div>
      </div>
    </article>
  `;
}

function renderMarketRegistryList(definition) {
  if (!definition.entries.length) {
    return `<div class="pixel-empty small">${escapeHtml(definition.emptyText)}</div>`;
  }

  return definition.entries
    .map((entry) => renderMarketRegistryItem(definition.kind, entry))
    .join("");
}

function syncMarketRegistrySelection(state, catalog, definitions) {
  const activeEntry = getActiveMarketEntry(catalog, state);
  const activeKind = activeEntry?.kind || resolveActiveMarketRegistryKind(state, catalog);
  const activeId = activeEntry?.entry?.id || "";

  refs.viewMarket?.querySelectorAll(".market-stat-card-button").forEach((button) => {
    const kind = String(button.dataset.marketKind || "");
    const definition = definitions.find((entry) => entry.kind === kind);
    const targetId = kind === activeKind ? activeId : definition?.entries?.[0]?.id || "";

    button.classList.toggle("market-stat-card-active", kind === activeKind);

    if (targetId) {
      button.dataset.marketId = targetId;
      button.disabled = false;
    } else {
      button.removeAttribute("data-market-id");
      button.disabled = true;
    }
  });

  refs.viewMarket?.querySelectorAll(".market-registry-item").forEach((button) => {
    button.classList.toggle(
      "market-registry-item-active",
      button.dataset.marketKind === activeKind && button.dataset.marketId === activeId,
    );
  });
}

function renderMarketShell() {
  return `
    <section class="view-shell market-view-shell">
      <div class="market-layout">
        ${renderMarketRegistryShell()}
        <div data-market-preview-host></div>
      </div>
    </section>
  `;
}

function renderMarketAssetFile(file) {
  return `
    <a class="market-file-chip" href="${escapeHtml(file.url)}" target="_blank" rel="noreferrer">
      <span>${escapeHtml(file.type)}</span>
      <strong>${escapeHtml(file.name)}</strong>
    </a>
  `;
}

function renderMarketDeclaredAsset(asset) {
  const missingClass = asset.exists ? "" : " market-declared-asset-missing";
  return `
    <span class="market-declared-asset${missingClass}">
      <strong>${escapeHtml(asset.key)}</strong>
      <span>${escapeHtml(asset.path)}</span>
    </span>
  `;
}

function getActiveMarketEntry(catalog, state) {
  if (state.activeMarketKind === "character") {
    const character = (catalog.characters || []).find((entry) => entry.id === state.activeMarketId);
    if (character) {
      return { kind: "character", entry: character };
    }
  }

  if (state.activeMarketKind === "role") {
    const role = (catalog.roles || []).find((entry) => entry.id === state.activeMarketId);
    if (role) {
      return { kind: "role", entry: role };
    }
  }

  if (state.activeMarketKind === "room") {
    const room = (catalog.rooms || []).find((entry) => entry.id === state.activeMarketId);
    if (room) {
      return { kind: "room", entry: room };
    }
  }

  const firstCharacter = catalog.characters?.[0];
  if (firstCharacter) {
    return { kind: "character", entry: firstCharacter };
  }

  const firstRole = catalog.roles?.[0];
  if (firstRole) {
    return { kind: "role", entry: firstRole };
  }

  const firstRoom = catalog.rooms?.[0];
  if (firstRoom) {
    return { kind: "room", entry: firstRoom };
  }

  return null;
}

function renderMarketCharacterPreview(character) {
  const traitMarkup = (character.personality_traits || [])
    .slice(0, 6)
    .map((trait) => `<span class="market-trait-chip">${escapeHtml(trait)}</span>`)
    .join("");
  const assetMarkup = (character.asset_files || []).length
    ? character.asset_files.map(renderMarketAssetFile).join("")
    : '<div class="pixel-empty small">这个角色目录里还没有可展示的 asset。</div>';
  const declaredMarkup = (character.declared_assets || []).length
    ? character.declared_assets.map(renderMarketDeclaredAsset).join("")
    : '<span class="market-declared-empty">未声明角色卡 asset。</span>';
  const roleCardState = character.has_role_card
    ? character.role_card_valid
      ? "角色卡已接入"
      : "角色卡异常"
    : "仅素材目录";
  const roleCardClass = character.has_role_card
    ? character.role_card_valid
      ? "status-success"
      : "status-error"
    : "status-muted";

  return `
    <div class="market-preview-scroll" data-pixel-scroll>
      <div class="market-preview-top">
        <div class="market-preview-media">
          ${character.preview_url
            ? `<img src="${escapeHtml(character.preview_url)}" alt="${escapeHtml(character.display_name)}" class="market-card-image" />`
            : '<div class="market-card-image market-card-image-empty">NO PREVIEW</div>'}
        </div>

        <div class="market-preview-copy">
          <div class="market-card-head">
            <div>
              <strong>${escapeHtml(character.display_name)}</strong>
              <p>${escapeHtml(character.role_title || "未定义角色")}</p>
            </div>
            <span class="status-pill ${roleCardClass}">${escapeHtml(roleCardState)}</span>
          </div>

          <p class="market-card-summary">${escapeHtml(character.summary || "暂无角色摘要。")}</p>

          <dl class="market-meta-grid">
            <div>
              <dt>目录</dt>
              <dd class="market-path-value">${escapeHtml(`character/${character.id}`)}</dd>
            </div>
            <div>
              <dt>房间</dt>
              <dd>${escapeHtml(character.office_id || "-")}</dd>
            </div>
            <div>
              <dt>资产数</dt>
              <dd>${escapeHtml(String((character.asset_files || []).length))}</dd>
            </div>
            <div>
              <dt>角色卡</dt>
              <dd class="market-path-value">${escapeHtml(character.role_card_path || "未提供")}</dd>
            </div>
          </dl>

          <div class="market-trait-row">
            ${traitMarkup || '<span class="market-trait-chip">暂无标签</span>'}
            ${character.office_id ? `<span class="market-trait-chip market-trait-chip-accent">房间 ${escapeHtml(character.office_id)}</span>` : ""}
          </div>
        </div>
      </div>

      <div class="market-subsection">
        <span class="market-subtitle">可用文件</span>
        <div class="market-file-list">
          ${assetMarkup}
        </div>
      </div>

      <div class="market-subsection">
        <span class="market-subtitle">角色卡声明</span>
        <div class="market-declared-list">
          ${declaredMarkup}
        </div>
      </div>

      ${character.role_card_error
        ? `<p class="market-warning">角色卡读取失败：${escapeHtml(character.role_card_error)}</p>`
        : ""}
      ${(character.missing_declared_assets || []).length
        ? `<p class="market-warning">声明但不存在：${escapeHtml(character.missing_declared_assets.join(" / "))}</p>`
        : ""}
    </div>
  `;
}

function renderMarketRolePreview(role) {
  const roleCardState = role.role_card_valid ? "岗位卡已接入" : "岗位卡异常";
  const roleCardClass = role.role_card_valid ? "status-success" : "status-error";
  const prompt = role.prompt || {};

  return `
    <form class="market-role-form" id="marketRoleForm" data-role-id="${escapeHtml(role.id)}">
      <div class="market-preview-scroll" data-pixel-scroll>
        <div class="market-preview-top market-preview-top-role">
          <div class="market-preview-copy market-preview-copy-wide">
            <div class="market-card-head">
              <div>
                <strong>${escapeHtml(role.display_name)}</strong>
                <p>${escapeHtml(role.role_title || "未定义岗位")}</p>
              </div>
              <span class="status-pill ${roleCardClass}">${escapeHtml(roleCardState)}</span>
            </div>

            <p class="market-card-summary">${escapeHtml(role.summary || "暂无岗位摘要。")}</p>

            <dl class="market-meta-grid">
              <div>
                <dt>目录</dt>
                <dd class="market-path-value">${escapeHtml(`roles/${role.id}`)}</dd>
              </div>
              <div>
                <dt>部门</dt>
                <dd>${escapeHtml(role.department || "-")}</dd>
              </div>
              <div>
                <dt>版本</dt>
                <dd>${escapeHtml(role.version || "-")}</dd>
              </div>
              <div>
                <dt>岗位卡</dt>
                <dd class="market-path-value">${escapeHtml(role.role_card_path || "未提供")}</dd>
              </div>
            </dl>

            <p class="market-help-copy">这里直接维护岗位卡和 Prompt。多值字段一行一条，保存后会直接写回 <code>app/assets/roles</code>。</p>
          </div>
        </div>

        <div class="market-subsection">
          <span class="market-subtitle">岗位设定</span>
          <div class="market-form-grid">
            <label>
              <span>Display Name</span>
              <input type="text" name="display_name" value="${escapeHtml(role.display_name || "")}" />
            </label>
            <label>
              <span>Role Title</span>
              <input type="text" name="role_title" value="${escapeHtml(role.role_title || "")}" />
            </label>
            <label>
              <span>Department</span>
              <input type="text" name="department" value="${escapeHtml(role.department || "")}" />
            </label>
            <label>
              <span>Tags</span>
              <textarea name="tags" rows="4">${escapeHtml((role.tags || []).join("\n"))}</textarea>
            </label>
          </div>
          <div class="market-form-stack">
            <label>
              <span>Summary</span>
              <textarea name="summary" rows="4">${escapeHtml(role.summary || "")}</textarea>
            </label>
            <label>
              <span>Responsibilities</span>
              <textarea name="responsibilities" rows="6">${escapeHtml((role.responsibilities || []).join("\n"))}</textarea>
            </label>
          </div>
        </div>

        <div class="market-subsection">
          <span class="market-subtitle">Prompt 管理</span>
          <div class="market-form-grid">
            <label>
              <span>Prompt Role</span>
              <input type="text" name="prompt_role" value="${escapeHtml(prompt.role || "")}" />
            </label>
            <label>
              <span>Backstory Seed</span>
              <textarea name="prompt_backstory_seed" rows="4">${escapeHtml(prompt.backstory_seed || "")}</textarea>
            </label>
          </div>
          <div class="market-form-stack">
            <label>
              <span>Goal</span>
              <textarea name="prompt_goal" rows="4">${escapeHtml(prompt.goal || "")}</textarea>
            </label>
            <label>
              <span>Operating Rules</span>
              <textarea name="prompt_operating_rules" rows="6">${escapeHtml((prompt.operating_rules || []).join("\n"))}</textarea>
            </label>
            <label>
              <span>Output Preferences</span>
              <textarea name="prompt_output_preferences" rows="5">${escapeHtml((prompt.output_preferences || []).join("\n"))}</textarea>
            </label>
          </div>
        </div>

        ${role.notes ? `<p class="market-help-copy">备注：${escapeHtml(role.notes)}</p>` : ""}
        ${role.role_card_error
          ? `<p class="market-warning">岗位卡读取失败：${escapeHtml(role.role_card_error)}</p>`
          : ""}

        <div class="market-form-actions">
          <p class="market-form-status market-form-status-muted" data-market-role-status>保存后会重新刷新人才市场右侧预览。</p>
          <button type="submit" class="pixel-btn pixel-btn-primary market-save-btn" data-role-save-button>保存岗位卡</button>
        </div>
      </div>
    </form>
  `;
}

function renderMarketRoomPreview(room) {
  return `
    <div class="market-preview-scroll" data-pixel-scroll>
      <div class="market-preview-top market-preview-top-room">
        <div class="market-preview-media market-preview-media-room">
          ${room.type === "image"
            ? `<img src="${escapeHtml(room.url)}" alt="${escapeHtml(room.label)}" class="market-room-image" />`
            : '<div class="market-room-image market-card-image-empty">NO PREVIEW</div>'}
        </div>

        <div class="market-preview-copy">
          <div class="market-card-head">
            <div>
              <strong>${escapeHtml(room.label)}</strong>
              <p>${escapeHtml(room.path)}</p>
            </div>
            <span class="status-pill status-muted">ROOM ASSET</span>
          </div>

          <p class="market-card-summary">这是当前场景资源的直接预览。左侧切不同条目，右边会切到对应场景图。</p>

          <dl class="market-meta-grid">
            <div>
              <dt>ID</dt>
              <dd>${escapeHtml(room.id)}</dd>
            </div>
            <div>
              <dt>类型</dt>
              <dd>${escapeHtml(room.type)}</dd>
            </div>
            <div>
              <dt>相对路径</dt>
              <dd class="market-path-value">${escapeHtml(room.path)}</dd>
            </div>
            <div>
              <dt>静态地址</dt>
              <dd class="market-path-value">${escapeHtml(room.url)}</dd>
            </div>
          </dl>

          <div class="market-file-list">
            <a class="market-file-chip market-preview-link" href="${escapeHtml(room.url)}" target="_blank" rel="noreferrer">
              <span>open</span>
              <strong>打开原图</strong>
            </a>
          </div>
        </div>
      </div>
    </div>
  `;
}

function getMarketPreviewSignature(state, catalog) {
  const activeEntry = getActiveMarketEntry(catalog, state);
  if (!activeEntry) {
    return "empty";
  }

  return JSON.stringify({
    kind: activeEntry.kind,
    id: activeEntry.entry.id,
    entry: activeEntry.entry,
  });
}

function renderMarketPreview(state, catalog) {
  const activeEntry = getActiveMarketEntry(catalog, state);
  if (!activeEntry) {
    return `
      <article class="panel market-preview-panel">
        <div class="pixel-empty tall">当前没有可以预览的 asset。</div>
      </article>
    `;
  }

  const previewTitle = activeEntry.kind === "character"
    ? activeEntry.entry.display_name
    : activeEntry.kind === "role"
      ? activeEntry.entry.display_name
      : activeEntry.entry.label;
  const previewKicker = activeEntry.kind === "character"
    ? "Character Preview"
    : activeEntry.kind === "role"
      ? "Role Manager"
      : "Room Preview";
  const previewMarkup = activeEntry.kind === "character"
    ? renderMarketCharacterPreview(activeEntry.entry)
    : activeEntry.kind === "role"
      ? renderMarketRolePreview(activeEntry.entry)
      : renderMarketRoomPreview(activeEntry.entry);

  return `
    <article class="panel market-preview-panel">
      <div class="section-head">
        <div>
          <p class="panel-kicker">${escapeHtml(previewKicker)}</p>
          <h2>${escapeHtml(previewTitle)}</h2>
        </div>
      </div>
      ${previewMarkup}
    </article>
  `;
}

function renderMarketView(state) {
  if (state.currentView !== "market") {
    return;
  }

  const catalog = state.assetCatalog;
  if (!catalog && state.assetCatalogError) {
    setInnerHtmlIfChanged(refs.viewMarket, `
      <section class="view-shell">
        <div class="pixel-empty tall">资产清单读取失败：${escapeHtml(state.assetCatalogError)}</div>
      </section>
    `);
    return;
  }

  if (!catalog) {
    setInnerHtmlIfChanged(refs.viewMarket, `
      <section class="view-shell">
        <div class="pixel-empty tall">正在整理人才市场的 asset 清单...</div>
      </section>
    `);
    return;
  }

  rememberMarketRegistryScroll();

  if (!refs.viewMarket.querySelector("[data-market-registry-host]") || !refs.viewMarket.querySelector("[data-market-preview-host]")) {
    refs.viewMarket.innerHTML = renderMarketShell();
  }

  const definitions = [
    getMarketRegistryDefinition(catalog, "character"),
    getMarketRegistryDefinition(catalog, "role"),
    getMarketRegistryDefinition(catalog, "room"),
  ];
  const activeKind = resolveActiveMarketRegistryKind(state, catalog);
  const activeDefinition = definitions.find((definition) => definition.kind === activeKind) || definitions[0];

  const summarySlot = refs.viewMarket.querySelector("[data-market-summary-slot]");
  const registryViewport = refs.viewMarket.querySelector(".market-registry-scroll[data-pixel-scroll]");
  const registryList = refs.viewMarket.querySelector("[data-market-registry-list]");
  const previewHost = refs.viewMarket.querySelector("[data-market-preview-host]");

  if (!summarySlot || !registryViewport || !registryList || !previewHost) {
    refs.viewMarket.innerHTML = renderMarketShell();
  }

  const safeSummarySlot = refs.viewMarket.querySelector("[data-market-summary-slot]");
  const safeRegistryViewport = refs.viewMarket.querySelector(".market-registry-scroll[data-pixel-scroll]");
  const safeRegistryList = refs.viewMarket.querySelector("[data-market-registry-list]");
  const safePreviewHost = refs.viewMarket.querySelector("[data-market-preview-host]");

  if (!safeSummarySlot || !safeRegistryViewport || !safeRegistryList || !safePreviewHost) {
    return;
  }

  setInnerHtmlIfChanged(safeSummarySlot, renderMarketSummary(definitions));
  setInnerHtmlIfChanged(safeRegistryList, renderMarketRegistryList(activeDefinition));

  if (safeRegistryViewport.dataset.marketScrollKind !== activeKind) {
    safeRegistryViewport.dataset.marketScrollKind = activeKind;
    restoreMarketRegistryScroll(activeKind);
  }

  const previewSignature = getMarketPreviewSignature(state, catalog);
  if (safePreviewHost.dataset.marketPreviewSignature !== previewSignature) {
    safePreviewHost.dataset.marketPreviewSignature = previewSignature;
    safePreviewHost.innerHTML = renderMarketPreview(state, catalog);
  }

  syncMarketRegistrySelection(state, catalog, definitions);
}

function renderMiniStep(step, status) {
  const visualState = stepVisualState(step, status);
  return `
    <div class="mini-step mini-step-${visualState}">
      <span>${escapeHtml(step.label)}</span>
      <strong>${visualState === "active" ? "LIVE" : visualState === "done" ? "OK" : "WAIT"}</strong>
    </div>
  `;
}

function renderOfficeRoom(member, selectedRun) {
  const status = selectedRun?.status;
  const stepOutput = selectedRun?.step_outputs?.[member.id];
  const employeeState = getEmployeeState(member.id, status);
  const message = getEmployeeBubble(member.id, selectedRun, employeeState);
  const energyPercent = getEmployeeMeter(member.id, status, employeeState);
  const stateText = stepOutput ? "artifact ready" : employeeState === "active" ? "working" : employeeState === "done" ? "cleared" : "standby";
  const lootText = stepOutput ? "FILE READY" : employeeState === "active" ? "IN QUEST" : "NO DROP";

  return `
    <article class="room-card room-card-${escapeHtml(member.id)} room-card-${member.accent} room-card-${employeeState}">
      <div class="room-card-head">
        <div>
          <span class="room-title">${escapeHtml(member.zone)}</span>
          <span class="room-level">${escapeHtml(member.level)}</span>
        </div>
        <span class="room-state ${statusClass(employeeState === "done" ? "done" : employeeState === "active" ? "running" : employeeState === "idle" ? "queued" : "queued")}">
          ${escapeHtml(employeeState.toUpperCase())}
        </span>
      </div>

      <div class="room-badge-row">
        <span class="room-badge">${escapeHtml(member.perk)}</span>
        <span class="artifact-flag">${escapeHtml(lootText)}</span>
      </div>

      <div class="room-scene room-scene-${escapeHtml(member.id)}">
        <span class="room-window"></span>
        <span class="room-door"></span>
        <span class="room-rug"></span>
        <span class="room-desk"></span>
        <span class="room-monitor"></span>
        <span class="room-seat"></span>
        <span class="room-prop room-prop-a"></span>
        <span class="room-prop room-prop-b"></span>
        <span class="room-lamp room-lamp-${employeeState}"></span>
        <span class="room-figure sprite-${escapeHtml(member.id)}"></span>
      </div>

      <div class="speech-bubble">${escapeHtml(message)}</div>

      <div class="room-meta">
        <div>
          <strong>${escapeHtml(member.name)}</strong>
          <p>${escapeHtml(member.role)}</p>
        </div>
        <span class="desk-zone">${escapeHtml(member.vibe)}</span>
      </div>

      <div class="room-meter">
        <span style="width: ${energyPercent}%"></span>
      </div>

      <div class="room-footer">
        <span>${escapeHtml(stateText)}</span>
        <span>${escapeHtml(`${energyPercent}%`)}</span>
      </div>
    </article>
  `;
}

function renderSupportRoom(roomId, title, subtitle, detail, footer, propLabel) {
  return `
    <article class="room-card room-card-${escapeHtml(roomId)} room-card-support">
      <div class="room-card-head">
        <div>
          <span class="room-title">${escapeHtml(title)}</span>
          <span class="room-level">NPC ZONE</span>
        </div>
        <span class="room-state status-muted">NPC</span>
      </div>
      <div class="room-badge-row">
        <span class="room-badge">Support Utility</span>
        <span class="artifact-flag">${escapeHtml(propLabel.toUpperCase())}</span>
      </div>
      <div class="support-scene support-scene-${escapeHtml(roomId)}">
        <span class="support-counter"></span>
        <span class="support-crate"></span>
        <span class="support-monitor"></span>
        <span class="support-npc"></span>
      </div>
      <div class="support-room-body">
        <strong>${escapeHtml(subtitle)}</strong>
        <p>${escapeHtml(detail)}</p>
      </div>
      <div class="room-footer">
        <span>${escapeHtml(footer)}</span>
        <span>support</span>
      </div>
    </article>
  `;
}

function renderQuestItem(member, selectedRun) {
  const state = getEmployeeState(member.id, selectedRun?.status);
  const label = {
    active: "LIVE",
    done: "DONE",
    idle: "WAIT",
  }[state] || "WAIT";

  return `
    <div class="quest-item quest-item-${state}">
      <div class="quest-route">
        <strong>${escapeHtml(member.role)}</strong>
        <p class="quest-note">${escapeHtml(`${member.name} | ${member.perk}`)}</p>
      </div>
      <span>${escapeHtml(label)}</span>
    </div>
  `;
}

function renderRosterMember(member, selectedRun) {
  const state = getEmployeeState(member.id, selectedRun?.status);
  const bubble = getEmployeeBubble(member.id, selectedRun, state);
  return `
    <div class="roster-row roster-row-${state}">
      <div class="roster-avatar sprite-${escapeHtml(member.id)}"></div>
      <div class="roster-copy">
        <strong>${escapeHtml(member.name)} <span class="roster-rank">${escapeHtml(member.level)}</span></strong>
        <p>${escapeHtml(member.role)}</p>
      </div>
      <div class="roster-note">
        <span>${escapeHtml(member.zone)}</span>
        <strong>${escapeHtml(bubble)}</strong>
      </div>
    </div>
  `;
}

function renderFlowNode(step, status) {
  const visualState = stepVisualState(step, status);
  return `
    <div class="flow-node flow-node-${visualState}">
      <div class="sprite sprite-${escapeHtml(step.id)}"></div>
      <div class="flow-copy">
        <strong>${escapeHtml(step.label)}</strong>
        <p>${visualState === "active" ? "正在处理" : visualState === "done" ? "已通过" : "待命"}</p>
      </div>
    </div>
  `;
}

function renderEventRow(event) {
  return `
    <div class="event-row">
      <div class="event-row-head">
        <strong>${escapeHtml(event.agent)}</strong>
        <span>${escapeHtml(formatTime(event.timestamp))}</span>
      </div>
      <p>${escapeHtml(event.message)}</p>
    </div>
  `;
}

function getEmployeeState(stepId, status) {
  if (!status) return "idle";
  if (status.current_agent === stepId && status.status === "running") return "active";
  if (status.status === "done") return "done";
  return stepVisualState({ id: stepId, progress: inferProgress(stepId) }, status);
}

function getEmployeeBubble(stepId, selectedRun, employeeState) {
  const agentEvents = (selectedRun?.events || []).filter((event) => event.agent === stepId);
  const latestEvent = agentEvents.at(-1);

  if (employeeState === "active" && latestEvent?.message) {
    return latestEvent.message;
  }

  if (employeeState === "done") {
    return {
      dispatcher: "brief 已派发",
      strategist: "结构方案完成",
      researcher: "研究材料已整理",
      producer: "成稿已写好",
      reviewer: "最终交付通过",
    }[stepId];
  }

  return {
    dispatcher: "在会议室等新需求",
    strategist: "整理下一份方案模板",
    researcher: "浏览资料库待命",
    producer: "打磨文稿格式中",
    reviewer: "准备做最终审校",
  }[stepId];
}

function inferProgress(stepId) {
  return {
    dispatcher: 10,
    strategist: 28,
    researcher: 52,
    producer: 76,
    reviewer: 92,
  }[stepId] || 0;
}

function getEmployeeMeter(stepId, status, employeeState) {
  if (!status) return 16;
  if (employeeState === "done") return 100;
  if (employeeState === "active") {
    return Math.max(36, Math.min(96, status.progress));
  }
  const inferred = inferProgress(stepId);
  return Math.max(12, Math.floor(inferred * 0.55));
}

function renderViews(state) {
  const viewIds = ["board", "control", "artifacts", "market"];
  viewIds.forEach((viewId) => {
    const target = document.getElementById(`view${viewId.charAt(0).toUpperCase()}${viewId.slice(1)}`);
    target.classList.toggle("view-active", viewId === state.currentView);
  });
}

export function renderApp(state) {
  renderPrimaryNav(state);
  renderOfficeNav(state);
  renderHud(state);
  renderFooter(state);
  renderError(state);

  if (state.currentView === "board") {
    renderBoardView(state);
  }

  if (state.currentView === "control") {
    renderControlView(state);
  }

  if (state.currentView === "artifacts") {
    renderArtifactsView(state);
  }

  if (state.currentView === "market") {
    renderMarketView(state);
  }

  renderViews(state);
  document.body.classList.toggle("story-mode", state.currentView === "board");
  syncPixelScrollbars(document);
}
