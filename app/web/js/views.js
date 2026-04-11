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

const STAFFED_OFFICE_IDS = new Set();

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
  aniyaStand: "/static/assets/character/aniya/full-body-002-cutout.png",
};

const STORY_DIALOGUE_CHAR_INTERVAL_MS = 28;
const STORY_SCENE_TRANSITION_MS = 220;

let storyDialogueTimer = null;
let storySceneTransitionPhaseTimer = null;
let storySceneTransitionCleanupTimer = null;

function setInnerHtmlIfChanged(node, html) {
  if (node && node.innerHTML !== html) {
    node.innerHTML = html;
  }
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
      <div class="story-textbox-shell" data-story-dialogue-shell>
        <div class="story-nameplate">阿尼亚</div>
        <div class="story-speech">
          <p data-story-dialogue-text></p>
        </div>
        <div data-story-dialogue-body></div>
        <div class="story-choice-row story-choice-row-hidden" data-story-dialogue-choices></div>
      </div>
    `;
    shell = dialogueSlot.querySelector("[data-story-dialogue-shell]");
  }

  return {
    shell,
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

function renderOfficeStageWithTransition(stageSlot, officeId) {
  if (!stageSlot) {
    return;
  }

  const currentOfficeId = stageSlot.dataset.officeId || "";
  if (!currentOfficeId) {
    setInnerHtmlIfChanged(stageSlot, renderOfficeStage(officeId));
    stageSlot.dataset.officeId = officeId;
    return;
  }

  if (currentOfficeId === officeId) {
    return;
  }

  stopStorySceneTransition();
  stageSlot.classList.remove("story-stage-slot-enter", "story-stage-slot-leave");
  void stageSlot.offsetWidth;
  stageSlot.classList.add("story-stage-slot-leave");

  storySceneTransitionPhaseTimer = window.setTimeout(() => {
    setInnerHtmlIfChanged(stageSlot, renderOfficeStage(officeId));
    stageSlot.dataset.officeId = officeId;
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

function renderOfficeNav(state) {
  refs.officeNavList.innerHTML = OFFICE_DIRECTORY.map((room) => {
    const activeClass = room.id === state.selectedOfficeId ? " office-nav-btn-active" : "";
    const isCoreOffice = OFFICE_TEAM.some((member) => member.id === room.id);
    const badge = STAFFED_OFFICE_IDS.has(room.id)
      ? room.morale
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
  const activeAgent = selectedRun?.status?.current_agent;
  const activeMember = OFFICE_TEAM.find((member) => member.id === activeAgent);

  refs.footerOffice.textContent = selectedOffice?.label || "-";
  refs.footerMission.textContent = compactText(selectedRun?.request?.topic || selectedRun?.status?.job_id || "-", 28);
  refs.footerAgent.textContent = activeMember?.name || activeAgent || "-";
  refs.footerRefresh.textContent = state.lastRefreshedAt ? formatTime(state.lastRefreshedAt) : "-";
}

function renderBoardView(state) {
  ensureBoardShell();

  const stageSlot = refs.viewBoard.querySelector("[data-board-stage-slot]");
  const dialogueSlot = refs.viewBoard.querySelector("[data-board-dialogue-slot]");

  if (stageSlot?.dataset.officeId !== state.selectedOfficeId) {
    renderOfficeStageWithTransition(stageSlot, state.selectedOfficeId);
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
  const preferredPanel = state.openTaskPanelId || (selectedRun ? "mission" : "recruit");

  const panels = {
    mission: { label: "当前委托", body: "" },
    recruit: { label: "人员招募", body: "" },
    queue: { label: "任务列表", body: "" },
    compose: {
      label: "新建委托",
      body: `<div class="story-compose-box">${renderCreateForm(state.isSubmitting)}</div>`,
    },
    feed: { label: "运行日志", body: "" },
    report: { label: "最终报告", body: "" },
    rooms: { label: "房间切换", body: "" },
  };

  return panels[preferredPanel] ? { id: preferredPanel, ...panels[preferredPanel] } : { id: "recruit", ...panels.recruit };
}

function buildStoryDialogueModel(state) {
  const dialoguePanel = resolveDialoguePanel(state);
  const dialogueText = getDialogueText(state, getSelectedOffice(state.selectedOfficeId), dialoguePanel.id);

  return {
    panelId: dialoguePanel.id,
    text: dialogueText,
    body: dialoguePanel.body || "",
    choices: renderDialogueChoices(state, dialoguePanel.id),
  };
}

function buildStoryDialogueAnimationKey(state, panelId) {
  return [state.selectedOfficeId, panelId, state.selectedJobId || "none"].join("::");
}

function renderStoryDialogue(state, dialogueSlot) {
  const model = buildStoryDialogueModel(state);
  const { shell, textNode, bodyNode, choicesNode } = ensureStoryDialogueShell(dialogueSlot);
  if (!shell || !textNode || !bodyNode || !choicesNode) {
    return;
  }

  setInnerHtmlIfChanged(bodyNode, model.body);
  setInnerHtmlIfChanged(choicesNode, model.choices);

  const nextAnimationKey = buildStoryDialogueAnimationKey(state, model.panelId);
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

function renderDialogueChoices(state, panelId) {
  const selectedRun = state.selectedRun;
  if (panelId === "rooms") {
    return [
      ...OFFICE_DIRECTORY.map((room) => ({
        label: room.name,
        attrs: `data-office-id="${room.id}"`,
      })),
      {
        label: selectedRun ? "回到汇报" : "回到招募",
        attrs: `data-task-panel-id="${selectedRun ? "mission" : "recruit"}"`,
      },
    ]
      .map((choice) => {
        const activeClass = choice.attrs.includes(`"${state.selectedOfficeId}"`) ? " story-choice-btn-active" : "";
        return `<button type="button" class="story-choice-btn${activeClass}" ${choice.attrs}>${escapeHtml(choice.label)}</button>`;
      })
      .join("");
  }

  if (panelId === "queue") {
    const runChoices = state.runs.slice(0, 5).map((run) => ({
      label: compactText(run.topic || run.job_id, 14),
      attrs: `data-job-id="${run.job_id}"`,
    }));
    const choices = [
      ...runChoices,
      {
        label: selectedRun ? "回到汇报" : "回去",
        attrs: `data-task-panel-id="${selectedRun ? "mission" : "recruit"}"`,
      },
    ];
    return choices
      .map((choice) => `<button type="button" class="story-choice-btn" ${choice.attrs}>${escapeHtml(choice.label)}</button>`)
      .join("");
  }

  if (panelId === "compose") {
    const fallbackPanel = selectedRun ? "mission" : "recruit";
    return `
      <button type="button" class="story-choice-btn" data-task-panel-id="${fallbackPanel}">先不发</button>
      <button type="button" class="story-choice-btn" data-task-panel-id="rooms">换个房间</button>
    `;
  }

  const choices = [];

  if (!selectedRun) {
    choices.push({ label: "先招 CEO", attrs: 'data-action="open-recruit-ceo"' });
    choices.push({ label: "看招募", attrs: 'data-task-panel-id="recruit"' });
    choices.push({ label: "发布委托", attrs: 'data-task-panel-id="compose"' });
    choices.push({ label: "换个房间", attrs: 'data-task-panel-id="rooms"' });
  } else {
    choices.push({ label: "听你汇报", attrs: 'data-task-panel-id="mission"' });
    choices.push({ label: "看最近委托", attrs: 'data-task-panel-id="queue"' });
    choices.push({
      label: selectedRun.status?.status === "done" ? "看报告" : "看日志",
      attrs: selectedRun.status?.status === "done" ? 'data-task-panel-id="report"' : 'data-task-panel-id="feed"',
    });
    choices.push({ label: "再开一单", attrs: 'data-task-panel-id="compose"' });
    choices.push({ label: "换个房间", attrs: 'data-task-panel-id="rooms"' });
  }

  return choices
    .map((choice) => {
      const activeClass = choice.attrs.includes(`"${panelId}"`) ? " story-choice-btn-active" : "";
      return `<button type="button" class="story-choice-btn${activeClass}" ${choice.attrs}>${escapeHtml(choice.label)}</button>`;
    })
    .join("");
}

function getDialogueText(state, selectedOffice, panelId) {
  const selectedRun = state.selectedRun;
  const officeLabel = selectedOffice.label;
  const isCoreOffice = OFFICE_TEAM.some((member) => member.id === selectedOffice.id);
  const latestEvents = (selectedRun?.events || []).slice(-2);
  const reportExcerpt = compactText((selectedRun?.result?.report_markdown || "").replace(/\s+/g, " "), 100);

  if (!selectedRun) {
    if (panelId === "compose") {
      return "老板，把这次想做的事情写在下面就行。先简单一点，我会把它记成工作室的第一批委托。";
    }
    if (panelId === "recruit") {
      return "现在整间工作室都还是空的，我先替你盯 CEO。总裁办坐稳之后，别的岗位我再一间一间帮你补。";
    }
    if (panelId === "queue") {
      return state.runs.length ? `现在手里一共有 ${state.runs.length} 单。你点下面的名字，我就切过去给你讲。` : "现在还没有委托。你想的话，可以直接发第一单。";
    }
    if (panelId === "rooms") {
      return `现在先带你看看 ${officeLabel}。你想换地方的话，点下面的房间名就行。`;
    }
    if (selectedOffice.id === "dispatcher") {
      return "总裁办现在还是空着的。我先替你物色 CEO，等他入职了，这家公司才算真正开张。";
    }
    if (isCoreOffice) {
      return `${officeLabel} 现在还没有人。等 CEO 到位之后，我就会开始替你招这个房间的第一位员工。`;
    }
    return `${officeLabel} 先空着没关系，我会一边替你招 CEO，一边帮你把这些房间慢慢填满。`;
  }

  const activeAgent = selectedRun.status?.current_agent;
  const activeMember = OFFICE_TEAM.find((member) => member.id === activeAgent);
  const progress = selectedRun.status?.progress || 0;

  if (panelId === "mission") {
    return activeMember
      ? `老板，这单叫《${selectedRun.request?.topic || selectedRun.status?.job_id}》。现在进度大概 ${progress}% ，主要是 ${activeMember.name} 在处理 ${selectedRun.status?.current_step || "当前步骤"}。`
      : `老板，这单叫《${selectedRun.request?.topic || selectedRun.status?.job_id}》。我还在继续盯进度。`;
  }
  if (panelId === "queue") {
    return "最近的委托都在这里。你点名字，我就切过去给你讲那一单。";
  }
  if (panelId === "compose") {
    return "要开新单也行。你把主题和目标写给我，我会直接替你挂出去。";
  }
  if (panelId === "recruit") {
    return "委托在跑也不耽误招人。我先把空缺岗位挂着，等你点头就继续把团队补齐。";
  }
  if (panelId === "report") {
    return reportExcerpt
      ? `这单已经出结果了。我先念给你听重点摘要：${reportExcerpt}`
      : "这单已经出结果了，不过报告还没整理出可念的摘要。";
  }
  if (panelId === "feed") {
    if (latestEvents.length) {
      return `最近两条动静是：${latestEvents.map((event) => `${event.agent} 说“${compactText(event.message, 24)}”`).join("；")}。`;
    }
    return "你要看过程也行，不过这单暂时还没有新的现场记录。";
  }
  if (panelId === "rooms") {
    return `现在你在 ${officeLabel}。想换房间的话，直接点下面的名字，我马上带你过去。`;
  }

  return `${officeLabel} 这边我会继续盯着，老板只要选下一步想看的内容就行。`;
}

function renderOfficeStage(selectedOfficeId) {
  const selectedOffice = getSelectedOffice(selectedOfficeId);
  const sceneSrc = OFFICE_SCENE_SRC[selectedOfficeId] || OFFICE_SCENE_SRC.dispatcher;

  return `
    <div class="story-scene-shell">
      <div class="story-scene-image">
        <img src="${sceneSrc}" alt="${escapeHtml(selectedOffice.label)}" class="story-scene-bg" />
        <div class="story-scene-dim"></div>
        <div class="story-scene-ui">
          <div class="story-room-label">${escapeHtml(selectedOffice.label)}</div>
        </div>
      </div>
      <img src="${CHARACTER_ASSET_SRC.aniyaStand}" alt="看板娘阿尼亚" class="story-scene-character" />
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

function renderMissionPanel(selectedRun) {
  const request = selectedRun.request || {};
  const status = selectedRun.status || {};
  const progress = `${status.progress || 0}%`;
  const updatedAt = formatTime(status.updated_at);

  return `
    <div class="story-brief-list">
      <div class="story-brief-row">
        <span>委托</span>
        <strong>${escapeHtml(compactText(request.topic || status.job_id || "-", 22))}</strong>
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

function renderRunQueue(runs, selectedJobId) {
  if (!runs.length) {
    return '<div class="story-brief-empty">现在还没有任务。</div>';
  }

  return `
      <div class="story-queue-list">
      ${runs
        .slice(0, 4)
        .map((run) => {
          const activeClass = run.job_id === selectedJobId ? " story-queue-item-active" : "";
          return `
            <button type="button" class="story-queue-item${activeClass}" data-job-id="${escapeHtml(run.job_id)}">
              <strong>${escapeHtml(compactText(run.topic || run.job_id, 24))}</strong>
              <span>${escapeHtml(statusLabel(run.status))} · ${escapeHtml(formatTime(run.updated_at))}</span>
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
        <span>委托主题</span>
        <input id="topic" name="topic" placeholder="例如：先做一个 CEO 招募方案" required />
      </label>
      <label>
        <span>你想达成什么</span>
        <textarea id="businessGoal" name="business_goal" rows="2" placeholder="例如：给我一份能马上执行的步骤表" required></textarea>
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
        <button type="submit" id="submitButton" class="pixel-btn pixel-btn-primary">${isSubmitting ? "正在发单..." : "发布委托"}</button>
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

function renderReportPanel(selectedRun) {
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
  const viewIds = ["board", "control", "artifacts"];
  viewIds.forEach((viewId) => {
    const target = document.getElementById(`view${viewId.charAt(0).toUpperCase()}${viewId.slice(1)}`);
    target.classList.toggle("view-active", viewId === state.currentView);
  });
}

export function renderApp(state) {
  renderOfficeNav(state);
  renderHud(state);
  renderFooter(state);
  renderError(state);
  renderBoardView(state);
  renderControlView(state);
  renderArtifactsView(state);
  renderViews(state);
  document.body.classList.toggle("story-mode", state.currentView === "board");
  syncPixelScrollbars(document);
}
