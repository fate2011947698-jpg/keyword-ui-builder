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

test('className 覆盖会让主规则、附加规则和 HTML 类名都跟着变', () => {
  const r = generateCode('card', undefined, { className: 'kw-card-1' });
  assert.match(r.css, /\.kw-card-1 \{/);
  assert.ok(!/\.kw-card \{/.test(r.css));
  assert.match(r.css, /\.kw-card-1 h3 \{/);
  assert.match(r.html, /class="kw-card-1"/);
});

test('开关组件用自定义属性注入颜色，伪元素样式在 extraCss 里', () => {
  const r = generateCode('switch', { onColor: '#ff0000', offColor: '#333333' });
  assert.match(r.css, /--kw-on: #ff0000;/);
  assert.match(r.css, /--kw-off: #333333;/);
  assert.match(r.css, /:checked/);
  assert.match(r.css, /::before/);
});

test('悬停/渐变参数用自定义属性 + var() 实现', () => {
  const r = generateCode('button', { gradType: 'linear-gradient(135deg, var(--kw-grad-from), var(--kw-grad-to))' });
  assert.match(r.css, /background-image: linear-gradient\(135deg, var\(--kw-grad-from\), var\(--kw-grad-to\)\);/);
  assert.match(r.css, /:hover/);
  assert.match(r.css, /--kw-hover-b: 1\.12;/);
  // 关闭悬停上浮后：自定义属性声明消失（extraCss 里的 var() 引用还在，未定义时浏览器按初始值 none 处理）
  const off = generateCode('button', { hoverLift: false });
  assert.ok(!off.css.includes('--kw-hover-y:'));
  assert.ok(off.css.includes('var(--kw-hover-y)'));
});

test('progress 的进度用 % 单位注入自定义属性', () => {
  const r = generateCode('progress', { percent: 75 });
  assert.match(r.css, /--kw-fill: 75%;/);
});

test('所有模板都使用 {{cls}} 占位符，不再硬编码类名', () => {
  for (const c of components) {
    assert.ok(c.html.includes('{{cls}}'), `${c.id} 的 html 模板缺少 {{cls}}`);
    if (c.extraCss) {
      assert.ok(!/\.kw-[a-z]+/.test(c.extraCss), `${c.id} 的 extraCss 里还硬编码了 .kw- 类名`);
    }
  }
});

test('每个组件的主规则只出现一次（extraCss 不重复定义主选择器）', () => {
  for (const c of components) {
    const r = generateCode(c.id);
    const matches = r.css.match(new RegExp(`^\\.${c.className} \\{`, 'gm')) ?? [];
    assert.equal(matches.length, 1, `${c.id} 主规则出现 ${matches.length} 次`);
  }
});

test('纯色背景时不输出 background-image: none 和无用的 --kw-grad-* 变量', () => {
  for (const id of ['button', 'card', 'badge']) {
    const r = generateCode(id, { gradType: 'none' });
    assert.ok(!r.css.includes('background-image'), `${id} 不应输出 background-image`);
    assert.ok(!r.css.includes('--kw-grad-from'), `${id} 不应输出 --kw-grad-from`);
    assert.ok(!r.css.includes('--kw-grad-to'), `${id} 不应输出 --kw-grad-to`);
  }
});

test('启用渐变时才输出 background-image 和 --kw-grad-* 变量', () => {
  const r = generateCode('button', {
    gradType: 'linear-gradient(135deg, var(--kw-grad-from), var(--kw-grad-to))',
    gradFrom: '#112233',
  });
  assert.match(r.css, /background-image: linear-gradient\(135deg/);
  assert.match(r.css, /--kw-grad-from: #112233;/);
  assert.match(r.css, /--kw-grad-to: #8a5cff;/);
});

test('过渡选「无」时省略 transition 声明', () => {
  const r = generateCode('button', { transition: 'none' });
  assert.ok(!r.css.includes('transition:'));
  const on = generateCode('button', { transition: 'all 0.2s ease' });
  assert.match(on.css, /transition: all 0\.2s ease;/);
});

test('表格用自定义属性注入表头/边框色，子元素规则齐全', () => {
  const r = generateCode('table', { thBg: '#123456' });
  assert.match(r.css, /--kw-th-bg: #123456;/);
  assert.match(r.css, /\.kw-table th,/);
  assert.match(r.css, /tr:last-child td \{/);
  assert.match(r.html, /<th>名称<\/th>/);
  assert.match(r.html, /<td>可点击的操作组件<\/td>/);
});

test('气泡提示用 data-tip + ::after 伪元素', () => {
  const r = generateCode('tooltip', { tip: '提示"内容"' });
  assert.match(r.css, /content: attr\(data-tip\);/);
  assert.match(r.css, /:hover::after/);
  assert.ok(r.html.includes('data-tip="提示&quot;内容&quot;"'));
});
