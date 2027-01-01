import type { ThemeRole } from './themes.ts';

export type ParamType = 'color' | 'text' | 'textarea' | 'number' | 'select' | 'toggle' | 'responsive';

/** 响应式三档值（移动优先：mobile 为基础，tablet ≥768px，desktop ≥1024px；对应 Tailwind 的 md / lg） */
export interface ResponsiveValue {
  mobile: string;
  tablet: string;
  desktop: string;
}

export interface ParamOption {
  label: string;
  value: string;
}

export interface ParamDef {
  key: string;
  label: string;
  type: ParamType;
  /** 映射到的 CSS 属性名（也可以是 CSS 自定义属性，如 '--kw-on'）；不填则该参数只参与 HTML 模板占位，不生成 CSS 声明 */
  cssProp?: string;
  /** 数值参数的单位，如 'px' */
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  /** select / responsive 的选项（responsive 必填） */
  options?: ParamOption[];
  /** toggle 打开时写入的 CSS 值（如预置的 box-shadow） */
  valueOn?: string;
  /** 本参数的值等于该值时跳过输出（如背景类型选「纯色」时不需要输出 background-image: none） */
  skipValue?: string;
  /** 当另一个参数的值等于 equals 时跳过本参数的输出（如渐变色只在选了渐变时才有意义） */
  skipIf?: { key: string; equals: string };
  /** Tailwind 模式下本参数的专用映射；返回 null 表示该参数在 Tailwind 模式下不输出。responsive 参数会对三档各调用一次，自动加 md: / lg: 前缀 */
  tw?: (rawValue: string | number | boolean, merged: ParamValues) => string | string[] | null;
}

export interface ComponentDef {
  /** 关键词 id，如 'button' */
  id: string;
  /** 关键词显示名，如 '按钮' */
  name: string;
  /** 面板里关键词网格的分组名，如 '基础与表单' */
  group?: string;
  /** 配色主题角色映射：颜色参数 key → 主题角色（套用配色主题时按此替换） */
  themeRoles?: Record<string, ThemeRole>;
  /** 生成的类名，不含点，如 'kw-btn'；整页组装 / 插入避让时会被覆盖为唯一类名 */
  className: string;
  params: ParamDef[];
  defaults: ParamValues;
  /** HTML 模板：{{cls}} 占位符替换为最终类名，{{key}} 占位符替换为参数值（文本会做 HTML 转义） */
  html: string;
  /** Tailwind 模式专用的 HTML 模板（默认同 html）；用于子元素结构需要简化、不能带 {{cls}}-xxx 类名的组件 */
  twHtml?: string;
  /** 固定不变的 CSS 声明，始终输出（主规则体内） */
  baseCss?: string[];
  /** 附加的固定 CSS 规则块（如 .{{cls}} h3 { ... }），拼在主规则后面；不要重复定义主选择器本身，主选择器的声明请放 baseCss */
  extraCss?: string;
  /** 是否支持 Tailwind 输出，默认 true；依赖伪元素或子元素样式的组件设为 false */
  tailwindable?: boolean;
  /** Tailwind 模式的附加工具类（如子元素任意变体 [&>h3]:text-base），用来覆盖 extraCss 表示的子元素/伪元素样式 */
  twExtra?: string[];
  /** Tailwind 模式已完整覆盖 extraCss（如悬停已映射成 hover: 变体），输出时不再标注「精简版」 */
  tailwindComplete?: boolean;
  /** 是否为可嵌套子元素的布局容器（行 / 列 / 栅格 / 区块）；只有容器组件的 html 模板才会用到 {{children}} */
  container?: boolean;
  /** 是否支持「Vue 组件（带 props）」输出（defineProps 类型组件，逐步扩充） */
  vueProps?: boolean;
}

export type ParamValue = string | number | boolean | ResponsiveValue;
export type ParamValues = Record<string, ParamValue>;

export interface CodeResult {
  html: string;
  css: string;
  /** 整页 HTML，用于「无编辑器时新建预览页」 */
  previewDoc: string;
}

export type OutputFormat = 'html' | 'tailwind' | 'vue' | 'vue-props';

/** 整页排版布局 */
export type PageLayout = 'stack' | 'column' | 'row';

/** 页面清单里的一项：组件 id + 当时定格的参数值；容器组件可有 children 子项（递归同构） */
export interface PageItem {
  componentId: string;
  values: ParamValues;
  children?: PageItem[];
}
