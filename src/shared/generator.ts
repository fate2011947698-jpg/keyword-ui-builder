import type { CodeResult, ParamDef, ParamValue, ParamValues, ResponsiveValue } from './types.ts';
import { getComponent } from './components.ts';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 单个参数 → CSS 声明值；返回 null 表示不输出这条声明 */
export function cssValue(def: ParamDef, raw: ParamValue | undefined): string | null {
  if (def.type === 'toggle') {
    return raw ? (def.valueOn ?? null) : null;
  }
  if (raw === undefined || raw === null) return null;
  // responsive 参数按档调用时会传字符串；其它参数不小心传了对象则忽略
  if (typeof raw === 'object') return null;
  const str = String(raw).trim();
  if (str === '') return null;
  // 拦截把任意文本拼进 CSS 的注入：分号、花括号、尖括号、换行一律拒绝
  if (/[;{}<>\r\n]/.test(str)) return null;
  return def.unit ? `${str}${def.unit}` : str;
}

/** 规范化响应式三档值：对象取三档；旧数据里的标量值视为三档相同（向后兼容） */
export function normalizeResponsive(raw: unknown): ResponsiveValue | null {
  if (raw && typeof raw === 'object') {
    const o = raw as Partial<Record<keyof ResponsiveValue, unknown>>;
    if (typeof o.mobile === 'string' && typeof o.tablet === 'string' && typeof o.desktop === 'string') {
      return { mobile: o.mobile, tablet: o.tablet, desktop: o.desktop };
    }
    return null;
  }
  if (raw === undefined || raw === null || raw === '') return null;
  const s = String(raw);
  return { mobile: s, tablet: s, desktop: s };
}

/** 该参数在当前取值下是否整体跳过（skipValue / skipIf 条件） */
export function isParamSkipped(def: ParamDef, merged: ParamValues): boolean {
  const raw = String(merged[def.key] ?? '').trim();
  if (def.skipValue !== undefined && raw === def.skipValue) return true;
  if (def.skipIf && String(merged[def.skipIf.key] ?? '').trim() === def.skipIf.equals) return true;
  return false;
}

export interface GenerateOptions {
  /** 覆盖组件默认类名（整页组装 / 插入避让时用来给组件起唯一类名） */
  className?: string;
  /** 容器组件的子元素 HTML，替换模板里的 {{children}} 占位（整页嵌套时由 generatePage 传入） */
  childrenHtml?: string;
  /**
   * Vue props 输出用：为带 cssProp 的参数返回自定义声明值（如 `var(--kwp-bg)`），
   * 绕过 skipValue/skipIf 与单位拼接；返回 false 表示跳过这条声明；返回 null/undefined 走默认逻辑。
   */
  propValue?: (p: ParamDef) => string | false | null;
}

export function generateCode(
  id: string,
  values?: Partial<ParamValues>,
  opts?: GenerateOptions,
): CodeResult {
  const def = getComponent(id);
  if (!def) throw new Error(`未知关键词组件: ${id}`);

  const className = opts?.className ?? def.className;

  const merged: ParamValues = { ...def.defaults };
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      if (v !== undefined) merged[k] = v;
    }
  }

  // CSS：baseCss（固定声明）+ 各参数生成的声明 + 附加规则块 + 响应式媒体块
  const decls: string[] = [...(def.baseCss ?? [])];
  const mdDecls: string[] = [];
  const lgDecls: string[] = [];
  for (const p of def.params) {
    if (!p.cssProp) continue;
    if (opts?.propValue) {
      const custom = opts.propValue(p);
      if (custom === false) continue;
      if (typeof custom === 'string') {
        decls.push(`${p.cssProp}: ${custom};`);
        continue;
      }
    }
    if (p.type === 'responsive') {
      const rv = normalizeResponsive(merged[p.key]);
      if (!rv) continue;
      const m = cssValue(p, rv.mobile);
      if (m !== null) decls.push(`${p.cssProp}: ${m};`);
      // 移动优先：只在和上一档不同时才在媒体块里覆盖
      if (rv.tablet !== rv.mobile) {
        const t = cssValue(p, rv.tablet);
        if (t !== null) mdDecls.push(`${p.cssProp}: ${t};`);
      }
      if (rv.desktop !== rv.tablet) {
        const d = cssValue(p, rv.desktop);
        if (d !== null) lgDecls.push(`${p.cssProp}: ${d};`);
      }
      continue;
    }
    if (isParamSkipped(p, merged)) continue;
    const v = cssValue(p, merged[p.key]);
    if (v !== null) decls.push(`${p.cssProp}: ${v};`);
  }
  let css = `.${className} {\n${decls.map((d) => `  ${d}`).join('\n')}\n}`;
  if (def.extraCss) css += `\n\n${def.extraCss.replaceAll('{{cls}}', className)}`;
  if (mdDecls.length > 0) {
    css += `\n\n@media (min-width: 768px) {\n  .${className} {\n${mdDecls.map((d) => `    ${d}`).join('\n')}\n  }\n}`;
  }
  if (lgDecls.length > 0) {
    css += `\n\n@media (min-width: 1024px) {\n  .${className} {\n${lgDecls.map((d) => `    ${d}`).join('\n')}\n  }\n}`;
  }

  // HTML：模板占位符替换，除 {{cls}} 与 {{children}} 外所有值都做 HTML 转义
  const html = def.html.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (key === 'children') return opts?.childrenHtml ?? '';
    return escapeHtml(key === 'cls' ? className : String(merged[key] ?? ''));
  });

  // 整页预览文档
  const previewDoc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>关键词 UI · ${escapeHtml(def.name)}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f5f6f8;
      font-family: system-ui, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
${css.split('\n').map((l) => `    ${l}`).join('\n')}
  </style>
</head>
<body>
${html}
</body>
</html>`;

  return { html, css, previewDoc };
}
