(function () {
  "use strict";

  const page = document.body.dataset.page || "today";
  const source = window.__PROTO_DATA__ || {};
  const app = document.getElementById("app");
  const toast = document.querySelector("[data-toast]");
  const dialog = document.getElementById("confirm-dialog");
  const validStates = ["data", "loading", "empty", "error", "ungenerated"];
  let viewState = validStates.includes(location.hash.replace("#state=", "")) ? location.hash.replace("#state=", "") : "data";
  let range = "date";
  let statusFilter = "all";
  let selectedDate = source.todos ? source.todos.data.today : "2026-12-09";
  let composerDate = selectedDate;
  let composerValue = "";
  let composerError = "";
  let editingId = null;
  let deleteId = null;
  let reminderClosed = false;
  let importMessage = null;
  let toastTimer = null;
  const pending = new Set();

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  const todoData = clone(source.todos ? source.todos.data : { today: selectedDate, items: [], weekStart: "2026-12-07", weekEnd: "2026-12-11" });
  const summaryData = clone(source.summary ? source.summary.data : { currentId: "2026-12-07", byId: {} });
  const historyData = clone(source.history ? source.history.data : { items: [], pagination: { page: 1, size: 20, total: 0 } });
  const settings = clone(source.settings ? source.settings.data : {});
  const reminderData = clone(source.reminder ? source.reminder.data : { date: selectedDate, remindAt: "10:00", remindType: "first", items: [] });

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function icon(name, extra) {
    return `<svg class="icon ${extra || ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  }

  function utcDate(iso) {
    const parts = iso.split("-").map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  }

  function isoDate(date) {
    return date.toISOString().slice(0, 10);
  }

  function addDays(iso, count) {
    const date = utcDate(iso);
    date.setUTCDate(date.getUTCDate() + count);
    return isoDate(date);
  }

  function shortDate(iso) {
    return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`;
  }

  function chineseDate(iso) {
    return `${iso.slice(0, 4)} 年 ${Number(iso.slice(5, 7))} 月 ${Number(iso.slice(8, 10))} 日`;
  }

  function weekday(iso) {
    return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][utcDate(iso).getUTCDay()];
  }

  function weekNumber(iso) {
    const date = utcDate(iso);
    date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  }

  function dateTime(value) {
    if (!value) return "尚未生成";
    return `${value.slice(0, 10)} ${value.slice(11, 16)}`;
  }

  function pageNote(content) {
    return `${content}<p class="prototype-note">交互原型 · 演示数据仅保留在当前页面内存中；这是后续业务前端的实现参考，非上线成品。</p>`;
  }

  function loadingView(label) {
    return `<section class="state-panel" aria-busy="true" aria-label="${esc(label || "数据")}加载中">
      <div class="state-icon">${icon("refresh-cw")}</div>
      <h2>正在整理${esc(label || "数据")}</h2>
      <p>原型正在模拟本地读取，不会发起网络请求。</p>
      <div class="skeleton-list" style="width:100%">
        <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
        <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
      </div>
    </section>`;
  }

  function errorView(label) {
    return `<section class="state-panel is-error" role="alert">
      <div class="state-icon">${icon("triangle-alert")}</div>
      <h2>${esc(label || "数据")}暂时无法读取</h2>
      <p>本地演示返回了读取失败。重试会恢复数据态，不会修改任何文件。</p>
      <button class="btn btn-primary" type="button" data-action="加载数据">${icon("refresh-cw", "icon-sm")}重新读取</button>
    </section>`;
  }

  function emptyView(title, copy, actionHtml) {
    return `<section class="state-panel">
      <div class="state-icon">${icon("inbox")}</div>
      <h2>${esc(title)}</h2>
      <p>${esc(copy)}</p>
      ${actionHtml || ""}
    </section>`;
  }

  function renderTodoRow(item, context) {
    const done = Boolean(item.completed);
    if (editingId === item.id) {
      return `<article class="todo-row" data-todo-id="${esc(item.id)}">
        <span class="todo-check" aria-hidden="true"></span>
        <div class="edit-row">
          <input class="input edit-input" data-id="${esc(item.id)}" value="${esc(item.text)}" aria-label="编辑待办内容" />
          <button class="btn btn-primary" type="button" data-action="保存待办编辑" data-id="${esc(item.id)}">保存</button>
          <button class="btn btn-quiet" type="button" data-cancel-edit>取消</button>
        </div>
      </article>`;
    }
    return `<article class="todo-row ${done ? "is-done" : ""}" data-todo-id="${esc(item.id)}">
      <input class="todo-check" type="checkbox" ${done ? "checked" : ""} data-action="切换完成状态" data-id="${esc(item.id)}" aria-label="${done ? "标记为未完成" : "标记为已完成"}：${esc(item.text)}" />
      <div class="todo-copy">
        <p class="todo-text">${esc(item.text)}</p>
        <div class="todo-meta">
          <span>${context === "all" ? `${shortDate(item.date)} · ${weekday(item.date)}` : (done && item.completedAt ? `完成于 ${item.completedAt.slice(11, 16)}` : `记录于 ${item.createdAt.slice(11, 16)}`)}</span>
          ${done ? '<span class="tag tag-teal">已完成</span>' : '<span class="tag">待处理</span>'}
        </div>
      </div>
      <div class="row-actions">
        <button class="icon-btn" type="button" data-action="开始编辑待办" data-id="${esc(item.id)}" aria-label="编辑待办" title="编辑">${icon("pencil", "icon-sm")}</button>
        <button class="icon-btn danger" type="button" data-action="删除待办" data-id="${esc(item.id)}" aria-label="删除待办" title="删除">${icon("trash-2", "icon-sm")}</button>
      </div>
    </article>`;
  }

  function todayView() {
    const items = viewState === "empty" ? [] : todoData.items.filter((item) => item.date === todoData.today);
    const weekItems = todoData.items.filter((item) => item.date >= todoData.weekStart && item.date <= todoData.weekEnd);
    const doneCount = weekItems.filter((item) => item.completed).length;
    const progress = weekItems.length ? Math.round(doneCount / weekItems.length * 100) : 0;
    const list = items.length
      ? items.map((item) => renderTodoRow(item, "today")).join("")
      : `<div class="inline-empty"><strong>今天还没有待办</strong><span>在上方写下第一件具体的小事，它会留在今天。</span></div>`;
    return pageNote(`
      <section class="page-intro">
        <h2>今天</h2>
        <p>${chineseDate(todoData.today)} · ${weekday(todoData.today)} · 先记下来，再逐项完成</p>
      </section>
      <div class="today-grid">
        <section aria-label="今日待办">
          <form class="composer" data-form="new-todo" novalidate>
            <div class="composer-main">
              <span class="composer-plus">${icon("plus")}</span>
              <input class="composer-input" name="text" value="${esc(composerValue)}" placeholder="写下一项具体待办，按 Enter 保存" aria-label="新待办内容" autocomplete="off" data-composer-input />
            </div>
            ${composerError ? `<p class="composer-error" role="alert">${esc(composerError)}</p>` : ""}
            <div class="composer-foot">
              <label class="date-field">${icon("calendar-days", "icon-sm")}<span class="sr-only">归属日期</span><input type="date" value="${esc(composerDate)}" data-action="选择待办日期" data-context="composer" /></label>
              <div style="display:flex;align-items:center;gap:12px"><span class="muted" style="font-size:11px" data-composer-count>${composerValue.length} / 500</span><button class="btn btn-primary" type="submit" data-action="新增待办">记下待办${icon("arrow-up-right", "icon-sm")}</button></div>
            </div>
          </form>
          <div class="section-heading"><h2>今日清单</h2><span>${items.length ? `${items.filter((item) => !item.completed).length} 项待处理 · 共 ${items.length} 项` : "等待第一条记录"}</span></div>
          <div class="todo-list">${list}</div>
        </section>
        <aside class="today-aside" aria-label="本周概览">
          <section class="aside-section">
            <p class="aside-kicker">本周进度</p><h3>本周已完成 ${doneCount} 项</h3>
            <div class="progress-track" aria-label="本周完成比例 ${progress}%"><div class="progress-value" style="width:${progress}%"></div></div>
            <p>${weekItems.length - doneCount} 项仍在清单里。周汇总会自动汇入周一至周五的记录。</p>
            <a class="text-link" href="summary.html">查看本周汇总${icon("arrow-up-right", "icon-sm")}</a>
          </section>
          <section class="aside-section">
            <p class="aside-kicker">工作日节奏</p><h3>只关注工作日</h3>
            <div class="week-mini"><span>一</span><span>二</span><span class="is-today">三</span><span>四</span><span>五</span></div>
            <p>下一次汇总：周五 ${esc(settings.summaryTime || "15:00")}。节假日顺延由主进程判断。</p>
            <a class="text-link" href="settings.html">${icon("bell", "icon-sm")}调整提醒</a>
          </section>
        </aside>
      </div>`);
  }

  function allView() {
    let sourceItems = viewState === "empty" ? [] : todoData.items;
    if (range === "date") sourceItems = sourceItems.filter((item) => item.date === selectedDate);
    if (statusFilter === "pending") sourceItems = sourceItems.filter((item) => !item.completed);
    if (statusFilter === "done") sourceItems = sourceItems.filter((item) => item.completed);
    const rows = sourceItems.map((item) => renderTodoRow(item, "all")).join("");
    return pageNote(`
      <section class="page-intro"><h2>全部待办</h2><p>按日期或完成状态回看；演示页一次展示最多 20 条。</p></section>
      <section class="filter-band" aria-label="待办筛选">
        <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">
          <div class="segmented" aria-label="日期范围">
            <button type="button" class="${range === "date" ? "is-active" : ""}" data-action="切换查看范围" data-range="date">按日期</button>
            <button type="button" class="${range === "all" ? "is-active" : ""}" data-action="切换查看范围" data-range="all">全部日期</button>
          </div>
          <div class="segmented" aria-label="完成状态">
            <button type="button" class="${statusFilter === "all" ? "is-active" : ""}" data-action="筛选完成状态" data-status="all">全部</button>
            <button type="button" class="${statusFilter === "pending" ? "is-active" : ""}" data-action="筛选完成状态" data-status="pending">未完成</button>
            <button type="button" class="${statusFilter === "done" ? "is-active" : ""}" data-action="筛选完成状态" data-status="done">已完成</button>
          </div>
        </div>
        <div class="filter-right">
          ${range === "date" ? `<label class="date-field">${icon("calendar-days", "icon-sm")}<span class="sr-only">筛选日期</span><input type="date" value="${esc(selectedDate)}" data-action="选择待办日期" data-context="filter" /></label>` : ""}
          <span class="inline-meta">${icon("filter", "icon-sm")}当前 ${sourceItems.length} 条</span>
        </div>
      </section>
      <p class="result-note">${range === "date" ? `${chineseDate(selectedDate)} · ${weekday(selectedDate)}` : "全部日期"} / ${statusFilter === "all" ? "全部状态" : statusFilter === "done" ? "已完成" : "未完成"}</p>
      <div class="todo-list">${rows || `<div class="inline-empty"><strong>这个视角下没有待办</strong><span>可以切换日期或状态；空结果不会清除已有记录。</span><div style="margin-top:16px"><button class="btn" type="button" data-action="筛选完成状态" data-status="all" data-reset-range="true">查看全部记录</button></div></div>`}</div>
      <div class="note-actions"><span class="muted" style="font-size:11px">第 1 页 / 共 1 页</span><span class="muted" style="font-size:11px">每页 20 条</span></div>`);
  }

  function currentSummaryId() {
    return new URLSearchParams(location.search).get("id") || summaryData.currentId;
  }

  function getSummary() {
    const id = currentSummaryId();
    if (viewState === "empty" && id === summaryData.currentId && source.summaryEmpty) return clone(source.summaryEmpty.data);
    return summaryData.byId[id] || null;
  }

  function summaryText(summary) {
    const lines = [`周汇总｜${summary.weekStart} 至 ${summary.weekEnd}`, "", "【本周完成】"];
    summary.completed.forEach((item) => lines.push(`- [${shortDate(item.date)}] ${item.text}`));
    if (!summary.completed.length) lines.push("- 本周暂无已完成记录");
    lines.push("", "【未完成】");
    summary.pending.forEach((item) => lines.push(`- [${shortDate(item.date)}] ${item.text}`));
    if (!summary.pending.length) lines.push("- 本周没有遗留待办");
    lines.push("", "【备注】", summary.note || "本周暂无备注");
    return lines.join("\n");
  }

  function rulerHtml(summary) {
    const workItems = summary.completed.concat(summary.pending);
    const days = Array.from({ length: 5 }, (_, index) => addDays(summary.weekStart, index));
    return `<aside class="binding-ruler" aria-label="五日装订尺"><p class="ruler-title">周一至周五</p>${days.map((date) => {
      const count = workItems.filter((item) => item.date === date).length;
      const future = !summary.isSnapshot && date > todoData.today;
      return `<div class="ruler-day ${count ? "has-work" : ""} ${future ? "is-future" : ""}"><span aria-hidden="true"></span><div><strong>${weekday(date)}</strong><span>${shortDate(date)} · ${count} 项</span></div></div>`;
    }).join("")}</aside>`;
  }

  function summaryGroup(title, items, type) {
    const isDone = type === "done";
    return `<section class="summary-group">
      <div class="summary-group-head"><h3>${title}</h3><span class="count-badge ${isDone ? "" : "pending"}">${items.length}</span></div>
      ${items.length ? items.map((item) => `<article class="summary-item ${isDone ? "" : "pending"}"><time datetime="${item.date}">${shortDate(item.date)}<br>${weekday(item.date)}</time>${icon(isDone ? "check-circle-2" : "circle-dashed")}<p>${esc(item.text)}</p></article>`).join("") : `<div class="inline-empty"><strong>${isDone ? "本周还没有已完成记录" : "没有遗留待办"}</strong><span>${isDone ? "完成一项待办后，它会自动归入这里。" : "这一周的工作已经收束，可以安心归档。"}</span></div>`}
    </section>`;
  }

  function summaryView() {
    const summary = getSummary();
    if (!summary) return errorView("周汇总");
    if (viewState === "ungenerated") {
      return pageNote(emptyView("这一周尚未生成汇总", "自动时点还未到达，或上一次调度未完成。手动生成会立即汇总本周待办。", `<button class="btn btn-primary" type="button" data-action="手动生成周汇总" ${pending.has("summary") ? "disabled" : ""}>${icon("file-plus-2", "icon-sm")}${pending.has("summary") ? "正在生成" : "生成周汇总"}</button>`));
    }
    const isCurrent = currentSummaryId() === summaryData.currentId;
    return pageNote(`
      <div class="summary-toolbar">
        <a class="text-link" href="history.html">${icon("arrow-left", "icon-sm")}全部周汇总</a>
        <div class="summary-actions">
          ${isCurrent ? `<button class="btn" type="button" data-action="手动生成周汇总" ${pending.has("summary") ? "disabled" : ""}>${icon("refresh-cw", "icon-sm")}${pending.has("summary") ? "正在生成" : "重新汇总"}</button>` : ""}
          <button class="btn" type="button" data-action="复制本周待办">${icon("list-checks", "icon-sm")}复制本周待办</button>
          <button class="btn btn-primary" type="button" data-action="复制周汇总">${icon("copy", "icon-sm")}复制整篇汇总</button>
        </div>
      </div>
      <header class="summary-heading">
        <div><p class="eyebrow">第 ${weekNumber(summary.weekStart)} 周 / ${summary.isSnapshot ? "已冻结的历史快照" : "进行中的工作周"}</p><h2>${shortDate(summary.weekStart)} — ${shortDate(summary.weekEnd)}</h2><p>${summary.weekStart.slice(0, 4)} 年工作周 · ${summary.isSnapshot ? "历史快照，记录已冻结" : "本周视图，随待办完成状态更新"}</p></div>
        <div class="generated-stamp"><strong>${summary.isSnapshot ? "已归档" : isCurrent ? "本周汇总" : "周汇总"}</strong>生成于 ${dateTime(summary.generatedAt)}</div>
      </header>
      <div class="summary-layout">
        ${rulerHtml(summary)}
        <div class="summary-content">
          ${summaryGroup("本周完成", summary.completed, "done")}
          ${summaryGroup("未完成", summary.pending, "pending")}
          <form class="note-section" data-form="summary-note" novalidate>
            <div class="note-head"><h3>本周备注</h3><span class="note-counter" data-note-counter>${summary.note.length} / 2000</span></div>
            <textarea class="textarea" name="note" data-note-input placeholder="记下本周结论、风险或下周需要延续的事项">${esc(summary.note)}</textarea>
            <div class="note-actions"><span class="field-help">备注保存在本周汇总中；历史周保存后仍属于该周快照。</span><button class="btn btn-primary" type="submit" data-action="保存周备注" ${pending.has("note") ? "disabled" : ""}>${icon("save", "icon-sm")}${pending.has("note") ? "正在保存" : "保存备注"}</button></div>
          </form>
          <details class="copy-preview"><summary>预览复制到飞书的纯文本格式</summary><pre>${esc(summaryText(summary))}</pre></details>
        </div>
      </div>`);
  }

  function historyView() {
    const items = viewState === "empty" ? [] : historyData.items;
    return pageNote(`
      <section class="page-intro"><h2>历史汇总</h2><p>历史周保留生成时的完成状态与备注，不被之后的修改带走。</p><a class="btn" href="summary.html" style="margin-top:12px">${icon("calendar-days", "icon-sm")}回到本周</a></section>
      ${items.length ? `<div class="history-list">${items.map((item) => `<article class="history-row">
        <div class="history-week">${icon(item.isSnapshot ? "archive" : "calendar-days")}<div><strong>${shortDate(item.weekStart)} — ${shortDate(item.weekEnd)}</strong><span>${item.weekStart.slice(0, 4)} 年 · 第 ${weekNumber(item.weekStart)} 周 ${item.hasNote ? "· 含备注" : ""}</span></div></div>
        <div class="history-stats"><span><b>${item.completedCount}</b> 已完成</span><span><b>${item.pendingCount}</b> 未完成</span>${item.isSnapshot ? '<span class="tag">快照</span>' : '<span class="tag tag-teal">本周</span>'}</div>
        <time class="history-time">${dateTime(item.generatedAt)}<br>生成</time>
        <a class="history-open" href="summary.html?id=${encodeURIComponent(item.id)}" data-action="查看历史周" aria-label="查看 ${item.weekStart} 周汇总">查看${icon("arrow-up-right", "icon-sm")}</a>
      </article>`).join("")}</div><div class="note-actions"><span class="muted" style="font-size:11px">共 ${historyData.pagination.total} 周</span><span class="muted" style="font-size:11px">第 1 页 / 共 1 页</span></div>` : emptyView("还没有历史周汇总", "第一周五生成汇总后，这里会形成可回看的周档案。", '<a class="btn btn-primary" href="summary.html">前往本周汇总</a>')}`);
  }

  function switchHtml(action, key, label) {
    const checked = Boolean(settings[key]);
    const disabled = pending.has(key);
    const actionAttr = action === "切换开机自启" ? 'data-action="切换开机自启"' : 'data-action="切换提醒总开关"';
    return `<label class="switch"><input type="checkbox" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""} ${actionAttr} data-key="${key}" aria-label="${esc(label)}" /><span class="switch-track"></span></label>`;
  }

  function settingsView() {
    const timesDisabled = !settings.reminderEnabled || pending.has("reminderEnabled");
    return pageNote(`<div class="settings-wrap">
      <section class="page-intro"><h2>设置</h2><p>只影响这台设备。提醒时间可调整，周五汇总口径保持固定。</p></section>
      <section class="settings-group"><div class="settings-group-title"><h2>启动与提醒</h2><p>让工具适时出现，而不是持续打扰。</p></div><div>
        <div class="setting-row"><div class="setting-copy"><strong>开机自动启动</strong><span>登录 Windows 后在后台待命</span></div>${switchHtml("切换开机自启", "launchAtStartup", "开机自动启动")}</div>
        <div class="setting-row"><div class="setting-copy"><strong>待办提醒</strong><span>总开关关闭后，当日两次提醒都暂停</span></div>${switchHtml("切换提醒总开关", "reminderEnabled", "待办提醒总开关")}</div>
        <div class="setting-row"><div class="setting-copy"><strong>提醒时间</strong><span>仅展示当天仍未完成的待办</span></div><div class="time-grid">
          <div class="time-field"><label for="first-time">第一次</label><input id="first-time" type="time" value="${esc(settings.firstRemindAt)}" data-action="选择提醒时间" data-key="firstRemindAt" ${timesDisabled ? "disabled" : ""} /></div>
          <div class="time-field"><label for="second-time">第二次</label><input id="second-time" type="time" value="${esc(settings.secondRemindAt)}" data-action="选择提醒时间" data-key="secondRemindAt" ${timesDisabled ? "disabled" : ""} /></div>
        </div></div>
      </div></section>
      <section class="settings-group"><div class="settings-group-title"><h2>周汇总</h2><p>固定节奏，形成每周收口。</p></div><div>
        <div class="setting-row"><div class="setting-copy"><strong>自动生成时间</strong><span>周一至周五纳入汇总；历史周按快照保存</span></div><span class="summary-fixed">${icon("calendar-check-2", "icon-sm")}每周五 ${esc(settings.summaryTime)}</span></div>
        <div class="setting-row"><div class="setting-copy"><strong>法定节假日</strong><span>周五为节假日时，汇总顺延到下一工作日；提醒策略由主进程规则判断</span></div><div class="import-control">
          <input class="sr-only" id="holiday-file" type="file" accept="application/json,.json" data-action="导入节假日" />
          <label class="btn" for="holiday-file">${icon("upload", "icon-sm")}导入节假日 JSON</label>
          <span class="tag tag-teal">已配置 ${settings.holidays.years.join("、")} 年</span>
          ${importMessage ? `<p class="import-message ${importMessage.error ? "is-error" : ""}" role="status">${esc(importMessage.text)}</p>` : `<p class="import-message">上次导入 ${dateTime(settings.holidays.importedAt)}</p>`}
        </div></div>
      </div></section>
      <section class="settings-group"><div class="settings-group-title"><h2>数据与版本</h2><p>本地保存，边界清晰可见。</p></div><div>
        <div class="setting-row"><div class="setting-copy"><strong>数据位置</strong><span>SQLite 单文件与节假日配置</span></div><code class="path-value">${esc(settings.dataLocation)}</code></div>
        <div class="setting-row"><div class="setting-copy"><strong>当前版本</strong><span>调试工具仅在开发构建中提供</span></div><span class="tag">${esc(settings.version)}</span></div>
      </div></section>
      <section class="settings-danger"><div><h2>退出应用</h2><p>退出会同时停止后台提醒；点击窗口关闭仅最小化到托盘。</p></div><button class="btn btn-danger" type="button" data-action="退出应用">${icon("log-out", "icon-sm")}退出应用</button></section>
    </div>`);
  }

  function reminderView() {
    if (reminderClosed) {
      return `<section class="reminder-state"><div class="state-icon">${icon("check")}</div><h2>提醒小窗已关闭</h2><p>主窗口仍保留在系统托盘中。</p><a class="btn btn-primary" href="index.html">返回今日待办</a></section>`;
    }
    if (viewState === "loading") return `<section class="reminder-state" aria-busy="true"><div class="state-icon">${icon("refresh-cw")}</div><h2>正在读取待办</h2><p>正在整理今天尚未完成的事项。</p></section>`;
    if (viewState === "error") return `<section class="reminder-state" role="alert"><div class="state-icon clay">${icon("triangle-alert")}</div><h2>待办暂时无法读取</h2><p>提醒时间已经到达，但本地数据读取失败。</p><button class="btn btn-primary" data-action="加载数据" type="button">重新读取</button></section>`;
    const raw = viewState === "empty" && source.reminderEmpty ? source.reminderEmpty.data : reminderData;
    const items = raw.items.filter((item) => !item.completed);
    if (!items.length) {
      return `<section class="reminder-state"><div class="state-icon">${icon("check-circle-2")}</div><h2>今天没有待处理事项</h2><p>可以安心收束当前工作，或去今日页记下新的事项。</p><a class="btn btn-primary" href="index.html">${icon("plus", "icon-sm")}去记一项</a></section>`;
    }
    return `<div class="reminder-heading"><div class="reminder-bell">${icon("bell")}</div><div><h1>还有 ${items.length} 项待处理</h1><p>${weekday(raw.date)} · ${shortDate(raw.date)} · ${raw.remindType === "first" ? "第一次" : "第二次"}提醒 ${esc(raw.remindAt)}</p></div></div>
      <div class="reminder-list">${items.map((item) => `<article class="reminder-item"><input class="todo-check" type="checkbox" data-action="切换完成状态" data-id="${esc(item.id)}" aria-label="完成：${esc(item.text)}" /><div><p>${esc(item.text)}</p><time>${item.date === raw.date ? "今天记录" : `${shortDate(item.date)} 遗留`}</time></div></article>`).join("")}</div>
      <div class="reminder-foot"><span>勾选即完成，并同步到今日清单</span><button class="btn btn-quiet" type="button" data-action="关闭提醒小窗">稍后处理</button></div>`;
  }

  function updateStateControl() {
    document.querySelectorAll("[data-state-select]").forEach((select) => {
      if (Array.from(select.options).some((option) => option.value === viewState)) select.value = viewState;
    });
  }

  function render() {
    updateStateControl();
    if (page === "reminder") {
      app.innerHTML = reminderView();
      return;
    }
    if (viewState === "loading") {
      const labels = { today: "今日待办", todos: "待办列表", summary: "周汇总", history: "历史周", settings: "设置" };
      app.innerHTML = pageNote(loadingView(labels[page]));
      return;
    }
    if (viewState === "error") {
      const labels = { today: "今日待办", todos: "待办列表", summary: "周汇总", history: "历史周", settings: "设置" };
      app.innerHTML = pageNote(errorView(labels[page]));
      return;
    }
    const views = { today: todayView, todos: allView, summary: summaryView, history: historyView, settings: settingsView };
    app.innerHTML = (views[page] || todayView)();
  }

  function setState(next) {
    viewState = next;
    if (location.hash !== `#state=${next}`) location.hash = `state=${next}`;
    else render();
  }

  function showToast(message, isError) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.innerHTML = `${icon(isError ? "triangle-alert" : "check-circle-2", "icon-sm")}<span>${esc(message)}</span>`;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
  }

  function openDialog(kind, id) {
    if (!dialog) return;
    deleteId = kind === "delete" ? id : null;
    const item = todoData.items.find((todo) => todo.id === id);
    dialog.querySelector("[data-dialog-title]").textContent = kind === "delete" ? "删除这条待办？" : "确认退出应用？";
    dialog.querySelector("[data-dialog-copy]").textContent = kind === "delete" ? `“${item ? item.text : "这条待办"}”将从本地清单移除，此操作需要二次确认。` : "退出后，后台调度与待办提醒都会停止。仅想收起窗口时，请使用关闭窗口并最小化到托盘。";
    dialog.showModal();
  }

  function retry() {
    viewState = "loading";
    render();
    setTimeout(() => setState("data"), 420);
  }

  async function copyText(text, successMessage) {
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error("clipboard fallback");
      await navigator.clipboard.writeText(text);
    } catch (error) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    showToast(successMessage);
  }

  function copyPending() {
    const summary = getSummary();
    const text = [`本周待办｜${summary.weekStart} 至 ${summary.weekEnd}`].concat(summary.pending.map((item) => `- [${shortDate(item.date)}] ${item.text}`));
    if (!summary.pending.length) text.push("- 本周没有遗留待办");
    copyText(text.join("\n"), "本周待办已复制");
  }

  function addTodo(form) {
    const formData = new FormData(form);
    const raw = String(formData.get("text") || "");
    const text = raw.trim();
    composerValue = raw;
    if (!text) {
      composerError = "先写下待办内容，再保存。";
      render();
      document.querySelector("[data-composer-input]").focus();
      return;
    }
    if (raw.length > 500) {
      composerError = `当前 ${raw.length} 字，请精简到 500 字以内。`;
      render();
      document.querySelector("[data-composer-input]").focus();
      return;
    }
    const id = `t-${Date.now()}`;
    todoData.items.unshift({ id, date: composerDate, text, completed: false, source: "manual", createdAt: `${todoData.today}T15:30:00+08:00` });
    todoData.pagination.total += 1;
    composerValue = "";
    composerError = "";
    selectedDate = composerDate;
    render();
    showToast(composerDate === todoData.today ? "已记下，留在今日清单" : `已保存到 ${shortDate(composerDate)} 的待办`);
    document.querySelector("[data-composer-input]").focus();
  }

  function saveNote(form) {
    const note = String(new FormData(form).get("note") || "");
    if (note.length > 2000) {
      showToast(`备注当前 ${note.length} 字，请精简到 2000 字以内`, true);
      return;
    }
    const summary = getSummary();
    summary.note = note;
    pending.add("note");
    render();
    setTimeout(() => {
      pending.delete("note");
      render();
      showToast("本周备注已保存");
    }, 360);
  }

  function toggleTodo(input) {
    const id = input.dataset.id;
    const item = page === "reminder" ? reminderData.items.find((todo) => todo.id === id) : todoData.items.find((todo) => todo.id === id);
    if (!item) return;
    item.completed = input.checked;
    if (item.completed) item.completedAt = `${todoData.today}T15:32:00+08:00`;
    else delete item.completedAt;
    if (page === "reminder") {
      const related = todoData.items.find((todo) => todo.id === id);
      if (related) related.completed = item.completed;
      showToast("已完成，并同步到今日清单");
      setTimeout(render, 240);
    } else {
      render();
      showToast(item.completed ? "已完成一项待办" : "已恢复为未完成");
    }
  }

  function saveSetting(input) {
    const key = input.dataset.key;
    const previous = settings[key];
    const next = input.type === "checkbox" ? input.checked : input.value;
    if (next === previous) return;
    settings[key] = next;
    pending.add(key);
    render();
    setTimeout(() => {
      pending.delete(key);
      render();
      showToast(key === "reminderEnabled" && !next ? "待办提醒已暂停，汇总仍按周五执行" : "设置已保存");
    }, 320);
  }

  function importHolidays(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    file.text().then((content) => {
      try {
        const parsed = JSON.parse(content);
        const years = Array.isArray(parsed) ? parsed : parsed.years;
        if (!Array.isArray(years) || !years.length || !years.every((year) => Number.isInteger(year) && year >= 2000 && year <= 2100)) throw new Error("invalid years");
        settings.holidays.years = Array.from(new Set(years)).sort();
        settings.holidays.importedAt = `${todoData.today}T15:35:00+08:00`;
        importMessage = { error: false, text: `已校验并导入 ${settings.holidays.years.length} 个年份；原型不写入真实配置。` };
      } catch (error) {
        importMessage = { error: true, text: "导入失败：请使用 JSON 数组，或包含 years 年份数组的 JSON 对象。" };
      }
      render();
    }).catch(() => {
      importMessage = { error: true, text: "导入失败：无法读取所选文件。" };
      render();
    });
  }

  document.addEventListener("click", (event) => {
    const cancelEdit = event.target.closest("[data-cancel-edit]");
    if (cancelEdit) {
      editingId = null;
      render();
      return;
    }
    if (event.target.closest("[data-dialog-cancel]")) {
      if (dialog) dialog.close();
      return;
    }
    const trigger = event.target.closest("[data-action]");
    if (!trigger || trigger.type === "submit") return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;
    switch (action) {
      case "加载数据": retry(); break;
      case "切换查看范围":
        range = trigger.dataset.range;
        editingId = null;
        render();
        break;
      case "筛选完成状态":
        statusFilter = trigger.dataset.status;
        if (trigger.dataset.resetRange) range = "all";
        editingId = null;
        render();
        break;
      case "开始编辑待办":
        editingId = id;
        render();
        document.querySelector(`.edit-input[data-id="${id}"]`).focus();
        break;
      case "保存待办编辑": {
        const input = document.querySelector(`.edit-input[data-id="${id}"]`);
        const text = input.value.trim();
        if (!text || input.value.length > 500) {
          showToast(!text ? "待办内容不能为空" : "待办内容不能超过 500 字", true);
          input.focus();
          return;
        }
        const item = todoData.items.find((todo) => todo.id === id);
        if (item) item.text = text;
        editingId = null;
        render();
        showToast("待办内容已更新");
        break;
      }
      case "删除待办": openDialog("delete", id); break;
      case "确认删除待办": {
        const index = todoData.items.findIndex((todo) => todo.id === deleteId);
        if (index >= 0) {
          todoData.items.splice(index, 1);
          todoData.pagination.total -= 1;
        }
        if (dialog) dialog.close();
        deleteId = null;
        render();
        showToast("待办已删除");
        break;
      }
      case "手动生成周汇总": {
        if (pending.has("summary")) return;
        pending.add("summary");
        render();
        setTimeout(() => {
          const summary = getSummary();
          summary.generated = true;
          summary.generatedAt = `${todoData.today}T15:36:00+08:00`;
          pending.delete("summary");
          viewState = "data";
          history.replaceState(null, "", `${location.pathname}${location.search}#state=data`);
          render();
          showToast("周汇总已生成");
        }, 520);
        break;
      }
      case "复制本周待办": copyPending(); break;
      case "复制周汇总": copyText(summaryText(getSummary()), "整篇周汇总已复制，可直接粘贴到飞书"); break;
      case "退出应用":
        if (trigger.dataset.confirm) {
          if (dialog) dialog.close();
          showToast("已确认退出；原型保留页面供继续核对");
        } else openDialog("exit");
        break;
      case "关闭提醒小窗":
        reminderClosed = true;
        render();
        break;
      default: break;
    }
  });

  document.addEventListener("change", (event) => {
    const input = event.target.closest("[data-action]");
    if (!input) return;
    switch (input.dataset.action) {
      case "选择待办日期":
        if (input.dataset.context === "composer") composerDate = input.value || todoData.today;
        else selectedDate = input.value || todoData.today;
        render();
        break;
      case "切换完成状态": toggleTodo(input); break;
      case "切换开机自启":
      case "切换提醒总开关":
      case "选择提醒时间": saveSetting(input); break;
      case "导入节假日": importHolidays(input); break;
      default: break;
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    if (form.dataset.form === "new-todo") addTodo(form);
    if (form.dataset.form === "summary-note") saveNote(form);
  });

  document.addEventListener("input", (event) => {
    if (event.target.matches("[data-composer-input]")) {
      composerValue = event.target.value;
      const counter = document.querySelector("[data-composer-count]");
      if (counter) counter.textContent = `${composerValue.length} / 500`;
    }
    if (event.target.matches("[data-note-input]")) {
      const counter = document.querySelector("[data-note-counter]");
      if (counter) {
        counter.textContent = `${event.target.value.length} / 2000`;
        counter.classList.toggle("is-over", event.target.value.length > 2000);
      }
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches(".edit-input")) {
      event.preventDefault();
      const button = document.querySelector(`[data-action="保存待办编辑"][data-id="${event.target.dataset.id}"]`);
      if (button) button.click();
    }
  });

  document.querySelectorAll("[data-state-select]").forEach((select) => {
    select.addEventListener("change", () => setState(select.value));
  });

  window.addEventListener("hashchange", () => {
    const next = location.hash.replace("#state=", "");
    viewState = validStates.includes(next) ? next : "data";
    editingId = null;
    reminderClosed = false;
    render();
  });

  render();
})();
