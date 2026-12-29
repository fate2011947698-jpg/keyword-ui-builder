import type { CodeResult, ParamDef, ParamValues } from './types.ts';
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
function cssValue(def: ParamDef, raw: string | number | boolean | undefined): string | null {
  if (def.type === 'toggle') {
    return raw ? (def.valueOn ?? null) : null;
  }
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (str === '') return null;
  // 拦截把任意文本拼进 CSS 的注入：分号、花括号、尖括号、换行一律拒绝
  if (/[;{}<>\r\n]/.test(str)) return null;
  return def.unit ? `${str}${def.unit}` : str;
}

export function generateCode(id: string, values?: Partial<ParamValues>): CodeResult {
  const def = getComponent(id);
  if (!def) throw new Error(`未知关键词组件: ${id}`);

  const merged: ParamValues = { ...def.defaults };
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      if (v !== undefined) merged[k] = v;
    }
  }

  // CSS：baseCss（固定声明）+ 各参数生成的声明 + 附加规则块
  const decls: string[] = [...(def.baseCss ?? [])];
  for (const p of def.params) {
    if (!p.cssProp) continue;
    const v = cssValue(p, merged[p.key]);
    if (v !== null) decls.push(`${p.cssProp}: ${v};`);
  }
  let css = `.${def.className} {\n${decls.map((d) => `  ${d}`).join('\n')}\n}`;
  if (def.extraCss) css += `\n\n${def.extraCss}`;

  // HTML：模板占位符替换，所有值都做 HTML 转义
  const html = def.html.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    escapeHtml(String(merged[key] ?? '')),
  );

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
