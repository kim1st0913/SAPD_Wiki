(() => {
  'use strict';
  const components = (window.sapdComponents = window.sapdComponents || {});
  const app = document.getElementById('app');
  if (!app) return;
  const all = (root, selector) => [...root.querySelectorAll(selector)];
  const processed = new WeakSet();
  const expansions = new Map();
  const keys = new WeakMap();
  const fieldViews = new WeakMap();
  const fullFieldTables = new Set();
  let activeOutline = null;
  const searchBars = new WeakMap();
  const compact = matchMedia('(max-width: 1359px)');
  const splitInspector = matchMedia('(min-width: 1280px)');
  const linked = new WeakMap();
  const requested = new WeakSet();
  let catalog = null;
  let restoreTab = '';
  const codes = new Map();
  const lineage = row => (row?.dataset.standardLineage || '').split(/\s+/).filter(Boolean);

  function isStandardView() {
    return typeof state !== 'undefined' && state.activeView === 'maintenance' && state.activeMaintenancePage === 'standards';
  }

  // Index only the IDs already in the capability directory. A duplicate
  // code pointing to different objects cannot be used for navigation.
  function indexDirectory(categories) {
    if (categories === catalog) return;
    catalog = categories;
    codes.clear();
    function collect(item) {
      const code = item?.code?.trim();
      if (code && item.id) {
        const previous = codes.get(code);
        codes.set(code, previous === undefined || previous?.id === item.id ? item : null);
      }
      for (const field of ['domains', 'capabilities', 'focuses']) (item?.[field] || []).forEach(collect);
    }
    categories.forEach(collect);
  }

  function bindFocus(node, item) {
    linked.set(node, item);
    node.classList.add('r4-coded', 'r4-ref-link');
    node.setAttribute('role', 'link');
    node.tabIndex = 0;
  }

  function currentPanel(stack) {
    return stack.matches('.standard-framework-tabbed') ? stack.querySelector('.standard-framework-tab-panel.active') : stack;
  }

  function markLinks(stack) {
    const panel = currentPanel(stack);
    if (!panel?.querySelector('.standard-focus-code')) return;
    const categories = state.capability?.categories;
    if (!categories?.length) {
      // The standard package can arrive before the capability directory.
      // Use the app's deduplicated request; a failed request stays plain.
      if (!requested.has(stack) && !state.loadedPackages.has('capability')) {
        requested.add(stack);
        loadDataPackage('capability').then(() => {
          if (stack.isConnected && isStandardView() && state.capability?.categories?.length) markLinks(stack);
        });
      }
      return;
    }
    const updated = categories !== catalog;
    indexDirectory(categories);
    const selector = updated ? '.standard-focus-code' : '.standard-focus-code:not(.r4-coded)';
    for (const node of panel.querySelectorAll(selector)) {
      const item = codes.get(node.textContent.trim());
      if (item) bindFocus(node, item);
      else {
        linked.delete(node);
        node.classList.add('r4-coded');
        node.classList.remove('r4-ref-link');
        node.removeAttribute('role');
      }
    }

    const selection = state.maintenanceDetail;
    const selected = panel.querySelector('tr.active[data-standard-row-id]');
    if (!selection?.id || selection.route !== state.activeRoute || selected?.dataset.standardRowId !== selection.id
        || selected.dataset.standardTargetRef !== selection.targetRef) return;
    for (const label of app.querySelectorAll('#sourceDetail .r3-facts dt')) {
      if (label.textContent.trim() !== '关联安全能力/关注点') continue;
      const value = label.nextElementSibling;
      if (!value || (!updated && value.querySelector('[data-r4-focus-code]'))) continue;
      const original = value.dataset.copyText || value.textContent;
      const refs = original.trim().split(/\s+/);
      if (!refs.every(code => codes.get(code)?.id)) {
        if (value.querySelector('[data-r4-focus-code]')) value.textContent = original;
        continue;
      }
      value.replaceChildren(...refs.map(code => {
        const target = codes.get(code);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = code;
        button.dataset.r4FocusCode = code;
        button.title = target.title || code;
        bindFocus(button, target);
        return button;
      }));
    }
  }

  function openFocus(event) {
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    const node = event.target.closest?.('.r4-ref-link');
    if (!node || !isStandardView()) return;
    event.preventDefault();
    event.stopPropagation();
    const item = linked.get(node);
    if (state.capability?.categories !== catalog || !item || codes.get(node.textContent.trim()) !== item) return;
    components.StandardFrameworkTable?.hideTooltip?.();
    resumeShellVisit({ route: '/capability-mapping', selectedCapabilityId: item.id, tab: 'overview', title: item.title || item.code });
  }
  app.addEventListener('click', openFocus, true);
  app.addEventListener('keydown', openFocus, true);

  function updateGroups(table, expanded) {
    for (const row of table.querySelectorAll('[data-standard-group],[data-standard-lineage]')) {
      row.hidden = lineage(row).some(group => !expanded.has(group));
      const id = row.dataset.standardGroup;
      if (!id) continue;
      const open = expanded.has(id);
      row.classList.toggle('expanded', open);
      row.querySelector('.standard-group-toggle')?.setAttribute('aria-expanded', String(open));
    }
  }
  function remember(table) {
    const key = keys.get(table);
    if (key) expansions.set(key, new Set(all(table, '[data-standard-group].expanded').map(row => row.dataset.standardGroup)));
    if (table.matches('.mlps-level-3-table')) inspectMlpsClause();
  }
  document.addEventListener('click', event => {
    const toggle = event.target.closest?.('#sourceList .standard-framework-table .standard-group-toggle');
    if (toggle) remember(toggle.closest('table'));
  });
  document.addEventListener('sapd:standard-table-select', event => {
    if (document.activeElement?.closest('.r4-ref-tools')) restoreTab = event.detail?.tableId || '';
  }, true);

  function splitFunctions(text) {
    let part = '', depth = 0;
    const labels = [];
    for (const char of text) {
      if (/[（(【\[]/.test(char)) depth++;
      else if (/[）)】\]]/.test(char)) depth = Math.max(0, depth - 1);
      if (!depth && /[、,，\n]/.test(char)) {
        if (part.trim()) labels.push(part.trim());
        part = '';
      } else part += char;
    }
    if (part.trim()) labels.push(part.trim());
    return labels;
  }
  function workforce(table) {
    const descriptions = all(table, 'td[data-column="任务描述"]');
    const limited = table.closest('.standard-framework-table-scroll')?.previousElementSibling?.matches('.standard-framework-render-limit');
    if (descriptions.length && !limited && descriptions.every(cell => !cell.dataset.copyText.trim())) {
      for (const cell of table.querySelectorAll('[data-column="任务描述"]')) cell.classList.add('standard-column-secondary');
    }
    for (const list of table.querySelectorAll('.workforce-function-chip-list')) {
      const value = list.closest('td').dataset.copyText;
      if (!value || list.querySelector('mark')) continue;
      const labels = splitFunctions(value);
      if (!labels.length) continue;
      const chips = labels.map((label, i) => {
        const chip = document.createElement('span');
        chip.className = 'workforce-function-chip';
        chip.textContent = label;
        chip.hidden = i >= 3;
        return chip;
      });
      list.replaceChildren(...chips);
      if (labels.length <= 3) continue;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'r4-ref-more';
      more.setAttribute('aria-expanded', 'false');
      more.setAttribute('aria-label', '展开其余 ' + (labels.length - 3) + ' 项职能');
      more.textContent = '+' + (labels.length - 3);
      more.addEventListener('click', event => {
        event.stopPropagation();
        const open = more.getAttribute('aria-expanded') !== 'true';
        chips.slice(3).forEach(chip => { chip.hidden = !open; });
        more.setAttribute('aria-expanded', String(open));
        more.setAttribute('aria-label', open ? '收起职能' : '展开其余 ' + (labels.length - 3) + ' 项职能');
        more.textContent = open ? '收起' : '+' + (labels.length - 3);
      });
      list.append(more);
    }
  }

  function fieldSwitch(table, tools, key, query) {
    const columns = all(table, 'thead th[data-column]');
    const primary = columns.filter(th => !th.classList.contains('standard-column-secondary'));
    if (!primary.length || primary.length === columns.length) return;
    const secondary = all(table, '.standard-column-secondary');
    const headings = all(table, '.standard-group-row td[colspan]');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'standard-field-switch';
    const apply = full => {
      table.classList.toggle('standard-compact', !full);
      for (const cell of secondary) cell.hidden = !full;
      for (const cell of headings) cell.colSpan = full ? columns.length : primary.length;
      toggle.textContent = full ? '精简显示' : '全部字段';
      toggle.setAttribute('aria-pressed', String(full));
      toggle.title = full ? '仅显示主要字段' : '显示' + columns.filter(th => !primary.includes(th)).map(th => th.textContent.trim()).join('、');
    };
    // Keep the same passage in view even when its preceding rows reflow.
    toggle.addEventListener('click', () => {
      const pane = table.closest('.standard-framework-table-scroll');
      const top = pane.scrollTop + table.tHead.offsetHeight;
      const row = all(table, 'tbody > tr:not([hidden])').find(row => row.offsetTop + row.offsetHeight > top);
      const offset = row ? row.offsetTop - pane.scrollTop : 0;
      const full = table.classList.contains('standard-compact');
      apply(full);
      if (!query) {
        if (full) fullFieldTables.add(key);
        else fullFieldTables.delete(key);
      }
      if (row) pane.scrollTop = row.offsetTop - offset;
      if (typeof scheduleAnnotationAnchorMarkers === 'function') scheduleAnnotationAnchorMarkers('standard-field-switch');
    });
    // A search may match a secondary field. Keep that hit readable without
    // overwriting the user's preferred view of the unfiltered table.
    apply(Boolean(query) || fullFieldTables.has(key));
    fieldViews.set(table, apply);
    tools.append(toggle);
  }

  function revealField(anchor) {
    const cell = anchor?.closest?.('td.standard-column-secondary[hidden],th.standard-column-secondary[hidden]');
    const table = cell?.closest('table.standard-framework-table');
    if (table && isStandardView()) fieldViews.get(table)?.(true);
  }

  function closeOutline(restore = false) {
    if (!activeOutline) return;
    const { toggle, panel } = activeOutline;
    activeOutline = null;
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (restore && toggle.isConnected) toggle.focus({ preventScroll: true });
  }

  function outsideOutline(event) {
    if (activeOutline && !activeOutline.panel.contains(event.target) && !activeOutline.toggle.contains(event.target)) closeOutline();
  }
  document.addEventListener('pointerdown', outsideOutline, true);
  document.addEventListener('focusin', outsideOutline, true);

  function outline(table, groups, tools, toolbar) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'standard-outline-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = components.shellIcon?.('menu', 16) || '';
    toggle.append('条款目录');
    tools.prepend(toggle);

    const panel = document.createElement('nav');
    panel.className = 'standard-outline';
    panel.id = 'standardOutline';
    panel.setAttribute('aria-label', '条款目录');
    panel.hidden = true;
    toggle.setAttribute('aria-controls', panel.id);
    toolbar.append(panel);
    // Include collapsed descendants in the directory, but only groups actually
    // present in this filtered, possibly capped table. No inferred chapters.
    function populate() {
      const fragment = document.createDocumentFragment();
      for (const group of groups) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = group.classList.contains('depth-0') ? 'standard-outline-major' : 'standard-outline-minor';
        item.textContent = group.querySelector('.standard-group-main strong').textContent;
        const count = document.createElement('span');
        count.textContent = group.querySelector('em').textContent;
        item.append(count);
        item.addEventListener('click', () => {
          closeOutline();
          const expanded = new Set(groups.filter(row => row.classList.contains('expanded')).map(row => row.dataset.standardGroup));
          for (const id of [...lineage(group), group.dataset.standardGroup]) expanded.add(id);
          updateGroups(table, expanded);
          remember(table);
          const pane = table.closest('.standard-framework-table-scroll');
          pane.scrollLeft = 0;
          group.querySelector('.standard-group-toggle').focus({ preventScroll: true });
          group.scrollIntoView({ block: 'start', inline: 'nearest' });
        });
        fragment.append(item);
      }
      panel.append(fragment);
    }
    toggle.addEventListener('click', () => {
      if (!panel.hidden) return closeOutline(true);
      if (!panel.childElementCount) populate();
      activeOutline = { panel, toggle };
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      panel.firstElementChild.focus();
    });
    toolbar.addEventListener('keydown', event => {
      if (panel.hidden || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeOutline(true);
      } else if (panel.contains(event.target) && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
        event.preventDefault();
        const next = { ArrowUp: event.target.previousElementSibling, ArrowDown: event.target.nextElementSibling,
          Home: panel.firstElementChild, End: panel.lastElementChild }[event.key];
        next?.focus();
      }
    });
  }

  function moveReadingFocus(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    if (!event.target.matches('tr.r4-click,.standard-group-toggle')) return;
    const row = event.target.closest('tr');
    const first = event.key === 'Home', last = event.key === 'End';
    const step = last || event.key === 'ArrowUp' ? 'previousElementSibling' : 'nextElementSibling';
    let next = first ? row.parentNode.firstElementChild : last ? row.parentNode.lastElementChild : row[step];
    event.preventDefault();
    while (next) {
      const target = !next.hidden && (next.matches('tr.r4-click') ? next : next.querySelector('.standard-group-toggle'));
      if (target) {
        target.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
      next = next[step];
    }
  }

  // The list and the inspector are both rendered by the original page. Only
  // collapse a verbatim copy belonging to the same, still displayed MLPS row.
  function inspectMlpsClause() {
    if (state.activeStandardFramework !== 'mlps-level-3') return;
    const selection = state.maintenanceDetail;
    if (!selection?.id || selection.route !== state.activeRoute) return;
    const panel = app.querySelector('#sourceDetailPane[data-shell-open="true"] #sourceDetail');
    const head = panel?.querySelector('.r3-detail-head');
    const facts = panel?.querySelector('.r3-facts');
    if (!head || !facts) return;
    const fold = panel.querySelector('.r42-clause-copy');
    const body = (fold || head).querySelector('.source-entity-desc');
    const title = head.querySelector('.source-entity-title');
    if (!body || !title) return;
    const row = app.querySelector('#sourceList .mlps-level-3-table tr.active[data-standard-row-id]');
    const original = row?.querySelector('td[data-column="等保三级控制要求"]')?.dataset.copyText;
    const same = row?.dataset.standardRowId === selection.id && row.dataset.standardTargetRef === selection.targetRef
      && original?.trim() === (title.textContent + body.textContent).trim();
    if (same) {
      for (const label of facts.querySelectorAll('dt')) {
        if (label.textContent.trim() === '关联安全能力/关注点') label.parentElement.classList.add('r42-clause-mappings');
      }
    }
    if (!same || !splitInspector.matches || row.hidden) {
      if (fold) {
        head.append(body);
        fold.remove();
      }
      return;
    }
    if (fold) return;
    const copy = document.createElement('details');
    copy.className = 'r42-clause-copy';
    const summary = document.createElement('summary');
    summary.textContent = '条文全文';
    copy.append(summary, body);
    facts.after(copy);
  }

  function standards(stack) {
    if (processed.has(stack)) return;
    const list = stack.closest('#sourceList');
    const toolbar = list.querySelector('.source-local-search-toolbar.is-standards');
    const leading = toolbar?.querySelector('.source-local-toolbar-leading');
    if (!leading) return;
    processed.add(stack);
    const panel = currentPanel(stack);
    const table = panel?.querySelector('.standard-framework-table');
    const tabs = stack.querySelector('.standard-framework-tabs');
    toolbar.classList.add('r4-ref-bar');
    const tools = document.createElement('div');
    tools.className = 'r4-ref-tools standard-framework-tabbed';
    leading.append(tools);
    if (tabs) {
      for (const tab of tabs.querySelectorAll('[data-tab-target]')) {
        const label = tab.querySelector('span');
        const id = tab.dataset.tabTarget;
        const name = label.textContent.trim();
        tab.title = tab.getAttribute('aria-label') || name;
        if (tab.dataset.frameworkId === 'workforce-reference-standards') {
          label.textContent = (id.startsWith('gartner-') ? 'Gartner' : 'GB/T 42446') + ' · ' + name;
          tab.setAttribute('aria-label', label.textContent);
        } else if (id === 'crf-safeguards-core-2026' || id === 'csf-core') label.textContent = 'Core';
        else if (id === 'crf-maturity-model-2026') label.textContent = '成熟度';
        else if (id === 'csf-tiers') label.textContent = 'Tiers';
        else if (id.startsWith('dsp-scf-')) label.textContent = id.includes('maturity') ? '成熟度' : 'SCF 控制项';
      }
      tools.append(tabs);
      const selected = tabs.querySelector('[aria-selected="true"]');
      if (restoreTab && selected?.dataset.tabTarget === restoreTab) {
        restoreTab = '';
        selected.focus({ preventScroll: true });
      }
    }
    if (!table) return;
    for (const th of table.querySelectorAll('th[data-column]')) {
      const title = th.dataset.column;
      const shortTitle = {
        'CRF成熟度等级': '成熟度', '关联安全能力/关注点': '关联能力/关注点',
        '网络安全风险治理（Cybersecurity Risk Governance, GV）': '网络安全风险治理',
        '网络安全风险管理（Cybersecurity Risk Management, ID/PR/DE/RS/RC）': '网络安全风险管理',
      }[title];
      if (shortTitle) {
        th.title = title;
        th.setAttribute('aria-label', title);
        th.textContent = shortTitle;
      }
    }
    if (table.matches('.workforce-reference-table')) workforce(table);
    const query = list.querySelector('#sourceSearchInput')?.value.trim();
    const key = [state.activeStandardFramework, panel.dataset.tabPanel || state.activeStandardTableId].join(':');
    table.addEventListener('keydown', moveReadingFocus);
    const groups = all(table, '[data-standard-group]');
    if (!groups.length) return fieldSwitch(table, tools, key, query);
    outline(table, groups, tools, toolbar);
    if (!query) {
      keys.set(table, key);
      const selected = table.querySelector('tr.active[data-standard-lineage]');
      // Preserve the shell's restored branches. The first branch is opened
      // for reading only; it never selects the first row as an object.
      const restored = groups.filter(row => row.classList.contains('expanded')).map(row => row.dataset.standardGroup);
      const saved = expansions.get(key);
      const expanded = new Set(saved || (restored.length ? restored : lineage(table.querySelector('tr[data-standard-row-id]'))));
      restored.forEach(id => expanded.add(id));
      if (selected) lineage(selected).forEach(id => expanded.add(id));
      updateGroups(table, expanded);
    }
    const buttons = document.createElement('div');
    buttons.className = 'r4-ref-expansion';
    for (const open of [true, false]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = open ? '全部展开' : '全部收起';
      button.addEventListener('click', () => {
        updateGroups(table, new Set(open ? groups.map(row => row.dataset.standardGroup) : []));
        remember(table);
      });
      buttons.append(button);
    }
    tools.append(buttons);
    fieldSwitch(table, tools, key, query);
  }

  function lifecycle() {
    const header = document.getElementById('appPageHeader');
    for (const workspace of app.querySelectorAll('#devLifecycleWorkspace, #dataLifecycleWorkspace')) {
      const bar = workspace.querySelector('.lifecycle-stage-bar');
      const search = bar?.querySelector('.lifecycle-stage-search') || searchBars.get(workspace);
      if (!bar || !search) continue;
      searchBars.set(workspace, search);
      const active = !workspace.matches('.is-hidden,[hidden]');
      const holder = active && compact.matches && header ? header : bar;
      if (search.parentNode !== holder) holder.append(search);
      if (active && header) {
        const title = header.querySelector('#appPageTitle');
        if (title?.childNodes.length === 1 && title.firstChild.nodeType === Node.TEXT_NODE) {
          const clean = title.textContent.replace(/([\u4e00-\u9fff])\s*(LC-(?:AP|DT))/g, '$1 $2').replace(/(LC-(?:AP|DT))\s*([\u4e00-\u9fff])/g, '$1 $2');
          if (title.textContent !== clean) title.firstChild.data = clean;
        }
      }
    }
  }
  // Called after the owning workspace renders and after the shell replaces
  // the page header. Do not observe or re-render unrelated application DOM.
  function refresh() {
    lifecycle();
    if (activeOutline && (!activeOutline.panel.isConnected || !isStandardView())) closeOutline();
    if (!isStandardView()) return;
    const stack = app.querySelector('#sourceList .standard-framework-stack');
    if (!stack) return;
    standards(stack);
    markLinks(stack);
    inspectMlpsClause();
  }

  compact.addEventListener('change', lifecycle);
  splitInspector.addEventListener('change', () => {
    if (isStandardView()) {
      if (!splitInspector.matches && state.maintenanceDetail && activeOutline) {
        closeOutline();
        app.querySelector('#sourceDetailPane [data-shell-auxiliary-dismiss]')?.focus({ preventScroll: true });
      }
      inspectMlpsClause();
    }
  });
  components.ReferenceTables = { refresh, revealField };
})();
