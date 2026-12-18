(function () {
  "use strict";

  const source = window.__PROTO_DATA__ || {};
  const stage = document.querySelector("[data-widget-stage]");
  const win = document.querySelector("[data-widget-window]");
  const listEl = document.querySelector("[data-widget-list]");
  const menu = document.querySelector("[data-widget-menu]");
  const opacityInput = document.querySelector('[data-action="调节组件透明度"]');
  const opacityValue = document.querySelector("[data-opacity-value]");
  const hiddenWrap = document.querySelector("[data-widget-hidden]");
  const toast = document.querySelector("[data-toast]");

  const validStates = ["data", "loading", "empty", "error"];
  let viewState = validStates.includes(location.hash.replace("#state=", "")) ? location.hash.replace("#state=", "") : "data";
  let editingId = null;
  let adding = false;
  let collapsed = true;
  let widgetHidden = false;
  let opacity = 92;
  let toastTimer = null;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function icon(name, extra) { return `<svg class="icon ${extra || ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`; }
  function shortDate(iso) { return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`; }
  function weekday(iso) { const p = iso.split("-").map(Number); return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]; }

  const base = source.todos ? source.todos.data : { today: "2026-12-09", items: [] };
  const data = clone(base);
  const today = data.today;

  function showToast(message) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.innerHTML = `${icon("check-circle-2", "icon-sm")}<span>${esc(message)}</span>`;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
  }

  function rowHtml(item, group) {
    if (item.id === editingId) {
      return `<div class="widget-row" data-id="${esc(item.id)}">
        <span class="todo-check" aria-hidden="true"></span>
        <input class="widget-edit" data-edit-input data-id="${esc(item.id)}" value="${esc(item.text)}" aria-label="编辑待办" />
      </div>`;
    }
    const done = Boolean(item.completed);
    const dateLabel = group === "today" ? (done && item.completedAt ? `已完成 · ${item.completedAt.slice(11, 16)}` : "今天") : `${shortDate(item.date)} · ${weekday(item.date)}`;
    return `<div class="widget-row ${done ? "is-done" : ""}" data-id="${esc(item.id)}">
      <input class="todo-check" type="checkbox" ${done ? "checked" : ""} data-action="切换完成状态" data-id="${esc(item.id)}" aria-label="${done ? "恢复未完成" : "标记完成"}：${esc(item.text)}" />
      <div class="widget-copy" data-action="开始编辑待办" data-id="${esc(item.id)}">
        <p class="widget-text">${esc(item.text)}</p>
        <span class="widget-date">${dateLabel}</span>
      </div>
      <div class="widget-actions">
        <button class="icon-btn" type="button" data-action="开始编辑待办" data-id="${esc(item.id)}" aria-label="编辑" title="编辑">${icon("pencil")}</button>
        <button class="icon-btn danger" type="button" data-action="删除待办" data-id="${esc(item.id)}" aria-label="删除" title="删除">${icon("trash-2")}</button>
      </div>
    </div>`;
  }

  function groupSection(title, content, count) {
    return `<section class="widget-group">
      <div class="widget-group-head"><span>${title}</span><span class="widget-count">${count}</span></div>
      <div>${content}</div>
    </section>`;
  }

  function renderList() {
    if (viewState === "loading") {
      listEl.innerHTML = `<div class="widget-skeleton" aria-busy="true">
        <span class="skeleton-line"></span><span class="skeleton-line"></span><span class="skeleton-line"></span>
      </div>`;
      return;
    }
    if (viewState === "error") {
      listEl.innerHTML = `<div class="widget-error" role="alert"><strong>待办暂时无法读取</strong><div style="margin-top:6px"><button class="btn" type="button" data-action="加载数据" style="min-height:32px">${icon("refresh-cw", "icon-sm")}重新读取</button></div></div>`;
      return;
    }
    const items = viewState === "empty" ? [] : data.items;
    const todayOpen = items.filter((item) => item.date === today && !item.completed);
    const historyOpen = items.filter((item) => item.date < today && !item.completed).sort((a, b) => (a.date < b.date ? -1 : 1));
    const todayDone = items.filter((item) => item.date === today && item.completed);

    if (!adding && !todayOpen.length && !historyOpen.length) {
      listEl.innerHTML = `<div class="widget-empty"><strong>当前没有待办</strong><span>点标题右侧「＋」记下今天要做的第一件小事。</span></div>`;
      return;
    }
    const draftRow = adding
      ? `<div class="widget-row" data-draft><span class="todo-check" aria-hidden="true"></span><input class="widget-edit" data-draft-input placeholder="输入待办，回车添加" aria-label="新待办内容" /></div>`
      : "";
    let html = "";
    if (adding || todayOpen.length) {
      html += groupSection("今日待办", draftRow + todayOpen.map((item) => rowHtml(item, "today")).join(""), todayOpen.length);
    }
    if (historyOpen.length) html += groupSection("历史未完成", historyOpen.map((item) => rowHtml(item, "history")).join(""), historyOpen.length);
    if (todayDone.length) {
      html += `<section class="widget-group">
        <button type="button" class="widget-collapse" data-action="切换已完成折叠" aria-expanded="${collapsed ? "false" : "true"}">${icon("chevron-right")}今日已完成（${todayDone.length}）</button>
        ${collapsed ? "" : `<div>${todayDone.map((item) => rowHtml(item, "today")).join("")}</div>`}
      </section>`;
    }
    listEl.innerHTML = html;
    const target = listEl.querySelector(adding ? "[data-draft-input]" : "[data-edit-input]");
    if (target) { target.focus(); if (!adding) target.select(); }
  }

  function saveEdit(id, value) {
    const text = String(value).trim();
    if (!text) { showToast("待办内容不能为空，已保留原文"); editingId = null; renderList(); return; }
    const item = data.items.find((todo) => todo.id === id);
    if (item) item.text = text;
    editingId = null;
    renderList();
    showToast("待办已更新");
  }

  function startAdd() {
    editingId = null;
    adding = true;
    if (viewState === "empty") viewState = "data";
    renderList();
  }

  function commitDraft(value) {
    const text = String(value).trim();
    adding = false;
    if (text) {
      data.items.unshift({ id: `w-${Date.now()}`, date: today, text, completed: false, createdAt: `${today}T16:40:00+08:00` });
      if (viewState === "empty") viewState = "data";
      renderList();
      showToast("已记下，留在今天");
    } else {
      renderList();
    }
  }

  function openMenu(x, y) {
    if (!menu) return;
    menu.hidden = false;
    const rect = menu.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - 8;
    const maxY = window.innerHeight - rect.height - 8;
    menu.style.left = `${Math.max(8, Math.min(x, maxX))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
    // 已隐藏时，菜单文案切换为“显示组件”
    const toggle = menu.querySelector('[data-action="显示隐藏组件"]');
    if (toggle) toggle.innerHTML = `${icon(widgetHidden ? "eye" : "eye-off")}${widgetHidden ? "显示组件" : "隐藏组件"}`;
  }
  function closeMenu() { if (menu) menu.hidden = true; }

  function applyOpacity(value) {
    opacity = Number(value);
    win.style.setProperty("--widget-bg", `rgba(255,255,255,${(opacity / 100).toFixed(2)})`);
    if (opacityValue) opacityValue.textContent = `${opacity}%`;
    if (opacityInput) opacityInput.value = String(opacity);
  }

  function toggleHidden() {
    widgetHidden = !widgetHidden;
    stage.hidden = widgetHidden;
    hiddenWrap.hidden = !widgetHidden;
    closeMenu();
    showToast(widgetHidden ? "组件已隐藏（托盘可恢复）" : "组件已显示");
  }

  // ---- 事件 ----
  document.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-widget-menu-toggle]");
    if (toggle) { const r = toggle.getBoundingClientRect(); openMenu(r.right - 4, r.bottom + 6); return; }
    const trigger = event.target.closest("[data-action]");
    if (!trigger) { closeMenu(); return; }
    if (trigger.type === "submit") return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;
    switch (action) {
      case "新增待办": startAdd(); break;
      case "开始编辑待办": editingId = id; renderList(); break;
      case "删除待办": {
        const index = data.items.findIndex((todo) => todo.id === id);
        if (index >= 0) data.items.splice(index, 1);
        editingId = null;
        renderList();
        showToast("待办已删除");
        break;
      }
      case "切换已完成折叠": collapsed = !collapsed; renderList(); break;
      case "显示隐藏组件": toggleHidden(); break;
      case "打开主窗口": closeMenu(); window.open("index.html", "_blank"); break;
      case "退出应用": closeMenu(); showToast("已退出组件（原型演示，自启设置保留）"); break;
      case "加载数据": viewState = "loading"; renderList(); setTimeout(() => { viewState = "data"; renderList(); }, 420); break;
      default: break;
    }
  });

  document.addEventListener("change", (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    if (trigger.dataset.action === "切换完成状态") {
      const id = trigger.dataset.id;
      const item = data.items.find((todo) => todo.id === id);
      if (item) {
        item.completed = trigger.checked;
        if (item.completed) item.completedAt = `${today}T16:42:00+08:00`;
        else delete item.completedAt;
        renderList();
        showToast(item.completed ? "已完成，移入今日已完成" : "已恢复为未完成");
      }
    }
  });

  if (opacityInput) {
    opacityInput.addEventListener("input", () => applyOpacity(opacityInput.value));
  }

  document.addEventListener("keydown", (event) => {
    if (event.target.matches("[data-edit-input]")) {
      if (event.key === "Enter") { event.preventDefault(); saveEdit(event.target.dataset.id, event.target.value); }
      if (event.key === "Escape") { event.preventDefault(); editingId = null; renderList(); }
    }
    if (event.target.matches("[data-draft-input]")) {
      if (event.key === "Enter") { event.preventDefault(); commitDraft(event.target.value); }
      if (event.key === "Escape") { event.preventDefault(); adding = false; renderList(); }
    }
  });
  document.addEventListener("focusout", (event) => {
    if (event.target.matches("[data-edit-input]")) {
      const value = event.target.value;
      const id = event.target.dataset.id;
      // 失焦保存（延后，避免与 Enter/ESC 冲突导致重复）
      setTimeout(() => { if (editingId === id) saveEdit(id, value); }, 60);
    }
    if (event.target.matches("[data-draft-input]")) {
      const value = event.target.value;
      setTimeout(() => { if (adding) commitDraft(value); }, 80);
    }
  });

  win.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openMenu(event.clientX, event.clientY);
  });
  window.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenu(); });
  window.addEventListener("hashchange", () => {
    const next = location.hash.replace("#state=", "");
    viewState = validStates.includes(next) ? next : "data";
    editingId = null;
    renderList();
  });

  applyOpacity(opacity);
  renderList();
})();
