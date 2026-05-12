const targetAreas = ["臀腿", "背薄", "肩颈", "核心", "体态改善"];
const durations = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
const bodyLimitOptions = ["左右不平衡", "骨盆前倾", "左肩胛受限", "右肩胛受限", "颈椎不适", "腰椎不适", "膝关节不适", "髋关节受限", "足弓塌陷", "圆肩驼背"];
const goalOptions = ["增肌", "减脂", "塑形", "力量提升", "体态改善", "减少代偿", "运动表现", "健康管理"];
const ruleOptions = ["动作质量优先", "不盲目加重", "有不适先降强度", "充分热身", "组间充分休息", "感受肌肉发力", "控制离心阶段", "避免借力代偿"];
const sensitiveOptions = ["颈椎", "腰椎", "肩关节", "膝关节", "髋关节", "手腕", "肘关节"];
const channelOptions = ["Bark", "Telegram", "Email"];

const levelOptions = [
  ["beginner", "新手", "刚开始训练，需要更清晰的动作和强度控制"],
  ["intermediate_light", "初级进阶", "熟悉常见器械，但训练安排还不稳定"],
  ["intermediate", "中级", "能稳定完成训练，开始关注递进和细节"],
  ["advanced", "高级", "有系统训练经验，需要更精细的负荷管理"]
];

const typeLabelMap = {
  activation: "激活",
  main_lift: "复合",
  accessory: "辅助",
  unilateral: "单侧",
  core: "核心",
  mobility: "拉伸",
  stretch: "拉伸"
};

const state = {
  profile: null,
  history: [],
  exercises: [],
  reminders: [],
  currentPlan: null,
  currentPage: "profilePage",
  selectedHistoryTarget: "全部",
  reminderEnabled: true,
  selectedChannel: "Bark"
};

const $ = (id) => document.getElementById(id);

bootstrap();

async function bootstrap() {
  hydrateStaticControls();
  bindNavigation();
  bindActions();

  const [profile, history, exercises, barkConfig, reminders] = await Promise.all([
    getJson("/api/profile"),
    getJson("/api/history"),
    getJson("/api/exercises"),
    safeGetJson("/api/bark-config", { base_url: "" }),
    safeGetJson("/api/reminders", [])
  ]);

  state.profile = profile;
  state.history = history;
  state.exercises = exercises;
  state.reminders = reminders;
  $("barkUrlInput").value = barkConfig.base_url || "";

  renderProfile();
  renderHistory();
  renderReminderPage();
  updateFeedbackState();
}

function hydrateStaticControls() {
  $("targetAreaSelect").innerHTML = targetAreas.map((item) => `<option value="${item}">${item}</option>`).join("");
  $("durationSelect").innerHTML = durations.map((item) => `<option value="${item}">${item}分钟</option>`).join("");
  $("durationSelect").value = "40";
  $("startTimeInput").value = "19:30";

  $("targetQuickTags").innerHTML = targetAreas
    .map((item, index) => `<button class="quick-pill ${index === 0 ? "active" : ""}" type="button" data-target="${item}">${item}</button>`)
    .join("");

  $("historyFilterTags").innerHTML = ["全部", ...targetAreas]
    .map((item, index) => `<button class="filter-pill ${index === 0 ? "active" : ""}" type="button" data-filter="${item}">${item}</button>`)
    .join("");

  $("channelCards").innerHTML = channelOptions
    .map((item) => `<button class="channel-card ${item === "Bark" ? "active" : ""}" type="button" data-channel="${item}"><strong>${item}</strong><span>${channelHint(item)}</span></button>`)
    .join("");

  document.querySelectorAll(".quick-pill").forEach((button) => {
    button.addEventListener("click", () => {
      $("targetAreaSelect").value = button.dataset.target;
      syncPlanTextarea();
      setActiveWithin("targetQuickTags", button);
    });
  });

  document.querySelectorAll(".filter-pill").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedHistoryTarget = button.dataset.filter;
      setActiveWithin("historyFilterTags", button);
      renderHistory();
    });
  });

  document.querySelectorAll(".channel-card").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedChannel = button.dataset.channel;
      setActiveWithin("channelCards", button);
      $("barkConfigPanel").classList.toggle("hidden", state.selectedChannel !== "Bark");
      updateReminderButtonState();
    });
  });

  ["targetAreaSelect", "durationSelect", "startTimeInput"].forEach((id) => $(id).addEventListener("change", syncPlanTextarea));
  syncPlanTextarea();
}

function bindNavigation() {
  document.querySelectorAll(".tab-button, .page-jump, .back-button").forEach((button) => {
    button.addEventListener("click", () => switchPage(button.dataset.page));
  });
}

function bindActions() {
  $("saveProfileBtn").addEventListener("click", handleSaveProfile);
  $("generateBtn").addEventListener("click", handleGeneratePlan);
  $("saveFeedbackBtn").addEventListener("click", handleSaveFeedback);
  $("reminderToggle").addEventListener("click", () => {
    state.reminderEnabled = !state.reminderEnabled;
    $("reminderToggle").classList.toggle("is-on", state.reminderEnabled);
    updateReminderButtonState();
  });
  $("saveBarkBtn").addEventListener("click", handleSaveBark);
  $("createReminderBtn").addEventListener("click", handleCreateReminder);
}

function switchPage(pageId) {
  if (!pageId) return;
  state.currentPage = pageId;
  document.querySelectorAll(".app-page").forEach((page) => page.classList.toggle("active", page.id === pageId));
  document.querySelectorAll(".tab-button").forEach((button) => button.classList.toggle("active", button.dataset.page === pageId));
  if (pageId === "historyPage") renderHistory();
  if (pageId === "reminderPage") renderReminderPage();
}

function setActiveWithin(containerId, activeButton) {
  $(containerId).querySelectorAll("button").forEach((button) => button.classList.toggle("active", button === activeButton));
}

function renderProfile() {
  const profile = state.profile || {};
  const level = profile.training_level || "intermediate_light";
  const selectedLimits = new Set((profile.body_limits || []).map((item) => item.issue || item));
  const selectedGoals = new Set(profile.goals || []);
  const selectedRules = new Set([...(profile.training_rules || []), ...(profile.training_bottom_lines || [])]);
  const selectedSensitive = new Set((profile.sensitive_areas || []).map(normalizeSensitiveArea));

  $("trainingLevelOptions").innerHTML = levelOptions
    .map(([value, label, description]) => `
      <button class="radio-option ${value === level ? "active" : ""}" type="button" data-level="${value}">
        <span class="radio-dot"></span>
        <span><strong>${label}</strong><span>${description}</span></span>
      </button>
    `)
    .join("");

  $("trainingLevelOptions").querySelectorAll(".radio-option").forEach((button) => {
    button.addEventListener("click", () => {
      $("trainingLevelOptions").querySelectorAll(".radio-option").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
    });
  });

  renderTagGroup("bodyLimitTags", bodyLimitOptions, selectedLimits, "warning");
  renderTagGroup("goalTags", goalOptions, selectedGoals, "success");
  renderTagGroup("ruleTags", ruleOptions, selectedRules, "info");
  renderTagGroup("sensitiveAreaTags", sensitiveOptions, selectedSensitive, "danger");
  updateBodyLimitCount();
}

function renderTagGroup(containerId, options, selectedSet, tone) {
  $(containerId).innerHTML = options
    .map((item) => `<button class="tag-pill ${tone} ${selectedSet.has(item) ? "active" : ""}" type="button" data-value="${item}">${item}</button>`)
    .join("");
  $(containerId).querySelectorAll(".tag-pill").forEach((button) => {
    button.addEventListener("click", () => {
      button.classList.toggle("active");
      if (containerId === "bodyLimitTags") updateBodyLimitCount();
    });
  });
}

function updateBodyLimitCount() {
  const count = getActiveTagValues("bodyLimitTags").length;
  $("bodyLimitCount").textContent = `已选择 ${count} 项身体限制`;
}

async function handleSaveProfile() {
  const selectedLevel = $("trainingLevelOptions").querySelector(".radio-option.active")?.dataset.level || "intermediate_light";
  const bodyLimits = getActiveTagValues("bodyLimitTags").map((issue) => ({
    issue,
    description: buildBodyLimitDescription(issue),
    constraint_level: "medium"
  }));

  const payload = {
    training_level: selectedLevel,
    body_limits: bodyLimits,
    goals: getActiveTagValues("goalTags"),
    training_rules: getActiveTagValues("ruleTags"),
    sensitive_areas: getActiveTagValues("sensitiveAreaTags")
  };

  state.profile = await postJson("/api/profile", payload);
  $("profileStatus").textContent = "已保存 ✓";
  setTimeout(() => ($("profileStatus").textContent = ""), 2200);
}

function getActiveTagValues(containerId) {
  return [...$(containerId).querySelectorAll(".tag-pill.active")].map((button) => button.dataset.value);
}

function buildBodyLimitDescription(issue) {
  const descriptions = {
    左右不平衡: "训练中左右发力感不均，需要优先控制稳定性。",
    骨盆前倾: "髋伸和下肢动作需要减少腰部代偿。",
    左肩胛受限: "拉类和肩部动作需要先做肩胛控制。",
    右肩胛受限: "拉类和肩部动作需要先做肩胛控制。",
    颈椎不适: "避免高压力耸肩和颈部紧张。",
    腰椎不适: "避免腰部代偿，优先选择稳定动作。",
    膝关节不适: "下肢动作需要控制膝关节压力。",
    髋关节受限: "训练前后保留髋部活动度。",
    足弓塌陷: "站姿动作关注足底稳定。",
    圆肩驼背: "优先加入胸椎伸展和肩胛控制。"
  };
  return descriptions[issue] || "训练时需要控制强度。";
}

function normalizeSensitiveArea(value) {
  if (value === "腰部") return "腰椎";
  if (value === "颈部") return "颈椎";
  if (value === "左肩胛") return "肩关节";
  if (value === "髋部") return "髋关节";
  return value;
}

function syncPlanTextarea() {
  const target = $("targetAreaSelect").value;
  const duration = $("durationSelect").value;
  const startTime = $("startTimeInput").value;
  if (!$("queryInput").dataset.touched) {
    $("queryInput").value = `我今天有 ${duration} 分钟，想练${target}${startTime ? `，${startTime} 开始` : ""}。`;
  }
  document.querySelectorAll(".quick-pill").forEach((button) => button.classList.toggle("active", button.dataset.target === target));
}

$("queryInput").addEventListener("input", () => {
  $("queryInput").dataset.touched = "true";
});

async function handleGeneratePlan() {
  const button = $("generateBtn");
  const query = $("queryInput").value.trim();
  clearErrors();
  button.disabled = true;
  button.textContent = "生成中...";

  try {
    let parsed = null;
    let payload = {};
    if (query) {
      parsed = await postJson("/api/parse-query", { query });
      renderParseHint(parsed);
      payload = {
        duration_minutes: parsed.duration_minutes || Number($("durationSelect").value),
        target_area: parsed.target_area || $("targetAreaSelect").value,
        start_time: parsed.start_time || $("startTimeInput").value || null
      };
    } else {
      payload = {
        duration_minutes: Number($("durationSelect").value),
        target_area: $("targetAreaSelect").value,
        start_time: $("startTimeInput").value || null
      };
    }

    const errors = validatePlanPayload(payload);
    if (errors.length) {
      renderErrors(errors);
      return;
    }

    state.currentPlan = await postJson("/api/training-plans", payload);
    renderPlan(state.currentPlan);
    updateFeedbackState();
    renderReminderPage();
  } catch (error) {
    renderErrors([error.message || "生成失败，请稍后重试。"]);
  } finally {
    button.disabled = false;
    button.textContent = "立即生成计划";
  }
}

function validatePlanPayload(payload) {
  const errors = [];
  if (!payload.target_area) errors.push("没识别到目标部位，请从 5 类中选 1 类。");
  if (!payload.duration_minutes) errors.push("没识别到训练时长，请补充今天有多少分钟。");
  if (payload.duration_minutes > 90) errors.push("当前 Demo 推荐 10-90 分钟。");
  if (payload.duration_minutes < 10) errors.push("当前 Demo 最少支持 10 分钟训练时长。");
  return errors;
}

function renderErrors(errors) {
  $("errorBox").innerHTML = errors.map((item) => `<div>${item}</div>`).join("");
  $("errorBox").classList.remove("hidden");
}

function clearErrors() {
  $("errorBox").classList.add("hidden");
  $("errorBox").innerHTML = "";
}

function renderParseHint(parsed) {
  const parts = [
    parsed.duration_minutes ? `识别时长：${parsed.duration_minutes} 分钟` : "未识别到训练时长",
    parsed.target_area ? `识别目标：${parsed.target_area}` : "未识别到目标部位",
    parsed.start_time ? `识别开始时间：${parsed.start_time}` : "未识别到开始时间"
  ];
  $("parseHint").textContent = parts.join(" · ");
}

function renderPlan(plan) {
  $("planResult").classList.remove("hidden");
  $("summaryTarget").textContent = plan.target_area;
  $("summaryDuration").textContent = `${plan.estimated_duration_minutes}分钟`;
  $("summaryStart").textContent = plan.start_time || "未填写";
  $("summaryReminder").textContent = plan.reminder_time || "补充开始时间后可设置";
  $("planReason").textContent = plan.plan_reason;
  $("safetyNotice").textContent = plan.safety_note;

  $("planItems").innerHTML = plan.exercises.map(renderExerciseCard).join("");
  $("pushStatusStrip").classList.add("hidden");
  switchPage("planPage");
}

function renderExerciseCard(item) {
  const typeClass = `type-${item.type}`;
  return `
    <article class="exercise-card">
      <div class="exercise-head">
        <div class="exercise-title">
          <span class="order-badge">${String(item.order).padStart(2, "0")}</span>
          <div>
            <h3>${item.name}</h3>
            <p class="muted">${item.reason || ""}</p>
          </div>
        </div>
        <span class="type-badge ${typeClass}">${typeLabelMap[item.type] || item.type}</span>
      </div>
      <div class="metric-grid">
        <div><span>重量</span><strong>${item.weight}</strong></div>
        <div><span>组数</span><strong>${item.sets}组</strong></div>
        <div><span>次数</span><strong>${item.reps}</strong></div>
        <div><span>休息</span><strong>${item.rest_seconds}s</strong></div>
      </div>
      <p class="muted">辅助激活：${item.based_on_last_log ? "已参考上次反馈" : "按当前档案生成"} · 预计 ${item.estimated_minutes} 分钟</p>
    </article>
  `;
}

function updateFeedbackState() {
  const hasPlan = Boolean(state.currentPlan);
  $("feedbackEmptyState").classList.toggle("hidden", hasPlan);
  $("feedbackContent").classList.toggle("hidden", !hasPlan);
  $("saveFeedbackBtn").disabled = !hasPlan;
  if (hasPlan) renderFeedbackForm();
}

function renderFeedbackForm() {
  const plan = state.currentPlan;
  $("feedbackTarget").textContent = plan.target_area;
  $("feedbackCount").textContent = `${plan.exercises.length} 个`;
  $("actualDurationInput").value = plan.estimated_duration_minutes;

  $("feedbackItems").innerHTML = plan.exercises
    .map((item) => `
      <article class="feedback-card" data-exercise-id="${item.exercise_id}">
        <h3>${item.order}. ${item.name}</h3>
        <p class="muted">计划：${item.weight} × ${item.sets}组</p>
        <div class="status-row" data-field="completed">
          ${["完成", "部分完成", "跳过"].map((value, index) => `<button class="status-pill ${index === 0 ? "active" : ""}" type="button" data-value="${value}">${value}</button>`).join("")}
        </div>
        <div class="feedback-grid">
          <label>实际重量(kg)<input class="actual-weight" type="text" value="${item.weight}" /></label>
          <label>实际组数<input class="actual-sets" type="number" min="0" value="${item.sets}" /></label>
          <label class="wide">实际次数<input class="actual-reps" type="text" value="${item.reps}" /></label>
        </div>
        <div class="intensity-row" data-field="intensity">
          ${["太轻", "刚好", "太重"].map((value, index) => `<button class="status-pill ${index === 1 ? "active" : ""}" type="button" data-value="${value}">${value}</button>`).join("")}
        </div>
        <label class="wide">主观反馈<textarea class="feedback-text" rows="3" placeholder="例如：发力感很好..."></textarea></label>
      </article>
    `)
    .join("");

  $("feedbackItems").querySelectorAll(".status-row, .intensity-row").forEach((group) => {
    group.querySelectorAll(".status-pill").forEach((button) => {
      button.addEventListener("click", () => {
        group.querySelectorAll(".status-pill").forEach((item) => item.classList.remove("active"));
        button.classList.add("active");
      });
    });
  });
}

async function handleSaveFeedback() {
  if (!state.currentPlan) return;
  const cards = [...$("feedbackItems").querySelectorAll(".feedback-card")];
  const exerciseFeedback = cards.map((card, index) => {
    const planItem = state.currentPlan.exercises[index];
    const completed = card.querySelector('[data-field="completed"] .active')?.dataset.value || "完成";
    const intensity = card.querySelector('[data-field="intensity"] .active')?.dataset.value || "刚好";
    const text = card.querySelector(".feedback-text").value.trim();
    return {
      exercise_id: planItem.exercise_id,
      exercise_name: planItem.name,
      planned_sets: planItem.sets,
      actual_sets: Number(card.querySelector(".actual-sets").value || 0),
      planned_reps: planItem.reps,
      actual_reps: card.querySelector(".actual-reps").value.trim(),
      planned_weight: planItem.weight,
      actual_weight: card.querySelector(".actual-weight").value.trim(),
      completed,
      feedback: [intensity, text].filter(Boolean).join("；")
    };
  });

  const saved = await postJson("/api/workout-feedback", {
    target_area: state.currentPlan.target_area,
    planned_duration_minutes: state.currentPlan.duration_minutes,
    actual_duration_minutes: Number($("actualDurationInput").value || state.currentPlan.estimated_duration_minutes),
    start_time: state.currentPlan.start_time,
    overall_feedback: $("overallFeedbackInput").value.trim(),
    exercise_feedback: exerciseFeedback
  });

  $("feedbackStatus").textContent = "反馈已提交，下一次计划会参考本次记录。";
  state.history = await getJson("/api/history");
  renderHistory();
  return saved;
}

function renderHistory() {
  const target = state.selectedHistoryTarget;
  const sessions = target === "全部" ? state.history : state.history.filter((item) => item.target_area === target);
  renderHistoryStats(sessions, target);
  renderExerciseAnalysis(sessions);

  $("historyList").innerHTML = sessions.length
    ? sessions.map(renderHistoryCard).join("")
    : `<article class="empty-state"><p>这个筛选下还没有训练记录。</p></article>`;

  $("historyList").querySelectorAll(".history-card").forEach((card) => {
    card.querySelector(".secondary-button").addEventListener("click", () => {
      card.querySelector(".history-details").classList.toggle("hidden");
    });
  });
}

function renderHistoryStats(sessions, target) {
  $("historyStats").classList.toggle("hidden", target === "全部");
  if (target === "全部") return;
  const exerciseCount = sessions.reduce((sum, session) => sum + session.exercises.length, 0);
  const completedCount = sessions.reduce((sum, session) => sum + session.exercises.filter((item) => item.actual_sets > 0).length, 0);
  const completion = exerciseCount ? Math.round((completedCount / exerciseCount) * 100) : 0;
  $("historyStats").innerHTML = `
    <div><strong>${sessions.length}</strong><span class="muted">训练次数</span></div>
    <div><strong>${completion}%</strong><span class="muted">完成率</span></div>
    <div><strong>${exerciseCount}</strong><span class="muted">动作数</span></div>
  `;
}

function renderExerciseAnalysis(sessions) {
  const map = new Map();
  sessions.forEach((session) => {
    session.exercises.forEach((exercise) => {
      const item = map.get(exercise.exercise_name) || { name: exercise.exercise_name, count: 0, latest: exercise };
      item.count += 1;
      item.latest = exercise;
      map.set(exercise.exercise_name, item);
    });
  });

  const analyses = [...map.values()].slice(0, 4);
  $("exerciseAnalysis").innerHTML = analyses.length
    ? analyses.map((item) => {
        const advice = classifyAdvice(item.latest.next_adjustment || "");
        return `
          <article class="analysis-card ${advice.className}">
            <div class="analysis-head">
              <div><h3>${item.name}</h3><p class="muted">累计 ${item.count} 次 · 最近 ${item.latest.actual_weight || "无重量"}</p></div>
              <span class="advice-badge">${advice.label}</span>
            </div>
            <div class="analysis-details">
              <p>${item.latest.next_adjustment || "下次先维持当前安排。"}</p>
              <p class="muted">常见反馈：${item.latest.feedback || "暂无"}</p>
            </div>
          </article>
        `;
      }).join("")
    : "";
}

function classifyAdvice(text) {
  if (/停止|替换|高风险/.test(text)) return { label: "停止/替换", className: "stop" };
  if (/降|减少/.test(text)) return { label: "降重", className: "reduce" };
  if (/加重|加量|递进/.test(text)) return { label: "加重", className: "" };
  return { label: "维持", className: "" };
}

function renderHistoryCard(session) {
  return `
    <article class="history-card">
      <div class="history-head">
        <div>
          <h3>${session.date} · ${session.target_area}</h3>
          <p class="muted">${session.exercises.length} 个动作 · ${session.actual_duration_minutes || "-"} 分钟</p>
        </div>
        <button class="secondary-button" type="button">展开</button>
      </div>
      <div class="history-details hidden">
        <p>${session.session_feedback || "无整体反馈"}</p>
        ${session.exercises.map((item) => `
          <div class="history-exercise">
            <strong>${item.exercise_name}</strong>
            <p class="muted">${item.actual_weight || "无重量"} · ${item.actual_sets}组 · ${item.actual_reps}</p>
            <p>${item.next_adjustment || "下次先维持。"}</p>
          </div>
        `).join("")}
      </div>
    </article>
  `;
}

function renderReminderPage() {
  const plan = state.currentPlan;
  $("todayReminderCard").innerHTML = plan
    ? `
      <div class="reminder-head"><h2>今日训练提醒</h2><span class="type-badge type-main_lift">${plan.target_area}</span></div>
      <div class="today-grid">
        <div><span class="muted">开始时间</span><strong>${plan.start_time || "未填写"}</strong></div>
        <div><span class="muted">提醒时间</span><strong>${plan.reminder_time || "未设置"}</strong></div>
      </div>
      <p>${plan.reminder_message || "补充开始时间后可创建提醒。"}</p>
    `
    : `<div class="empty-state"><p>生成今日计划后，这里会显示提醒预览。</p><button class="primary-button page-jump" type="button" data-page="planPage">去生成计划</button></div>`;

  $("todayReminderCard").querySelectorAll(".page-jump").forEach((button) => button.addEventListener("click", () => switchPage(button.dataset.page)));
  updateReminderButtonState();
  renderReminderHistory();
}

function updateReminderButtonState() {
  const plan = state.currentPlan;
  $("createReminderBtn").disabled = !plan || !plan.start_time || !state.reminderEnabled || state.selectedChannel !== "Bark";
}

function renderReminderHistory() {
  $("reminderHistory").innerHTML = state.reminders.length
    ? state.reminders.slice().reverse().map((item) => `
      <article class="reminder-item">
        <div class="reminder-head">
          <strong>${item.reminder_time} 提醒</strong>
          <span class="advice-badge">${item.status}</span>
        </div>
        <p class="muted">${item.message || "训练提醒"} · ${item.channel}</p>
      </article>
    `).join("")
    : "";
}

async function handleSaveBark() {
  const baseUrl = $("barkUrlInput").value.trim();
  await postJson("/api/bark-config", { base_url: baseUrl });
  $("barkStatus").textContent = baseUrl ? "Bark URL 已保存。" : "已清空，后续将使用模拟提醒。";
  setTimeout(() => ($("barkStatus").textContent = ""), 2200);
}

async function handleCreateReminder() {
  if (!state.currentPlan) return;
  if (!state.currentPlan.start_time || !state.currentPlan.reminder_time) {
    $("reminderStatus").textContent = "请先生成包含开始时间的训练计划。";
    return;
  }

  $("createReminderBtn").disabled = true;
  $("reminderStatus").textContent = "正在创建提醒...";

  try {
    const reminder = await postJson("/api/reminders", {
      plan_id: state.currentPlan.plan_id,
      start_time: state.currentPlan.start_time,
      reminder_time: state.currentPlan.reminder_time,
      channel: "bark",
      destination: $("barkUrlInput").value.trim(),
      message: state.currentPlan.reminder_message
    });
    state.reminders = await safeGetJson("/api/reminders", [reminder]);
    $("pushStatusStrip").classList.remove("hidden");
    $("pushStatusText").textContent = reminder.delivery_mode === "simulated" ? "模拟提醒已创建" : `Bark 提醒已创建`;
    $("reminderStatus").textContent = reminder.delivery_mode === "simulated" ? "未配置 Bark，已按 Demo 模拟创建提醒。" : `提醒已创建，将在 ${reminder.reminder_time} 发送。`;
    renderReminderHistory();
  } catch (error) {
    $("reminderStatus").textContent = error.message || "提醒创建失败。";
  } finally {
    updateReminderButtonState();
  }
}

function channelHint(channel) {
  if (channel === "Bark") return "iOS 推送";
  if (channel === "Telegram") return "后续扩展";
  return "邮件提醒";
}

async function getJson(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "请求失败");
  return data;
}

async function safeGetJson(url, fallback) {
  try {
    return await getJson(url);
  } catch (error) {
    return fallback;
  }
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || data.detail || "请求失败");
  return data;
}
