import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { initApp } from '../src/webview/app.ts';

interface VsCodeApiLike {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

interface TestGlobals {
  document: Document;
  acquireVsCodeApi: () => VsCodeApiLike;
}

/** 用 jsdom 搭一个假 webview 环境并初始化面板 */
function setup(savedState?: unknown) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
  const globals = globalThis as unknown as TestGlobals;
  globals.document = dom.window.document as unknown as Document;

  const posted: unknown[] = [];
  let stored: unknown = savedState;
  globals.acquireVsCodeApi = () => ({
    postMessage: (msg) => posted.push(msg),
    getState: () => stored,
    setState: (state) => {
      stored = state;
    },
  });

  initApp();
  const doc = dom.window.document;

  const $ = <T extends Element>(sel: string): T => {
    const el = doc.querySelector(sel);
    if (!el) throw new Error(`找不到元素: ${sel}`);
    return el as unknown as T;
  };
  const chips = () => [...doc.querySelectorAll<HTMLElement>('.chip')];
  const clickChip = (name: string) => {
    const chip = chips().find((c) => c.textContent === name);
    if (!chip) throw new Error(`找不到关键词: ${name}`);
    chip.click();
  };
  const setSelect = (el: HTMLSelectElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };
  const field = (label: string): Element => {
    const f = [...doc.querySelectorAll('.field')].find(
      (x) => x.querySelector('.field-label')?.textContent === label,
    );
    if (!f) throw new Error(`找不到表单字段: ${label}`);
    return f;
  };
  const setFieldText = (label: string, value: string) => {
    const input = field(label).querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  return {
    dom,
    doc,
    $,
    chips,
    clickChip,
    setSelect,
    field,
    setFieldText,
    sleep,
    posted,
    getStored: () => stored as Record<string, unknown> | undefined,
  };
}

test('初始化：搜索框、五个分组与 23 个关键词都渲染出来', () => {
  const t = setup();
  assert.ok(t.$('#palette-search'));
  const titles = [...t.doc.querySelectorAll('.group-title')].map((e) => e.textContent);
  assert.deepEqual(titles, ['基础与表单', '排版', '反馈与提示', '展示', '布局']);
  assert.equal(t.chips().length, 23);
  // 默认选中第一个组件（按钮）并渲染代码与预览
  assert.ok(t.$('#code').textContent?.includes('.kw-btn {'));
  assert.ok(t.$('#preview').shadowRoot, '预览 Shadow DOM 应已挂载');
});

test('搜索过滤：命中 / 空态 / 清空恢复', () => {
  const t = setup();
  const search = t.$<HTMLInputElement>('#palette-search');
  const typeSearch = (v: string) => {
    search.value = v;
    search.dispatchEvent(new t.dom.window.Event('input', { bubbles: true }));
  };
  typeSearch('表格');
  assert.equal(t.chips().length, 1);
  assert.equal(t.chips()[0].textContent, '表格');
  typeSearch('不存在的组件');
  assert.equal(t.chips().length, 0);
  assert.ok(t.doc.querySelector('.empty-hint')?.textContent?.includes('没有匹配'));
  typeSearch('');
  assert.equal(t.chips().length, 23);
});

test('切换组件：表单与代码跟着变', () => {
  const t = setup();
  t.clickChip('输入框');
  assert.ok(t.$('#code').textContent?.includes('.kw-input {'));
  assert.ok(t.field('占位文字'));
  assert.equal(t.getStored()?.selectedId, 'input');
});

test('改参数 → 防抖后代码同步刷新', async () => {
  const t = setup();
  t.setFieldText('文字', '提交');
  assert.ok(!t.$('#code').textContent?.includes('提交'), '刷新是防抖的，同步时刻还没更新');
  await t.sleep(130);
  assert.ok(t.$('#code').textContent?.includes('提交'));
  assert.ok(t.$('#code').textContent?.includes('>提交</button>'));
});

test('输出格式切换：tailwind / vue / html', () => {
  const t = setup();
  const fmt = t.$<HTMLSelectElement>('#format-component');
  t.setSelect(fmt, 'tailwind');
  assert.ok(t.$('#code').textContent?.includes('bg-[#4f8cff]'));
  assert.equal(t.getStored()?.format, 'tailwind');
  t.setSelect(fmt, 'vue');
  assert.ok(t.$('#code').textContent?.includes('<template>'));
  assert.ok(t.$('#code').textContent?.includes('<style scoped>'));
  t.setSelect(fmt, 'html');
  assert.ok(t.$('#code').textContent?.includes('.kw-btn {'));
});

test('重置参数恢复默认值', async () => {
  const t = setup();
  t.setFieldText('文字', '临时文字');
  await t.sleep(130);
  assert.ok(t.$('#code').textContent?.includes('临时文字'));
  t.$<HTMLButtonElement>('#reset-params').click();
  const code = t.$('#code').textContent ?? '';
  assert.ok(code.includes('点击我'));
  assert.ok(!code.includes('临时文字'));
  assert.equal((t.field('文字').querySelector('input') as HTMLInputElement).value, '点击我');
});

test('套用配色主题：颜色参数被替换且下拉复位', () => {
  const t = setup();
  const sel = t.$<HTMLSelectElement>('#theme-select');
  t.setSelect(sel, 'midnight');
  assert.match(t.$('#code').textContent ?? '', /background-color: #58a6ff;/);
  assert.match(t.$('#code').textContent ?? '', /text-decoration|color: #ffffff;/);
  // 表单里的颜色输入框也刷新了
  const hexes = [...t.doc.querySelectorAll<HTMLInputElement>('.hex')].map((i) => i.value);
  assert.ok(hexes.includes('#58a6ff'));
  assert.equal(sel.value, '', '套用后下拉回到占位项');
});

test('页面清单：加入 / 排序 / 移除 / 两次确认清空', async () => {
  const t = setup();
  const badge = () => t.$('#page-count').textContent;
  assert.equal(badge(), '0');

  t.$<HTMLButtonElement>('#add-page').click();
  await t.sleep(950); // 加入按钮有 900ms 防连点
  t.clickChip('输入框');
  t.$<HTMLButtonElement>('#add-page').click();
  assert.equal(badge(), '2');

  t.$<HTMLButtonElement>('#tab-page').click();
  let rows = [...t.doc.querySelectorAll('.page-row')];
  assert.equal(rows.length, 2);
  assert.ok(rows[0].textContent?.includes('按钮'));
  assert.ok(rows[1].textContent?.includes('输入框'));

  // 下移第一个 → 顺序互换
  const downBtn = [...rows[0].querySelectorAll('button')].find((b) => b.textContent === '↓');
  (downBtn as HTMLButtonElement).click();
  rows = [...t.doc.querySelectorAll('.page-row')];
  assert.ok(rows[0].textContent?.includes('输入框'));

  // 移除第一行
  const rm = [...rows[0].querySelectorAll('button')].find((b) => b.textContent === '✕');
  (rm as HTMLButtonElement).click();
  assert.equal(t.doc.querySelectorAll('.page-row').length, 1);
  assert.equal(badge(), '1');

  // 清空需要连点两次
  const clearBtn = t.$<HTMLButtonElement>('#page-clear');
  clearBtn.click();
  assert.equal(t.doc.querySelectorAll('.page-row').length, 1);
  assert.equal(clearBtn.textContent, '再点一次确认清空');
  clearBtn.click();
  assert.equal(badge(), '0');
  assert.ok(t.doc.querySelector('#page-list .empty-hint'));
});

test('插入 / 复制 / 整页插入的 postMessage 内容正确', () => {
  const t = setup();
  t.$<HTMLButtonElement>('#insert').click();
  assert.equal((t.posted[0] as { type: string }).type, 'insertCode');
  assert.equal((t.posted[0] as { componentId: string }).componentId, 'button');

  t.$<HTMLButtonElement>('#copy').click();
  assert.equal((t.posted[1] as { type: string }).type, 'copyCode');
  assert.ok((t.posted[1] as { text: string }).text.includes('.kw-btn {'));
  assert.ok((t.posted[1] as { text: string }).text.includes('<button'));

  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();
  t.setSelect(t.$<HTMLSelectElement>('#format-page'), 'tailwind');
  t.$<HTMLButtonElement>('#page-insert').click();
  const msg = t.posted[2] as { type: string; items: unknown[]; format: string; layout: string };
  assert.equal(msg.type, 'insertPage');
  assert.equal(msg.items.length, 1);
  assert.equal(msg.format, 'tailwind');
  assert.equal(msg.layout, 'stack');
});

test('setState 持久化；带保存状态重新初始化能恢复', () => {
  const t1 = setup();
  t1.clickChip('输入框');
  t1.$<HTMLButtonElement>('#add-page').click();
  const saved = t1.getStored();
  assert.equal(saved?.selectedId, 'input');
  const savedPage = saved?.page as unknown[] | undefined;
  assert.equal(savedPage?.length, 1);

  const t2 = setup(saved);
  assert.equal(t2.$('#page-count').textContent, '1');
  assert.ok(t2.field('占位文字'), '恢复后表单应是输入框的参数');
  t2.$<HTMLButtonElement>('#tab-page').click();
  assert.equal(t2.doc.querySelectorAll('.page-row').length, 1);
});

test('清单为空时整页插入被禁用并显示提示', () => {
  const t = setup();
  t.$<HTMLButtonElement>('#tab-page').click();
  assert.equal(t.$<HTMLButtonElement>('#page-insert').disabled, true);
  assert.ok(t.$('#page-code').textContent?.includes('页面清单还是空的'));
});

test('页面清单：容器嵌套（缩进 / 取消缩进 / 嵌套生成）', async () => {
  const t = setup();
  const badge = () => t.$('#page-count').textContent;
  const rowBtn = (row: HTMLElement, symbol: string): HTMLButtonElement =>
    [...row.querySelectorAll('button')].find((b) => b.textContent === symbol) as HTMLButtonElement;

  // 加：行（容器）+ 按钮
  t.clickChip('行');
  t.$<HTMLButtonElement>('#add-page').click();
  await t.sleep(950);
  t.clickChip('按钮');
  t.$<HTMLButtonElement>('#add-page').click();
  assert.equal(badge(), '2');
  t.$<HTMLButtonElement>('#tab-page').click();

  let rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 2);
  // 顶层第一行的「取消缩进」禁用；第二行（按钮）上一个元素是容器行 → 可缩进
  assert.equal(rowBtn(rows[0], '←').disabled, true);
  assert.equal(rowBtn(rows[1], '→').disabled, false);

  // 缩进：按钮成为「行」的子元素
  rowBtn(rows[1], '→').click();
  let pageState = t.getStored()?.page as { children: unknown[] }[];
  assert.equal(pageState.length, 1);
  assert.equal(pageState[0].children.length, 1);
  assert.equal(badge(), '2', '嵌套后总数不变');
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 2);
  assert.equal(rows[1].style.paddingLeft, '20px', '子元素比顶层多缩进 14px');
  // 整页代码里出现嵌套结构与容器规则
  const code = t.$('#page-code').textContent ?? '';
  assert.match(code, /<div class="kw-row-1">\s*<button class="kw-btn-1">点击我<\/button>\s*<\/div>/);
  assert.match(code, /\.kw-row-1 \{/);
  assert.match(code, /\.kw-btn-1 \{/);

  // 取消缩进：按钮回到顶层兄弟
  rowBtn(rows[1], '←').click();
  pageState = t.getStored()?.page as { children: unknown[] }[];
  assert.equal(pageState.length, 2);
  assert.equal(pageState[0].children.length, 0);
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows[1].style.paddingLeft, '6px');

  // 再加一个按钮：它的上一个元素是按钮（非容器）→ 缩进按钮禁用
  await t.sleep(950);
  t.$<HTMLButtonElement>('#tab-component').click();
  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 3);
  assert.equal(rowBtn(rows[2], '→').disabled, true);

  // 移除容器行时不残留子元素
  rowBtn(rows[1], '→').click(); // 第一个按钮缩进「行」里
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 3);
  rowBtn(rows[0], '✕').click(); // 移除「行」（带着子按钮）
  pageState = t.getStored()?.page as { children: unknown[] }[];
  assert.equal(pageState.length, 1, '行连同子元素被移除，只剩顶层的一个按钮');
  assert.equal(badge(), '1');
});
