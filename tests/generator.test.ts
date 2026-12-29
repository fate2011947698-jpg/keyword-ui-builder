import test from 'node:test';
import assert from 'node:assert/strict';
import { components, getComponent } from '../src/shared/components.ts';
import { escapeHtml, generateCode } from '../src/shared/generator.ts';

test('每个组件用默认参数都能生成 HTML 和 CSS', () => {
  for (const c of components) {
    const r = generateCode(c.id);
    assert.ok(r.html.length > 0, `${c.id} html 为空`);
    assert.ok(r.css.includes(`.${c.className} {`), `${c.id} css 缺少主规则`);
    assert.ok(r.previewDoc.includes(r.html), `${c.id} previewDoc 未包含 html`);
    assert.ok(r.previewDoc.includes('<!DOCTYPE html>'), `${c.id} previewDoc 不是整页`);
  }
});

test('修改参数会反映在生成的 CSS 中', () => {
  const r = generateCode('button', { bg: '#ff0000', radius: 20, shadow: false });
  assert.match(r.css, /background-color: #ff0000;/);
  assert.match(r.css, /border-radius: 20px;/);
});

test('未传的参数回落到默认值', () => {
  const r = generateCode('badge', { text: 'HOT' });
  assert.match(r.html, />HOT</);
  assert.match(r.css, /font-size: 12px;/);
  assert.match(r.css, /border-radius: 4px;/);
});

test('HTML 文本参数会被转义', () => {
  const r = generateCode('button', { text: '<b>点"我"&\'</b>' });
  assert.ok(r.html.includes('&lt;b&gt;点&quot;我&quot;&amp;&#39;&lt;/b&gt;'));
  assert.ok(!r.html.includes('<b>'));
});

test('toggle 关闭时省略对应 CSS 声明，打开时输出 valueOn', () => {
  const on = generateCode('button', { shadow: true });
  const off = generateCode('button', { shadow: false });
  assert.match(on.css, /box-shadow: 0 4px 12px rgba\(0, 0, 0, 0\.25\);/);
  assert.ok(!off.css.includes('box-shadow'));
});

test('非法 CSS 值注入会被拦截，对应声明被省略', () => {
  const r = generateCode('button', { bg: 'red; } body { display: none' });
  assert.ok(!r.css.includes('display: none'));
  assert.ok(!r.css.includes('background-color'));
  // 其余参数照常生成
  assert.match(r.css, /font-size: 15px;/);
});

test('空字符串参数不产生 CSS 声明', () => {
  const r = generateCode('button', { text: '' });
  assert.match(r.html, /<button class="kw-btn"><\/button>/);
  // text 本来就不带 cssProp，这里验证就算带 cssProp 的数值参数被清空也不输出
  const r2 = generateCode('button', { fontSize: '' });
  assert.ok(!r2.css.includes('font-size'));
});

test('escapeHtml 覆盖五个特殊字符', () => {
  assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
});

test('未知组件抛错', () => {
  assert.throws(() => generateCode('nope'), /未知关键词组件/);
  assert.equal(getComponent('nope'), undefined);
});

test('extraCss 会拼在主规则后面（卡片）', () => {
  const r = generateCode('card');
  assert.ok(r.css.includes('.kw-card h3 {'));
  const mainIndex = r.css.indexOf('.kw-card {');
  const extraIndex = r.css.indexOf('.kw-card h3 {');
  assert.ok(mainIndex >= 0 && extraIndex > mainIndex);
});
