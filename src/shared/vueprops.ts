import type { ParamDef, ParamValues } from './types.ts';
import { getComponent } from './components.ts';
import { generateCode } from './generator.ts';

/**
 * 「Vue 组件（带 props）」输出：把面板里调好的参数变成一个真正的 Vue 组件。
 *
 * - 所有参数提升为 props（面板当前值 = withDefaults 的默认值，外面可通过 props 覆盖）
 * - 文本参数 → 模板插值 {{ text }}（属性位置的占位符 → :placeholder="placeholder"）
 * - 带普通 CSS 属性（background-color 等）的参数 → 样式表里写 var(--kwp-<key>)，值经 :style 绑定
 * - 本来就是 CSS 自定义属性（--kw-hover-b 等）的参数 → 直接经 :style 绑定，不进样式表
 * - 开关参数 → 绑定表达式 `key ? '预置值' : 'none'`（悬停变量则 false 时为 undefined，声明自然失效）
 *
 * 实现上复用 native generateCode：文本参数在模板里换成哨兵 `__KWPROP_<key>__`，
 * 再通过 generateCode 的 propValue 钩子把 CSS 声明值换成 var(--kwp-<key>)。
 */

const SENTINEL_RE = /__KWPROP_(\w+)__/g;
const ATTR_SENTINEL_RE = /="__KWPROP_(\w+)__"/g;

export interface VuePropsResult {
  code: string;
  error?: string;
}

function propType(p: ParamDef): string {
  if (p.type === 'number') return 'number';
  if (p.type === 'toggle') return 'boolean';
  return 'string';
}

function indentLines(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((l) => (l.trim() === '' ? '' : pad + l))
    .join('\n');
}

function singleQuote(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function generateVuePropsSfc(id: string, values?: Partial<ParamValues>): VuePropsResult {
  const def = getComponent(id);
  if (!def) return { code: '', error: `未知关键词组件: ${id}` };
  if (!def.vueProps) {
    return {
      code: '',
      error: `「${def.name}」暂不支持「Vue 组件（带 props）」输出（当前支持：按钮、输入框、标签、标题、段落、提示框）`,
    };
  }

  // 合并当前值：面板当前参数就是生成组件的默认 props
  const merged: ParamValues = { ...def.defaults };
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      if (v !== undefined) merged[k] = v;
    }
  }

  // 1) 模板值：文本类参数换成哨兵，稍后还原成 Vue 插值 / 属性绑定
  const tplValues: ParamValues = { ...merged };
  for (const p of def.params) {
    if (!p.cssProp && (p.type === 'text' || p.type === 'textarea')) {
      tplValues[p.key] = `__KWPROP_${p.key}__`;
    }
  }

  // 2) CSS：普通属性声明值换成 var(--kwp-<key>)；自定义属性参数不进样式表（交给 :style 绑定）
  const native = generateCode(id, tplValues, {
    propValue: (p) => {
      if (!p.cssProp) return false;
      if (p.cssProp.startsWith('--')) return false;
      return `var(--kwp-${p.key})`;
    },
  });

  // 3) 模板：属性位置的哨兵 → :attr="key"，文本位置的 → {{ key }}
  let tpl = native.html;
  tpl = tpl.replace(ATTR_SENTINEL_RE, (_m, key: string) => `:${key}="${key}"`);
  tpl = tpl.replace(SENTINEL_RE, (_m, key: string) => `{{ ${key} }}`);

  // 4) :style 绑定（挂到根元素上）
  const bindings: string[] = [];
  for (const p of def.params) {
    if (!p.cssProp) continue;
    const key = p.key;
    if (p.cssProp.startsWith('--')) {
      if (p.type === 'toggle') {
        bindings.push(`'${p.cssProp}': ${key} ? ${singleQuote(p.valueOn ?? '')} : undefined`);
      } else if (p.unit) {
        bindings.push(`'${p.cssProp}': ${key} + '${p.unit}'`);
      } else {
        bindings.push(`'${p.cssProp}': ${key}`);
      }
      continue;
    }
    const varName = `--kwp-${key}`;
    if (p.type === 'toggle') {
      bindings.push(`'${varName}': ${key} ? ${singleQuote(p.valueOn ?? '')} : 'none'`);
    } else if (p.unit) {
      bindings.push(`'${varName}': ${key} + '${p.unit}'`);
    } else {
      bindings.push(`'${varName}': ${key}`);
    }
  }
  if (bindings.length > 0) {
    tpl = tpl.replace(/^<([A-Za-z0-9-]+)/, `<$1 :style="{ ${bindings.join(', ')} }"`);
  }

  // 5) props 声明 + 默认值
  const propsLines = def.params.map((p) => `    ${p.key}?: ${propType(p)};`);
  const defaultsLines = def.params.map((p) => `    ${p.key}: ${JSON.stringify(merged[p.key])},`);
  const script = `<script setup lang="ts">
withDefaults(
  defineProps<{
${propsLines.join('\n')}
  }>(),
  {
${defaultsLines.join('\n')}
  },
);
</script>`;

  const code = `${script}

<template>
${indentLines(tpl, 2)}
</template>

<style scoped>
${indentLines(native.css, 2)}
</style>
`;
  return { code };
}
