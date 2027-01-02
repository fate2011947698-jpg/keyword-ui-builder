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
  window: Window;
  acquireVsCodeApi: () => VsCodeApiLike;
}

/** 用 jsdom 搭一个假 webview 环境并初始化面板 */
function setup(savedState?: unknown) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>');
  const globals = globalThis as unknown as TestGlobals;
  globals.document = dom.window.document as unknown as Document;
  globals.window = dom.window as unknown as Window;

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
  assert.equal((t.posted[0] as { type: string }).type, 'ready', '启动后先发 ready 握手');
  const msgs = () => t.posted.filter((m) => (m as { type?: string }).type !== 'ready');

  t.$<HTMLButtonElement>('#insert').click();
  assert.equal((msgs()[0] as { type: string }).type, 'insertCode');
  assert.equal((msgs()[0] as { componentId: string }).componentId, 'button');

  t.$<HTMLButtonElement>('#copy').click();
  assert.equal((msgs()[1] as { type: string }).type, 'copyCode');
  assert.ok((msgs()[1] as { text: string }).text.includes('.kw-btn {'));
  assert.ok((msgs()[1] as { text: string }).text.includes('<button'));

  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();
  t.setSelect(t.$<HTMLSelectElement>('#format-page'), 'tailwind');
  t.$<HTMLButtonElement>('#page-insert').click();
  const msg = msgs()[2] as { type: string; items: unknown[]; format: string; layout: string };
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

test('联动编辑：loadBlock 回填组件，更新发消息，回执提示，断开', async () => {
  const t = setup();
  const meta = {
    v: 1,
    sid: 'abc12345',
    kind: 'component',
    format: 'html',
    componentId: 'button',
    values: { text: '旧文字', bg: '#ff0000' },
  };
  t.dom.window.dispatchEvent(new t.dom.window.MessageEvent('message', { data: { type: 'loadBlock', meta } }));

  assert.equal(t.$<HTMLElement>('#linked-bar').hidden, false);
  assert.ok(t.$('#linked-text').textContent?.includes('按钮'));
  assert.equal(t.getStored()?.selectedId, 'button');
  assert.match(t.$('#code').textContent ?? '', /旧文字/);
  assert.match(t.$('#code').textContent ?? '', /#ff0000/);
  // 表单同步回填（未传的参数用默认值补齐）
  assert.equal((t.field('文字').querySelector('input') as HTMLInputElement).value, '旧文字');

  // 改参数 → 点「更新到编辑器」
  t.setFieldText('文字', '新文字');
  await t.sleep(130);
  t.$<HTMLButtonElement>('#linked-update').click();
  const last = t.posted[t.posted.length - 1] as {
    type: string;
    componentId: string;
    values: Record<string, unknown>;
    format: string;
  };
  assert.equal(last.type, 'updateBlock');
  assert.equal(last.componentId, 'button');
  assert.equal(last.values.text, '新文字');
  assert.equal(last.format, 'html');

  // 扩展端回执
  t.dom.window.dispatchEvent(new t.dom.window.MessageEvent('message', { data: { type: 'blockUpdated', ok: true } }));
  assert.ok(t.$('#linked-text').textContent?.includes('已更新'));
  t.dom.window.dispatchEvent(
    new t.dom.window.MessageEvent('message', { data: { type: 'blockUpdated', ok: false, error: '块已被修改或删除' } }),
  );
  assert.ok(t.$('#linked-text').textContent?.includes('更新失败'));

  // 断开
  t.$<HTMLButtonElement>('#linked-unlink').click();
  assert.equal(t.$<HTMLElement>('#linked-bar').hidden, true);
  assert.equal(t.getStored()?.linked, null);
});

test('联动编辑：整页块加载与更新；组件联动时切关键词自动断开', () => {
  const t = setup();
  const pageMeta = {
    v: 1,
    sid: 'page0001',
    kind: 'page',
    format: 'tailwind',
    layout: 'row',
    items: [{ componentId: 'row', values: {}, children: [{ componentId: 'button', values: { text: '进入' } }] }],
  };
  t.dom.window.dispatchEvent(new t.dom.window.MessageEvent('message', { data: { type: 'loadBlock', meta: pageMeta } }));

  assert.equal(t.getStored()?.tab, 'page');
  assert.equal(t.getStored()?.pageLayout, 'row');
  assert.equal(t.$<HTMLSelectElement>('#format-page').value, 'tailwind');
  assert.equal(t.doc.querySelectorAll('.page-row').length, 2, '容器 + 嵌套子元素两行');
  assert.ok(t.$('#linked-text').textContent?.includes('整页'));
  assert.match(t.$('#page-code').textContent ?? '', /flex-row/);
  assert.match(t.$('#page-code').textContent ?? '', /进入/);

  t.$<HTMLButtonElement>('#linked-update').click();
  const last = t.posted[t.posted.length - 1] as {
    type: string;
    items: unknown[];
    format: string;
    layout: string;
  };
  assert.equal(last.type, 'updateBlock');
  assert.equal(last.items.length, 1);
  assert.equal(last.format, 'tailwind');
  assert.equal(last.layout, 'row');

  // 组件联动时切换关键词 → 自动断开联动
  const compMeta = {
    v: 1,
    sid: 'c2',
    kind: 'component',
    format: 'html',
    componentId: 'button',
    values: {},
  };
  t.dom.window.dispatchEvent(new t.dom.window.MessageEvent('message', { data: { type: 'loadBlock', meta: compMeta } }));
  assert.equal(t.$<HTMLElement>('#linked-bar').hidden, false);
  assert.equal(t.getStored()?.tab, 'component');
  t.clickChip('卡片');
  assert.equal(t.$<HTMLElement>('#linked-bar').hidden, true);
  assert.equal(t.getStored()?.linked ?? null, null);
});

test('联动编辑：已手动修改标记、取消回执与成功后的复位', () => {
  const t = setup();
  const meta = { v: 1, sid: 'm1', kind: 'component', format: 'html', componentId: 'button', values: {} };
  t.dom.window.dispatchEvent(
    new t.dom.window.MessageEvent('message', { data: { type: 'loadBlock', meta, modified: true } }),
  );
  assert.ok(t.$('#linked-text').textContent?.includes('已手动修改过'));
  assert.equal((t.getStored()?.linked as { modified?: boolean } | null)?.modified, true);

  // 取消回执（用户在覆盖确认里取消 / 打开对比差异）
  t.dom.window.dispatchEvent(
    new t.dom.window.MessageEvent('message', { data: { type: 'blockUpdated', ok: false, canceled: true } }),
  );
  assert.equal(t.$('#linked-text').textContent, '已取消更新');

  // 成功回执：清掉 modified 标记
  t.dom.window.dispatchEvent(
    new t.dom.window.MessageEvent('message', { data: { type: 'blockUpdated', ok: true } }),
  );
  assert.ok(t.$('#linked-text').textContent?.includes('已更新'));
  assert.equal((t.getStored()?.linked as { modified?: boolean } | null)?.modified, false);
});

test('响应式参数三档下拉 + 预览设备宽度切换（拍平 @media）', async () => {
  const t = setup();
  t.clickChip('栅格');

  // 表单：列数应渲染 手机/平板/桌面 三个下拉，默认 1 / 2 / 3
  const selects = [...t.field('列数').querySelectorAll<HTMLSelectElement>('select[data-tier]')];
  assert.equal(selects.length, 3);
  assert.deepEqual(
    selects.map((s) => s.value),
    ['1', '2', '3'],
  );
  // 生成代码（原生）带 @media 块
  assert.match(t.$('#code').textContent ?? '', /@media \(min-width: 768px\)/);
  assert.match(t.$('#code').textContent ?? '', /@media \(min-width: 1024px\)/);

  // 预览默认「桌面」：画布 1024px，注入样式里 @media 已拍平（能读到桌面档 --kw-cols: 3）
  const root = t.$<HTMLElement>('#preview').shadowRoot!;
  assert.equal(root.querySelector<HTMLElement>('.stage')?.style.width, '1024px');
  const styleText = root.querySelector('style')?.textContent ?? '';
  assert.ok(!styleText.includes('@media (min-width'), '拍平后不应残留 @media');
  assert.match(styleText, /--kw-cols: 3;/);

  // 切到手机：画布 375px，拍平后只剩手机档
  t.doc.querySelector<HTMLButtonElement>('.device-btn[data-device="mobile"]')!.click();
  assert.equal(t.getStored()?.device, 'mobile');
  const root2 = t.$<HTMLElement>('#preview').shadowRoot!;
  assert.equal(root2.querySelector<HTMLElement>('.stage')?.style.width, '375px');
  const style2 = root2.querySelector('style')?.textContent ?? '';
  assert.match(style2, /--kw-cols: 1;/);
  assert.ok(!style2.includes('--kw-cols: 2;'));
  assert.ok(!style2.includes('--kw-cols: 3;'));

  // 改手机档下拉为 4 列 → 代码与预览同步
  const mobileSelect = [...t.field('列数').querySelectorAll<HTMLSelectElement>('select[data-tier]')].find(
    (s) => s.dataset.tier === 'mobile',
  )!;
  mobileSelect.value = '4';
  mobileSelect.dispatchEvent(new t.dom.window.Event('change', { bubbles: true }));
  await t.sleep(130);
  const code = t.$('#code').textContent ?? '';
  assert.match(code, /--kw-cols: 4;/);
  assert.match(code, /@media \(min-width: 768px\)/);
  const root3 = t.$<HTMLElement>('#preview').shadowRoot!;
  assert.match(root3.querySelector('style')?.textContent ?? '', /--kw-cols: 4;/);
});

test('页面清单：容器折叠 / 展开', async () => {
  const t = setup();
  t.clickChip('行');
  t.$<HTMLButtonElement>('#add-page').click();
  await t.sleep(950);
  t.clickChip('按钮');
  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();

  let rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  const indentBtn = [...rows[1].querySelectorAll('button')].find((b) => b.textContent === '→') as HTMLButtonElement;
  indentBtn.click();
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 2);

  // 有子元素的容器行带折叠按钮 ▾
  const caret = rows[0].querySelector<HTMLButtonElement>('.caret-btn');
  assert.ok(caret);
  assert.equal(caret!.textContent, '▾');
  caret!.click();

  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 1, '折叠后子元素行隐藏');
  assert.ok(rows[0].textContent?.includes('已折叠 1 项'));
  assert.equal(rows[0].querySelector<HTMLButtonElement>('.caret-btn')!.textContent, '▸');
  // 角标仍统计嵌套总数
  assert.equal(t.$('#page-count').textContent, '2');

  // 再点展开
  rows[0].querySelector<HTMLButtonElement>('.caret-btn')!.click();
  rows = [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  assert.equal(rows.length, 2);
});

test('页面清单：拖拽排序（拖进容器 / 拖到前面 / 不能拖进自己的子树）', async () => {
  const t = setup();
  // 页面：[行, 按钮, 卡片]
  t.clickChip('行');
  t.$<HTMLButtonElement>('#add-page').click();
  await t.sleep(950);
  t.clickChip('按钮');
  t.$<HTMLButtonElement>('#add-page').click();
  await t.sleep(950);
  t.clickChip('卡片');
  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();

  const rowsOf = () => [...t.doc.querySelectorAll<HTMLElement>('.page-row')];
  const pageState = () =>
    t.getStored()?.page as { componentId: string; children: { componentId: string }[] }[];
  const stubRect = (row: HTMLElement, top = 100, height = 20): void => {
    row.getBoundingClientRect = () =>
      ({ top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  };
  const fireDrag = (type: string, row: HTMLElement, clientY = 0): void => {
    const e =
      type === 'dragstart' || type === 'dragend'
        ? new t.dom.window.Event(type, { bubbles: true, cancelable: true })
        : new t.dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientY });
    row.dispatchEvent(e);
  };

  // 1) 把「卡片」拖到「行」的中间 → 放进容器
  let rows = rowsOf();
  assert.equal(rows.length, 3);
  stubRect(rows[0]); // 行：top 100, height 20 → 中间 ≈110
  fireDrag('dragstart', rows[2]);
  fireDrag('dragover', rows[0], 110);
  assert.ok(rows[0].classList.contains('drop-inside'), '容器中间应显示放进容器的指示');
  fireDrag('drop', rows[0], 110);
  let page = pageState();
  assert.equal(page.length, 2);
  assert.equal(page[0].componentId, 'row');
  assert.equal(page[0].children[0].componentId, 'card');
  assert.equal(page[1].componentId, 'button');
  rows = rowsOf();
  assert.equal(rows.length, 3);
  assert.ok(rows[1].textContent?.includes('卡片'), '卡片成为行的子元素');
  assert.ok(rows[2].textContent?.includes('按钮'));

  // 2) 把「按钮」拖到「行」的上沿 → 排到行前面（容器靠边仍是 before/after）
  stubRect(rows[0]);
  fireDrag('dragstart', rows[2]);
  fireDrag('dragover', rows[0], 102);
  assert.ok(rows[0].classList.contains('drop-before'));
  fireDrag('drop', rows[0], 102);
  page = pageState();
  assert.deepEqual(
    page.map((x) => x.componentId),
    ['button', 'row'],
  );
  rows = rowsOf();
  assert.ok(rows[0].textContent?.includes('按钮'));
  assert.ok(rows[1].textContent?.includes('行'));

  // 3) 把「行」拖到自己的子元素「卡片」上 → 无效，结构不变
  stubRect(rows[2]);
  fireDrag('dragstart', rows[1]);
  fireDrag('drop', rows[2], 110);
  page = pageState();
  assert.deepEqual(
    page.map((x) => x.componentId),
    ['button', 'row'],
  );
  assert.equal(page[1].children[0].componentId, 'card');
});

test('输出格式：Vue 组件（带 props）——生成 / 不支持提示 / 整页报错', () => {
  const t = setup();
  const fmt = t.$<HTMLSelectElement>('#format-component');
  assert.ok([...fmt.options].map((o) => o.value).includes('vue-props'));
  t.setSelect(fmt, 'vue-props');
  const code = t.$('#code').textContent ?? '';
  assert.ok(code.includes('defineProps<{'));
  assert.ok(code.includes('{{ text }}'));
  assert.equal(t.getStored()?.format, 'vue-props');

  // 切到不支持的首批外组件（卡片）→ 显示错误并禁用插入
  t.clickChip('卡片');
  assert.ok((t.$('#code').textContent ?? '').includes('暂不支持'));
  assert.equal(t.$<HTMLButtonElement>('#insert').disabled, true);

  // 整页页签同样给出明确错误
  t.$<HTMLButtonElement>('#add-page').click();
  t.$<HTMLButtonElement>('#tab-page').click();
  assert.ok((t.$('#page-code').textContent ?? '').includes('整页模式暂不支持'));
  assert.equal(t.$<HTMLButtonElement>('#page-insert').disabled, true);
});

test('页面模板：空清单直接载入；非空要再点一次确认替换', () => {
  const t = setup();
  t.$<HTMLButtonElement>('#tab-page').click();
  const cards = [...t.doc.querySelectorAll<HTMLButtonElement>('.template-card')];
  assert.equal(cards.length, 3);
  assert.ok(cards[0].textContent?.includes('登录页'));

  // 空清单：直接载入登录页模板
  cards[0].click();
  let stored = t.getStored() as { page: { componentId: string }[]; pageLayout: string };
  assert.equal(stored.pageLayout, 'stack');
  assert.equal(stored.page[0].componentId, 'section');
  assert.ok((t.$('#page-code').textContent ?? '').includes('欢迎回来'));
  assert.notEqual(t.$('#page-count').textContent, '0');

  // 非空清单：第一次点只进入待确认，状态不变；第二次才替换
  const before = JSON.stringify(t.getStored()?.page);
  const dashCard = [...t.doc.querySelectorAll<HTMLButtonElement>('.template-card')].find((c) =>
    c.textContent?.includes('仪表盘'),
  )!;
  dashCard.click();
  assert.equal(JSON.stringify(t.getStored()?.page), before, '第一次点击不应替换清单');
  const armed = [...t.doc.querySelectorAll<HTMLButtonElement>('.template-card')].find((c) =>
    c.textContent?.includes('仪表盘'),
  )!;
  assert.ok(armed.textContent?.includes('再点一次确认'));
  assert.ok(armed.classList.contains('armed'));
  armed.click();

  stored = t.getStored() as { page: { componentId: string }[]; pageLayout: string };
  assert.equal(stored.pageLayout, 'column');
  assert.equal(stored.page[0].componentId, 'navbar');
  assert.ok((t.$('#page-code').textContent ?? '').includes('数据面板'));
  assert.equal(t.$<HTMLSelectElement>('#page-layout').value, 'column');
});
