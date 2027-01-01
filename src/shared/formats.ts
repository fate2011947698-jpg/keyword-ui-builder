import type { ComponentDef, OutputFormat, PageItem, PageLayout, ParamValues } from './types.ts';
import { getComponent } from './components.ts';
import { cssValue, escapeHtml, generateCode, isParamSkipped, normalizeResponsive } from './generator.ts';
import { generateVuePropsSfc } from './vueprops.ts';

export interface FormattedOutput {
  /** 给用户看 / 复制 / 插入的最终文本 */
  code: string;
  /** 无法生成时（如 Tailwind 不支持该组件）给出原因，code 为空串 */
  error?: string;
}

/** Tailwind v4 浏览器版 CDN（整页文档 / 预览页用） */
export const TAILWIND_CDN = 'https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4';

// ---------------------------------------------------------------------------
// Tailwind 输出
// ---------------------------------------------------------------------------

/** Tailwind 任意值里空格要写成下划线 */
function twValue(v: string): string {
  return v.trim().replace(/\s+/g, '_');
}

const TW_FONT_WEIGHT: Record<string, string> = {
  '400': 'font-normal',
  '500': 'font-medium',
  '600': 'font-semibold',
  '700': 'font-bold',
  '800': 'font-extrabold',
  '900': 'font-black',
};

const TW_FONT_SIZE: Record<string, string> = {
  '12px': 'text-xs',
  '14px': 'text-sm',
  '16px': 'text-base',
  '18px': 'text-lg',
  '20px': 'text-xl',
  '24px': 'text-2xl',
  '30px': 'text-3xl',
  '36px': 'text-4xl',
  '48px': 'text-5xl',
};

const TW_RADIUS: Record<string, string> = {
  '0': 'rounded-none',
  '0px': 'rounded-none',
  '4px': 'rounded',
  '6px': 'rounded-md',
  '8px': 'rounded-lg',
  '12px': 'rounded-xl',
  '16px': 'rounded-2xl',
  '24px': 'rounded-3xl',
  '999px': 'rounded-full',
};

/** CSS 属性 → Tailwind 工具类；返回 null 表示这条声明在 Tailwind 模式里跳过 */
function twUtility(prop: string, value: string): string | null {
  const v = value.trim();
  if (v === '') return null;
  const parts = v.split(/\s+/);
  switch (prop) {
    case 'background-color':
      return `bg-[${twValue(v)}]`;
    case 'color':
    case 'font-size':
      if (prop === 'font-size' && TW_FONT_SIZE[v]) return TW_FONT_SIZE[v];
      return `text-[${twValue(v)}]`;
    case 'font-weight':
      return TW_FONT_WEIGHT[v] ?? `font-[${twValue(v)}]`;
    case 'border-radius':
      return TW_RADIUS[v] ?? `rounded-[${twValue(v)}]`;
    case 'width':
      return v === '100%' ? 'w-full' : `w-[${twValue(v)}]`;
    case 'height':
      return `h-[${twValue(v)}]`;
    case 'padding': {
      // "A B"（上下 左右）拆成 py / px 两个方向工具类；0 用内置的 px-0 / py-0
      if (parts.length === 2) {
        const py = parts[0] === '0' ? 'py-0' : `py-[${twValue(parts[0])}]`;
        const px = parts[1] === '0' ? 'px-0' : `px-[${twValue(parts[1])}]`;
        return `${px} ${py}`;
      }
      return parts[0] === '0' ? 'p-0' : `p-[${twValue(v)}]`;
    }
    case 'margin': {
      if (parts.length === 1) return parts[0] === '0' ? 'm-0' : `m-[${twValue(v)}]`;
      if (parts.length === 2) {
        const mx = parts[1] === 'auto' ? 'mx-auto' : `mx-[${twValue(parts[1])}]`;
        return `${mx} my-[${twValue(parts[0])}]`;
      }
      if (parts.length === 3 && parts[0] === '0' && parts[1] === '0') return `mb-[${twValue(parts[2])}]`;
      return `[margin:${twValue(v)}]`;
    }
    case 'align-items':
      return ['center', 'flex-start', 'flex-end', 'stretch', 'baseline'].includes(v)
        ? `items-${v.replace('flex-', '')}`
        : `[align-items:${twValue(v)}]`;
    case 'justify-content': {
      // space-between → justify-between（不是 justify-space-between）
      const map: Record<string, string> = {
        center: 'justify-center',
        'space-between': 'justify-between',
        'space-around': 'justify-around',
        'space-evenly': 'justify-evenly',
        'flex-start': 'justify-start',
        'flex-end': 'justify-end',
      };
      return map[v] ?? `[justify-content:${twValue(v)}]`;
    }
    case 'user-select':
      return v === 'none' ? 'select-none' : `[user-select:${twValue(v)}]`;
    case 'position':
      return ['relative', 'absolute', 'fixed', 'sticky', 'static'].includes(v) ? v : `[position:${twValue(v)}]`;
    case 'appearance':
      return v === 'none' ? 'appearance-none' : `[appearance:${twValue(v)}]`;
    case 'overflow':
      return ['hidden', 'auto', 'scroll', 'visible'].includes(v) ? `overflow-${v}` : `[overflow:${twValue(v)}]`;
    case 'border-top-width':
      return `border-t-[${twValue(v)}]`;
    case 'border-top-style':
      // Tailwind Preflight 已把全局 border-style 设为 solid，不用输出
      return v === 'solid' ? null : `[border-top-style:${twValue(v)}]`;
    case 'text-decoration': {
      const map: Record<string, string> = { underline: 'underline', none: 'no-underline', 'line-through': 'line-through' };
      return map[v] ?? `[text-decoration:${twValue(v)}]`;
    }
    case 'gap':
      return `gap-[${twValue(v)}]`;
    case 'border-collapse':
      return v === 'separate' ? 'border-separate' : v === 'collapse' ? 'border-collapse' : `[border-collapse:${twValue(v)}]`;
    case 'border-spacing':
      return v === '0' ? 'border-spacing-0' : `border-spacing-[${twValue(v)}]`;
    case 'flex-direction': {
      const map: Record<string, string> = {
        row: 'flex-row',
        column: 'flex-col',
        'row-reverse': 'flex-row-reverse',
        'column-reverse': 'flex-col-reverse',
      };
      return map[v] ?? `[flex-direction:${twValue(v)}]`;
    }
    case 'flex-wrap':
      return v === 'wrap' || v === 'nowrap' || v === 'wrap-reverse' ? `flex-${v}` : `[flex-wrap:${twValue(v)}]`;
    case 'max-width':
      return `max-w-[${twValue(v)}]`;
    case 'min-height':
      return `min-h-[${twValue(v)}]`;
    case 'text-align':
      if (v === 'left' || v === 'center' || v === 'right') return `text-${v}`;
      return `[text-align:${twValue(v)}]`;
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
    case 'transition':
      return v === 'none' ? null : 'transition';
    case 'background-image':
      // 渐变在 toTailwindHtml 里单独处理；走到这里说明不认识，跳过
      return null;
    case 'border': {
      // Tailwind Preflight 把全局 border-width 重置为 0，border: none 不用再输出
      if (v === 'none') return null;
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
      return ['inline-block', 'inline-flex', 'flex', 'block', 'inline', 'none', 'grid', 'inline-grid'].includes(v)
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
export function toTailwindHtml(
  id: string,
  values?: Partial<ParamValues>,
  opts?: { childrenHtml?: string },
): TailwindResult {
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
    // 引用自定义属性（var(--kw-*)）的声明由参数级 tw 回调接管；带前缀的私有属性跳过
    if (value.includes('var(') || prop.startsWith('-webkit-') || prop.startsWith('-moz-')) continue;
    const u = twUtility(prop, value);
    if (u) utilities.push(u);
  }

  let skipped = false;
  for (const p of def.params) {
    if (!p.cssProp) continue;

    // 响应式参数：手机值出基础类，平板/桌面在「和上一档不同」时加 md: / lg: 前缀
    if (p.type === 'responsive') {
      const rv = normalizeResponsive(merged[p.key]);
      if (!rv) continue;
      const cssProp = p.cssProp;
      const classesFor = (v: string): string[] | null => {
        if (p.tw) {
          const r = p.tw(v, merged);
          if (r === null) return null;
          return Array.isArray(r) ? r : [r];
        }
        const cv = cssValue(p, v);
        if (cv === null) return null;
        const u = twUtility(cssProp, cv);
        return u ? [u] : null;
      };
      const push = (v: string, prefix: string): void => {
        const classes = classesFor(v);
        if (!classes) {
          if (prefix === '') skipped = true;
          return;
        }
        for (const c of classes) {
          for (const token of c.split(' ')) utilities.push(prefix + token);
        }
      };
      push(rv.mobile, '');
      if (rv.tablet !== rv.mobile) push(rv.tablet, 'md:');
      if (rv.desktop !== rv.tablet) push(rv.desktop, 'lg:');
      continue;
    }

    if (isParamSkipped(p, merged)) continue;

    // 渐变背景 → Tailwind 原生渐变工具类（from-[..] to-[..] 直接吃参数里的两个颜色）
    if (p.cssProp === 'background-image') {
      const gt = String(merged[p.key] ?? '').trim();
      const dir = gt.includes('135deg') ? 'br' : gt.includes('90deg') ? 'r' : gt.includes('180deg') ? 'b' : null;
      if (dir) {
        utilities.push(
          `bg-linear-to-${dir}`,
          `from-[${twValue(String(merged.gradFrom ?? ''))}]`,
          `to-[${twValue(String(merged.gradTo ?? ''))}]`,
        );
      }
      continue;
    }
    // 渐变色参数已经在上面的渐变分支里用掉了
    if (p.cssProp === '--kw-grad-from' || p.cssProp === '--kw-grad-to') continue;

    // 组件自带的专用 Tailwind 映射（hover: / focus: / transition 等）
    if (p.tw) {
      const rawVal = merged[p.key];
      if (typeof rawVal === 'object') continue; // 响应式参数已在上面单独处理
      const twCls = p.tw(rawVal, merged);
      if (twCls) utilities.push(...(Array.isArray(twCls) ? twCls : [twCls]));
      continue;
    }

    const v = cssValue(p, merged[p.key]);
    if (v === null) continue;
    const u = twUtility(p.cssProp, v);
    if (u) utilities.push(u);
    else skipped = true;
  }

  // 组件自带的附加工具类（子元素/伪元素任意变体），覆盖 extraCss 里的对应样式
  if (def.twExtra) utilities.push(...def.twExtra);

  const cls = [...new Set(utilities)].join(' ');
  // 注意：cls 不能走 escapeHtml——Tailwind 任意变体需要字面量 & 与 >（如 [&>h3]:text-base），
  // Tailwind 是扫源码文本找候选类的，转成 &amp; 就认不出来了；只转义能破坏属性边界的双引号
  const html = (def.twHtml ?? def.html).replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (key === 'children') return opts?.childrenHtml ?? '';
    return key === 'cls' ? cls.replace(/"/g, '&quot;') : escapeHtml(String(merged[key] ?? ''));
  });
  const simplified = skipped || (Boolean(def.extraCss) && !def.tailwindComplete);
  return { html, simplified };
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
  opts?: { className?: string },
): FormattedOutput {
  const def = getComponent(id);
  if (!def) return { code: '', error: `未知关键词组件: ${id}` };

  if (format === 'vue-props') return generateVuePropsSfc(id, values);

  if (format === 'tailwind') {
    const tw = toTailwindHtml(id, values);
    if (tw.error || tw.html === undefined) return { code: '', error: tw.error };
    const note = tw.simplified
      ? `<!-- 关键词 UI · ${def.name}（Tailwind 精简输出：悬停/伪元素等附加样式未包含） -->`
      : `<!-- 关键词 UI · ${def.name}（Tailwind 工具类） -->`;
    return { code: `${note}\n${tw.html}` };
  }

  const result = generateCode(id, values, opts);
  if (format === 'vue') return { code: toVueSfc(result.html, result.css) };
  return { code: `${result.css}\n\n${result.html}` };
}

// ---------------------------------------------------------------------------
// 往 .vue 文档里插入：并入已有 <template> / <style>（纯函数，偏移量基于原文档文本）
// ---------------------------------------------------------------------------

export interface TextEdit {
  /** 在原文档文本中的插入偏移 */
  offset: number;
  text: string;
}

function indentBlock(s: string, pad: string): string {
  return s
    .split('\n')
    .map((l) => (l.trim() === '' ? '' : pad + l))
    .join('\n');
}

/**
 * 计算往 .vue 文档里插入组件/整页 html + css 的编辑计划。
 * 文档已有 <template> 时把 html 并到 </template> 前、css 并到已有 <style> 里（没有则在末尾补一个 <style scoped>）；
 * 没有骨架（空文件之类）时退回在光标处插入整块 SFC。
 */
export function planVueInsertion(
  documentText: string,
  html: string,
  css: string,
  fallbackSfc: string,
  cursorOffset: number,
): TextEdit[] {
  const tplClose = documentText.indexOf('</template>');
  if (tplClose < 0) {
    const snippet = fallbackSfc.endsWith('\n') ? fallbackSfc : `${fallbackSfc}\n`;
    return [{ offset: cursorOffset, text: snippet }];
  }

  const edits: TextEdit[] = [];

  // 1) html → </template> 之前（若 </template> 独占行首则插在该行行首并缩进 2 格）
  const tplLineStart = documentText.lastIndexOf('\n', tplClose) + 1;
  const tplAtLineStart = documentText.slice(tplLineStart, tplClose).trim() === '';
  edits.push({
    offset: tplAtLineStart ? tplLineStart : tplClose,
    text: `${indentBlock(html, tplAtLineStart ? '  ' : ' ')}\n`,
  });

  // 2) css → 已有 <style> 块末尾，没有就追加新 <style scoped>
  const styleOpen = documentText.indexOf('<style');
  const styleClose = styleOpen >= 0 ? documentText.indexOf('</style>', styleOpen) : -1;
  if (styleClose >= 0) {
    const styleLineStart = documentText.lastIndexOf('\n', styleClose) + 1;
    const styleAtLineStart = documentText.slice(styleLineStart, styleClose).trim() === '';
    edits.push({
      offset: styleAtLineStart ? styleLineStart : styleClose,
      text: `${indentBlock(css, styleAtLineStart ? '  ' : ' ')}\n`,
    });
  } else {
    edits.push({
      offset: documentText.length,
      text: `\n\n<style scoped>\n${indentBlock(css, '  ')}\n</style>\n`,
    });
  }
  return edits;
}

// ---------------------------------------------------------------------------
// 插入避让：给要插入的组件挑一个在当前文档里没被用过的类名
// ---------------------------------------------------------------------------

/** 文档文本里是否已经占用了某个类名（出现了对应规则或 class 属性） */
export function isClassNameTaken(name: string, documentText: string): boolean {
  return documentText.includes(`.${name} {`) || documentText.includes(`class="${name}"`);
}

/** 从 base 开始找第一个在当前文档文本里没被占用的类名（kw-btn → kw-btn-2 → kw-btn-3 …） */
export function pickUniqueClassName(base: string, documentText: string): string {
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    if (!isClassNameTaken(name, documentText)) return name;
  }
  return base;
}

// ---------------------------------------------------------------------------
// 整页组装
// ---------------------------------------------------------------------------

/** 整页布局对应的容器 CSS；容器类名同样参与避让（默认 .kw-page，已存在时为 .kw-page-2 …） */
const PAGE_LAYOUT_CSS: Record<PageLayout, (cls: string) => string> = {
  stack: (cls) => `.${cls} {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
}`,
  column: (cls) => `.${cls} {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
  max-width: 760px;
  margin: 0 auto;
}`,
  row: (cls) => `.${cls} {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 20px;
}`,
};

export interface GeneratedPage {
  css: string;
  bodyHtml: string;
  /** 原生整页文档 */
  fullDoc: string;
}

/**
 * 把页面清单生成为原生整页；同类组件的多个实例用 -1/-2 序号类名避免互相干扰。
 * existingText 传当前文档已有文本时，会跳过已被占用的类名（再次插入整页不会覆盖旧规则）。
 */
/** 递归校验并规范化页面清单（扩展端收到 webview 数据时用；children 统一为数组） */
export function sanitizePageItems(raw: unknown): PageItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PageItem[] = [];
  for (const it of raw) {
    if (!it || typeof it !== 'object') continue;
    const obj = it as { componentId?: unknown; values?: unknown; children?: unknown };
    if (typeof obj.componentId !== 'string' || !getComponent(obj.componentId)) continue;
    const values = obj.values && typeof obj.values === 'object' ? (obj.values as ParamValues) : {};
    out.push({
      componentId: obj.componentId,
      values: { ...values },
      children: sanitizePageItems(obj.children),
    });
  }
  return out;
}

export function generatePage(items: PageItem[], layout: PageLayout = 'stack', existingText = ''): GeneratedPage {
  const used = new Set<string>();

  /** 递归生成一个节点：先序遍历取唯一类名，容器把子元素 HTML 塞进 {{children}} */
  function build(item: PageItem): { css: string[]; html: string } {
    const def = getComponent(item.componentId);
    if (!def) throw new Error(`未知关键词组件: ${item.componentId}`);
    const base = def.className;
    let n = 1;
    let className = `${base}-${n}`;
    while (used.has(className) || isClassNameTaken(className, existingText)) {
      n++;
      className = `${base}-${n}`;
    }
    used.add(className);

    // 只有容器组件才递归 children；普通组件的 children 被忽略
    const childParts = def.container ? (item.children ?? []).map(build) : [];
    const childrenHtml = childParts.length
      ? `\n${indentLines(childParts.map((c) => c.html).join('\n'), 2)}\n`
      : '';
    const own = generateCode(item.componentId, item.values, { className, childrenHtml });
    return { css: [...childParts.flatMap((c) => c.css), own.css], html: own.html };
  }

  const parts = items.map(build);

  // 容器类名也避让：目标文档已有 .kw-page 规则时改用 .kw-page-2 …
  const wrapperClass = pickUniqueClassName('kw-page', existingText);
  const css = `${parts.flatMap((p) => p.css).join('\n\n')}\n\n${PAGE_LAYOUT_CSS[layout](wrapperClass)}`;
  const inner = parts.map((p) => p.html).join('\n');
  const bodyHtml = `<main class="${wrapperClass}">
${indentLines(inner, 2)}
</main>`;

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

/** 整页 Tailwind：body 与外层容器的工具类取决于布局 */
function twPageDoc(bodies: string, layout: PageLayout): string {
  let bodyCls: string;
  let inner: string;
  if (layout === 'stack') {
    bodyCls = 'min-h-screen flex flex-col items-center gap-5 px-4 py-8 bg-[#f5f6f8]';
    inner = bodies;
  } else if (layout === 'column') {
    bodyCls = 'min-h-screen bg-[#f5f6f8] px-4 py-8';
    inner = `<main class="max-w-[760px] mx-auto flex flex-col gap-5">
${indentLines(bodies, 2)}
</main>`;
  } else {
    bodyCls = 'min-h-screen bg-[#f5f6f8] px-4 py-8';
    inner = `<main class="flex flex-wrap items-center justify-center gap-5">
${indentLines(bodies, 2)}
</main>`;
  }
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>关键词 UI · 我的页面（Tailwind）</title>
  <script src="${TAILWIND_CDN}"></script>
</head>
<body class="${bodyCls}">
${indentLines(inner, 2)}
</body>
</html>`;
}

export function formatPage(
  items: PageItem[],
  format: OutputFormat,
  layout: PageLayout = 'stack',
  existingText = '',
): FormattedOutput {
  if (items.length === 0) return { code: '', error: '页面清单还是空的，先在「组件」页把组件加进来' };

  if (format === 'vue-props') {
    return {
      code: '',
      error: '整页模式暂不支持「Vue 组件（带 props）」输出：请在「组件」页用该格式导出单个组件，或把整页格式改为「Vue 单文件组件（静态）」',
    };
  }

  if (format === 'tailwind') {
    const findBad = (list: PageItem[]): PageItem | undefined => {
      for (const it of list) {
        const d = getComponent(it.componentId);
        if (!d || d.tailwindable === false) return it;
        const b = findBad(it.children ?? []);
        if (b) return b;
      }
      return undefined;
    };
    const bad = findBad(items);
    if (bad) {
      const def = getComponent(bad.componentId);
      return {
        code: '',
        error: def
          ? `页面里的「${def.name}」依赖伪元素或子元素样式，不支持 Tailwind 输出，请移除它或改用原生格式`
          : `未知关键词组件: ${bad.componentId}`,
      };
    }
    const buildTw = (item: PageItem): string => {
      const def = getComponent(item.componentId)!;
      const kids = def.container ? (item.children ?? []).map(buildTw) : [];
      const childrenHtml = kids.length ? `\n${indentLines(kids.join('\n'), 2)}\n` : '';
      return toTailwindHtml(item.componentId, item.values, { childrenHtml }).html ?? '';
    };
    const bodies = items.map(buildTw).join('\n');
    return { code: twPageDoc(bodies, layout) };
  }

  const page = generatePage(items, layout, existingText);
  if (format === 'vue') return { code: toVueSfc(page.bodyHtml, page.css) };
  return { code: page.fullDoc };
}

// ---------------------------------------------------------------------------
// 预览宽度模拟：把 @media (min-width: Npx) 按模拟宽度拍平
// ---------------------------------------------------------------------------

export type Device = 'mobile' | 'tablet' | 'desktop';

/** 模拟画布宽度（对应生成器断点：手机 <768、平板 ≥768、桌面 ≥1024） */
export const DEVICE_WIDTH: Record<Device, number> = { mobile: 375, tablet: 768, desktop: 1024 };

/**
 * 面板预览跑在 Shadow DOM 里，@media 会跟着整个 VS Code 窗口走，无法反映「在这个宽度下长什么样」。
 * 这里把生成 CSS 里的 `@media (min-width: Npx) { … }` 块按模拟宽度拍平：
 * 命中的把块内规则原样并进来，没命中的直接去掉。
 */
export function flattenCssForWidth(css: string, width: number): string {
  const re = /@media\s*\(min-width:\s*(\d+)px\)\s*\{/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) {
    const start = m.index;
    const minWidth = Number(m[1]);
    // 找配对的右花括号（按花括号深度）
    let depth = 1;
    let i = re.lastIndex;
    while (i < css.length && depth > 0) {
      const ch = css[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    const inner = css.slice(re.lastIndex, i - 1);
    out += css.slice(last, start);
    if (width >= minWidth) out += inner;
    last = i;
    re.lastIndex = i;
  }
  out += css.slice(last);
  return out;
}
