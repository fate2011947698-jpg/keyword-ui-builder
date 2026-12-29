export type ParamType = 'color' | 'text' | 'textarea' | 'number' | 'select' | 'toggle';

export interface ParamOption {
  label: string;
  value: string;
}

export interface ParamDef {
  key: string;
  label: string;
  type: ParamType;
  /** 映射到的 CSS 属性名；不填则该参数只参与 HTML 模板占位，不生成 CSS 声明 */
  cssProp?: string;
  /** 数值参数的单位，如 'px' */
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: ParamOption[];
  /** toggle 打开时写入的 CSS 值（如预置的 box-shadow） */
  valueOn?: string;
}

export interface ComponentDef {
  /** 关键词 id，如 'button' */
  id: string;
  /** 关键词显示名，如 '按钮' */
  name: string;
  /** 生成的类名，不含点，如 'kw-btn' */
  className: string;
  params: ParamDef[];
  defaults: Record<string, string | number | boolean>;
  /** HTML 模板，{{key}} 占位符会被参数值替换（文本会做 HTML 转义） */
  html: string;
  /** 固定不变的 CSS 声明，始终输出 */
  baseCss?: string[];
  /** 附加的固定 CSS 规则块（如 .kw-card h3 { ... }），原样拼在主规则后面 */
  extraCss?: string;
}

export type ParamValues = Record<string, string | number | boolean>;

export interface CodeResult {
  html: string;
  css: string;
  /** 整页 HTML，用于「无编辑器时新建预览页」 */
  previewDoc: string;
}
