(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const utils = components.utils || {};

  function text(value) {
    if (utils.text) return utils.text(value);
    return value == null ? "" : String(value);
  }

  function list(value) {
    if (utils.list) return utils.list(value);
    return Array.isArray(value) ? value : [];
  }

  function escape(value) {
    if (utils.escapeHtml) return utils.escapeHtml(value);
    return text(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  const STATUS_LABELS = {
    todo: "待处理",
    reviewing: "处理中",
    waiting_confirm: "待确认",
    confirmed: "已采纳",
    closed: "已关闭",
    deferred: "已忽略",
  };

  const ANCHOR_LABELS = {
    page: "页面",
    object: "对象",
    row: "行",
    field: "值",
    relation: "关系",
  };

  const CANONICAL_ANNOTATION_ROUTES = {
    "/knowledge/technical": "/knowledge/technical",
    "/knowledge/technical-modules": "/knowledge/technical",
    "/knowledge/technical-measures": "/knowledge/technical",
  };

  function canonicalAnnotationRoute(route) {
    const normalized = text(route).trim().replace(/[?#].*$/, "").replace(/\/+$/, "") || "/";
    return CANONICAL_ANNOTATION_ROUTES[normalized] || normalized;
  }

  function isSameAnnotationPageRoute(a, b) {
    return canonicalAnnotationRoute(a) === canonicalAnnotationRoute(b);
  }

  function isInternalTargetMeta(value) {
    const normalized = text(value).trim();
    if (!normalized) return true;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(normalized) || /^[a-z][a-z0-9_]*:/i.test(normalized);
  }

  function annotationTargetMeta(target) {
    const code = text(target?.code).trim();
    return target?.objectType === "page" || code.startsWith("/") || isInternalTargetMeta(code) ? "" : code;
  }

  const drawerScrollMemory = new Map();
  let restoreScheduled = false;

  function drawerScrollKey(panel) {
    const drawer = panel?.closest?.("[data-annotation-drawer]");
    return text(drawer?.dataset?.annotationPageRoute || window.location.pathname || "current-page").trim() || "current-page";
  }

  function rememberDrawerScroll(panel) {
    if (!panel) return;
    drawerScrollMemory.set(drawerScrollKey(panel), panel.scrollTop || 0);
  }

  function restoreDrawerScroll() {
    restoreScheduled = false;
    const panel = document.querySelector(".user-annotation-drawer.is-open .annotation-drawer-scroll, .user-annotation-drawer.is-open .annotation-drawer-panel");
    if (!panel) return;
    const currentNoteCard = panel.querySelector?.(".annotation-note-card[data-annotation-current-note='true']");
    if (currentNoteCard?.open) {
      ensureAnnotationNoteFullyVisible(currentNoteCard, { behavior: "auto" });
      return;
    }
    const remembered = drawerScrollMemory.get(drawerScrollKey(panel));
    if (Number.isFinite(remembered) && remembered > 0) panel.scrollTop = remembered;
  }

  function scheduleDrawerScrollRestore() {
    if (restoreScheduled) return;
    restoreScheduled = true;
    window.requestAnimationFrame(restoreDrawerScroll);
  }

  function ensureAnnotationNoteFullyVisible(noteCard, { behavior = "smooth" } = {}) {
    if (!noteCard?.open) return;
    const panel = noteCard.closest?.(".annotation-drawer-scroll") || noteCard.closest?.(".annotation-drawer-panel");
    if (!panel) return;
    const panelRect = panel.getBoundingClientRect();
    const noteRect = noteCard.getBoundingClientRect();
    if (!panelRect.height || !noteRect.height) return;

    const topGutter = 10;
    const bottomGutter = 18;
    const availableHeight = Math.max(1, panelRect.height - topGutter - bottomGutter);
    let delta = 0;
    if (noteRect.height > availableHeight) {
      delta = noteRect.top - panelRect.top - topGutter;
    } else if (noteRect.bottom > panelRect.bottom - bottomGutter) {
      delta = noteRect.bottom - panelRect.bottom + bottomGutter;
    } else if (noteRect.top < panelRect.top + topGutter) {
      delta = noteRect.top - panelRect.top - topGutter;
    }

    if (Math.abs(delta) > 1) {
      const reduceMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
      const scrollBehavior = reduceMotion || behavior === "auto" ? "auto" : "smooth";
      if (scrollBehavior === "auto") panel.scrollTop += delta;
      else if (typeof panel.scrollBy === "function") panel.scrollBy({ top: delta, behavior: "smooth" });
      else panel.scrollTop += delta;
      window.setTimeout(() => rememberDrawerScroll(panel), scrollBehavior === "auto" ? 0 : 260);
      return;
    }
    rememberDrawerScroll(panel);
  }

  function scheduleAnnotationNoteVisibilityCheck(noteCard) {
    if (!noteCard?.open) return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => ensureAnnotationNoteFullyVisible(noteCard));
    });
  }

  function installDrawerScrollMemory() {
    if (installDrawerScrollMemory.installed) return;
    installDrawerScrollMemory.installed = true;
    document.addEventListener(
      "scroll",
      (event) => {
        const panel = event.target?.closest?.(".annotation-drawer-scroll, .annotation-drawer-panel");
        if (panel) rememberDrawerScroll(panel);
      },
      true,
    );
    document.addEventListener(
      "click",
      (event) => {
        const panel = event.target?.closest?.(".annotation-drawer-scroll, .annotation-drawer-panel");
        if (panel) rememberDrawerScroll(panel);
        if (event.target?.closest?.("[data-annotation-drawer-toggle]")) scheduleDrawerScrollRestore();
      },
      true,
    );
    document.addEventListener(
      "toggle",
      (event) => {
        const noteCard = event.target?.closest?.(".annotation-note-card[data-user-note-id]");
        if (noteCard?.open) scheduleAnnotationNoteVisibilityCheck(noteCard);
      },
      true,
    );
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => Array.from(mutation.addedNodes || []).some((node) => node.nodeType === 1 && (node.matches?.("[data-annotation-drawer]") || node.querySelector?.("[data-annotation-drawer]"))))) {
        scheduleDrawerScrollRestore();
      }
    });
    const observeMount = () => {
      const mount = document.getElementById("userAnnotationMount");
      if (mount) observer.observe(mount, { childList: true, subtree: true });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", observeMount, { once: true });
    else observeMount();
  }

  installDrawerScrollMemory();

  // user_notes timestamps are SQLite CURRENT_TIMESTAMP values (UTC).
  // Preserve an explicit zone/offset on imported timestamps.
  function noteInstant(value) {
    const raw = text(value).trim();
    if (!raw) return NaN;
    const normalized = raw.replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T");
    const sqlite = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw);
    return Date.parse(sqlite ? normalized + "Z" : normalized);
  }

  function noteDate(value) {
    const instant = noteInstant(value);
    if (!Number.isFinite(instant)) return "";
    const date = new Date(instant);
    const two = (part) => String(part).padStart(2, "0");
    return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
  }

  function renderNoteCard(note, { editingNoteId = "", editDraft = "", currentTargetRef = "", currentNoteId = "", index = 0, expandedNoteIds = [], noteContexts = {}, deleteNoteId = "", saving = false } = {}) {
    const disabled = saving ? " disabled" : "";
    const deleting = text(note.id).trim() === deleteNoteId;
    const status = text(note.status || "todo");
    const editing = text(note.id).trim() === text(editingNoteId).trim();
    const anchorType = text(note.anchor_type || "object");
    const anchorLabel = ANCHOR_LABELS[anchorType] || "对象";
    const noteTarget = text(note.object_title || note.object_type || note.page_title || "当前页面");
    const isCurrent = currentNoteId
      ? text(note.id).trim() === text(currentNoteId).trim()
      : text(note.target_ref).trim() === text(currentTargetRef).trim();
    const noteNumber = index + 1;
    const expanded = editing || list(expandedNoteIds).map(text).includes(text(note.id).trim());
    const context = noteContexts[text(note.id).trim()] || note.display_context || {};
    const pathLabel = text(context.pathLabel || context.path_label || context.pageLabel || context.page_label || note.page_title || note.page_route).trim();
    const detailLabel = text(context.detailLabel || context.detail_label || context.targetLabel || context.target_label || "").trim();
    const contextTitle = [pathLabel, detailLabel].filter(Boolean).join(" / ");
    return `
      <details class="annotation-note-card ${isCurrent ? "is-current-anchor" : ""}" data-user-note-id="${escape(note.id)}"${isCurrent ? ' data-annotation-current-note="true"' : ""}${expanded ? " open" : ""}>
        <summary class="annotation-note-summary">
          <span class="annotation-status-pill status-${escape(status)}">${escape(STATUS_LABELS[status] || STATUS_LABELS.todo)}</span>
          <span class="annotation-note-number">#${escape(noteNumber)}</span>
          <span class="annotation-anchor-pill anchor-${escape(anchorType)}">${escape(anchorLabel)}</span>
          <strong title="${escape(noteTarget)}" data-annotation-tooltip="${escape(noteTarget)}">${escape(noteTarget)}</strong>
          ${
            pathLabel || detailLabel
              ? `
                <span class="annotation-note-context" title="${escape(contextTitle)}" data-annotation-tooltip="${escape(contextTitle)}">
                  ${pathLabel ? `<span>${escape(pathLabel)}</span>` : ""}
                  ${detailLabel ? `<small>${escape(detailLabel)}</small>` : ""}
                </span>
              `
              : ""
          }
        </summary>
        <div class="annotation-note-body">
          <div class="annotation-note-meta">
            <time>${escape(noteDate(note.updated_at || note.created_at))}</time>
          </div>
          ${
            editing
              ? `<textarea class="annotation-note-edit" data-user-note-edit-draft="${escape(note.id)}" rows="4"${disabled}>${escape(editDraft)}</textarea>`
              : `<p>${escape(note.body || "暂无 Issue 内容")}</p>`
          }
          <div class="annotation-note-footer">
            <select data-user-note-status="${escape(note.id)}" aria-label="修改 Issue 状态"${disabled}>
              ${Object.entries(STATUS_LABELS)
                .map(([value, label]) => `<option value="${escape(value)}"${value === status ? " selected" : ""}>${escape(label)}</option>`)
                .join("")}
            </select>
            <span class="annotation-note-actions">
              <button type="button" data-user-note-jump="${escape(note.id)}"${disabled}>定位</button>
              <button type="button" data-app-route="/workbench/annotations" data-dashboard-issue-id="${escape(note.id)}"${disabled}>查看详情</button>
              ${
                editing
                  ? `
                    <button type="button" data-user-note-edit-save="${escape(note.id)}"${disabled}>保存</button>
                    <button type="button" data-user-note-edit-cancel${disabled}>取消</button>
                  `
                  : `<button type="button" data-user-note-edit="${escape(note.id)}"${disabled}>编辑</button>`
              }
              ${deleting
                ? `<button type="button" data-user-note-delete-confirm="${escape(note.id)}"${disabled}>确认删除</button>
                   <button type="button" data-user-note-delete-cancel${disabled}>取消</button>`
                : `<button type="button" data-user-note-delete="${escape(note.id)}"${disabled}>删除</button>`}
            </span>
          </div>
        </div>
      </details>
    `;
  }

  function renderNoteList(notes, emptyText, options = {}) {
    const rows = list(notes);
    if (!rows.length) return `<div class="annotation-empty">${escape(emptyText)}</div>`;
    return `<div class="annotation-note-list">${rows.map((row, index) => renderNoteCard(row, { ...options, index })).join("")}</div>`;
  }

  function renderLegacyFavorite(favorite) {
    const note = text(favorite?.note).trim();
    if (!note) return "";
    return `
      <article class="annotation-legacy-note">
        <span>过渡收藏备注</span>
        <p>${escape(note)}</p>
      </article>
    `;
  }

  function renderContextMenu(contextMenu) {
    if (!contextMenu?.target?.targetRef) return "";
    const viewportWidth = Number(window.innerWidth) || 1440;
    const viewportHeight = Number(window.innerHeight) || 900;
    const menuWidth = Math.min(240, Math.max(208, viewportWidth - 16));
    const menuHeight = 132;
    const x = Math.max(8, Math.min(Number(contextMenu.x) || 0, Math.max(8, viewportWidth - menuWidth - 8)));
    const y = Math.max(8, Math.min(Number(contextMenu.y) || 0, Math.max(8, viewportHeight - menuHeight - 8)));
    return `
      <div class="annotation-context-menu" data-annotation-context-menu style="left:${x}px;top:${y}px;">
        <span>${escape(contextMenu.target.objectLabel || "当前选择")}</span>
        <strong title="${escape(contextMenu.target.title || contextMenu.target.code || "")}" data-annotation-tooltip="${escape(contextMenu.target.title || contextMenu.target.code || "当前选择")}">${escape(contextMenu.target.title || contextMenu.target.code || "当前选择")}</strong>
        <button type="button" data-annotation-context-add>新建 Issue</button>
      </div>
    `;
  }

  function renderJumpFailure(jumpFailure) {
    if (!jumpFailure?.noteId) return "";
    const title = text(jumpFailure.targetTitle || "目标位置").trim();
    const message = text(jumpFailure.message || "目标未加载。已停止自动重试，可点击重试定位。").trim();
    return `
      <div class="annotation-jump-failure" role="status" data-annotation-jump-failure>
        <div>
          <strong>定位失败</strong>
          <span title="${escape(title)}" data-annotation-tooltip="${escape(title)}">${escape(title)}</span>
        </div>
        <p>${escape(message)}</p>
        <button type="button" data-annotation-jump-retry="${escape(jumpFailure.noteId)}">重试定位</button>
      </div>
    `;
  }

  function render({ open = false, writing = false, target, pageTarget, notes = [], noteContexts = {}, favorite, status = {}, draft = "", editingNoteId = "", editDraft = "", expandedNoteIds = [], currentNoteId = "", pendingTargetLabel = "", contextMenu = null, jumpFailure = null, returnToIssueId = "", deleteNoteId = "" }) {
    const currentTarget = target || pageTarget;
    if (!currentTarget?.targetRef) return "";
    const loading = status.noteDataState === "loading";
    const unavailable = status.noteDataState === "error";
    const saving = Boolean(status.savingNote);
    const pageRoute = text(pageTarget?.code || "").trim();
    const canonicalPageRoute = canonicalAnnotationRoute(pageRoute);
    const pageNotes = list(notes).filter((note) => isSameAnnotationPageRoute(note.page_route, pageRoute));
    const currentPageCount = pageNotes.length;
    const disabledAttr = saving ? " disabled" : "";
    const countLabel = unavailable ? "读取失败" : loading ? "正在读取" : `当前页 ${currentPageCount} 条`;
    const title = currentTarget.title || currentTarget.code || currentTarget.targetRef;
    const pageTitle = pageTarget?.title || pageTarget?.code || "当前页面";
    const anchorLabel = currentTarget.objectType === "page" ? "当前页面" : currentTarget.objectLabel || "当前对象";
    const targetMeta = annotationTargetMeta(currentTarget);
    const draftGuard = Boolean(status.draftGuard);
    const tabCount = unavailable || loading ? countLabel : `当前页 ${currentPageCount} 条 Issue`;
    const tabAriaLabel = `${open ? "收起" : "展开"}Issue 面板，${tabCount}`;
    return `
      ${renderContextMenu(contextMenu)}
      <aside class="user-annotation-drawer ${open ? "is-open" : ""} ${writing || editingNoteId || draftGuard ? "is-writing" : ""} ${unavailable ? "is-unavailable" : ""} ${currentPageCount ? "has-notes" : ""}" aria-label="批注工作台" data-annotation-drawer data-annotation-page-route="${escape(canonicalPageRoute)}">
        <button class="annotation-drawer-tab" type="button" data-annotation-drawer-toggle aria-expanded="${open ? "true" : "false"}" aria-label="${escape(tabAriaLabel)}" title="${escape(tabAriaLabel)}">
          <span class="annotation-tab-count" aria-hidden="true">${unavailable ? "!" : loading ? "…" : escape(currentPageCount)}</span>
          <span class="annotation-tab-label">Issue</span>
        </button>
        <section class="annotation-drawer-panel" aria-hidden="${open ? "false" : "true"}" ${open ? 'role="dialog" aria-label="记录和处理 Issue"' : 'inert'}>
          <header class="annotation-drawer-header">
            <div>
              <span class="annotation-kicker">${escape(countLabel)}</span>
              <h2>Issue</h2>
            </div>
            ${returnToIssueId ? `<button type="button" class="annotation-drawer-close" data-app-route="/workbench/annotations" data-issue-return="${escape(returnToIssueId)}">回到清单</button>` : ""}
            <button type="button" class="annotation-drawer-close" data-annotation-drawer-close aria-label="收起Issue 面板">收起</button>
          </header>
          <div class="annotation-drawer-fixed">
            <div class="annotation-anchor-strip">
              <span>${escape(anchorLabel)}</span>
              <strong title="${escape(title)}" data-annotation-tooltip="${escape(title)}">${escape(title)}</strong>
              ${targetMeta ? `<small title="${escape(targetMeta)}" data-annotation-tooltip="${escape(targetMeta)}">${escape(targetMeta)}</small>` : ""}
            </div>
            ${
              draftGuard
                ? `
                  <div class="annotation-draft-guard" role="alert">
                    <strong>当前 Issue 尚未保存</strong>
                    <span>准备切换到：${escape(pendingTargetLabel || "新页面")}</span>
                    <div>
                      <button type="button" data-annotation-draft-save-switch${disabledAttr}>保存并切换</button>
                      <button type="button" data-annotation-draft-discard-switch${disabledAttr}>放弃并切换</button>
                      <button type="button" data-annotation-draft-cancel-switch${disabledAttr}>继续编辑</button>
                    </div>
                  </div>
                `
                : ""
            }
            ${status.noteError ? `<div class="annotation-jump-failure" role="alert"><p>${escape(status.noteError)}</p></div>` : ""}
            ${unavailable ? `<div class="annotation-jump-failure" role="alert"><p>Issue 读取失败。${pageNotes.length ? "仍显示上次的记录。" : ""}</p><button type="button" data-user-notes-retry>重新读取</button></div>` : ""}
            ${renderJumpFailure(jumpFailure)}
            <form class="annotation-create-form" data-user-note-form>
              <label for="userAnnotationDraft">新建 Issue</label>
              <textarea id="userAnnotationDraft" data-user-note-draft rows="5" placeholder="记录复核结论、待确认点或需要后续处理的问题。" ${disabledAttr}>${escape(draft)}</textarea>
              <div class="annotation-form-tools">
                <button type="submit"${draftGuard ? " disabled" : disabledAttr}>${escape(saving ? "保存中" : "保存 Issue")}</button>
              </div>
            </form>
          </div>
          <div class="annotation-drawer-scroll">
            ${renderLegacyFavorite(favorite)}
            <section class="annotation-section">
              <h3>${escape(pageTitle)} Issue</h3>
              ${renderNoteList(pageNotes, unavailable ? "暂时无法显示 Issue。" : loading ? "正在读取 Issue…" : "当前页面暂无 Issue", { editingNoteId, editDraft, expandedNoteIds, currentTargetRef: currentTarget.targetRef, currentNoteId, noteContexts, deleteNoteId, saving: saving || draftGuard })}
            </section>
          </div>
        </section>
      </aside>
    `;
  }

  components.UserAnnotationDrawer = { render, noteDate, noteInstant };
})();
