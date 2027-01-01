import test from 'node:test';
import assert from 'node:assert/strict';
import { generateVuePropsSfc } from '../src/shared/vueprops.ts';
import { formatComponent, formatPage } from '../src/shared/formats.ts';
import { components } from '../src/shared/components.ts';

const SUPPORTED = ['button', 'input', 'badge', 'heading', 'paragraph', 'alert'];

test('Vue props：按钮输出完整 SFC（defineProps + 默认值 + :style 绑定 + var 样式）', () => {
  const out = generateVuePropsSfc('button');
  assert.equal(out.error, undefined);
  const code = out.code;
  assert.ok(code.startsWith('<script setup lang="ts">'));
  assert.match(code, /defineProps<\{\n {4}text\?: string;/);
  assert.match(code, / {4}bg\?: string;/);
  assert.match(code, / {4}fontSize\?: number;/);
  assert.match(code, / {4}shadow\?: boolean;/);
  assert.match(code, /text: "点击我",/);
  assert.match(code, /fontSize: 15,/);
  assert.match(code, /shadow: true,/);
  // 模板：根元素 :style 绑定 + 文本插值
  assert.match(code, /<button :style="\{[^"]*'--kwp-bg': bg/);
  assert.match(code, /'--kwp-shadow': shadow \? '0 4px 12px rgba\(0, 0, 0, 0\.25\)' : 'none'/);
  assert.match(code, /'--kwp-fontSize': fontSize \+ 'px'/);
  assert.match(code, /'--kw-hover-b': hoverBright/);
  assert.match(code, /'--kw-hover-y': hoverLift \? '-2px' : undefined/);
  assert.match(code, /'--kw-grad-from': gradFrom/);
  assert.match(code, /\{\{ text \}\}<\/button>/);
  assert.ok(!code.includes('点击我</button>'), '模板里不应残留具体文案');
  // 样式：var 引用代替字面值；自定义属性不进样式表
  assert.match(code, /background-color: var\(--kwp-bg\);/);
  assert.match(code, /font-size: var\(--kwp-fontSize\);/);
  assert.match(code, /box-shadow: var\(--kwp-shadow\);/);
  assert.match(code, /transition: var\(--kwp-transition\);/);
  assert.match(code, /background-image: var\(--kwp-gradType\);/);
  assert.ok(!code.includes('--kw-grad-from: #'), '自定义属性交给 :style 绑定，不进主规则');
  assert.match(code, /\.kw-btn:hover \{/);
  assert.ok(code.includes('filter: brightness(var(--kw-hover-b));'));
  assert.ok(!code.includes('__KWPROP_'), '不应残留哨兵');
});

test('Vue props：输入框的 placeholder 走属性绑定', () => {
  const out = generateVuePropsSfc('input');
  assert.equal(out.error, undefined);
  assert.ok(out.code.includes(':placeholder="placeholder"'));
  assert.match(out.code, /'--kw-focus': focusColor/);
  assert.match(out.code, /width: var\(--kwp-width\);/);
  assert.ok(!out.code.includes('__KWPROP_'));
});

test('Vue props：面板当前参数成为默认值，模板仍用 props', () => {
  const out = generateVuePropsSfc('button', { text: '保存', bg: '#ff0000', fontSize: 20 });
  assert.equal(out.error, undefined);
  assert.match(out.code, /text: "保存",/);
  assert.match(out.code, /bg: "#ff0000",/);
  assert.match(out.code, /fontSize: 20,/);
  assert.ok(out.code.includes('>{{ text }}</button>'));
  assert.ok(!out.code.includes('保存</button>'));
});

test('Vue props：标签 / 标题 / 段落 / 提示框都能生成', () => {
  for (const id of ['badge', 'heading', 'paragraph', 'alert']) {
    const out = generateVuePropsSfc(id);
    assert.equal(out.error, undefined, `${id}: ${out.error}`);
    assert.ok(out.code.includes('defineProps<{'), `${id} 缺 defineProps`);
    assert.ok(out.code.includes('{{ text }}'), `${id} 缺文本插值`);
    assert.ok(!out.code.includes('__KWPROP_'), `${id} 残留哨兵`);
    assert.ok(out.code.includes('<style scoped>'));
  }
  const heading = generateVuePropsSfc('heading');
  assert.match(heading.code, /'--kwp-fontSize': fontSize \+ 'px'/);
  const para = generateVuePropsSfc('paragraph');
  assert.match(para.code, /line-height: var\(--kwp-lineHeight\);/);
});

test('Vue props：不支持的组件报错；formatComponent / formatPage 路由正确', () => {
  const card = generateVuePropsSfc('card');
  assert.ok(card.error?.includes('卡片'));
  assert.equal(card.code, '');
  assert.ok(generateVuePropsSfc('ghost').error);

  const routed = formatComponent('button', undefined, 'vue-props');
  assert.equal(routed.error, undefined);
  assert.ok(routed.code.includes('defineProps'));

  const page = formatPage([{ componentId: 'button', values: {} }], 'vue-props');
  assert.ok(page.error?.includes('整页'));
  assert.equal(page.code, '');
});

test('Vue props：components 里的 vueProps 标记与支持清单一致', () => {
  const flagged = components.filter((c) => c.vueProps).map((c) => c.id);
  assert.deepEqual(flagged, SUPPORTED);
});
