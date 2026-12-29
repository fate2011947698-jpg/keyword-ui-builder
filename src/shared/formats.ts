import type { ComponentDef, OutputFormat, PageItem, ParamValues } from './types.ts';
import { getComponent } from './components.ts';
import { cssValue, escapeHtml, generateCode } from './generator.ts';

export interface FormattedOutput {
  /** 给用户看 / 复制 / 插入的最终文本 */
  code: string;
  /** 无法生成时（如 Tailwind 不支持该组件）给出原因，code 为空串 */
  error?: string;
}

// ---------------------------------------------------------------------------
// Tailwind 输出
// ---------------------------------------------------------------------------

/** Tailwind 任意值里空格要写成下划线 */
function twValue(v: string): string {
  return v.trim().replace(/\s+/g, '_');
}

/** CSS 属性 → Tailwind 工具类；返回 null 表示这条声明在 Tailwind 模式里跳过 */
function twUtility(prop: string, value: string): string | null {
  const v = value.trim();
  if (v === '') return null;
  switch (prop) {
    case 'background-color':
      return `bg-[${twValue(v)}]`;
    case 'color':
      return `text-[${twValue(v)}]`;
    case 'font-size':
      return `text-[${twValue(v)}]`;
    case 'font-weight':
      return `font-[${twValue(v)}]`;
    case 'border-radius':
      return `rounded-[${twValue(v)}]`;
    case 'width':
      return `w-[${twValue(v)}]`;
    case 'height':
      return `h-[${twValue(v)}]`;
    case 'padding':
      return `p-[${twValue(v)}]`;
    case 'margin':
      return `m-[${twValue(v)}]`;
    case 'border-color':
      return `border-[${twValue(v)}]`;
    case 'border-left-color':
      return `border-l-[${twValue(v)}]`;
    case 'border-top-color':
      return `border-t-[${twValue(v)}]`;
    case 'box-shadow':
      return `shadow-[${twValue(v)}]`;
    case 'accent-color':
      return `accent-[${twValue(v)}]`;
    case 'line-height':
      return `leading-[${twValue(v)}]`;
    case 'background-image':
      // 渐变依赖 --kw-grad-* 自定义属性，Tailwind 模式整体跳过
      return null;
    case 'border': {
      if (v === 'none') return 'border-0';
      if (v === '1px solid') return 'border border-solid';
      const m = /^(\d+)px solid$/.exec(v);
      if (m) return `border-[${m[1]}px] border-solid`;
      return `[border:${twValue(v)}]`;
    }
    case 'cursor':
      return v === 'pointer' ? 'cursor-pointer' : `cursor-[${twValue(v)}]`;
    case 'box-sizing':
      return v === 'border-box' ? 'box-border' : `[box-sizing:${twValue(v)}]`;
    case 'display':
      return ['inline-block', 'inline-flex', 'flex', 'block', 'inline', 'none'].includes(v)
        ? v
        : `[display:${twValue(v)}]`;
    default:
      // CSS 自定义属性只服务于原生附加样式（伪元素/悬停），Tailwind 模式跳过
      if (prop.startsWith('--')) return null;
      // 兜底：Tailwind 任意属性语法 [prop:value]
      return `[${prop}:${twValue(v)}]`;
  }
}

/** 把 baseCss 里的 'prop: value;' 字符串拆成 { prop, value } */
function parseBaseDecls(def: ComponentDef): { prop: string; value: string }[] {
  const out: { prop: string; value: string }[] = [];
  for (const raw of def.baseCss ?? []) {
    const idx = raw.indexOf(':');
    if (idx < 0) continue;
    out.push({
      prop: raw.slice(0, idx).trim(),
      value: raw.slice(idx + 1).replace(/;\s*$/, '').trim(),
    });
  }
  return out;
}

export interface TailwindResult {
  html?: string;
  error?: string;
  /** 是否包含被跳过的附加样式（悬停/伪元素等） */
  simplified?: boolean;
}

/** 把组件转成「class 里全是 Tailwind 工具类」的 HTML */
export function toTailwindHtml(id: string, values?: Partial<ParamValues>): TailwindResult {
  const def = getComponent(id);
  if (!def) return { error: `未知关键词组件: ${id}` };
  if (def.tailwindable === false) {
    return { error: `「${def.name}」依赖伪元素或子元素样式，暂不支持 Tailwind 输出，请切回原生格式` };
  }

  const merged: ParamValues = { ...def.defaults };
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      if (v !== undefined) merged[k] = v;
    }
  }

  const utilities: string[] = [];
  for (const { prop, value } of parseBaseDecls(def)) {
    const u = twUtility(prop, value);
    if (u) utilities.push(u);
  }
  let skipped = false;
  for (const p of def.params) {
    if (!p.cssProp) continue;
    const v = cssValue(p, merged[p.key]);
    if (v === null) continue;
    const u = twUtility(p.cssProp, v);
    if (u) utilities.push(u);
    else skipped = true;
  }

  const cls = [...new Set(utilities)].join(' ');
  const html = def.html.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    escapeHtml(key === 'cls' ? cls : String(merged[key] ?? '')),
  );
  return { html, simplified: Boolean(def.extraCss) || skipped };
}

// ---------------------------------------------------------------------------
// Vue 输出
// ---------------------------------------------------------------------------

function indentLines(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((l) => (l.trim() === '' ? '' : pad + l))
    .join('\n');
}

function toVueSfc(html: string, css: string): string {
  return `<template>
${indentLines(html, 2)}
</template>

<style scoped>
${indentLines(css, 2)}
</style>
`;
}

// ---------------------------------------------------------------------------
// 单个组件格式化
// ---------------------------------------------------------------------------

export function formatComponent(
  id: string,
  values: Partial<ParamValues> | undefined,
  format: OutputFormat,
): FormattedOutput {
  const def = getComponent(id);
  if (!def) return { code: '', error: `未知关键词组件: ${id}` };

  if (format === 'tailwind') {
    const tw = toTailwindHtml(id, values);
    if (tw.error || tw.html === undefined) return { code: '', error: tw.error };
    const note = tw.simplified
      ? `<!-- 关键词 UI · ${def.name}（Tailwind 精简输出：悬停/伪元素等附加样式未包含） -->`
      : `<!-- 关键词 UI · ${def.name}（Tailwind 工具类） -->`;
    return { code: `${note}\n${tw.html}` };
  }

  const result = generateCode(id, values);
  if (format === 'vue') return { code: toVueSfc(result.html, result.css) };
  return { code: `${result.css}\n\n${result.html}` };
}

// ---------------------------------------------------------------------------
// 整页组装
// ---------------------------------------------------------------------------

export interface GeneratedPage {
  css: string;
  bodyHtml: string;
  /** 原生整页文档 */
  fullDoc: string;
}

/** 把页面清单生成为原生整页；同类组件的多个实例用 -1/-2 序号类名避免互相干扰 */
export function generatePage(items: PageItem[]): GeneratedPage {
  const parts = items.map((item, i) => {
    const def = getComponent(item.componentId);
    const base = def?.className ?? 'kw-item';
    return generateCode(item.componentId, item.values, { className: `${base}-${i + 1}` });
  });

  const css = parts.map((p) => p.css).join('\n\n');
  const bodyHtml = parts.map((p) => p.html).join('\n');

  const fullDoc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>关键词 UI · 我的页面</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
      padding: 32px 16px;
      background: #f5f6f8;
      font-family: system-ui, "Segoe UI", "Microsoft YaHei", sans-serif;
      box-sizing: border-box;
    }
${indentLines(css, 4)}
  </style>
</head>
<body>
${indentLines(bodyHtml, 2)}
</body>
</html>`;

  return { css, bodyHtml, fullDoc };
}

export function formatPage(items: PageItem[], format: OutputFormat): FormattedOutput {
  if (items.length === 0) return { code: '', error: '页面清单还是空的，先在「组件」页把组件加进来' };

  if (format === 'tailwind') {
    const bad = items.find((it) => getComponent(it.componentId)?.tailwindable === false);
    if (bad) {
      const def = getComponent(bad.componentId);
      return {
        code: '',
        error: `页面里的「${def?.name ?? bad.componentId}」依赖伪元素或子元素样式，不支持 Tailwind 输出，请移除它或改用原生格式`,
      };
    }
    const bodies = items
      .map((it) => toTailwindHtml(it.componentId, it.values).html ?? '')
      .join('\n');
    const doc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>关键词 UI · 我的页面（Tailwind）</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen flex flex-col items-center gap-5 px-4 py-8 bg-[#f5f6f8]">
${indentLines(bodies, 2)}
</body>
</html>`;
    return { code: doc };
  }

  const page = generatePage(items);

  if (format === 'vue') {
    const wrapperCss = `.kw-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
}`;
    const template = `<div class="kw-page">
${indentLines(page.bodyHtml, 2)}
</div>`;
    return { code: toVueSfc(template, `${page.css}\n\n${wrapperCss}`) };
  }

  return { code: page.fullDoc };
}
