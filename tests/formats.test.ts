import test from 'node:test';
import assert from 'node:assert/strict';
import { components } from '../src/shared/components.ts';
import { formatComponent, formatPage, generatePage, toTailwindHtml } from '../src/shared/formats.ts';

test('Tailwind：按钮输出常用工具类', () => {
  const out = formatComponent('button', { bg: '#ff0000', radius: 20 }, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /bg-\[#ff0000\]/);
  assert.match(out.code, /rounded-\[20px\]/);
  assert.match(out.code, /p-\[10px_22px\]/);
  assert.match(out.code, /cursor-pointer/);
  assert.match(out.code, /text-\[15px\]/);
});

test('Tailwind：输入框边框与宽度', () => {
  const out = formatComponent('input', undefined, 'tailwind');
  assert.equal(out.error, undefined);
  assert.match(out.code, /border border-solid/);
  assert.match(out.code, /border-\[#c9ced6\]/);
  assert.match(out.code, /w-\[240px\]/);
});

test('Tailwind：带附加样式的组件标记为精简输出', () => {
  const tw = toTailwindHtml('button');
  assert.equal(tw.simplified, true);
  const plain = toTailwindHtml('badge');
  // badge 的渐变参数在 Tailwind 模式下会被跳过 → 也算精简
  assert.equal(plain.error, undefined);
  assert.ok(plain.html?.includes('bg-[#4f8cff]'));
});

test('Tailwind：不支持额外样式的组件报错而不是静默出错', () => {
  for (const id of ['card', 'switch', 'progress', 'divider', 'avatar', 'navbar']) {
    const out = formatComponent(id, undefined, 'tailwind');
    assert.ok(out.error, `${id} 应当报错`);
    assert.equal(out.code, '');
  }
  assert.equal(components.find((c) => c.id === 'card')?.tailwindable, false);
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

test('整页格式：tailwind 带 CDN 脚本与工具类', () => {
  const items = [
    { componentId: 'button', values: {} },
    { componentId: 'badge', values: {} },
  ];
  const tw = formatPage(items, 'tailwind');
  assert.equal(tw.error, undefined);
  assert.ok(tw.code.includes('cdn.tailwindcss.com'));
  assert.ok(tw.code.includes('bg-[#4f8cff]'));
});

test('整页格式：vue 生成 SFC', () => {
  const items = [
    { componentId: 'button', values: {} },
    { componentId: 'badge', values: {} },
  ];
  const vue = formatPage(items, 'vue');
  assert.equal(vue.error, undefined);
  assert.ok(vue.code.includes('<template>'));
  assert.ok(vue.code.includes('class="kw-page"'));
  assert.ok(vue.code.includes('.kw-btn-1 {'));
});

test('整页 Tailwind：包含不支持的组件时报错并点名', () => {
  const out = formatPage([{ componentId: 'card', values: {} }], 'tailwind');
  assert.ok(out.error?.includes('卡片'));
  assert.equal(out.code, '');
});

test('整页：空清单报错', () => {
  assert.ok(formatPage([], 'html').error);
  assert.ok(formatPage([], 'tailwind').error);
  assert.ok(formatPage([], 'vue').error);
});
