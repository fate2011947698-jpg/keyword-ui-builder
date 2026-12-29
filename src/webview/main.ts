import { components, getComponent } from '../shared/components.ts';
import { generateCode } from '../shared/generator.ts';
import type { CodeResult, ParamDef, ParamValues } from '../shared/types.ts';

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}
declare function acquireVsCodeApi(): VsCodeApi;

interface PanelState {
  selectedId: string;
  /** 每个组件各自记住参数 */
  values: Record<string, ParamValues>;
}

const vscode = acquireVsCodeApi();

function cloneDefaults(): Record<string, ParamValues> {
  const out: Record<string, ParamValues> = {};
  for (const c of components) out[c.id] = { ...c.defaults };
  return out;
}

function loadState(): PanelState {
  const saved = vscode.getState() as Partial<PanelState> | undefined;
  const values = cloneDefaults();
  if (saved?.values && typeof saved.values === 'object') {
    for (const c of components) {
      const v = saved.values[c.id];
      if (v && typeof v === 'object') values[c.id] = { ...values[c.id], ...v };
    }
  }
  let selectedId = components[0].id;
  if (saved?.selectedId && getComponent(saved.selectedId)) selectedId = saved.selectedId;
  return { selectedId, values };
}

const state = loadState();

function save(): void {
  vscode.setState(state);
}

// ---------- 页面骨架 ----------

const app = document.getElementById('app')!;
app.innerHTML = `
  <section class="block">
    <div class="block-title">选一个关键词</div>
    <div class="palette" id="palette"></div>
  </section>
  <section class="block">
    <div class="block-title">参数（CSS）</div>
    <div class="form" id="form"></div>
  </section>
  <section class="block">
    <div class="block-title">实时预览</div>
    <div class="preview" id="preview"></div>
  </section>
  <section class="block">
    <div class="block-title">生成的代码</div>
    <pre class="code" id="code"></pre>
    <div class="actions">
      <button class="btn btn-primary" id="insert">插入到编辑器</button>
      <button class="btn" id="copy">复制代码</button>
    </div>
  </section>
`;

const paletteEl = document.getElementById('palette')!;
const formEl = document.getElementById('form')!;
const previewEl = document.getElementById('preview')!;
const codeEl = document.getElementById('code')!;

// ---------- 关键词网格 ----------

function renderPalette(): void {
  paletteEl.innerHTML = '';
  for (const c of components) {
    const chip = document.createElement('button');
    chip.className = 'chip' + (c.id === state.selectedId ? ' active' : '');
    chip.textContent = c.name;
    chip.title = `生成 .${c.className}`;
    chip.addEventListener('click', () => {
      if (state.selectedId === c.id) return;
      state.selectedId = c.id;
      save();
      renderPalette();
      renderForm();
      refresh();
    });
    paletteEl.appendChild(chip);
  }
}

// ---------- 参数表单 ----------

function updateValue(key: string, value: string | number | boolean): void {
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
  }

  row.append(label, control);
  return row;
}

// ---------- 预览 + 代码输出 ----------

let refreshTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleRefresh(): void {
  if (refreshTimer !== undefined) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined;
    refresh();
  }, 60);
}

function refresh(): void {
  const comp = getComponent(state.selectedId)!;
  const result = generateCode(comp.id, state.values[comp.id]);
  renderPreview(result);
  codeEl.textContent = `${result.css}\n\n${result.html}`;
}

function renderPreview(result: CodeResult): void {
  const root = previewEl.shadowRoot ?? previewEl.attachShadow({ mode: 'open' });
  root.innerHTML = '';

  const style = document.createElement('style');
  style.textContent = `
    :host { display: block; }
    .stage {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 150px;
      padding: 16px;
      background: #f5f6f8;
      border-radius: 6px;
      font-family: system-ui, "Segoe UI", "Microsoft YaHei", sans-serif;
      box-sizing: border-box;
      overflow: auto;
    }
    .stage * { box-sizing: border-box; }
    ${result.css}
  `;

  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.innerHTML = result.html;

  root.append(style, stage);
}

// ---------- 按钮 ----------

document.getElementById('insert')!.addEventListener('click', () => {
  vscode.postMessage({
    type: 'insertCode',
    componentId: state.selectedId,
    values: state.values[state.selectedId],
  });
});

document.getElementById('copy')!.addEventListener('click', () => {
  vscode.postMessage({ type: 'copyCode', text: codeEl.textContent ?? '' });
});

// ---------- 启动 ----------

renderPalette();
renderForm();
refresh();
