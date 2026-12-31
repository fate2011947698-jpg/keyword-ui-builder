import type { OutputFormat, PageItem, PageLayout, ParamValues } from './types.ts';
import { getComponent } from './components.ts';
import { generateCode } from './generator.ts';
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
  componentId?: string;
  values?: ParamValues;
  items?: PageItem[];
  layout?: PageLayout;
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

export function encodeMeta(meta: LinkedMeta): string {
  const slim: Record<string, unknown> = {};
  const keep: (keyof LinkedMeta)[] = ['v', 'sid', 'kind', 'format', 'cssOnly', 'componentId', 'values', 'items', 'layout'];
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
    const format: OutputFormat = obj.format === 'tailwind' || obj.format === 'vue' ? obj.format : 'html';
    const cssOnly = Boolean(obj.cssOnly);
    if (obj.kind === 'component') {
      if (typeof obj.componentId !== 'string' || !getComponent(obj.componentId)) return null;
      const values = obj.values && typeof obj.values === 'object' ? (obj.values as ParamValues) : {};
      return { v: 1, sid: obj.sid, kind: 'component', format, cssOnly, componentId: obj.componentId, values };
    }
    const items = sanitizePageItems(obj.items);
    if (items.length === 0) return null;
    const layout: PageLayout = obj.layout === 'column' || obj.layout === 'row' ? obj.layout : 'stack';
    return { v: 1, sid: obj.sid, kind: 'page', format, cssOnly: cssOnly && format === 'html', items, layout };
  } catch {
    return null;
  }
}

const HTML_END = '<!-- kw-ui:end -->';
const CSS_END = '/* kw-ui:end */';
const BEGIN_RE = /<!-- kw-ui:begin ([A-Za-z0-9_-]+) -->|\/\* kw-ui:begin ([A-Za-z0-9_-]+) \*\//g;

export function wrapBlock(meta: LinkedMeta, content: string): string {
  const token = encodeMeta(meta);
  const css = Boolean(meta.cssOnly);
  const begin = css ? `/* kw-ui:begin ${token} */` : `<!-- kw-ui:begin ${token} -->`;
  const endMarker = css ? CSS_END : HTML_END;
  const body = content.endsWith('\n') ? content : `${content}\n`;
  return `${begin}\n${body}${endMarker}\n`;
}

function buildComponentContent(meta: LinkedMeta, existingText: string): string | null {
  const def = meta.componentId ? getComponent(meta.componentId) : undefined;
  if (!def || !meta.componentId) return null;
  const values = meta.values ?? {};
  if (meta.format === 'tailwind') {
    const out = formatComponent(meta.componentId, values, 'tailwind');
    return out.error ? null : `${out.code}\n`;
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
}

/** 扫描文档里所有合法的联动块（按出现顺序） */
export function parseBlocks(documentText: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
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
    blocks.push({ meta, style, start: m.index, contentStart, contentEnd: idx, end: idx + endMarker.length });
    BEGIN_RE.lastIndex = idx + endMarker.length; // 跳过块内内容
  }
  return blocks;
}

export function findBlockAt(blocks: ParsedBlock[], offset: number): ParsedBlock | undefined {
  return blocks.find((b) => offset >= b.start && offset <= b.end);
}
