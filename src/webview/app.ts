import { components, getComponent } from '../shared/components.ts';
import { generateCode, normalizeResponsive } from '../shared/generator.ts';
import {
  DEVICE_WIDTH,
  flattenCssForWidth,
  formatComponent,
  formatPage,
  generatePage,
  type Device,
  type FormattedOutput,
} from '../shared/formats.ts';
import { themes, applyTheme } from '../shared/themes.ts';
import { pageTemplates, getTemplate } from '../shared/templates.ts';
import type { ComponentDef, OutputFormat, PageLayout, ParamDef, ParamValue, ParamValues } from '../shared/types.ts';
import type { LinkedMeta } from '../shared/linked.ts';

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}
declare function acquireVsCodeApi(): VsCodeApi;

interface PageEntry {
  componentId: string;
  values: ParamValues;
  children: PageEntry[];
}

interface LinkedInfo {
  sid: string;
  kind: 'component' | 'page';
  /** 打开的块是否被手动修改过（内容指纹不符） */
  modified: boolean;
}

interface PanelState {
  tab: 'component' | 'page';
  selectedId: string;
  format: OutputFormat;
  pageLayout: PageLayout;
  /** 预览模拟宽度档位（手机 / 平板 / 桌面） */
  device: Device;
  /** 每个组件各自记住参数 */
  values: Record<string, ParamValues>;
  /** 页面清单：定格的组件 + 参数快照 */
  page: PageEntry[];
  /** 正在联动编辑的块（来自「编辑光标处的块」命令） */
  linked: LinkedInfo | null;
}

/**
 * 面板入口：渲染骨架、绑定事件、恢复上次状态。
 * 单独导出成函数（而不是模块顶层直接执行），方便在测试里用 jsdom 多次调用。
 */
export function initApp(): void {
  const vscode = acquireVsCodeApi();

  /** 浅克隆参数值（响应式对象单独复制，避免和默认值/快照共享引用） */
  function cloneParamValues(src: ParamValues): ParamValues {
    const out: ParamValues = {};
    for (const [k, v] of Object.entries(src)) out[k] = v && typeof v === 'object' ? { ...v } : v;
    return out;
  }

  function cloneDefaults(): Record<string, ParamValues> {
    const out: Record<string, ParamValues> = {};
    for (const c of components) out[c.id] = cloneParamValues(c.defaults);
    return out;
  }

  /** 把 saved.page 规范成树：旧数据没有 children 字段时补空数组 */
  function normalizePage(raw: unknown): PageEntry[] {
    const out: PageEntry[] = [];
    if (!Array.isArray(raw)) return out;
    for (const r of raw) {
      const it = r as Partial<PageEntry> | null;
      if (it && typeof it.componentId === 'string' && getComponent(it.componentId)) {
        out.push({
          componentId: it.componentId,
          values: it.values && typeof it.values === 'object' ? { ...it.values } : {},
          children: normalizePage(it.children),
        });
      }
    }
    return out;
  }

  function loadState(): PanelState {
    const saved = vscode.getState() as Partial<PanelState> | undefined;
    const values = cloneDefaults();
    if (saved?.values && typeof saved.values === 'object') {
      for (const c of components) {
        const v = saved.values[c.id];
        if (v && typeof v === 'object') {
          for (const [k, val] of Object.entries(v)) {
            values[c.id][k] = val && typeof val === 'object' ? { ...val } : val;
          }
        }
      }
    }
    let selectedId = components[0].id;
    if (saved?.selectedId && getComponent(saved.selectedId)) selectedId = saved.selectedId;

    const format: OutputFormat =
      saved?.format === 'tailwind' || saved?.format === 'vue' || saved?.format === 'vue-props' ? saved.format : 'html';

    const page: PageEntry[] = normalizePage(saved?.page);

    const tab: 'component' | 'page' = saved?.tab === 'page' ? 'page' : 'component';
    const pageLayout: PageLayout =
      saved?.pageLayout === 'column' || saved?.pageLayout === 'row' ? saved.pageLayout : 'stack';
    const device: Device = saved?.device === 'mobile' || saved?.device === 'tablet' ? saved.device : 'desktop';
    let linked: LinkedInfo | null = null;
    const l = saved?.linked as Partial<LinkedInfo> | null | undefined;
    if (l && typeof l.sid === 'string' && (l.kind === 'component' || l.kind === 'page')) {
      linked = { sid: l.sid, kind: l.kind, modified: l.modified === true };
    }
    return { tab, selectedId, format, pageLayout, device, values, page, linked };
  }

  const state = loadState();

  function save(): void {
    vscode.setState(state);
  }

  // ---------- 页面骨架 ----------

  const app = document.getElementById('app')!;
  app.innerHTML = `
  <div class="linked-bar" id="linked-bar" hidden>
    <span id="linked-text"></span>
    <span class="linked-actions">
      <button class="btn btn-mini" id="linked-update">更新到编辑器</button>
      <button class="btn btn-mini" id="linked-unlink">断开</button>
    </span>
  </div>
  <nav class="tabs">
    <button class="tab" id="tab-component">组件</button>
    <button class="tab" id="tab-page">页面清单 <span class="badge zero" id="page-count">0</span></button>
  </nav>

  <section id="pane-component">
    <div class="block">
      <div class="block-title">选一个关键词</div>
      <input type="text" id="palette-search" class="palette-search" placeholder="搜索关键词…" spellcheck="false" />
      <div class="palette" id="palette"></div>
    </div>
    <div class="block">
      <div class="block-title">参数（CSS）</div>
      <div class="actions param-actions">
        <button class="btn" id="reset-params" title="恢复当前组件的默认参数">重置参数</button>
        <select id="theme-select" title="给当前组件套用一套配色"></select>
      </div>
      <div class="form" id="form"></div>
    </div>
    <div class="block">
      <div class="block-title">实时预览 <span class="device-switch"><button class="device-btn" data-device="mobile" title="手机 375px">手机</button><button class="device-btn" data-device="tablet" title="平板 768px">平板</button><button class="device-btn" data-device="desktop" title="桌面 1024px">桌面</button></span></div>
      <div class="preview" id="preview"></div>
    </div>
    <div class="block">
      <div class="block-title">生成的代码</div>
      <div class="field-inline">
        <label for="format-component">输出格式</label>
        <select id="format-component">
          <option value="html">原生 HTML+CSS</option>
          <option value="tailwind">Tailwind CSS 工具类</option>
          <option value="vue">Vue 单文件组件（静态）</option>
          <option value="vue-props">Vue 组件（带 props）</option>
        </select>
      </div>
      <pre class="code" id="code"></pre>
      <div class="actions">
        <button class="btn btn-primary" id="insert">插入到编辑器</button>
        <button class="btn" id="copy">复制代码</button>
      </div>
      <div class="actions">
        <button class="btn btn-add" id="add-page">＋ 加入页面清单</button>
      </div>
    </div>
  </section>

  <section id="pane-page" hidden>
    <div class="block">
      <div class="block-title">页面模板 <span class="hint">一键载入，可在下方继续改</span></div>
      <div class="template-list" id="template-list"></div>
    </div>
    <div class="block">
      <div class="block-title">页面清单 <span class="hint">按顺序从上到下</span></div>
      <div id="page-list"></div>
    </div>
    <div class="block">
      <div class="block-title">整页预览 <span class="device-switch"><button class="device-btn" data-device="mobile" title="手机 375px">手机</button><button class="device-btn" data-device="tablet" title="平板 768px">平板</button><button class="device-btn" data-device="desktop" title="桌面 1024px">桌面</button></span></div>
      <div class="field-inline">
        <label for="page-layout">页面布局</label>
        <select id="page-layout">
          <option value="stack">居中堆叠</option>
          <option value="column">纵向靠左（最大 760px）</option>
          <option value="row">横向排列</option>
        </select>
      </div>
      <div class="preview" id="page-preview"></div>
    </div>
    <div class="block">
      <div class="block-title">整页代码</div>
      <div class="field-inline">
        <label for="format-page">输出格式</label>
        <select id="format-page">
          <option value="html">原生 HTML+CSS</option>
          <option value="tailwind">Tailwind CSS 工具类</option>
          <option value="vue">Vue 单文件组件（静态）</option>
          <option value="vue-props">Vue 组件（带 props）</option>
        </select>
      </div>
      <pre class="code" id="page-code"></pre>
      <div class="actions">
        <button class="btn btn-primary" id="page-insert">插入整页到编辑器</button>
        <button class="btn" id="page-copy">复制整页</button>
      </div>
      <div class="actions">
        <button class="btn" id="page-clear">清空清单</button>
      </div>
    </div>
  </section>
`;

  function $<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  const tabComponentBtn = $<HTMLButtonElement>('tab-component');
  const tabPageBtn = $<HTMLButtonElement>('tab-page');
  const pageCountEl = $<HTMLSpanElement>('page-count');
  const paneComponent = $<HTMLElement>('pane-component');
  const panePage = $<HTMLElement>('pane-page');

  const paletteEl = $('palette');
  const paletteSearchEl = $<HTMLInputElement>('palette-search');
  const formEl = $('form');
  const resetParamsBtn = $<HTMLButtonElement>('reset-params');
  const themeSelectEl = $<HTMLSelectElement>('theme-select');
  const previewEl = $('preview');
  const codeEl = $('code');
  const insertBtn = $<HTMLButtonElement>('insert');
  const copyBtn = $<HTMLButtonElement>('copy');
  const addPageBtn = $<HTMLButtonElement>('add-page');
  const formatComponentSelect = $<HTMLSelectElement>('format-component');

  const templateListEl = $('template-list');
  const pageListEl = $('page-list');
  const pagePreviewEl = $('page-preview');
  const pageCodeEl = $('page-code');
  const pageInsertBtn = $<HTMLButtonElement>('page-insert');
  const pageCopyBtn = $<HTMLButtonElement>('page-copy');
  const pageClearBtn = $<HTMLButtonElement>('page-clear');
  const formatPageSelect = $<HTMLSelectElement>('format-page');
  const pageLayoutSelect = $<HTMLSelectElement>('page-layout');
  const linkedBarEl = $('linked-bar');
  const linkedTextEl = $('linked-text');
  const linkedUpdateBtn = $<HTMLButtonElement>('linked-update');
  const linkedUnlinkBtn = $<HTMLButtonElement>('linked-unlink');

  // ---------- 关键词网格（搜索 + 分组） ----------

  let searchQuery = '';

  function makeChip(c: ComponentDef): HTMLButtonElement {
    const chip = document.createElement('button');
    chip.className = 'chip' + (c.id === state.selectedId ? ' active' : '');
    chip.textContent = c.name;
    chip.title = `生成 .${c.className}`;
    chip.addEventListener('click', () => {
      if (state.selectedId === c.id) return;
      state.selectedId = c.id;
      // 联动编辑单个组件时切换关键词 = 退出联动（避免把别的组件写回原块）
      if (state.linked && state.linked.kind === 'component') state.linked = null;
      save();
      renderPalette();
      renderForm();
      refreshComponent();
      updateLinkedBar();
    });
    return chip;
  }

  function renderPalette(): void {
    paletteEl.innerHTML = '';
    const q = searchQuery.trim().toLowerCase();
    const groups = new Map<string, ComponentDef[]>();
    for (const c of components) {
      if (q && !c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q)) continue;
      const g = c.group ?? '其他';
      const list = groups.get(g);
      if (list) list.push(c);
      else groups.set(g, [c]);
    }
    if (groups.size === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = `没有匹配「${searchQuery.trim()}」的关键词`;
      paletteEl.appendChild(empty);
      return;
    }
    for (const [group, list] of groups) {
      const title = document.createElement('div');
      title.className = 'group-title';
      title.textContent = group;
      paletteEl.appendChild(title);
      const grid = document.createElement('div');
      grid.className = 'palette-grid';
      for (const c of list) grid.appendChild(makeChip(c));
      paletteEl.appendChild(grid);
    }
  }

  // ---------- 参数表单 ----------

  function updateValue(key: string, value: ParamValue): void {
    state.values[state.selectedId][key] = value;
    save();
    scheduleRefresh();
  }

  function renderForm(): void {
    const comp = getComponent(state.selectedId)!;
    const values = state.values[comp.id];
    formEl.innerHTML = '';
    for (const p of comp.params) {
      formEl.appendChild(buildField(p, values));
    }
  }

  function buildField(p: ParamDef, values: ParamValues): HTMLElement {
    const row = document.createElement('div');
    row.className = 'field';

    const label = document.createElement('label');
    label.className = 'field-label';
    label.textContent = p.label;

    const control = document.createElement('div');
    control.className = 'field-control';

    const raw = values[p.key];

    switch (p.type) {
      case 'text': {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = String(raw ?? '');
        input.addEventListener('input', () => updateValue(p.key, input.value));
        control.appendChild(input);
        break;
      }
      case 'textarea': {
        const ta = document.createElement('textarea');
        ta.rows = 2;
        ta.value = String(raw ?? '');
        ta.addEventListener('input', () => updateValue(p.key, ta.value));
        control.appendChild(ta);
        break;
      }
      case 'color': {
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = /^#[0-9a-fA-F]{6}$/.test(String(raw)) ? String(raw) : '#000000';
        const hex = document.createElement('input');
        hex.type = 'text';
        hex.className = 'hex';
        hex.value = String(raw ?? '');
        hex.spellcheck = false;
        picker.addEventListener('input', () => {
          hex.value = picker.value;
          updateValue(p.key, picker.value);
        });
        hex.addEventListener('input', () => {
          const v = hex.value.trim();
          updateValue(p.key, v);
          if (/^#[0-9a-fA-F]{6}$/.test(v)) picker.value = v.toLowerCase();
        });
        control.append(picker, hex);
        break;
      }
      case 'number': {
        const range = document.createElement('input');
        range.type = 'range';
        if (p.min !== undefined) range.min = String(p.min);
        if (p.max !== undefined) range.max = String(p.max);
        if (p.step !== undefined) range.step = String(p.step);
        range.value = String(raw ?? p.min ?? 0);

        const num = document.createElement('input');
        num.type = 'number';
        num.className = 'num';
        if (p.min !== undefined) num.min = String(p.min);
        if (p.max !== undefined) num.max = String(p.max);
        if (p.step !== undefined) num.step = String(p.step);
        num.value = String(raw ?? '');

        range.addEventListener('input', () => {
          num.value = range.value;
          updateValue(p.key, Number(range.value));
        });
        num.addEventListener('input', () => {
          const n = Number(num.value);
          if (num.value !== '' && Number.isFinite(n)) {
            range.value = String(n); // 浏览器会自动把越界值夹到 min/max
            updateValue(p.key, n);
          }
        });
        control.append(range, num);
        break;
      }
      case 'select': {
        const sel = document.createElement('select');
        for (const opt of p.options ?? []) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          sel.appendChild(o);
        }
        sel.value = String(raw ?? '');
        sel.addEventListener('change', () => updateValue(p.key, sel.value));
        control.appendChild(sel);
        break;
      }
      case 'toggle': {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(raw);
        cb.addEventListener('change', () => updateValue(p.key, cb.checked));
        control.appendChild(cb);
        break;
      }
      case 'responsive': {
        const opts = p.options ?? [];
        const fallback = opts[0]?.value ?? '';
        const tiers: { tier: 'mobile' | 'tablet' | 'desktop'; label: string }[] = [
          { tier: 'mobile', label: '手机' },
          { tier: 'tablet', label: '平板' },
          { tier: 'desktop', label: '桌面' },
        ];
        const respRow = document.createElement('div');
        respRow.className = 'resp-row';
        for (const { tier, label } of tiers) {
          const cell = document.createElement('div');
          cell.className = 'resp-cell';
          const tag = document.createElement('span');
          tag.textContent = label;
          const sel = document.createElement('select');
          sel.dataset.tier = tier;
          for (const opt of opts) {
            const o = document.createElement('option');
            o.value = opt.value;
            o.textContent = opt.label;
            sel.appendChild(o);
          }
          const cur = normalizeResponsive(values[p.key]) ?? { mobile: fallback, tablet: fallback, desktop: fallback };
          sel.value = cur[tier];
          sel.addEventListener('change', () => {
            const latest = normalizeResponsive(state.values[state.selectedId][p.key]) ?? {
              mobile: fallback,
              tablet: fallback,
              desktop: fallback,
            };
            updateValue(p.key, { ...latest, [tier]: sel.value });
          });
          cell.append(tag, sel);
          respRow.appendChild(cell);
        }
        control.appendChild(respRow);
        break;
      }
    }

    row.append(label, control);
    return row;
  }

  // ---------- 重置参数 / 配色主题 ----------

  function populateThemeSelect(): void {
    themeSelectEl.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '套用配色主题…';
    themeSelectEl.appendChild(placeholder);
    for (const t of themes) {
      const o = document.createElement('option');
      o.value = t.id;
      o.textContent = t.name;
      themeSelectEl.appendChild(o);
    }
    themeSelectEl.value = '';
  }

  paletteSearchEl.addEventListener('input', () => {
    searchQuery = paletteSearchEl.value;
    renderPalette();
  });

  resetParamsBtn.addEventListener('click', () => {
    const comp = getComponent(state.selectedId)!;
    state.values[comp.id] = cloneParamValues(comp.defaults);
    save();
    renderForm();
    refreshComponent();
  });

  themeSelectEl.addEventListener('change', () => {
    const themeId = themeSelectEl.value;
    if (!themeId) return;
    state.values[state.selectedId] = applyTheme(state.selectedId, state.values[state.selectedId], themeId);
    save();
    renderForm();
    refreshComponent();
    themeSelectEl.value = '';
  });

  // ---------- 预览（Shadow DOM 隔离样式） ----------

  function renderStage(host: HTMLElement, css: string, html: string, page: boolean, width: number): void {
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    root.innerHTML = '';

    const style = document.createElement('style');
    // 整页模式下布局由生成 css 里的 .kw-page 规则控制，stage 只提供画布
    const layout = page
      ? `display: block;
      padding: 16px 12px;
      min-height: 200px;`
      : `display: flex;
      align-items: center;
      justify-content: center;
      min-height: 150px;
      padding: 16px;`;
    style.textContent = `
    :host { display: block; }
    .stage {
      ${layout}
      background: #f5f6f8;
      border-radius: 6px;
      font-family: system-ui, "Segoe UI", "Microsoft YaHei", sans-serif;
      box-sizing: border-box;
      overflow: auto;
    }
    .stage * { box-sizing: border-box; }
    .empty { padding: 24px 8px; text-align: center; font-size: 12px; color: #8a8f99; }
    ${css}
  `;

    const stage = document.createElement('div');
    stage.className = 'stage';
    stage.style.width = `${width}px`;
    if (html === '') {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有内容';
      stage.appendChild(empty);
    } else {
      stage.innerHTML = html;
    }
    root.append(style, stage);
  }

  // ---------- 代码输出 ----------

  function setCodeOutput(pre: HTMLElement, out: FormattedOutput, buttons: HTMLButtonElement[]): void {
    if (out.error) {
      pre.textContent = `⚠ ${out.error}`;
      pre.classList.add('error');
    } else {
      pre.textContent = out.code;
      pre.classList.remove('error');
    }
    for (const b of buttons) b.disabled = Boolean(out.error);
  }

  let refreshTimer: ReturnType<typeof setTimeout> | undefined;

  function scheduleRefresh(): void {
    if (refreshTimer !== undefined) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      refreshComponent();
    }, 60);
  }

  function refreshComponent(): void {
    const comp = getComponent(state.selectedId)!;
    const result = generateCode(comp.id, state.values[comp.id]);
    const width = DEVICE_WIDTH[state.device];
    // Shadow DOM 里的 @media 跟着窗口走，预览前先按模拟宽度拍平
    renderStage(previewEl, flattenCssForWidth(result.css, width), result.html, false, width);
    const out = formatComponent(comp.id, state.values[comp.id], state.format);
    setCodeOutput(codeEl, out, [insertBtn, copyBtn]);
  }

  // ---------- 页面清单 ----------

  function countItems(list: PageEntry[]): number {
    return list.reduce((n, it) => n + 1 + countItems(it.children), 0);
  }

  function updatePageBadge(): void {
    const total = countItems(state.page);
    pageCountEl.textContent = String(total);
    pageCountEl.classList.toggle('zero', total === 0);
  }

  /** 折叠的容器（key 为节点路径 "0-2-1"；仅内存态，重载即重置） */
  const collapsed = new Set<string>();
  /** 正在拖拽的节点完整路径 */
  let dragPath: number[] | null = null;

  function clearDropIndicators(): void {
    for (const el of pageListEl.querySelectorAll('.page-row')) {
      el.classList.remove('drop-before', 'drop-after', 'drop-inside');
    }
  }

  /** 根据指针在行内的纵向位置决定落点：上半 before / 下半 after / 容器中间 inside */
  function dropPosition(row: HTMLElement, clientY: number, canInside: boolean): 'before' | 'after' | 'inside' {
    const rect = row.getBoundingClientRect();
    const rel = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    if (canInside && rel > 0.3 && rel < 0.7) return 'inside';
    return rel < 0.5 ? 'before' : 'after';
  }

  function renderPageList(): void {
    pageListEl.innerHTML = '';
    if (state.page.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'empty-hint';
      hint.textContent = '清单为空。在「组件」页调好参数后点「＋ 加入页面清单」。';
      pageListEl.appendChild(hint);
      return;
    }

    const iconBtn = (text: string, title: string, disabled: boolean, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'icon-btn';
      b.textContent = text;
      b.title = title;
      b.disabled = disabled;
      b.addEventListener('click', onClick);
      return b;
    };

    // 先序遍历树：子元素紧跟父元素后面渲染，用左侧缩进表示层级
    const renderRows = (list: PageEntry[], path: number[], depth: number): void => {
      list.forEach((entry, i) => {
        const def = getComponent(entry.componentId);
        const fullPath = [...path, i];
        const key = fullPath.join('-');
        const isContainer = Boolean(def?.container);
        const hasChildren = isContainer && entry.children.length > 0;
        const isCollapsed = hasChildren && collapsed.has(key);

        const row = document.createElement('div');
        row.className = 'page-row';
        row.style.paddingLeft = `${6 + depth * 14}px`;
        row.draggable = true;

        if (hasChildren) {
          const caret = document.createElement('button');
          caret.className = 'icon-btn caret-btn';
          caret.textContent = isCollapsed ? '▸' : '▾';
          caret.title = isCollapsed ? '展开' : '折叠';
          caret.addEventListener('click', () => {
            if (collapsed.has(key)) collapsed.delete(key);
            else collapsed.add(key);
            renderPage();
          });
          row.appendChild(caret);
        }

        const name = document.createElement('span');
        name.className = 'name';
        const baseName = `${i + 1}. ${def?.name ?? entry.componentId}`;
        name.textContent = isCollapsed ? `${baseName}（已折叠 ${countItems(entry.children)} 项）` : baseName;
        row.appendChild(name);

        const prev = i > 0 ? list[i - 1] : undefined;
        const canIndent = Boolean(prev && getComponent(prev.componentId)?.container);
        row.appendChild(iconBtn('↑', '上移', i === 0, () => moveItemAt(path, i, -1)));
        row.appendChild(iconBtn('↓', '下移', i === list.length - 1, () => moveItemAt(path, i, 1)));
        row.appendChild(
          iconBtn(
            '→',
            canIndent ? '缩进：放进上一个容器' : '缩进（上一个元素不是容器）',
            !canIndent,
            () => indentItemAt(path, i),
          ),
        );
        row.appendChild(iconBtn('←', '取消缩进', path.length === 0, () => outdentItemAt(path, i)));
        row.appendChild(iconBtn('✕', '移除', false, () => removeItemAt(path, i)));
        pageListEl.appendChild(row);

        // ---- 拖拽排序（同层/跨层；拖到容器行中间 = 放进容器） ----
        row.addEventListener('dragstart', (e) => {
          dragPath = fullPath;
          row.classList.add('dragging');
          const dt = (e as DragEvent).dataTransfer;
          if (dt) {
            dt.effectAllowed = 'move';
            dt.setData('text/plain', fullPath.join('-'));
          }
        });
        row.addEventListener('dragend', () => {
          dragPath = null;
          row.classList.remove('dragging');
          clearDropIndicators();
        });
        row.addEventListener('dragover', (e) => {
          if (!dragPath) return;
          e.preventDefault();
          const dt = (e as DragEvent).dataTransfer;
          if (dt) dt.dropEffect = 'move';
          const pos = dropPosition(row, (e as MouseEvent).clientY, isContainer);
          clearDropIndicators();
          row.classList.add(`drop-${pos}`);
        });
        row.addEventListener('dragleave', () => {
          row.classList.remove('drop-before', 'drop-after', 'drop-inside');
        });
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          const from = dragPath;
          dragPath = null;
          clearDropIndicators();
          if (!from) return;
          const pos = dropPosition(row, (e as MouseEvent).clientY, isContainer);
          if (dropNode(from, fullPath, pos)) renderPage();
        });

        if (hasChildren && !isCollapsed) {
          renderRows(entry.children, fullPath, depth + 1);
        }
      });
    };
    renderRows(state.page, [], 0);
  }

  /** 按路径取兄弟列表（path 为从根到父级的各层下标；空数组就是顶层） */
  function listAt(path: number[]): PageEntry[] {
    let list = state.page;
    for (const idx of path) list = list[idx].children;
    return list;
  }

  /** 按完整路径取节点（路径包含节点自己在各层的下标） */
  function nodeAt(path: number[]): PageEntry | undefined {
    if (path.length === 0) return undefined;
    let list = state.page;
    let node: PageEntry | undefined;
    for (let k = 0; k < path.length; k++) {
      node = list[path[k]];
      if (!node) return undefined;
      if (k < path.length - 1) list = node.children;
    }
    return node;
  }

  /** target 是否在 ancestor 的子树里 */
  function isDescendantPath(ancestor: number[], p: number[]): boolean {
    if (p.length <= ancestor.length) return false;
    return ancestor.every((v, k) => p[k] === v);
  }

  /** 拖拽落点操作：把 from 节点移到 target 的 before / after，或 inside 容器末尾。返回是否发生变化 */
  function dropNode(from: number[], target: number[], pos: 'before' | 'after' | 'inside'): boolean {
    if (from.join('-') === target.join('-')) return false;
    if (isDescendantPath(from, target)) return false; // 不能拖进自己的子树
    const fromParent = listAt(from.slice(0, -1));
    const fromIndex = from[from.length - 1];
    const dragNode = fromParent[fromIndex];
    const targetNode = nodeAt(target);
    if (!dragNode || !targetNode) return false;

    if (pos === 'inside') {
      if (!getComponent(targetNode.componentId)?.container) return false;
      fromParent.splice(fromIndex, 1);
      targetNode.children.push(dragNode);
      save();
      return true;
    }

    const targetParent = listAt(target.slice(0, -1));
    fromParent.splice(fromIndex, 1);
    const ti = targetParent.indexOf(targetNode);
    if (ti < 0) return false;
    targetParent.splice(ti + (pos === 'after' ? 1 : 0), 0, dragNode);
    save();
    return true;
  }

  function moveItemAt(path: number[], i: number, delta: number): void {
    const list = listAt(path);
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
    save();
    renderPage();
  }

  /** 缩进：成为前一个兄弟（必须是容器）的最后一个子元素 */
  function indentItemAt(path: number[], i: number): void {
    const list = listAt(path);
    if (i === 0) return;
    const target = list[i - 1];
    if (!getComponent(target.componentId)?.container) return;
    const [moved] = list.splice(i, 1);
    target.children.push(moved);
    save();
    renderPage();
  }

  /** 取消缩进：成为父元素（在上一级里）的下一个兄弟 */
  function outdentItemAt(path: number[], i: number): void {
    if (path.length === 0) return;
    const list = listAt(path);
    const parentIndex = path[path.length - 1];
    const grand = listAt(path.slice(0, -1));
    const [moved] = list.splice(i, 1);
    grand.splice(parentIndex + 1, 0, moved);
    save();
    renderPage();
  }

  function removeItemAt(path: number[], i: number): void {
    const list = listAt(path);
    list.splice(i, 1);
    save();
    renderPage();
  }

  function renderPage(): void {
    renderTemplates();
    renderPageList();
    updatePageBadge();
    const width = DEVICE_WIDTH[state.device];

    if (state.page.length === 0) {
      renderStage(pagePreviewEl, '', '', true, width);
      setCodeOutput(
        pageCodeEl,
        { code: '', error: '页面清单还是空的，先在「组件」页把组件加进来' },
        [pageInsertBtn, pageCopyBtn],
      );
      pageClearBtn.disabled = true;
      return;
    }

    const page = generatePage(state.page, state.pageLayout);
    renderStage(pagePreviewEl, flattenCssForWidth(page.css, width), page.bodyHtml, true, width);
    setCodeOutput(
      pageCodeEl,
      formatPage(state.page, state.format, state.pageLayout),
      [pageInsertBtn, pageCopyBtn],
    );
    pageClearBtn.disabled = false;
  }

  // ---------- 页面模板 ----------

  let armedTemplate: string | null = null;
  let armedTemplateTimer: ReturnType<typeof setTimeout> | undefined;

  /** 深拷贝模板树（避免编辑清单时污染模板定义本身） */
  function clonePageTree(list: readonly PageEntry[]): PageEntry[] {
    return list.map((it) => ({
      componentId: it.componentId,
      values: cloneParamValues(it.values),
      children: clonePageTree(it.children ?? []),
    }));
  }

  function applyTemplate(templateId: string): void {
    const tpl = getTemplate(templateId);
    if (!tpl) return;
    state.page = clonePageTree(tpl.items as PageEntry[]);
    state.pageLayout = tpl.layout;
    collapsed.clear();
    pageLayoutSelect.value = tpl.layout;
    save();
    renderPage();
  }

  function renderTemplates(): void {
    templateListEl.innerHTML = '';
    for (const tpl of pageTemplates) {
      const btn = document.createElement('button');
      const isArmed = armedTemplate === tpl.id;
      btn.className = 'template-card' + (isArmed ? ' armed' : '');
      btn.dataset.template = tpl.id;
      const name = document.createElement('b');
      name.textContent = tpl.name;
      const desc = document.createElement('span');
      desc.textContent = isArmed
        ? `再点一次确认替换当前清单（${countItems(state.page)} 项）`
        : tpl.description;
      btn.append(name, desc);
      btn.addEventListener('click', () => {
        if (state.page.length > 0 && armedTemplate !== tpl.id) {
          armedTemplate = tpl.id;
          if (armedTemplateTimer !== undefined) clearTimeout(armedTemplateTimer);
          armedTemplateTimer = setTimeout(() => {
            armedTemplate = null;
            renderTemplates();
          }, 2500);
          renderTemplates();
          return;
        }
        if (armedTemplateTimer !== undefined) clearTimeout(armedTemplateTimer);
        armedTemplate = null;
        applyTemplate(tpl.id);
      });
      templateListEl.appendChild(btn);
    }
  }

  // ---------- 标签页 / 输出格式 ----------

  function switchTab(tab: 'component' | 'page'): void {
    state.tab = tab;
    save();
    tabComponentBtn.classList.toggle('active', tab === 'component');
    tabPageBtn.classList.toggle('active', tab === 'page');
    paneComponent.hidden = tab !== 'component';
    panePage.hidden = tab !== 'page';
    if (tab === 'page') renderPage();
    else refreshComponent();
  }

  function onFormatChange(value: string): void {
    state.format = value === 'tailwind' || value === 'vue' || value === 'vue-props' ? value : 'html';
    save();
    formatComponentSelect.value = state.format;
    formatPageSelect.value = state.format;
    if (state.tab === 'component') refreshComponent();
    else renderPage();
  }

  tabComponentBtn.addEventListener('click', () => switchTab('component'));
  tabPageBtn.addEventListener('click', () => switchTab('page'));
  formatComponentSelect.addEventListener('change', () => onFormatChange(formatComponentSelect.value));
  formatPageSelect.addEventListener('change', () => onFormatChange(formatPageSelect.value));
  pageLayoutSelect.addEventListener('change', () => {
    const v = pageLayoutSelect.value;
    state.pageLayout = v === 'column' || v === 'row' ? v : 'stack';
    save();
    renderPage();
  });

  // ---------- 按钮 ----------

  insertBtn.addEventListener('click', () => {
    vscode.postMessage({
      type: 'insertCode',
      componentId: state.selectedId,
      values: state.values[state.selectedId],
      format: state.format,
    });
  });

  copyBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'copyCode', text: codeEl.textContent ?? '' });
  });

  addPageBtn.addEventListener('click', () => {
    state.page.push({
      componentId: state.selectedId,
      values: cloneParamValues(state.values[state.selectedId]),
      children: [],
    });
    save();
    updatePageBadge();
    addPageBtn.textContent = '已加入 ✓';
    addPageBtn.disabled = true;
    setTimeout(() => {
      addPageBtn.textContent = '＋ 加入页面清单';
      addPageBtn.disabled = false;
    }, 900);
  });

  pageInsertBtn.addEventListener('click', () => {
    vscode.postMessage({
      type: 'insertPage',
      items: state.page,
      format: state.format,
      layout: state.pageLayout,
    });
  });

  pageCopyBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'copyCode', text: pageCodeEl.textContent ?? '' });
  });

  let clearArmed = false;
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  pageClearBtn.addEventListener('click', () => {
    if (state.page.length === 0) return;
    if (!clearArmed) {
      clearArmed = true;
      pageClearBtn.textContent = '再点一次确认清空';
      clearTimer = setTimeout(() => {
        clearArmed = false;
        pageClearBtn.textContent = '清空清单';
      }, 2500);
      return;
    }
    if (clearTimer !== undefined) clearTimeout(clearTimer);
    clearArmed = false;
    pageClearBtn.textContent = '清空清单';
    state.page = [];
    save();
    renderPage();
  });

  // ---------- 联动编辑（双向绑定） ----------

  function updateLinkedBar(): void {
    if (!state.linked) {
      linkedBarEl.hidden = true;
      return;
    }
    linkedBarEl.hidden = false;
    let text: string;
    if (state.linked.kind === 'component') {
      const def = getComponent(state.selectedId);
      text = `🔗 联动编辑中：${def?.name ?? state.selectedId}`;
    } else {
      text = '🔗 联动编辑中：整页';
    }
    if (state.linked.modified) text += '（已手动修改过）';
    linkedTextEl.textContent = text;
  }

  function loadLinkedBlock(meta: LinkedMeta, modified: boolean): void {
    if (meta.kind === 'component' && meta.componentId) {
      const def = getComponent(meta.componentId);
      if (!def) return;
      state.selectedId = meta.componentId;
      const merged: ParamValues = cloneParamValues(def.defaults);
      for (const [k, v] of Object.entries(meta.values ?? {})) {
        merged[k] = v && typeof v === 'object' ? { ...v } : v;
      }
      state.values[meta.componentId] = merged;
      state.format = meta.format;
      state.linked = { sid: meta.sid, kind: 'component', modified };
      searchQuery = '';
      paletteSearchEl.value = '';
      formatComponentSelect.value = state.format;
      formatPageSelect.value = state.format;
      renderPalette();
      renderForm();
      updateLinkedBar();
      switchTab('component');
    } else if (meta.kind === 'page' && Array.isArray(meta.items)) {
      state.page = normalizePage(meta.items);
      state.format = meta.format;
      state.pageLayout = meta.layout ?? 'stack';
      state.linked = { sid: meta.sid, kind: 'page', modified };
      formatComponentSelect.value = state.format;
      formatPageSelect.value = state.format;
      pageLayoutSelect.value = state.pageLayout;
      updateLinkedBar();
      switchTab('page');
    }
  }

  window.addEventListener('message', (e: MessageEvent) => {
    const data = e.data as {
      type?: string;
      meta?: LinkedMeta;
      ok?: boolean;
      error?: string;
      canceled?: boolean;
      modified?: boolean;
    } | null;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'loadBlock' && data.meta) {
      loadLinkedBlock(data.meta, data.modified === true);
    } else if (data.type === 'blockUpdated') {
      if (!state.linked) return;
      if (data.canceled) {
        linkedTextEl.textContent = '已取消更新';
        setTimeout(updateLinkedBar, 1400);
        return;
      }
      if (data.ok) {
        state.linked.modified = false;
        save();
        linkedTextEl.textContent = '已更新到编辑器 ✓';
        setTimeout(updateLinkedBar, 1200);
      } else {
        linkedTextEl.textContent = `更新失败：${data.error ?? '未知错误'}`;
      }
    }
  });

  linkedUpdateBtn.addEventListener('click', () => {
    if (!state.linked) return;
    if (state.linked.kind === 'component') {
      vscode.postMessage({
        type: 'updateBlock',
        componentId: state.selectedId,
        values: state.values[state.selectedId],
        format: state.format,
      });
    } else {
      vscode.postMessage({
        type: 'updateBlock',
        items: state.page,
        format: state.format,
        layout: state.pageLayout,
      });
    }
  });

  linkedUnlinkBtn.addEventListener('click', () => {
    state.linked = null;
    save();
    updateLinkedBar();
  });

  // ---------- 预览宽度（设备档位） ----------

  function updateDeviceButtons(): void {
    for (const b of app.querySelectorAll<HTMLElement>('.device-btn')) {
      b.classList.toggle('active', b.dataset.device === state.device);
    }
  }

  function setDevice(device: Device): void {
    if (state.device === device) return;
    state.device = device;
    save();
    updateDeviceButtons();
    if (state.tab === 'component') refreshComponent();
    else renderPage();
  }

  app.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const btn = target?.closest<HTMLElement>('.device-btn');
    if (!btn) return;
    const d = btn.dataset.device;
    if (d === 'mobile' || d === 'tablet' || d === 'desktop') setDevice(d);
  });

  // ---------- 启动 ----------

  formatComponentSelect.value = state.format;
  formatPageSelect.value = state.format;
  pageLayoutSelect.value = state.pageLayout;
  populateThemeSelect();
  updateDeviceButtons();
  renderPalette();
  renderForm();
  updatePageBadge();
  switchTab(state.tab);
  updateLinkedBar();
  // 通知扩展端：面板已就绪（扩展端据此补发排队的 loadBlock）
  vscode.postMessage({ type: 'ready' });
}
