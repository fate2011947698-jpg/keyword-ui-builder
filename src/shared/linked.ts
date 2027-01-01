import type { OutputFormat, PageItem, PageLayout, ParamValues } from './types.ts';
import { getComponent } from './components.ts';
import { generateCode } from './generator.ts';
import { generateVuePropsSfc } from './vueprops.ts';
import {
  formatComponent,
  formatPage,
  generatePage,
  pickUniqueClassName,
  sanitizePageItems,
} from './formats.ts';

/**
 * 联动块（双向绑定）的共享逻辑。
 *
 * 插入到编辑器的块被一对注释标记包起来：
 *   HTML 块： <!-- kw-ui:begin <base64url(JSON 元数据)> --> …内容… <!-- kw-ui:end -->
 *   CSS 块：  /* kw-ui:begin <base64url(JSON 元数据)> *\/ …内容… /* kw-ui:end *\/
 * 元数据里保存组件 id / 参数值（或整页清单）/ 输出格式，重新生成时据此还原，
 * 所以不依赖扩展进程内存，跨会话也能找回（文件是唯一事实来源）。
 *
 * .vue 文档的「双标记」模式（meta.vueMerge）：<template> 里放 HTML 标记块（只含 html 片段），
 * <style> 里放伴随的 CSS 区 `/* kw-ui:cssbegin <sid> *\/ … /* kw-ui:cssend *\/`；
 * 内容指纹 h = html 指纹 + ':' + css 指纹（FNV-1a，统一 LF 换行），解析时重算比对，
 * 不一致说明块被手动修改过（没有 h 的旧块视为未修改）。
 */

export interface LinkedMeta {
  /** 元数据版本 */
  v: 1;
  /** 块短 id（八位十六进制），用于在文档里定位 */
  sid: string;
  kind: 'component' | 'page';
  format: OutputFormat;
  /** 只插入了 CSS 规则（目标编辑器是 .css 等），标记用 CSS 注释 */
  cssOnly?: boolean;
  /** 内容是并入 .vue 文档的 template 片段（配套 <style> 里的 CSS 伴随区） */
  vueMerge?: boolean;
  componentId?: string;
  values?: ParamValues;
  items?: PageItem[];
  layout?: PageLayout;
  /** 内容指纹（生成时的内容哈希），用于检测手动修改 */
  h?: string;
}

export type BlockSpec =
  | {
      kind: 'component';
      sid: string;
      componentId: string;
      values: ParamValues;
      format: OutputFormat;
      cssOnly?: boolean;
    }
  | {
      kind: 'page';
      sid: string;
      items: PageItem[];
      format: OutputFormat;
      layout: PageLayout;
      cssOnly?: boolean;
    };

// ---------------------------------------------------------------------------
// 内容指纹
// ---------------------------------------------------------------------------

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * 对标记之间的内容算指纹。
 * 先做空白规范化（统一 LF、每行 trim、去空行）：模板缩进、格式化、CRLF 都不算「手动修改」，
 * 只有内容字符真的变了才判为 modified。
 */
function innerHash(inner: string): string {
  const normalized = inner
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');
  return fnv1a(normalized);
}

// ---------------------------------------------------------------------------
// 元数据编解码
// ---------------------------------------------------------------------------

export function encodeMeta(meta: LinkedMeta): string {
  const slim: Record<string, unknown> = {};
  const keep: (keyof LinkedMeta)[] = [
    'v',
    'sid',
    'kind',
    'format',
    'cssOnly',
    'vueMerge',
    'componentId',
    'values',
    'items',
    'layout',
    'h',
  ];
  for (const k of keep) {
    if (meta[k] !== undefined) slim[k] = meta[k];
  }
  return Buffer.from(JSON.stringify(slim), 'utf8').toString('base64url');
}

export function decodeMeta(token: string): LinkedMeta | null {
  try {
    const raw = Buffer.from(token, 'base64url').toString('utf8');
    const obj = JSON.parse(raw) as Record<string, unknown> | null;
    if (!obj || typeof obj !== 'object' || obj.v !== 1 || typeof obj.sid !== 'string') return null;
    if (obj.kind !== 'component' && obj.kind !== 'page') return null;
    const format: OutputFormat =
      obj.format === 'tailwind' || obj.format === 'vue' || obj.format === 'vue-props' ? obj.format : 'html';
    const cssOnly = Boolean(obj.cssOnly);
    const vueMerge = Boolean(obj.vueMerge) && format === 'vue';
    const h = typeof obj.h === 'string' ? obj.h : undefined;
    if (obj.kind === 'component') {
      if (typeof obj.componentId !== 'string' || !getComponent(obj.componentId)) return null;
      const values = obj.values && typeof obj.values === 'object' ? (obj.values as ParamValues) : {};
      return {
        v: 1,
        sid: obj.sid,
        kind: 'component',
        format,
        cssOnly,
        ...(vueMerge ? { vueMerge: true } : {}),
        componentId: obj.componentId,
        values,
        ...(h !== undefined ? { h } : {}),
      };
    }
    const items = sanitizePageItems(obj.items);
    if (items.length === 0) return null;
    const layout: PageLayout = obj.layout === 'column' || obj.layout === 'row' ? obj.layout : 'stack';
    return {
      v: 1,
      sid: obj.sid,
      kind: 'page',
      format,
      cssOnly: cssOnly && format === 'html',
      ...(vueMerge ? { vueMerge: true } : {}),
      items,
      layout,
      ...(h !== undefined ? { h } : {}),
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 普通块（单标记）
// ---------------------------------------------------------------------------

const HTML_END = '<!-- kw-ui:end -->';
const CSS_END = '/* kw-ui:end */';
const BEGIN_RE = /<!-- kw-ui:begin ([A-Za-z0-9_-]+) -->|\/\* kw-ui:begin ([A-Za-z0-9_-]+) \*\//g;

/** 内容末尾保证有换行 */
function toBody(content: string): string {
  return content.endsWith('\n') ? content : `${content}\n`;
}

/** 按 meta 里已有的 h 编码并包上标记（不再计算散列） */
function renderWrapped(meta: LinkedMeta, body: string): string {
  const token = encodeMeta(meta);
  const css = Boolean(meta.cssOnly);
  const begin = css ? `/* kw-ui:begin ${token} */` : `<!-- kw-ui:begin ${token} -->`;
  const endMarker = css ? CSS_END : HTML_END;
  return `${begin}\n${body}${endMarker}\n`;
}

export function wrapBlock(meta: LinkedMeta, content: string): string {
  const body = toBody(content);
  // 解析时看到的内容区 = begin 标记后的换行 + body
  const withHash: LinkedMeta = { ...meta, h: innerHash(`\n${body}`) };
  return renderWrapped(withHash, body);
}

function buildComponentContent(meta: LinkedMeta, existingText: string): string | null {
  const def = meta.componentId ? getComponent(meta.componentId) : undefined;
  if (!def || !meta.componentId) return null;
  const values = meta.values ?? {};
  if (meta.format === 'tailwind') {
    const out = formatComponent(meta.componentId, values, 'tailwind');
    return out.error ? null : `${out.code}\n`;
  }
  if (meta.format === 'vue-props') {
    const out = generateVuePropsSfc(meta.componentId, values);
    return out.error ? null : out.code;
  }
  // html / vue 共用同一个唯一类名（避免文档里已有同名规则）
  const className = pickUniqueClassName(def.className, existingText);
  if (meta.format === 'vue') {
    const out = formatComponent(meta.componentId, values, 'vue', { className });
    return out.error ? null : out.code;
  }
  const r = generateCode(meta.componentId, values, { className });
  if (meta.cssOnly) return `${r.css}\n`;
  return `<!-- 关键词 UI · ${def.name} -->\n<style>\n${r.css}\n</style>\n${r.html}\n`;
}

function buildPageContent(meta: LinkedMeta, existingText: string): string | null {
  const items = meta.items ?? [];
  if (items.length === 0) return null;
  const layout = meta.layout ?? 'stack';
  if (meta.format === 'vue-props') return null; // 整页不支持带 props 的 Vue 输出
  if (meta.format === 'tailwind') {
    const out = formatPage(items, 'tailwind', layout);
    return out.error ? null : `${out.code}\n`;
  }
  if (meta.format === 'vue') {
    const out = formatPage(items, 'vue', layout, existingText);
    return out.error ? null : out.code;
  }
  const page = generatePage(items, layout, existingText);
  return meta.cssOnly ? `${page.css}\n` : `${page.fullDoc}\n`;
}

/** 生成完整的联动块文本（标记 + 内容）；生成失败返回 null */
export function regenerateBlock(meta: LinkedMeta, existingText: string): string | null {
  const content =
    meta.kind === 'component' ? buildComponentContent(meta, existingText) : buildPageContent(meta, existingText);
  if (content === null) return null;
  return wrapBlock(meta, content);
}

/** 插入时用：按规格生成整块文本（含标记）。existingText 是插入前的文档文本（用于类名避让） */
export function composeBlock(spec: BlockSpec, existingText: string): string | null {
  const meta: LinkedMeta =
    spec.kind === 'component'
      ? {
          v: 1,
          sid: spec.sid,
          kind: 'component',
          format: spec.format,
          cssOnly: spec.cssOnly,
          componentId: spec.componentId,
          values: spec.values,
        }
      : {
          v: 1,
          sid: spec.sid,
          kind: 'page',
          format: spec.format,
          cssOnly: spec.cssOnly,
          items: sanitizePageItems(spec.items),
          layout: spec.layout,
        };
  return regenerateBlock(meta, existingText);
}

// ---------------------------------------------------------------------------
// .vue 双标记（template 片段 + style 伴随区）
// ---------------------------------------------------------------------------

const CSS_COMPANION_END = '/* kw-ui:cssend */';
const CSS_COMPANION_BEGIN_RE = /\/\* kw-ui:cssbegin ([0-9a-fA-F]+) \*\//g;

export interface VueCssRegion {
  sid: string;
  start: number;
  contentStart: number;
  contentEnd: number;
  end: number;
}

/** 扫描文档里所有的 CSS 伴随区（/* kw-ui:cssbegin <sid> *\/ … /* kw-ui:cssend *\/） */
export function parseVueCssRegions(documentText: string): VueCssRegion[] {
  const out: VueCssRegion[] = [];
  CSS_COMPANION_BEGIN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CSS_COMPANION_BEGIN_RE.exec(documentText)) !== null) {
    const contentStart = m.index + m[0].length;
    const idx = documentText.indexOf(CSS_COMPANION_END, contentStart);
    if (idx < 0) continue;
    out.push({ sid: m[1], start: m.index, contentStart, contentEnd: idx, end: idx + CSS_COMPANION_END.length });
    CSS_COMPANION_BEGIN_RE.lastIndex = idx + CSS_COMPANION_END.length;
  }
  return out;
}

function indentBlock(s: string, pad: string): string {
  return s
    .split('\n')
    .map((l) => (l.trim() === '' ? '' : pad + l))
    .join('\n');
}

function buildVueParts(meta: LinkedMeta, existingText: string): { html: string; css: string } | null {
  if (meta.kind === 'component') {
    const def = meta.componentId ? getComponent(meta.componentId) : undefined;
    if (!def || !meta.componentId) return null;
    const className = pickUniqueClassName(def.className, existingText);
    const r = generateCode(meta.componentId, meta.values ?? {}, { className });
    return { html: r.html, css: r.css };
  }
  const items = meta.items ?? [];
  if (items.length === 0) return null;
  const page = generatePage(items, meta.layout ?? 'stack', existingText);
  return { html: page.bodyHtml, css: page.css };
}

export interface VueDocParts {
  meta: LinkedMeta;
  /** 插进 <template> 的 HTML 标记块 */
  htmlBlock: string;
  /** 插进 <style> 的 CSS 伴随区 */
  cssBlock: string;
  /** 空 .vue 文件用：带双标记的整块 SFC 骨架 */
  fullSfc: string;
}

/** 生成 .vue 文档用的双标记内容（组件或整页）；existingText 用于类名避让 */
export function composeVueDoc(meta: LinkedMeta, existingText: string): VueDocParts | null {
  const parts = buildVueParts(meta, existingText);
  if (!parts) return null;
  const htmlBody = toBody(parts.html);
  const cssBody = toBody(parts.css);
  const h = `${innerHash(`\n${htmlBody}`)}:${innerHash(`\n${cssBody}`)}`;
  const metaH: LinkedMeta = { ...meta, format: 'vue', vueMerge: true, cssOnly: false, h };
  const htmlBlock = renderWrapped(metaH, htmlBody);
  const cssBlock = `/* kw-ui:cssbegin ${metaH.sid} */\n${cssBody}${CSS_COMPANION_END}\n`;
  const fullSfc = `<template>\n${indentBlock(htmlBlock.replace(/\n$/, ''), '  ')}\n</template>\n\n<style scoped>\n${indentBlock(cssBlock.replace(/\n$/, ''), '  ')}\n</style>\n`;
  return { meta: metaH, htmlBlock, cssBlock, fullSfc };
}

// ---------------------------------------------------------------------------
// 解析
// ---------------------------------------------------------------------------

export interface ParsedBlock {
  meta: LinkedMeta;
  style: 'html' | 'css';
  /** begin 标记起点 */
  start: number;
  /** 内容起点（begin 标记之后） */
  contentStart: number;
  /** 内容终点（end 标记起点） */
  contentEnd: number;
  /** 整块终点（end 标记之后） */
  end: number;
  /** 内容与元数据里的指纹不符（=被手动修改过；没有 h 的旧块视为未修改） */
  modified: boolean;
  /** vueMerge 块在 <style> 里的伴随 CSS 区域（找到了才有） */
  cssRegion?: VueCssRegion;
}

/** 扫描文档里所有合法的联动块（按出现顺序） */
export function parseBlocks(documentText: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  const cssRegions = parseVueCssRegions(documentText);
  BEGIN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BEGIN_RE.exec(documentText)) !== null) {
    const style: 'html' | 'css' = m[1] ? 'html' : 'css';
    const token = m[1] ?? m[2];
    const meta = decodeMeta(token);
    if (!meta) continue;
    const contentStart = m.index + m[0].length;
    const endMarker = style === 'css' ? CSS_END : HTML_END;
    const idx = documentText.indexOf(endMarker, contentStart);
    if (idx < 0) continue;
    const contentEnd = idx;
    const end = idx + endMarker.length;
    const inner = documentText.slice(contentStart, contentEnd);

    let modified = false;
    let cssRegion: VueCssRegion | undefined;
    if (meta.vueMerge) {
      cssRegion = cssRegions.find((c) => c.sid === meta.sid);
      if (cssRegion) {
        const cssInner = documentText.slice(cssRegion.contentStart, cssRegion.contentEnd);
        const expected = `${innerHash(inner)}:${innerHash(cssInner)}`;
        modified = meta.h !== undefined && meta.h !== expected;
      } else {
        modified = true; // 伴随的 CSS 区被删了
      }
    } else {
      modified = meta.h !== undefined && meta.h !== innerHash(inner);
    }

    blocks.push({ meta, style, start: m.index, contentStart, contentEnd, end, modified, cssRegion });
    BEGIN_RE.lastIndex = end; // 跳过块内内容
  }
  return blocks;
}

export function findBlockAt(blocks: ParsedBlock[], offset: number): ParsedBlock | undefined {
  return blocks.find((b) => offset >= b.start && offset <= b.end);
}

// ---------------------------------------------------------------------------
// 更新（生成替换区间）
// ---------------------------------------------------------------------------

export interface RangeEdit {
  /** 被替换范围的起止偏移（[start, end)） */
  start: number;
  end: number;
  text: string;
}

/** 计算「更新一个块」需要的文本替换（普通块 1 处；vueMerge 双标记块 2 处）；失败返回 null */
export function buildBlockUpdateEdits(
  documentText: string,
  block: ParsedBlock,
  newMeta: LinkedMeta,
): RangeEdit[] | null {
  if (newMeta.vueMerge) {
    const region = block.cssRegion;
    if (!region) return null;
    // 去掉两段旧范围得到块外文本（顺序不保证：style 可能在 template 前面）
    const rawSpans: [number, number][] = [
      [block.start, block.end],
      [region.start, region.end],
    ];
    const spans = rawSpans.sort((a, b) => a[0] - b[0]);
    let outside = '';
    let pos = 0;
    for (const [s, e] of spans) {
      outside += documentText.slice(pos, s);
      pos = e;
    }
    outside += documentText.slice(pos);
    const parts = composeVueDoc(newMeta, outside);
    if (!parts) return null;
    return [
      { start: block.start, end: block.end, text: parts.htmlBlock },
      { start: region.start, end: region.end, text: parts.cssBlock },
    ];
  }
  const outside = documentText.slice(0, block.start) + documentText.slice(block.end);
  const text = regenerateBlock(newMeta, outside);
  if (text === null) return null;
  return [{ start: block.start, end: block.end, text }];
}

/** 把若干不重叠的区间替换应用到文本上（从后往前替换），返回新文本 */
export function applyRangeEdits(documentText: string, edits: RangeEdit[]): string {
  let out = documentText;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  return out;
}
