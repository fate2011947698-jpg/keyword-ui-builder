import test from 'node:test';
import assert from 'node:assert/strict';
import { components } from '../src/shared/components.ts';
import { generateCode } from '../src/shared/generator.ts';
import {
  flattenCssForWidth,
  formatComponent,
  formatPage,
  generatePage,
  pickUniqueClassName,
  planVueInsertion,
  sanitizePageItems,
  toTailwindHtml,
} from '../src/shared/formats.ts';
import type { PageItem } from '../src/shared/types.ts';

function applyEdits(doc: string, edits: { offset: number; text: string }[]): string {
  let out = doc;
  for (const e of [...edits].sort((a, b) => b.offset - a.offset)) {
    out = out.slice(0, e.offset) + e.text + out.slice(e.offset);
  }
  return out;
}

test('Tailwind：按钮输出规范工具类 + hover / transition 变体', () => {
  const out = formatComponent('button', { bg: '#ff0000', radius: 20 }, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /bg-\[#ff0000\]/);
  assert.match(out.code, /text-\[#ffffff\]/);
  assert.match(out.code, /rounded-\[20px\]/); // 20px 不在映射表里 → 任意值
  assert.match(out.code, /px-\[22px\] py-\[10px\]/); // 双值内边距拆成 px / py
  assert.match(out.code, /cursor-pointer/);
  assert.match(out.code, /font-semibold/);
  assert.match(out.code, /hover:brightness-\[1\.12\]/);
  assert.match(out.code, /hover:-translate-y-0\.5/);
  assert.match(out.code, /transition/);
  assert.ok(!out.code.includes('精简'), '按钮的 Tailwind 输出已完整覆盖，不应标注精简');
});

test('Tailwind：常用值映射成规范类名（字号 / 圆角）', () => {
  const out = formatComponent('badge', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /text-xs/); // 12px
  assert.match(out.code, /rounded\b/); // 4px
  assert.match(out.code, /font-semibold/);
  assert.match(out.code, /leading-\[1\.4\]/);
});

test('Tailwind：输入框边框、宽度、focus 变体（含 outline-none）', () => {
  const out = formatComponent('input', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /border border-solid/);
  assert.match(out.code, /border-\[#c9ced6\]/);
  assert.match(out.code, /w-\[240px\]/);
  assert.match(out.code, /text-sm/); // 14px
  assert.match(out.code, /rounded-lg/); // 8px
  assert.match(out.code, /focus:border-\[#4f8cff\]/);
  assert.match(out.code, /focus:outline-none/);
});

test('Tailwind：卡片用子元素任意变体 + hover 变体完整表达', () => {
  const out = formatComponent('card', { hoverLift: true }, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /\[&>h3\]:m-0/);
  assert.match(out.code, /\[&>h3\]:mb-\[8px\]/);
  assert.match(out.code, /\[&>h3\]:text-base/);
  assert.match(out.code, /\[&>p\]:text-sm/);
  assert.match(out.code, /\[&>p\]:leading-\[1\.6\]/);
  assert.match(out.code, /\[&>p\]:text-\[#555555\]/);
  assert.match(out.code, /hover:-translate-y-1/);
  assert.match(out.code, /bg-\[#ffffff\]/);
  assert.match(out.code, /w-\[260px\]/);
  assert.match(out.code, /rounded-xl/);
  assert.match(out.code, /transition/);
  assert.ok(!out.code.includes('精简'), '卡片 Tailwind 输出已完整覆盖，不应标注精简');

  const calm = formatComponent('card', { hoverLift: false }, 'tailwind');
  assert.ok(!calm.code.includes('hover:-translate-y-1'));
  // 渐变也能映射
  const grad = formatComponent(
    'card',
    { gradType: 'linear-gradient(135deg, var(--kw-grad-from), var(--kw-grad-to))' },
    'tailwind',
  );
  assert.match(grad.code, /bg-linear-to-br/);
  assert.match(grad.code, /from-\[#ffffff\]/);
  assert.match(grad.code, /to-\[#eef3ff\]/);
});

test('Tailwind：渐变背景映射成 bg-linear-to-* + from/to', () => {
  const out = formatComponent(
    'button',
    { gradType: 'linear-gradient(135deg, var(--kw-grad-from), var(--kw-grad-to))', gradFrom: '#112233', gradTo: '#445566' },
    'tailwind',
  );
  assert.match(out.code, /bg-linear-to-br/);
  assert.match(out.code, /from-\[#112233\]/);
  assert.match(out.code, /to-\[#445566\]/);
  const plain = formatComponent('button', undefined, 'tailwind');
  assert.ok(!plain.code.includes('bg-linear'));
  assert.ok(!plain.code.includes('from-['));
});

test('Tailwind：新排版组件也能输出', () => {
  const heading = formatComponent('heading', { align: 'center', weight: '800', fontSize: 32 }, 'tailwind');
  assert.equal(heading.error, undefined);
  assert.match(heading.code, /text-center/);
  assert.match(heading.code, /font-extrabold/);
  assert.match(heading.code, /text-\[32px\]/);
  assert.match(heading.code, /mb-\[12px\]/);
  const para = formatComponent('paragraph', undefined, 'tailwind');
  assert.equal(para.error, undefined);
  assert.match(para.code, /m-0/);
  const spacer = formatComponent('spacer', undefined, 'tailwind');
  assert.match(spacer.code, /h-\[24px\]/);
});

test('Tailwind：开关用 before / checked 变体表达伪元素', () => {
  const out = formatComponent('switch', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /bg-\[#c9ced6\]/);
  assert.match(out.code, /checked:bg-\[#4f8cff\]/);
  assert.match(out.code, /before:bg-\[#ffffff\]/);
  assert.match(out.code, /before:content-\[''\]/);
  assert.match(out.code, /before:rounded-full/);
  assert.match(out.code, /before:shadow-\[0_1px_3px_rgba\(0,0,0,0\.3\)\]/);
  assert.match(out.code, /checked:before:translate-x-\[20px\]/);
  assert.match(out.code, /appearance-none/);
  assert.match(out.code, /w-\[44px\] h-\[24px\]/);
  assert.match(out.code, /rounded-full/);
  assert.ok(!out.code.includes('精简'));
  const custom = formatComponent('switch', { onColor: '#ff0000', knobColor: '#112233' }, 'tailwind');
  assert.match(custom.code, /checked:bg-\[#ff0000\]/);
  assert.match(custom.code, /before:bg-\[#112233\]/);
});

test('Tailwind：进度条用子元素任意变体', () => {
  const out = formatComponent('progress', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /overflow-hidden/);
  assert.match(out.code, /w-\[240px\] h-\[10px\]/);
  assert.match(out.code, /rounded-full/);
  assert.match(out.code, /bg-\[#e3e6eb\]/);
  assert.match(out.code, /\[&>div\]:w-\[60%\]/);
  assert.match(out.code, /\[&>div\]:bg-\[#4f8cff\]/);
  assert.match(out.code, /\[&>div\]:h-full/);
  assert.match(out.code, /\[&>div\]:rounded-full/);
  assert.ok(!out.code.includes('-bar'), '内层元素不应带 {{cls}}-bar 类名');
  assert.ok(!out.code.includes('精简'));
  const custom = formatComponent('progress', { percent: 75, fillColor: '#00aa55' }, 'tailwind');
  assert.match(custom.code, /\[&>div\]:w-\[75%\]/);
  assert.match(custom.code, /\[&>div\]:bg-\[#00aa55\]/);
});

test('Tailwind：分割线（依赖 Preflight 的 border 重置）', () => {
  const out = formatComponent('divider', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /w-full/);
  assert.match(out.code, /border-t-\[1px\]/);
  assert.match(out.code, /border-t-\[#d5d9e0\]/);
  assert.match(out.code, /mx-auto my-\[16px\]/);
  assert.ok(!out.code.includes('border-0'), '应依赖 Preflight 的 border 重置，不输出 border-0');
  assert.ok(!out.code.includes('border-top-style'));
  const custom = formatComponent('divider', { thickness: 3, length: '50%', spacing: '8px auto' }, 'tailwind');
  assert.match(custom.code, /border-t-\[3px\]/);
  assert.match(custom.code, /w-\[50%\]/);
  assert.match(custom.code, /mx-auto my-\[8px\]/);
});

test('Tailwind：头像', () => {
  const out = formatComponent('avatar', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /inline-flex items-center justify-center font-semibold select-none/);
  assert.match(out.code, /w-\[48px\] h-\[48px\]/);
  assert.match(out.code, /rounded-full/);
  assert.match(out.code, /bg-\[#4f8cff\]/);
  assert.match(out.code, /text-\[#ffffff\]/);
  assert.match(out.code, /text-lg/);
  assert.ok(!out.code.includes('var('), '不能输出引用未定义变量的类');
  const custom = formatComponent('avatar', { size: 64, shape: '12px', fontSize: 24 }, 'tailwind');
  assert.match(custom.code, /w-\[64px\] h-\[64px\]/);
  assert.match(custom.code, /rounded-xl/);
  assert.match(custom.code, /text-2xl/);
});

test('Tailwind：导航栏用子元素任意变体', () => {
  const out = formatComponent('navbar', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /flex items-center justify-between/);
  assert.match(out.code, /w-full/);
  assert.match(out.code, /px-\[20px\] py-0/);
  assert.match(out.code, /text-sm/);
  assert.match(out.code, /h-\[56px\]/);
  assert.match(out.code, /rounded-xl/);
  assert.match(out.code, /bg-\[#ffffff\]/);
  assert.match(out.code, /shadow-\[0_2px_10px_rgba\(0,_0,_0,_0\.08\)\]/);
  assert.match(out.code, /\[&>span:first-child\]:text-\[17px\]/);
  assert.match(out.code, /\[&>span:first-child\]:font-bold/);
  assert.match(out.code, /\[&_a\]:ml-\[18px\]/);
  assert.match(out.code, /\[&_a\]:no-underline/);
  assert.match(out.code, /\[&_a\]:opacity-\[0\.85\]/);
  assert.match(out.code, /\[&_a:hover\]:opacity-100/);
  assert.ok(!out.code.includes('-brand'), 'twHtml 不应残留 {{cls}}-brand 类名');
  assert.ok(!out.code.includes('-links'));
  assert.match(out.code, /<a href="#">首页<\/a>/);
  assert.ok(!out.code.includes('精简'));
});

const classList = (code: string): string[] => {
  const m = /class="([^"]*)"/.exec(code);
  return m ? m[1].split(' ') : [];
};

test('Tailwind：下拉框', () => {
  const out = formatComponent('select', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /border border-solid/);
  assert.match(out.code, /border-\[#c9ced6\]/);
  assert.match(out.code, /w-\[220px\]/);
  assert.match(out.code, /text-sm/);
  assert.match(out.code, /rounded-lg/);
  assert.match(out.code, /focus:outline-none/);
  assert.match(out.code, /focus:border-\[#4f8cff\]/);
  assert.match(out.code, /<option>选项一<\/option>/);
});

test('Tailwind：复选框', () => {
  const out = formatComponent('checkbox', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /inline-flex items-center cursor-pointer select-none/);
  assert.match(out.code, /text-sm/);
  assert.match(out.code, /text-\[#1f2329\]/);
  assert.match(out.code, /accent-\[#4f8cff\]/);
  assert.match(out.code, /gap-\[6px\]/);
});

test('Tailwind：链接（hover 下划线 + 始终下划线开关）', () => {
  const out = formatComponent('link', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /text-\[#4f8cff\]/);
  assert.match(out.code, /text-\[15px\]/);
  assert.match(out.code, /font-normal/);
  assert.ok(classList(out.code).includes('hover:underline'));
  assert.match(out.code, /href="#"/);
  assert.ok(!classList(out.code).includes('underline'), '默认不应输出 underline');
  const under = formatComponent('link', { underline: true }, 'tailwind');
  assert.ok(classList(under.code).includes('underline'));
});

test('Tailwind：表格用子元素任意变体', () => {
  const out = formatComponent('table', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /border-separate/);
  assert.match(out.code, /border-spacing-0/);
  assert.match(out.code, /overflow-hidden/);
  assert.match(out.code, /box-border/);
  assert.match(out.code, /w-\[360px\]/);
  assert.match(out.code, /rounded-lg/);
  assert.match(out.code, /text-sm/);
  assert.match(out.code, /text-\[#333333\]/);
  assert.match(out.code, /\[&_th\]:bg-\[#eef2f7\]/);
  assert.match(out.code, /\[&_th\]:text-\[#1f2329\]/);
  assert.match(out.code, /\[&_th\]:border-\[#e5e8ee\]/);
  assert.match(out.code, /\[&_td\]:border-\[#e5e8ee\]/);
  assert.match(out.code, /\[&_th\]:p-\[10px_14px\]/);
  assert.match(out.code, /\[&_tr:last-child_td\]:border-b-0/);
  assert.match(out.code, /<th>名称<\/th>/);
  assert.ok(!out.code.includes('var('), '不能输出引用未定义变量的类');
});

test('Tailwind：气泡提示用 after 变体', () => {
  const out = formatComponent('tooltip', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.ok(classList(out.code).includes('relative'));
  assert.ok(classList(out.code).includes('inline-block'));
  assert.match(out.code, /cursor-\[help\]/);
  assert.match(out.code, /after:content-\[attr\(data-tip\)\]/);
  assert.match(out.code, /after:bg-\[#1f2329\]/);
  assert.match(out.code, /after:text-\[#ffffff\]/);
  assert.match(out.code, /after:rounded-\[6px\]/);
  assert.match(out.code, /after:bottom-\[calc\(100%\+8px\)\]/);
  assert.match(out.code, /hover:after:opacity-100/);
  assert.match(out.code, /data-tip="这是一条气泡提示"/);
  const custom = formatComponent('tooltip', { tip: '<b>', radius: 10 }, 'tailwind');
  assert.match(custom.code, /after:rounded-\[10px\]/);
  assert.ok(custom.code.includes('data-tip="&lt;b&gt;"'), 'tip 参数必须转义');
});

test('Vue：生成 SFC', () => {
  const out = formatComponent('button', undefined, 'vue');
  assert.ok(out.code.startsWith('<template>'));
  assert.ok(out.code.includes('<style scoped>'));
  assert.ok(out.code.includes('.kw-btn {'));
  assert.ok(out.code.includes('</style>'));
});

test('原生格式 = CSS + 空行 + HTML', () => {
  const out = formatComponent('button', undefined, 'html');
  assert.equal(out.error, undefined);
  assert.ok(out.code.includes('.kw-btn {'));
  assert.ok(out.code.includes('<button class="kw-btn">点击我</button>'));
});

test('整页：同类组件多个实例类名不冲突', () => {
  const page = generatePage([
    { componentId: 'button', values: { bg: '#ff0000' } },
    { componentId: 'button', values: { bg: '#00ff00' } },
  ]);
  assert.match(page.css, /\.kw-btn-1 \{/);
  assert.match(page.css, /\.kw-btn-2 \{/);
  assert.match(page.css, /background-color: #ff0000;/);
  assert.match(page.css, /background-color: #00ff00;/);
  assert.equal((page.bodyHtml.match(/<button/g) ?? []).length, 2);
  assert.ok(page.fullDoc.includes('<!DOCTYPE html>'));
  assert.ok(page.fullDoc.includes('class="kw-btn-1"'));
  assert.ok(page.fullDoc.includes('class="kw-btn-2"'));
});

test('整页：卡片的子元素样式也跟随唯一类名', () => {
  const page = generatePage([
    { componentId: 'card', values: {} },
    { componentId: 'card', values: {} },
  ]);
  assert.match(page.css, /\.kw-card-1 h3 \{/);
  assert.match(page.css, /\.kw-card-2 h3 \{/);
  assert.ok(!/\.kw-card h3/.test(page.css));
});

test('整页布局：stack / column / row', () => {
  const items = [{ componentId: 'button', values: {} }];
  const stack = generatePage(items);
  assert.ok(stack.css.includes('align-items: center;'));
  assert.ok(stack.bodyHtml.includes('<main class="kw-page">'));

  const column = generatePage(items, 'column');
  assert.ok(column.fullDoc.includes('max-width: 760px;'));
  assert.ok(column.fullDoc.includes('align-items: flex-start;'));

  const row = generatePage(items, 'row');
  assert.ok(row.fullDoc.includes('flex-wrap: wrap;'));
  assert.ok(row.fullDoc.includes('justify-content: center;'));
});

test('整页布局：Tailwind 模式下容器类跟着布局走', () => {
  const items = [{ componentId: 'button', values: {} }];
  const stack = formatPage(items, 'tailwind');
  assert.ok(stack.code.includes('flex-col items-center'));
  const column = formatPage(items, 'tailwind', 'column');
  assert.ok(column.code.includes('max-w-[760px]'));
  assert.ok(column.code.includes('flex-col gap-5'));
  const row = formatPage(items, 'tailwind', 'row');
  assert.ok(row.code.includes('flex-wrap'));
});

test('整页格式：tailwind 带 Tailwind v4 CDN 脚本与工具类', () => {
  const items = [
    { componentId: 'button', values: {} },
    { componentId: 'badge', values: {} },
  ];
  const tw = formatPage(items, 'tailwind');
  assert.equal(tw.error, undefined);
  assert.ok(tw.code.includes('@tailwindcss/browser@4'));
  assert.ok(tw.code.includes('bg-[#4f8cff]'));
  assert.ok(tw.code.includes('hover:brightness-[1.12]'));
});

test('整页格式：vue 生成 SFC', () => {
  const items = [
    { componentId: 'button', values: {} },
    { componentId: 'badge', values: {} },
  ];
  const vue = formatPage(items, 'vue');
  assert.equal(vue.error, undefined);
  assert.ok(vue.code.includes('<template>'));
  assert.ok(vue.code.includes('<main class="kw-page">'));
  assert.ok(vue.code.includes('.kw-btn-1 {'));
  assert.ok(vue.code.includes('.kw-page {'));
});

test('整页 Tailwind：卡片可参与整页输出', () => {
  const tw = formatPage(
    [
      { componentId: 'card', values: {} },
      { componentId: 'button', values: {} },
    ],
    'tailwind',
  );
  assert.equal(tw.error, undefined);
  assert.ok(tw.code.includes('[&>h3]:text-base'));
  assert.ok(tw.code.includes('hover:brightness-[1.12]'));
});

test('整页 Tailwind：未知组件报错并点名', () => {
  const out = formatPage([{ componentId: 'ghost', values: {} }], 'tailwind');
  assert.ok(out.error?.includes('ghost'));
  assert.equal(out.code, '');
});

test('整页 Tailwind：新支持的 5 个组件可参与输出', () => {
  const tw = formatPage(
    [
      { componentId: 'navbar', values: {} },
      { componentId: 'switch', values: {} },
      { componentId: 'progress', values: {} },
      { componentId: 'divider', values: {} },
      { componentId: 'avatar', values: {} },
    ],
    'tailwind',
  );
  assert.equal(tw.error, undefined);
  assert.match(tw.code, /checked:bg-\[#4f8cff\]/);
  assert.match(tw.code, /\[&>div\]:w-\[60%\]/);
  assert.match(tw.code, /\[&_a\]:ml-\[18px\]/);
  assert.match(tw.code, /border-t-\[1px\]/);
  assert.match(tw.code, /w-\[48px\] h-\[48px\]/);
});

test('tailwindable:false 机制对未来的组件仍然生效', () => {
  components.push({
    id: '__no_tw__',
    name: '测试组件',
    className: 'kw-test',
    params: [],
    defaults: {},
    html: '<div class="{{cls}}"></div>',
    tailwindable: false,
  });
  try {
    const single = formatComponent('__no_tw__', undefined, 'tailwind');
    assert.ok(single.error?.includes('测试组件'));
    assert.equal(single.code, '');
    const page = formatPage([{ componentId: '__no_tw__', values: {} }], 'tailwind');
    assert.ok(page.error?.includes('测试组件'));
  } finally {
    components.pop();
  }
});

test('整页：空清单报错', () => {
  assert.ok(formatPage([], 'html').error);
  assert.ok(formatPage([], 'tailwind').error);
  assert.ok(formatPage([], 'vue').error);
});

test('Tailwind：布局容器 row / column / grid / section', () => {
  const row = formatComponent('row', undefined, 'tailwind');
  assert.equal(row.error, undefined);
  // 行默认响应式：手机纵向堆叠（基础类 flex-col），平板起 flex-row（md: 变体），桌面与平板相同不出 lg:
  assert.ok(classList(row.code).includes('flex'));
  assert.ok(classList(row.code).includes('flex-col'));
  assert.ok(classList(row.code).includes('md:flex-row'));
  assert.ok(!classList(row.code).includes('lg:flex-row'));
  assert.match(row.code, /gap-\[16px\]/);
  assert.match(row.code, /items-center/);
  assert.match(row.code, /justify-start/);
  assert.match(row.code, /min-h-\[24px\]/);
  assert.match(row.code, /p-0/);
  const rowWrap = formatComponent('row', { wrap: true, justify: 'space-between', padding: '16px' }, 'tailwind');
  assert.match(rowWrap.code, /flex-wrap/);
  assert.match(rowWrap.code, /justify-between/);
  assert.match(rowWrap.code, /p-\[16px\]/);

  const col = formatComponent('column', { justify: 'center' }, 'tailwind');
  assert.equal(col.error, undefined);
  assert.match(col.code, /flex-col/);
  assert.match(col.code, /justify-center/);
  assert.match(col.code, /items-stretch/);

  const grid = formatComponent('grid', { columns: 4 }, 'tailwind');
  assert.equal(grid.error, undefined);
  assert.ok(classList(grid.code).includes('grid'), 'grid 容器应有 display:grid 的 grid 类');
  assert.match(grid.code, /grid-cols-4/);
  assert.ok(!grid.code.includes('md:grid-cols'), '旧标量值视为三档相同，不应出 md: 变体');
  assert.match(grid.code, /gap-\[16px\]/);
  assert.ok(!grid.code.includes('var('), '不能输出引用未定义变量的类');

  const sec = formatComponent('section', undefined, 'tailwind');
  assert.equal(sec.error, undefined);
  assert.match(sec.code, /flex flex-col/);
  assert.match(sec.code, /gap-\[12px\]/);
  assert.match(sec.code, /w-full/);
  assert.match(sec.code, /max-w-\[720px\]/);
  assert.match(sec.code, /bg-\[#ffffff\]/);
  assert.match(sec.code, /rounded-xl/);
  assert.match(sec.code, /p-\[20px\]/);
  // 内边距默认响应式：手机 12px（基础类）+ 平板 20px（md:）
  assert.ok(classList(sec.code).includes('p-[12px]'));
  assert.ok(classList(sec.code).includes('md:p-[20px]'));
  assert.ok(!classList(sec.code).includes('lg:p-[20px]'));
});

test('响应式：grid 列数默认三档，原生输出 @media 块', () => {
  const r = generateCode('grid');
  assert.match(r.css, /--kw-cols: 1;/);
  assert.match(r.css, /@media \(min-width: 768px\) \{\n  \.kw-grid \{\n    --kw-cols: 2;\n  \}\n\}/);
  assert.match(r.css, /@media \(min-width: 1024px\) \{\n  \.kw-grid \{\n    --kw-cols: 3;\n  \}\n\}/);
  // 三档相同 → 不出媒体块
  const flat = generateCode('grid', { columns: { mobile: '2', tablet: '2', desktop: '2' } });
  assert.ok(!flat.css.includes('@media'));
  assert.match(flat.css, /--kw-cols: 2;/);
  // 旧标量值兼容为三档相同
  const legacy = generateCode('grid', { columns: 4 });
  assert.ok(!legacy.css.includes('@media'));
  assert.match(legacy.css, /--kw-cols: 4;/);
  // 平板与手机相同、桌面不同 → 只有 1024 块
  const two = generateCode('grid', { columns: { mobile: '1', tablet: '1', desktop: '3' } });
  assert.ok(!two.css.includes('768px'));
  assert.match(two.css, /@media \(min-width: 1024px\)/);
});

test('响应式：行默认手机纵向堆叠、平板/桌面横向；可调回恒定', () => {
  const r = generateCode('row');
  assert.match(
    r.css,
    /\.kw-row \{\n  display: flex;\n  box-sizing: border-box;\n  min-height: 24px;\n  flex-direction: column;/,
  );
  assert.match(r.css, /@media \(min-width: 768px\) \{\n  \.kw-row \{\n    flex-direction: row;\n  \}\n\}/);
  assert.ok(!r.css.includes('1024px'), '桌面与平板相同不再出 1024 块');
  const alwaysRow = generateCode('row', { dir: { mobile: 'row', tablet: 'row', desktop: 'row' } });
  assert.ok(!alwaysRow.css.includes('@media'));
  assert.match(alwaysRow.css, /flex-direction: row;/);
});

test('响应式：Tailwind 输出 md: / lg: 变体（与上一档相同则省略）', () => {
  const grid = formatComponent('grid', undefined, 'tailwind');
  const cls = classList(grid.code);
  assert.ok(cls.includes('grid-cols-1'));
  assert.ok(cls.includes('md:grid-cols-2'));
  assert.ok(cls.includes('lg:grid-cols-3'));
  const custom = formatComponent('section', { padding: { mobile: '8px', tablet: '16px', desktop: '28px' } }, 'tailwind');
  const cc = classList(custom.code);
  assert.ok(cc.includes('p-[8px]') && cc.includes('md:p-[16px]') && cc.includes('lg:p-[28px]'));
});

test('响应式：整页嵌套里的容器同样带媒体块与唯一类名', () => {
  const page = generatePage([
    {
      componentId: 'grid',
      values: { columns: { mobile: '1', tablet: '2', desktop: '4' } },
      children: [{ componentId: 'card', values: {} }],
    },
  ]);
  assert.match(page.css, /--kw-cols: 1;/);
  assert.match(page.css, /@media \(min-width: 768px\) \{\n  \.kw-grid-1 \{\n    --kw-cols: 2;\n  \}\n\}/);
  assert.match(page.css, /@media \(min-width: 1024px\) \{\n  \.kw-grid-1 \{\n    --kw-cols: 4;\n  \}\n\}/);
});

test('flattenCssForWidth：按模拟宽度拍平 @media', () => {
  const css = generateCode('grid').css; // 手机 1 / 平板 2 / 桌面 3
  const mobile = flattenCssForWidth(css, 375);
  assert.ok(!mobile.includes('@media'));
  assert.match(mobile, /--kw-cols: 1;/);
  assert.ok(!mobile.includes('--kw-cols: 2;'));
  const tablet = flattenCssForWidth(css, 768);
  assert.ok(!tablet.includes('@media'));
  assert.match(tablet, /--kw-cols: 2;/);
  assert.ok(!tablet.includes('--kw-cols: 3;'));
  const desktop = flattenCssForWidth(css, 1024);
  assert.ok(!desktop.includes('@media'));
  assert.match(desktop, /--kw-cols: 3;/);
  assert.match(desktop, /\.kw-grid \{/);
  // 多块连续 @media（整页）
  const page = generatePage([
    { componentId: 'row', values: {} },
    { componentId: 'grid', values: {} },
  ]);
  const flatPage = flattenCssForWidth(page.css, 768);
  assert.ok(!flatPage.includes('@media'));
  assert.match(flatPage, /flex-direction: row;/);
  assert.match(flatPage, /--kw-cols: 2;/);
});

test('整页嵌套：容器递归生成，子元素嵌入，类名按先序全局唯一', () => {
  const items: PageItem[] = [
    {
      componentId: 'column',
      values: {},
      children: [
        { componentId: 'button', values: {} },
        {
          componentId: 'row',
          values: { gap: 8 },
          children: [
            { componentId: 'badge', values: {} },
            { componentId: 'badge', values: {} },
          ],
        },
      ],
    },
    { componentId: 'button', values: {} },
  ];
  const page = generatePage(items);
  // 类名按基类各自扫描：column=kw-column-1，两个 button 依次 kw-btn-1 / kw-btn-2，
  // row=kw-row-1，两个 badge 依次 kw-badge-1 / kw-badge-2
  assert.match(page.css, /\.kw-column-1 \{/);
  assert.match(page.css, /\.kw-btn-1 \{/);
  assert.match(page.css, /\.kw-btn-2 \{/);
  assert.match(page.css, /\.kw-row-1 \{/);
  assert.match(page.css, /\.kw-badge-1 \{/);
  assert.match(page.css, /\.kw-badge-2 \{/);
  assert.match(page.css, /gap: 8px;/);
  // 嵌套结构：row 在 column 里，row 里有两个 badge，末尾的 button 在顶层
  assert.match(
    page.bodyHtml,
    /<div class="kw-column-1">[\s\S]*<button class="kw-btn-1">点击我<\/button>[\s\S]*<div class="kw-row-1">[\s\S]*kw-badge-1[\s\S]*kw-badge-2[\s\S]*<\/div>[\s\S]*<\/div>[\s\S]*<button class="kw-btn-2">/,
  );
  assert.ok(page.fullDoc.includes('<div class="kw-column-1">'));

  // 非容器组件的 children 被忽略
  const page2 = generatePage([
    { componentId: 'button', values: {}, children: [{ componentId: 'badge', values: {} }] },
  ]);
  assert.ok(!page2.css.includes('kw-badge'));
  assert.ok(!page2.bodyHtml.includes('kw-badge'));
});

test('整页嵌套：grid 用 --kw-cols 变量控制列数', () => {
  const page = generatePage([
    {
      componentId: 'grid',
      values: { columns: 3 },
      children: [
        { componentId: 'card', values: {} },
        { componentId: 'card', values: {} },
      ],
    },
  ]);
  assert.match(page.css, /--kw-cols: 3;/);
  assert.match(page.css, /grid-template-columns: repeat\(var\(--kw-cols\), minmax\(0, 1fr\)\);/);
  assert.match(page.bodyHtml, /<div class="kw-grid-1">[\s\S]*kw-card-1[\s\S]*kw-card-2[\s\S]*<\/div>/);
});

test('整页嵌套：Tailwind 与 Vue 也递归生成', () => {
  const items: PageItem[] = [
    {
      componentId: 'column',
      values: {},
      children: [{ componentId: 'button', values: {} }],
    },
  ];
  const tw = formatPage(items, 'tailwind');
  assert.equal(tw.error, undefined);
  assert.match(tw.code, /flex-col/);
  assert.match(tw.code, /bg-\[#4f8cff\]/);
  assert.match(tw.code, /<div class="flex flex-col[^"]*">\s*<button class="/);

  const vue = formatPage(items, 'vue');
  assert.equal(vue.error, undefined);
  assert.ok(vue.code.includes('<div class="kw-column-1">'));
  assert.ok(vue.code.includes('<button class="kw-btn-1">点击我</button>'));
  assert.ok(vue.code.includes('.kw-column-1 {'));
});

test('整页 Tailwind：嵌套里的未知组件也会报错点名', () => {
  const out = formatPage(
    [{ componentId: 'column', values: {}, children: [{ componentId: 'ghost', values: {} }] }],
    'tailwind',
  );
  assert.ok(out.error?.includes('ghost'));
  assert.equal(out.code, '');
});

test('整页嵌套避让：existingText 影响所有层级', () => {
  const page = generatePage(
    [{ componentId: 'row', values: {}, children: [{ componentId: 'button', values: {} }] }],
    'stack',
    '.kw-row-1 {}\n.kw-btn-1 {}',
  );
  assert.match(page.css, /\.kw-row-2 \{/);
  assert.match(page.css, /\.kw-btn-2 \{/);
});

test('sanitizePageItems：递归校验并规范化 children', () => {
  const clean = sanitizePageItems([
    {
      componentId: 'column',
      values: { gap: 10 },
      children: [
        { componentId: 'button', values: {} },
        { componentId: 'ghost', values: {} },
        'junk',
        { componentId: 'row', children: [{ componentId: 'badge', values: undefined }] },
      ],
    },
    null,
    { componentId: 'button' },
  ]);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].children?.length, 2);
  assert.deepEqual(clean[0].children?.[1], {
    componentId: 'row',
    values: {},
    children: [{ componentId: 'badge', values: {}, children: [] }],
  });
  assert.deepEqual(clean[1], { componentId: 'button', values: {}, children: [] });
  assert.deepEqual(sanitizePageItems('not-an-array'), []);
});

test('pickUniqueClassName：避开已存在的规则与类属性', () => {
  assert.equal(pickUniqueClassName('kw-btn', ''), 'kw-btn');
  assert.equal(pickUniqueClassName('kw-btn', '.kw-btn {\n  color: red;\n}'), 'kw-btn-2');
  assert.equal(
    pickUniqueClassName('kw-btn', '.kw-btn {}\n.kw-btn-2 {}'),
    'kw-btn-3',
  );
  assert.equal(pickUniqueClassName('kw-btn', '<button class="kw-btn">x</button>'), 'kw-btn-2');
  // .kw-btn-1 不会误伤 .kw-btn 的判断
  assert.equal(pickUniqueClassName('kw-btn', '.kw-btn-1 {}'), 'kw-btn');
});

test('整页避让：文档已有类名时接着往后编号', () => {
  const items = [
    { componentId: 'button', values: {} },
    { componentId: 'button', values: {} },
  ];
  const page = generatePage(items, 'stack', '.kw-btn-1 {}\n.kw-btn-2 {}');
  assert.match(page.css, /\.kw-btn-3 \{/);
  assert.match(page.css, /\.kw-btn-4 \{/);
  assert.ok(!/\.kw-btn-1 \{/.test(page.css));
  assert.ok(!/\.kw-btn-2 \{/.test(page.css));
  // 同一页里两个按钮依旧互不冲突
  assert.ok(page.fullDoc.includes('class="kw-btn-3"'));
  assert.ok(page.fullDoc.includes('class="kw-btn-4"'));
});

test('整页避让：容器 .kw-page 也参与避让', () => {
  const items = [{ componentId: 'button', values: {} }];
  const page = generatePage(items, 'stack', '.kw-page {\n  display: block;\n}');
  assert.match(page.css, /\.kw-page-2 \{/);
  assert.ok(!/^\.kw-page \{/m.test(page.css));
  assert.ok(page.bodyHtml.includes('<main class="kw-page-2">'));
  // 文档里只有 .kw-page-2 时，.kw-page 仍然可用
  const page2 = generatePage(items, 'stack', '.kw-page-2 {}');
  assert.ok(page2.bodyHtml.includes('<main class="kw-page">'));
});

test('formatPage 透传 existingText（vue / html）', () => {
  const items = [{ componentId: 'button', values: {} }];
  const vue = formatPage(items, 'vue', 'stack', '.kw-btn-1 {}');
  assert.ok(vue.code.includes('.kw-btn-2 {'));
  assert.ok(vue.code.includes('class="kw-btn-2"'));
  const html = formatPage(items, 'html', 'stack', '.kw-btn-1 {}');
  assert.ok(html.code.includes('.kw-btn-2 {'));
});

test('formatComponent 接受 className 覆盖（避让统一入口）', () => {
  const vue = formatComponent('button', undefined, 'vue', { className: 'kw-btn-2' });
  assert.ok(vue.code.includes('.kw-btn-2 {'));
  assert.ok(vue.code.includes('class="kw-btn-2"'));
  const html = formatComponent('button', undefined, 'html', { className: 'kw-btn-2' });
  assert.ok(html.code.includes('.kw-btn-2 {'));
});

test('planVueInsertion：并入已有 template 与 style', () => {
  const doc = `<template>\n  <div>旧内容</div>\n</template>\n\n<style scoped>\n  .old { color: red; }\n</style>\n`;
  const html = '<button class="kw-btn">点</button>';
  const css = '.kw-btn {\n  color: red;\n}';
  const edits = planVueInsertion(doc, html, css, '<template>FALLBACK</template>', 0);
  assert.equal(edits.length, 2);
  const merged = applyEdits(doc, edits);
  assert.equal((merged.match(/<template>/g) ?? []).length, 1);
  assert.equal((merged.match(/<\/template>/g) ?? []).length, 1);
  assert.equal((merged.match(/<style/g) ?? []).length, 1);
  assert.ok(merged.includes(html));
  assert.ok(merged.includes('.kw-btn {'));
  assert.ok(merged.includes('.old { color: red; }'));
  // html 在 </template> 之前、css 在 </style> 之前
  assert.ok(merged.indexOf(html) < merged.indexOf('</template>'));
  assert.ok(merged.indexOf('.kw-btn {') < merged.indexOf('</style>'));
});

test('planVueInsertion：没有 <style> 时在末尾补一个 <style scoped>', () => {
  const doc = `<template>\n  <div>旧</div>\n</template>\n`;
  const edits = planVueInsertion(doc, '<button class="kw-btn">点</button>', '.kw-btn { color: red; }', '', 0);
  const merged = applyEdits(doc, edits);
  assert.equal((merged.match(/<style scoped>/g) ?? []).length, 1);
  assert.ok(merged.includes('.kw-btn { color: red; }'));
  assert.ok(merged.indexOf('</template>') < merged.indexOf('<style scoped>'));
});

test('planVueInsertion：空文档退回整块 SFC（在光标处）', () => {
  const sfc = '<template>\n  <button class="kw-btn">点</button>\n</template>\n';
  const edits = planVueInsertion('hello', '<button/>', '.x {}', sfc, 2);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].offset, 2);
  assert.ok(edits[0].text.startsWith('<template>'));
});

test('planVueInsertion：往同一个 .vue 连插两次只有一个 <template> 和一个 <style>', () => {
  const doc = `<template>\n  <div>旧</div>\n</template>\n`;
  const html1 = '<button class="kw-btn">A</button>';
  const css1 = '.kw-btn {\n  color: red;\n}';
  const sfc1 = '<template>\n  <button class="kw-btn">A</button>\n</template>\n\n<style scoped>\n  .kw-btn {\n    color: red;\n  }\n</style>\n';
  const after1 = applyEdits(doc, planVueInsertion(doc, html1, css1, sfc1, 0));
  assert.equal((after1.match(/<template>/g) ?? []).length, 1);
  assert.equal((after1.match(/<style/g) ?? []).length, 1);

  const html2 = '<button class="kw-btn-2">B</button>';
  const css2 = '.kw-btn-2 {\n  color: blue;\n}';
  const sfc2 = '<template>\n  <button class="kw-btn-2">B</button>\n</template>\n\n<style scoped>\n  .kw-btn-2 {\n    color: blue;\n  }\n</style>\n';
  const after2 = applyEdits(after1, planVueInsertion(after1, html2, css2, sfc2, 0));
  assert.equal((after2.match(/<template>/g) ?? []).length, 1);
  assert.equal((after2.match(/<\/template>/g) ?? []).length, 1);
  assert.equal((after2.match(/<style/g) ?? []).length, 1);
  assert.ok(after2.includes(html1));
  assert.ok(after2.includes(html2));
  assert.ok(after2.includes('.kw-btn-2 {'));
});

test('全部组件默认参数都能生成三种格式', () => {
  for (const c of components) {
    const html = formatComponent(c.id, undefined, 'html');
    assert.equal(html.error, undefined, `${c.id} 原生格式失败`);
    const vue = formatComponent(c.id, undefined, 'vue');
    assert.equal(vue.error, undefined, `${c.id} Vue 格式失败`);
    const tw = formatComponent(c.id, undefined, 'tailwind');
    assert.equal(tw.error, undefined, `${c.id} Tailwind 失败: ${tw.error}`);
    assert.ok(toTailwindHtml(c.id).html?.includes('class="'), `${c.id} 缺少 class`);
  }
});
