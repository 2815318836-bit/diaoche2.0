const payload = window.QUESTION_BANK || { meta: {}, questions: [] };
const bank = Array.isArray(payload.questions) ? payload.questions : [];
const typeMeta = {
  single: { label: "选择题", short: "选择" },
  fill: { label: "填空题", short: "填空" },
};
const typeOrder = ["single", "fill"];
const wrongStorageKey = "shuntingRandomQuiz2WrongBook.v1";

const state = {
  view: "home",
  session: [],
  sessionTitle: "",
  index: 0,
  answers: {},
  records: [],
  stats: { correct: 0, wrong: 0 },
  reviewFilter: "all",
};

const els = {
  totalCount: document.querySelector("#totalCount"),
  wrongCount: document.querySelector("#wrongCount"),
  mainPanel: document.querySelector("#mainPanel"),
};

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function questionKey(question) {
  return question.id;
}

function findQuestion(id) {
  return bank.find((question) => question.id === id);
}

function getWrongBook() {
  try {
    const parsed = JSON.parse(localStorage.getItem(wrongStorageKey) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveWrongBook(book) {
  try {
    localStorage.setItem(wrongStorageKey, JSON.stringify(book));
  } catch {
    // Browsing still works if a restrictive browser blocks local storage.
  }
  updateCounts();
}

function addWrong(question) {
  const book = getWrongBook();
  const key = questionKey(question);
  const item = book[key] || { id: key, count: 0, updatedAt: "" };
  item.count += 1;
  item.updatedAt = new Date().toISOString();
  book[key] = item;
  saveWrongBook(book);
}

function removeWrong(question) {
  const book = getWrongBook();
  delete book[questionKey(question)];
  saveWrongBook(book);
}

function getWrongEntries() {
  return Object.values(getWrongBook())
    .map((item) => ({ item, question: findQuestion(item.id) }))
    .filter((entry) => entry.question)
    .sort((a, b) => {
      const typeDiff = typeOrder.indexOf(a.question.type) - typeOrder.indexOf(b.question.type);
      return typeDiff || a.question.sourceNo - b.question.sourceNo;
    });
}

function updateCounts() {
  els.totalCount.textContent = `题库 ${bank.length} 题`;
  els.wrongCount.textContent = `错题 ${getWrongEntries().length} 题`;
}

function responseFor(question) {
  return state.answers[questionKey(question)] || [];
}

function expectedBlankCount(question) {
  return question.type === "fill" ? question.answers.length : 1;
}

function isAnswered(question) {
  const response = responseFor(question);
  if (question.type === "single") {
    return Boolean(response[0]);
  }
  return response.length === expectedBlankCount(question) && response.every((value) => String(value || "").trim());
}

function normalizeFill(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s，。；、,.;：:《》<>（）()]/g, "");
}

function isCorrect(question, response = responseFor(question)) {
  if (question.type === "single") {
    return response[0] === question.answer[0];
  }
  if (!isAnsweredWithResponse(question, response)) {
    return false;
  }
  return question.answers.every((aliases, index) => {
    const input = normalizeFill(response[index]);
    return aliases.some((answer) => normalizeFill(answer) === input);
  });
}

function isAnsweredWithResponse(question, response) {
  if (question.type === "single") {
    return Boolean(response[0]);
  }
  return response.length === expectedBlankCount(question) && response.every((value) => String(value || "").trim());
}

function answeredCount() {
  return state.session.filter(isAnswered).length;
}

function canSubmitPaper() {
  return state.session.length > 0 && answeredCount() === state.session.length;
}

function currentQuestion() {
  return state.session[state.index];
}

function expectedAnswers(question) {
  if (question.type === "single") {
    return question.answer.map((key) => {
      const option = question.options.find((item) => item.key === key);
      return option ? `${key}. ${option.text}` : key;
    });
  }
  return question.answers.map((aliases) => aliases[0]);
}

function formatResponse(question, response) {
  if (!response || !response.length) {
    return "未作答";
  }
  if (question.type === "single") {
    const option = question.options.find((item) => item.key === response[0]);
    return option ? `${option.key}. ${option.text}` : response[0];
  }
  return response.map((item, index) => `第${index + 1}空：${item || "未填写"}`).join("；");
}

function typeSummary(type) {
  const records = state.records.filter((record) => record.type === type);
  const correct = records.filter((record) => record.correct).length;
  const total = records.length;
  return { total, correct, rate: total ? Math.round((correct / total) * 100) : 0 };
}

function renderHome() {
  const counts = payload.meta?.counts || {};
  const wrongCount = getWrongEntries().length;
  els.mainPanel.innerHTML = `
    <section class="home-view">
      <div class="rail-line" aria-hidden="true"></div>
      <div class="home-grid">
        <div class="start-panel">
          <div>
            <span class="section-kicker">全题随机</span>
            <h2 class="view-heading">本轮 ${bank.length} 题</h2>
            <p class="subtle">${counts.single || 0} 道选择题 · ${counts.fill || 0} 道填空题 · 题序随机</p>
          </div>
          <div class="summary-grid">
            <div class="summary-item"><strong>${bank.length}</strong><span>全部题目</span></div>
            <div class="summary-item"><strong>${counts.single || 0}</strong><span>选择题</span></div>
            <div class="summary-item"><strong>${counts.fill || 0}</strong><span>填空题</span></div>
            <div class="summary-item"><strong>${wrongCount}</strong><span>错题本</span></div>
          </div>
          <div class="action-row">
            <button class="primary-button" type="button" data-start-random>开始刷题</button>
            <button class="secondary-button" type="button" data-show-wrong>错题本</button>
            <button class="secondary-button" type="button" data-clear-wrong ${wrongCount ? "" : "disabled"}>清空错题</button>
          </div>
        </div>
        <aside class="session-panel">
          <div class="session-number">${bank.length}</div>
          <div>
            <strong>全部作答后交卷</strong>
            <span>答案与分析统一显示</span>
          </div>
        </aside>
      </div>
    </section>
  `;
}

function startSession(questions, title) {
  state.view = "quiz";
  state.session = [...questions];
  state.sessionTitle = title;
  state.index = 0;
  state.answers = {};
  state.records = [];
  state.stats = { correct: 0, wrong: 0 };
  state.reviewFilter = "all";
  render();
  els.mainPanel.focus();
}

function startRandomSession() {
  startSession(shuffle(bank), "全题随机练习");
}

function renderMapButton(question, index) {
  const classes = ["map-button"];
  if (isAnswered(question)) classes.push("done");
  if (index === state.index) classes.push("current");
  return `<button class="${classes.join(" ")}" type="button" data-jump="${index}" aria-label="第${index + 1}题">${index + 1}</button>`;
}

function renderSingleOptions(question) {
  const selected = responseFor(question)[0] || "";
  return `
    <div class="options">
      ${question.options.map((option) => `
        <button class="option-button ${selected === option.key ? "selected" : ""}" type="button" data-option="${option.key}">
          <span class="option-key">${option.key}</span>
          <span>${escapeHtml(option.text)}</span>
        </button>
      `).join("")}
    </div>
  `;
}

function renderFillInputs(question) {
  const response = responseFor(question);
  return `
    <div class="fill-inputs">
      ${question.answers.map((_, index) => `
        <label class="fill-field">
          <span>第 ${index + 1} 空</span>
          <input type="text" inputmode="text" autocomplete="off" data-fill-index="${index}" value="${escapeHtml(response[index] || "")}" placeholder="请输入答案">
        </label>
      `).join("")}
    </div>
  `;
}

function renderQuiz() {
  const question = currentQuestion();
  if (!question) {
    state.view = "home";
    renderHome();
    return;
  }
  const progress = Math.round(((state.index + 1) / state.session.length) * 100);
  const canGoPrev = state.index > 0;
  const canGoNext = state.index < state.session.length - 1 && isAnswered(question);
  const canSubmit = canSubmitPaper();
  const unanswered = state.session.length - answeredCount();

  els.mainPanel.innerHTML = `
    <section class="quiz-layout">
      <aside class="side-panel">
        <div class="side-title">
          <span class="pill">${state.sessionTitle}</span>
          <div class="progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
          <p class="subtle" id="answeredProgress">已答 ${answeredCount()} / ${state.session.length}</p>
        </div>
        <div class="question-map" aria-label="题目导航">
          ${state.session.map((item, index) => renderMapButton(item, index)).join("")}
        </div>
      </aside>
      <div class="quiz-card">
        <div class="quiz-meta">
          <span class="pill">第 ${state.index + 1} / ${state.session.length} 题</span>
          <span class="pill">${typeMeta[question.type].label} · 原题 ${question.sourceNo}</span>
        </div>
        <div class="question-card">
          <h2 class="question-title">${escapeHtml(question.question)}</h2>
          ${question.type === "single" ? renderSingleOptions(question) : renderFillInputs(question)}
          <div class="action-row sticky-actions">
            <button class="secondary-button" type="button" data-prev ${canGoPrev ? "" : "disabled"}>上一题</button>
            ${state.index < state.session.length - 1 ? `<button class="primary-button" id="nextButton" type="button" data-next ${canGoNext ? "" : "disabled"}>下一题</button>` : ""}
            <button class="${canSubmit ? "submit-button" : "secondary-button"}" id="submitButton" type="button" data-submit-paper ${canSubmit ? "" : "disabled"}>${canSubmit ? "交卷" : `还有 ${unanswered} 题未答`}</button>
            <button class="text-button" type="button" data-home>退出本轮</button>
          </div>
        </div>
      </div>
    </section>
  `;
}

function goToQuestion(index) {
  if (index < 0 || index >= state.session.length) return;
  state.index = index;
  renderQuiz();
  els.mainPanel.focus();
}

function syncQuizStatus() {
  const answered = answeredCount();
  const unanswered = state.session.length - answered;
  const progress = document.querySelector("#answeredProgress");
  const submit = document.querySelector("#submitButton");
  const next = document.querySelector("#nextButton");
  const mapButton = document.querySelector(`[data-jump="${state.index}"]`);
  const currentAnswered = isAnswered(currentQuestion());

  if (progress) progress.textContent = `已答 ${answered} / ${state.session.length}`;
  if (mapButton) mapButton.classList.toggle("done", currentAnswered);
  if (next) next.disabled = !currentAnswered;
  if (submit) {
    const ready = canSubmitPaper();
    submit.disabled = !ready;
    submit.textContent = ready ? "交卷" : `还有 ${unanswered} 题未答`;
    submit.className = ready ? "submit-button" : "secondary-button";
  }
}

function finalizeSessionRecords() {
  state.records = state.session.map((question) => {
    const response = [...responseFor(question)];
    return {
      id: question.id,
      type: question.type,
      response,
      correct: isCorrect(question, response),
    };
  });
  const correct = state.records.filter((record) => record.correct).length;
  state.stats = { correct, wrong: state.records.length - correct };
  state.records.forEach((record) => {
    const question = findQuestion(record.id);
    if (record.correct) removeWrong(question);
    else addWrong(question);
  });
}

function submitPaper() {
  if (!canSubmitPaper()) {
    syncQuizStatus();
    return;
  }
  finalizeSessionRecords();
  state.view = "finish";
  render();
  els.mainPanel.focus();
}

function recordFor(question) {
  return state.records.find((record) => record.id === question.id);
}

function filteredReviewQuestions() {
  return state.session.filter((question) => {
    const record = recordFor(question);
    if (state.reviewFilter === "wrong") return record && !record.correct;
    if (state.reviewFilter === "correct") return record && record.correct;
    return true;
  });
}

function optionReviewClass(question, option, response) {
  const selected = response[0] === option.key;
  const correct = question.answer.includes(option.key);
  if (selected && !correct) return "wrong";
  if (correct) return "correct";
  return "";
}

function renderSingleReview(question, response) {
  return `
    <div class="options review-options">
      ${question.options.map((option) => `
        <div class="option-button review-option ${optionReviewClass(question, option, response)}">
          <span class="option-key">${option.key}</span>
          <span>${escapeHtml(option.text)}</span>
        </div>
      `).join("")}
    </div>
  `;
}

function renderFillReview(question, response) {
  return `
    <div class="fill-review-list">
      ${question.answers.map((aliases, index) => {
        const value = response[index] || "未填写";
        const correct = aliases.some((answer) => normalizeFill(answer) === normalizeFill(value));
        return `
          <div class="fill-review-row ${correct ? "correct" : "wrong"}">
            <span class="blank-number">第 ${index + 1} 空</span>
            <span>你的答案：${escapeHtml(value)}</span>
            ${correct ? "" : `<span class="expected-answer">正确答案：${escapeHtml(aliases[0])}</span>`}
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderReviewItem(question, index) {
  const record = recordFor(question) || { response: [], correct: false };
  const statusClass = record.correct ? "ok" : "bad";
  return `
    <article class="review-item ${statusClass}">
      <div class="review-item-head">
        <div>
          <strong>${index + 1}. ${typeMeta[question.type].label} · 原题 ${question.sourceNo}</strong>
          <span class="review-status ${statusClass}">${record.correct ? "答对" : "答错"}</span>
        </div>
        <div class="review-answer-line">
          <span>你的答案：${escapeHtml(formatResponse(question, record.response))}</span>
          <span>正确答案：${escapeHtml(expectedAnswers(question).join("；"))}</span>
        </div>
      </div>
      <p class="review-question">${escapeHtml(question.question)}</p>
      <div class="memory-line">
        ${expectedAnswers(question).map((answer) => `<span>记忆点：${escapeHtml(answer)}</span>`).join("")}
      </div>
      ${question.type === "single" ? renderSingleReview(question, record.response) : renderFillReview(question, record.response)}
    </article>
  `;
}

function renderFilterButton(filter, label) {
  return `<button class="filter-button ${state.reviewFilter === filter ? "active" : ""}" type="button" data-filter="${filter}">${label}</button>`;
}

function renderFinish() {
  const total = state.session.length;
  const { correct, wrong } = state.stats;
  const rate = total ? Math.round((correct / total) * 100) : 0;
  const filtered = filteredReviewQuestions();
  els.mainPanel.innerHTML = `
    <section class="finish-view">
      <div class="rail-line" aria-hidden="true"></div>
      <div class="finish-heading">
        <div>
          <span class="section-kicker">交卷完成</span>
          <h2 class="view-heading">正确率 ${rate}%</h2>
        </div>
        <div class="score-ring" style="--score:${rate * 3.6}deg"><span>${rate}</span><small>分</small></div>
      </div>
      <div class="summary-grid">
        <div class="summary-item"><strong>${total}</strong><span>本次题量</span></div>
        <div class="summary-item success"><strong>${correct}</strong><span>答对</span></div>
        <div class="summary-item danger"><strong>${wrong}</strong><span>答错</span></div>
        <div class="summary-item"><strong>${getWrongEntries().length}</strong><span>错题本</span></div>
      </div>
      <div class="type-breakdown">
        ${typeOrder.map((type) => {
          const item = typeSummary(type);
          return `<span class="pill">${typeMeta[type].short}：${item.correct}/${item.total} · ${item.rate}%</span>`;
        }).join("")}
      </div>
      <div class="legend-row">
        <span><i class="legend-dot ok"></i>正确答案</span>
        <span><i class="legend-dot bad"></i>错误作答</span>
      </div>
      <div class="action-row">
        <button class="primary-button" type="button" data-start-random>重新随机</button>
        <button class="secondary-button" type="button" data-show-wrong>错题本</button>
        <button class="secondary-button" type="button" data-home>返回首页</button>
      </div>
      <div class="filter-row">
        ${renderFilterButton("all", "全部")}
        ${renderFilterButton("wrong", `只看错题 ${wrong}`)}
        ${renderFilterButton("correct", `只看答对 ${correct}`)}
      </div>
      <div class="review-list">
        ${filtered.map((question) => renderReviewItem(question, state.session.indexOf(question))).join("")}
      </div>
    </section>
  `;
}

function renderWrongItem(entry) {
  const { item, question } = entry;
  return `
    <article class="wrong-item">
      <div class="wrong-item-header">
        <span>${typeMeta[question.type].label} · 原题 ${question.sourceNo} · 错 ${item.count} 次</span>
        <button class="secondary-button small-button" type="button" data-remove-wrong="${question.id}">移除</button>
      </div>
      <p>${escapeHtml(question.question)}</p>
      <div class="memory-line">
        ${expectedAnswers(question).map((answer) => `<span>答案：${escapeHtml(answer)}</span>`).join("")}
      </div>
    </article>
  `;
}

function renderWrongBook() {
  const entries = getWrongEntries();
  els.mainPanel.innerHTML = `
    <section class="wrong-view">
      <div class="rail-line" aria-hidden="true"></div>
      <div>
        <span class="section-kicker">重点复盘</span>
        <h2 class="view-heading">错题本 · ${entries.length} 题</h2>
      </div>
      ${entries.length ? `
        <div class="action-row">
          <button class="primary-button" type="button" data-start-wrong>随机重刷错题</button>
          <button class="secondary-button" type="button" data-clear-wrong>清空错题</button>
          <button class="secondary-button" type="button" data-home>返回首页</button>
        </div>
        <div class="wrong-list">${entries.map(renderWrongItem).join("")}</div>
      ` : `
        <div class="empty-state">
          <strong>暂无错题</strong>
          <button class="primary-button" type="button" data-home>返回首页</button>
        </div>
      `}
    </section>
  `;
}

function clearWrongBook() {
  if (!getWrongEntries().length) return;
  if (confirm("确定清空错题本吗？")) {
    saveWrongBook({});
    render();
  }
}

function goHome() {
  state.view = "home";
  state.session = [];
  state.answers = {};
  state.records = [];
  state.reviewFilter = "all";
  render();
}

function render() {
  updateCounts();
  if (state.view === "quiz") renderQuiz();
  else if (state.view === "finish") renderFinish();
  else if (state.view === "wrong") renderWrongBook();
  else renderHome();
}

els.mainPanel.addEventListener("input", (event) => {
  const input = event.target.closest("[data-fill-index]");
  if (!input || state.view !== "quiz") return;
  const question = currentQuestion();
  const response = [...responseFor(question)];
  response[Number(input.dataset.fillIndex)] = input.value;
  state.answers[questionKey(question)] = response;
  syncQuizStatus();
});

els.mainPanel.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.closest("[data-fill-index]")) return;
  if (isAnswered(currentQuestion()) && state.index < state.session.length - 1) {
    event.preventDefault();
    goToQuestion(state.index + 1);
  }
});

els.mainPanel.addEventListener("click", (event) => {
  const optionButton = event.target.closest("[data-option]");
  if (optionButton && state.view === "quiz") {
    state.answers[questionKey(currentQuestion())] = [optionButton.dataset.option];
    renderQuiz();
    return;
  }

  const jumpButton = event.target.closest("[data-jump]");
  if (jumpButton && state.view === "quiz") {
    goToQuestion(Number(jumpButton.dataset.jump));
    return;
  }

  const filterButton = event.target.closest("[data-filter]");
  if (filterButton && state.view === "finish") {
    state.reviewFilter = filterButton.dataset.filter;
    renderFinish();
    return;
  }

  const removeButton = event.target.closest("[data-remove-wrong]");
  if (removeButton) {
    const book = getWrongBook();
    delete book[removeButton.dataset.removeWrong];
    saveWrongBook(book);
    renderWrongBook();
    return;
  }

  if (event.target.closest("[data-start-random]")) {
    startRandomSession();
  } else if (event.target.closest("[data-prev]")) {
    goToQuestion(state.index - 1);
  } else if (event.target.closest("[data-next]")) {
    goToQuestion(state.index + 1);
  } else if (event.target.closest("[data-submit-paper]")) {
    submitPaper();
  } else if (event.target.closest("[data-show-wrong]")) {
    state.view = "wrong";
    render();
  } else if (event.target.closest("[data-start-wrong]")) {
    const questions = shuffle(getWrongEntries().map((entry) => entry.question));
    if (questions.length) startSession(questions, "错题随机练习");
  } else if (event.target.closest("[data-clear-wrong]")) {
    clearWrongBook();
  } else if (event.target.closest("[data-home]")) {
    goHome();
  }
});

document.addEventListener("keydown", (event) => {
  if (state.view !== "quiz" || currentQuestion()?.type !== "single") return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  const key = event.key.toUpperCase();
  const option = currentQuestion().options.find((item) => item.key === key);
  if (!option) return;
  state.answers[questionKey(currentQuestion())] = [key];
  renderQuiz();
});

render();
