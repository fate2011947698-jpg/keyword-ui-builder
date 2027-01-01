import type { ComponentDef, ParamDef } from './types.ts';

/** 「背景类型」下拉的公共选项：纯色 or 用 --kw-grad-from / --kw-grad-to 两个自定义属性的渐变 */
const GRADIENT_PARAM: ParamDef = {
  key: 'gradType',
  label: '背景类型',
  type: 'select',
  cssProp: 'background-image',
  skipValue: 'none', // 纯色时不输出 background-image: none 这条冗余声明
  options: [
    { label: '纯色', value: 'none' },
    { label: '斜向渐变', value: 'linear-gradient(135deg, var(--kw-grad-from), var(--kw-grad-to))' },
    { label: '水平渐变', value: 'linear-gradient(90deg, var(--kw-grad-from), var(--kw-grad-to))' },
    { label: '垂直渐变', value: 'linear-gradient(180deg, var(--kw-grad-from), var(--kw-grad-to))' },
  ],
};

/** 渐变色：只在选了渐变背景时才输出，避免纯色时留下用不到的 --kw-grad-* 变量 */
const GRAD_COLOR_PARAMS: ParamDef[] = [
  { key: 'gradFrom', label: '渐变起色', type: 'color', cssProp: '--kw-grad-from', skipIf: { key: 'gradType', equals: 'none' } },
  { key: 'gradTo', label: '渐变终色', type: 'color', cssProp: '--kw-grad-to', skipIf: { key: 'gradType', equals: 'none' } },
];

/** 过渡下拉的公共选项 + Tailwind 映射（任意非 none 值都映射成内置 transition 工具类） */
const TRANSITION_PARAM: ParamDef = {
  key: 'transition',
  label: '过渡',
  type: 'select',
  cssProp: 'transition',
  skipValue: 'none',
  options: [
    { label: '无', value: 'none' },
    { label: '快速 0.15s', value: 'all 0.15s ease' },
    { label: '适中 0.2s', value: 'all 0.2s ease' },
    { label: '慢速 0.4s', value: 'all 0.4s ease' },
  ],
  tw: (v) => (v === 'none' ? null : 'transition'),
};

const ALIGN_OPTIONS = [
  { label: '左对齐', value: 'left' },
  { label: '居中', value: 'center' },
  { label: '右对齐', value: 'right' },
];

/**
 * 关键词组件注册表。
 * 新增关键词只需在这里加一条定义，面板里的列表、参数表单、代码生成会自动跟上。
 * 技巧：参数可以映射到 CSS 自定义属性（cssProp: '--kw-xxx'），再用 extraCss 里的 var(--kw-xxx)
 * 实现伪元素、悬停、子元素等主规则表达不了的效果。
 * 约定：主选择器自身的声明放 baseCss 或由参数生成；extraCss 只写主选择器以外的规则块。
 */
export const components: ComponentDef[] = [
  {
    id: 'button',
    name: '按钮',
    className: 'kw-btn',
    vueProps: true,
    group: '基础与表单',
    themeRoles: { bg: 'primary', color: 'onPrimary', gradFrom: 'primary', gradTo: 'secondary' },
    tailwindComplete: true,
    params: [
      { key: 'text', label: '文字', type: 'text' },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 32, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '6px 14px' },
          { label: '中', value: '10px 22px' },
          { label: '大', value: '14px 30px' },
        ],
      },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 30, step: 1 },
      {
        key: 'weight', label: '字重', type: 'select', cssProp: 'font-weight',
        options: [
          { label: '常规', value: '400' },
          { label: '加粗', value: '600' },
        ],
      },
      { key: 'shadow', label: '阴影', type: 'toggle', cssProp: 'box-shadow', valueOn: '0 4px 12px rgba(0, 0, 0, 0.25)' },
      GRADIENT_PARAM,
      ...GRAD_COLOR_PARAMS,
      TRANSITION_PARAM,
      {
        key: 'hoverBright', label: '悬停变亮', type: 'select', cssProp: '--kw-hover-b',
        options: [
          { label: '关闭', value: '1' },
          { label: '轻微', value: '1.05' },
          { label: '明显', value: '1.12' },
        ],
        tw: (v) => (v === '1' ? null : `hover:brightness-[${v}]`),
      },
      {
        key: 'hoverLift', label: '悬停上浮', type: 'toggle', cssProp: '--kw-hover-y', valueOn: '-2px',
        tw: (v) => (v ? 'hover:-translate-y-0.5' : null),
      },
    ],
    defaults: {
      text: '点击我',
      bg: '#4f8cff',
      color: '#ffffff',
      fontSize: 15,
      padding: '10px 22px',
      radius: 8,
      weight: '600',
      shadow: true,
      gradType: 'none',
      gradFrom: '#4f8cff',
      gradTo: '#8a5cff',
      transition: 'all 0.2s ease',
      hoverBright: '1.12',
      hoverLift: true,
    },
    html: '<button class="{{cls}}">{{text}}</button>',
    baseCss: ['border: none;', 'cursor: pointer;', 'box-sizing: border-box;'],
    extraCss: `.{{cls}}:hover {
  filter: brightness(var(--kw-hover-b));
  transform: translateY(var(--kw-hover-y));
}`,
  },
  {
    id: 'input',
    name: '输入框',
    className: 'kw-input',
    vueProps: true,
    group: '基础与表单',
    themeRoles: { borderColor: 'border', focusColor: 'primary', bg: 'surface' },
    tailwindComplete: true,
    params: [
      { key: 'placeholder', label: '占位文字', type: 'text' },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 120, max: 400, step: 10 },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 28, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '6px 10px' },
          { label: '中', value: '9px 14px' },
          { label: '大', value: '12px 18px' },
        ],
      },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 30, step: 1 },
      { key: 'borderColor', label: '边框颜色', type: 'color', cssProp: 'border-color' },
      {
        key: 'focusColor', label: '聚焦边框色', type: 'color', cssProp: '--kw-focus',
        tw: (v) => ['focus:outline-none', `focus:border-[${v}]`],
      },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      TRANSITION_PARAM,
    ],
    defaults: {
      placeholder: '请输入内容…',
      width: 240,
      fontSize: 14,
      padding: '9px 14px',
      radius: 8,
      borderColor: '#c9ced6',
      focusColor: '#4f8cff',
      bg: '#ffffff',
      transition: 'all 0.2s ease',
    },
    html: '<input class="{{cls}}" type="text" placeholder="{{placeholder}}" />',
    baseCss: ['border: 1px solid;', 'box-sizing: border-box;'],
    extraCss: `.{{cls}}:focus {
  border-color: var(--kw-focus);
  outline: none;
}`,
  },
  {
    id: 'select',
    name: '下拉框',
    className: 'kw-select',
    group: '基础与表单',
    themeRoles: { borderColor: 'border', bg: 'surface', focusColor: 'primary' },
    tailwindComplete: true,
    params: [
      { key: 'opt1', label: '选项一', type: 'text' },
      { key: 'opt2', label: '选项二', type: 'text' },
      { key: 'opt3', label: '选项三', type: 'text' },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 120, max: 400, step: 10 },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 28, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '6px 10px' },
          { label: '中', value: '9px 14px' },
          { label: '大', value: '12px 18px' },
        ],
      },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 30, step: 1 },
      { key: 'borderColor', label: '边框颜色', type: 'color', cssProp: 'border-color' },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      {
        key: 'focusColor', label: '聚焦边框色', type: 'color', cssProp: '--kw-focus',
        tw: (v) => ['focus:outline-none', `focus:border-[${v}]`],
      },
    ],
    defaults: {
      opt1: '选项一',
      opt2: '选项二',
      opt3: '选项三',
      width: 220,
      fontSize: 14,
      padding: '9px 14px',
      radius: 8,
      borderColor: '#c9ced6',
      bg: '#ffffff',
      focusColor: '#4f8cff',
    },
    html: `<select class="{{cls}}">
  <option>{{opt1}}</option>
  <option>{{opt2}}</option>
  <option>{{opt3}}</option>
</select>`,
    baseCss: ['border: 1px solid;', 'box-sizing: border-box;'],
    extraCss: `.{{cls}}:focus {
  border-color: var(--kw-focus);
  outline: none;
}`,
  },
  {
    id: 'checkbox',
    name: '复选框',
    className: 'kw-checkbox',
    group: '基础与表单',
    themeRoles: { color: 'text', accent: 'primary' },
    tailwindComplete: true,
    params: [
      { key: 'text', label: '文字', type: 'text' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 20, step: 1 },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'accent', label: '勾选颜色', type: 'color', cssProp: 'accent-color' },
      { key: 'gap', label: '间距', type: 'number', cssProp: 'gap', unit: 'px', min: 2, max: 20, step: 1 },
    ],
    defaults: {
      text: '记住我',
      fontSize: 14,
      color: '#1f2329',
      accent: '#4f8cff',
      gap: 6,
    },
    html: `<label class="{{cls}}">
  <input type="checkbox" />
  <span>{{text}}</span>
</label>`,
    baseCss: ['display: inline-flex;', 'align-items: center;', 'cursor: pointer;', 'user-select: none;'],
  },
  {
    id: 'link',
    name: '链接',
    className: 'kw-link',
    group: '基础与表单',
    themeRoles: { color: 'primary' },
    tailwindComplete: true,
    params: [
      { key: 'text', label: '文字', type: 'text' },
      { key: 'href', label: '链接地址', type: 'text' },
      { key: 'color', label: '颜色', type: 'color', cssProp: 'color' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 24, step: 1 },
      {
        key: 'weight', label: '字重', type: 'select', cssProp: 'font-weight',
        options: [
          { label: '常规', value: '400' },
          { label: '加粗', value: '600' },
        ],
      },
      {
        key: 'underline', label: '始终下划线', type: 'toggle', cssProp: 'text-decoration', valueOn: 'underline',
        tw: (v) => (v ? 'underline' : null),
      },
    ],
    defaults: {
      text: '了解更多',
      href: '#',
      color: '#4f8cff',
      fontSize: 15,
      weight: '400',
      underline: false,
    },
    html: '<a class="{{cls}}" href="{{href}}">{{text}}</a>',
    extraCss: `.{{cls}}:hover {
  text-decoration: underline;
}`,
    twExtra: ['hover:underline'],
  },
  {
    id: 'card',
    name: '卡片',
    className: 'kw-card',
    group: '基础与表单',
    themeRoles: { bg: 'surface', gradFrom: 'surface', gradTo: 'soft' },
    tailwindComplete: true,
    // 子元素样式用 Tailwind 任意变体表达（对应 extraCss 里的 .kw-card h3 / .kw-card p）
    twExtra: [
      '[&>h3]:m-0',
      '[&>h3]:mb-[8px]',
      '[&>h3]:text-base',
      '[&>p]:m-0',
      '[&>p]:text-sm',
      '[&>p]:leading-[1.6]',
      '[&>p]:text-[#555555]',
    ],
    params: [
      { key: 'title', label: '标题', type: 'text' },
      { key: 'body', label: '正文', type: 'textarea' },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 160, max: 420, step: 10 },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 30, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '12px' },
          { label: '中', value: '18px' },
          { label: '大', value: '24px' },
        ],
      },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      GRADIENT_PARAM,
      ...GRAD_COLOR_PARAMS,
      { key: 'shadow', label: '阴影', type: 'toggle', cssProp: 'box-shadow', valueOn: '0 6px 20px rgba(0, 0, 0, 0.12)' },
      { key: 'border', label: '边框', type: 'toggle', cssProp: 'border', valueOn: '1px solid #e3e6eb' },
      {
        key: 'hoverLift', label: '悬停上浮', type: 'toggle', cssProp: '--kw-hover-y', valueOn: '-4px',
        tw: (v) => (v ? 'hover:-translate-y-1' : null),
      },
    ],
    defaults: {
      title: '卡片标题',
      body: '这里是卡片的正文内容，可以在上方表单里自由修改。',
      width: 260,
      radius: 12,
      padding: '18px',
      bg: '#ffffff',
      gradType: 'none',
      gradFrom: '#ffffff',
      gradTo: '#eef3ff',
      shadow: true,
      border: false,
      hoverLift: false,
    },
    html: `<div class="{{cls}}">
  <h3>{{title}}</h3>
  <p>{{body}}</p>
</div>`,
    baseCss: ['box-sizing: border-box;', 'transition: transform 0.2s ease, box-shadow 0.2s ease;'],
    extraCss: `.{{cls}}:hover {
  transform: translateY(var(--kw-hover-y));
}

.{{cls}} h3 {
  margin: 0 0 8px;
  font-size: 16px;
}

.{{cls}} p {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: #555555;
}`,
  },
  {
    id: 'badge',
    name: '标签',
    className: 'kw-badge',
    vueProps: true,
    group: '基础与表单',
    themeRoles: { bg: 'primary', color: 'onPrimary', gradFrom: 'primary', gradTo: 'secondary' },
    params: [
      { key: 'text', label: '文字', type: 'text' },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 10, max: 20, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '2px 8px' },
          { label: '中', value: '4px 12px' },
          { label: '大', value: '6px 16px' },
        ],
      },
      {
        key: 'shape', label: '圆角形状', type: 'select', cssProp: 'border-radius',
        options: [
          { label: '直角', value: '0px' },
          { label: '小圆角', value: '4px' },
          { label: '圆角', value: '8px' },
          { label: '胶囊', value: '999px' },
        ],
      },
      GRADIENT_PARAM,
      ...GRAD_COLOR_PARAMS,
    ],
    defaults: {
      text: 'NEW',
      bg: '#4f8cff',
      color: '#ffffff',
      fontSize: 12,
      padding: '4px 12px',
      shape: '4px',
      gradType: 'none',
      gradFrom: '#ff7eb3',
      gradTo: '#ff5d5d',
    },
    html: '<span class="{{cls}}">{{text}}</span>',
    baseCss: ['display: inline-block;', 'font-weight: 600;', 'line-height: 1.4;'],
  },
  {
    id: 'heading',
    name: '标题',
    className: 'kw-heading',
    vueProps: true,
    group: '排版',
    themeRoles: { color: 'text' },
    params: [
      { key: 'text', label: '文字', type: 'text' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 18, max: 56, step: 2 },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'align', label: '对齐', type: 'select', cssProp: 'text-align', options: ALIGN_OPTIONS },
      {
        key: 'weight', label: '字重', type: 'select', cssProp: 'font-weight',
        options: [
          { label: '常规', value: '400' },
          { label: '加粗', value: '600' },
          { label: '特粗', value: '800' },
        ],
      },
      {
        key: 'spacing', label: '下边距', type: 'select', cssProp: 'margin',
        options: [
          { label: '小', value: '0 0 6px' },
          { label: '中', value: '0 0 12px' },
          { label: '大', value: '0 0 24px' },
        ],
      },
    ],
    defaults: {
      text: '标题文字',
      fontSize: 32,
      color: '#1f2329',
      align: 'left',
      weight: '800',
      spacing: '0 0 12px',
    },
    html: '<h2 class="{{cls}}">{{text}}</h2>',
    baseCss: ['line-height: 1.3;', 'box-sizing: border-box;'],
  },
  {
    id: 'paragraph',
    name: '段落',
    className: 'kw-paragraph',
    vueProps: true,
    group: '排版',
    themeRoles: { color: 'text' },
    params: [
      { key: 'text', label: '文字', type: 'textarea' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 22, step: 1 },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      {
        key: 'lineHeight', label: '行高', type: 'select', cssProp: 'line-height',
        options: [
          { label: '紧凑 1.4', value: '1.4' },
          { label: '适中 1.7', value: '1.7' },
          { label: '宽松 2.0', value: '2' },
        ],
      },
      { key: 'align', label: '对齐', type: 'select', cssProp: 'text-align', options: ALIGN_OPTIONS },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 200, max: 720, step: 20 },
    ],
    defaults: {
      text: '这是一段正文文字，可以在这里详细描述内容。',
      fontSize: 15,
      color: '#444444',
      lineHeight: '1.7',
      align: 'left',
      width: 420,
    },
    html: '<p class="{{cls}}">{{text}}</p>',
    baseCss: ['margin: 0;', 'box-sizing: border-box;'],
  },
  {
    id: 'alert',
    name: '提示框',
    className: 'kw-alert',
    vueProps: true,
    group: '反馈与提示',
    themeRoles: { bg: 'soft', color: 'text', accent: 'primary' },
    params: [
      { key: 'text', label: '提示文字', type: 'textarea' },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'accent', label: '左侧强调色', type: 'color', cssProp: 'border-left-color' },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 24, step: 1 },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '小', value: '8px 12px' },
          { label: '中', value: '12px 16px' },
          { label: '大', value: '16px 20px' },
        ],
      },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 160, max: 400, step: 10 },
    ],
    defaults: {
      text: '这是一条提示信息。',
      bg: '#e8f1ff',
      color: '#1f4e99',
      accent: '#4f8cff',
      radius: 8,
      padding: '12px 16px',
      width: 260,
    },
    html: '<div class="{{cls}}">{{text}}</div>',
    baseCss: ['border-left: 4px solid;', 'box-sizing: border-box;', 'font-size: 14px;', 'line-height: 1.6;'],
  },
  {
    id: 'table',
    name: '表格',
    className: 'kw-table',
    group: '展示',
    themeRoles: { thBg: 'soft', thColor: 'text', borderColor: 'border', color: 'text' },
    tailwindComplete: true,
    params: [
      { key: 'h1', label: '表头一', type: 'text' },
      { key: 'h2', label: '表头二', type: 'text' },
      { key: 'h3', label: '表头三', type: 'text' },
      { key: 'r1c1', label: '第 1 行 · 第 1 列', type: 'text' },
      { key: 'r1c2', label: '第 1 行 · 第 2 列', type: 'text' },
      { key: 'r1c3', label: '第 1 行 · 第 3 列', type: 'text' },
      { key: 'r2c1', label: '第 2 行 · 第 1 列', type: 'text' },
      { key: 'r2c2', label: '第 2 行 · 第 2 列', type: 'text' },
      { key: 'r2c3', label: '第 2 行 · 第 3 列', type: 'text' },
      { key: 'thBg', label: '表头背景色', type: 'color', cssProp: '--kw-th-bg', tw: (v) => `[&_th]:bg-[${v}]` },
      { key: 'thColor', label: '表头文字色', type: 'color', cssProp: '--kw-th-color', tw: (v) => `[&_th]:text-[${v}]` },
      {
        key: 'borderColor', label: '边框颜色', type: 'color', cssProp: '--kw-border',
        tw: (v) => [`[&_th]:border-[${v}]`, `[&_td]:border-[${v}]`],
      },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 12, max: 20, step: 1 },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 240, max: 720, step: 20 },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 20, step: 1 },
    ],
    defaults: {
      h1: '名称',
      h2: '类型',
      h3: '说明',
      r1c1: '按钮',
      r1c2: '基础',
      r1c3: '可点击的操作组件',
      r2c1: '卡片',
      r2c2: '容器',
      r2c3: '带标题和正文的内容块',
      thBg: '#eef2f7',
      thColor: '#1f2329',
      borderColor: '#e5e8ee',
      color: '#333333',
      fontSize: 14,
      width: 360,
      radius: 8,
    },
    html: `<table class="{{cls}}">
  <thead>
    <tr>
      <th>{{h1}}</th>
      <th>{{h2}}</th>
      <th>{{h3}}</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>{{r1c1}}</td>
      <td>{{r1c2}}</td>
      <td>{{r1c3}}</td>
    </tr>
    <tr>
      <td>{{r2c1}}</td>
      <td>{{r2c2}}</td>
      <td>{{r2c3}}</td>
    </tr>
  </tbody>
</table>`,
    baseCss: ['border-collapse: separate;', 'border-spacing: 0;', 'overflow: hidden;', 'box-sizing: border-box;'],
    extraCss: `.{{cls}} th,
.{{cls}} td {
  padding: 10px 14px;
  text-align: left;
  border-bottom: 1px solid var(--kw-border);
}

.{{cls}} th {
  background-color: var(--kw-th-bg);
  color: var(--kw-th-color);
}

.{{cls}} tr:last-child td {
  border-bottom: none;
}`,
    twExtra: [
      '[&_th]:text-left',
      '[&_th]:p-[10px_14px]',
      '[&_th]:border-b',
      '[&_td]:p-[10px_14px]',
      '[&_td]:border-b',
      '[&_tr:last-child_td]:border-b-0',
    ],
  },
  {
    id: 'navbar',
    name: '导航栏',
    className: 'kw-navbar',
    group: '展示',
    themeRoles: { bg: 'surface', color: 'text' },
    tailwindComplete: true,
    twExtra: [
      '[&>span:first-child]:text-[17px]',
      '[&>span:first-child]:font-bold',
      '[&_a]:ml-[18px]',
      '[&_a]:text-inherit',
      '[&_a]:no-underline',
      '[&_a]:opacity-[0.85]',
      '[&_a:hover]:opacity-100',
    ],
    params: [
      { key: 'brand', label: '品牌名', type: 'text' },
      { key: 'link1', label: '链接一', type: 'text' },
      { key: 'link2', label: '链接二', type: 'text' },
      { key: 'link3', label: '链接三', type: 'text' },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      { key: 'height', label: '高度', type: 'number', cssProp: 'height', unit: 'px', min: 44, max: 80, step: 2 },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 24, step: 1 },
      { key: 'shadow', label: '阴影', type: 'toggle', cssProp: 'box-shadow', valueOn: '0 2px 10px rgba(0, 0, 0, 0.08)' },
    ],
    defaults: {
      brand: '我的站点',
      link1: '首页',
      link2: '产品',
      link3: '关于',
      bg: '#ffffff',
      color: '#1f2329',
      height: 56,
      radius: 12,
      shadow: true,
    },
    html: `<nav class="{{cls}}">
  <span class="{{cls}}-brand">{{brand}}</span>
  <span class="{{cls}}-links">
    <a href="#">{{link1}}</a>
    <a href="#">{{link2}}</a>
    <a href="#">{{link3}}</a>
  </span>
</nav>`,
    twHtml: `<nav class="{{cls}}">
  <span>{{brand}}</span>
  <span>
    <a href="#">{{link1}}</a>
    <a href="#">{{link2}}</a>
    <a href="#">{{link3}}</a>
  </span>
</nav>`,
    baseCss: [
      'display: flex;',
      'align-items: center;',
      'justify-content: space-between;',
      'box-sizing: border-box;',
      'width: 100%;',
      'padding: 0 20px;',
      'font-size: 14px;',
    ],
    extraCss: `.{{cls}}-brand {
  font-size: 17px;
  font-weight: 700;
}

.{{cls}}-links a {
  margin-left: 18px;
  color: inherit;
  text-decoration: none;
  opacity: 0.85;
}

.{{cls}}-links a:hover {
  opacity: 1;
}`,
  },
  {
    id: 'switch',
    name: '开关',
    className: 'kw-switch',
    group: '反馈与提示',
    themeRoles: { onColor: 'primary', offColor: 'border', knobColor: 'onPrimary' },
    tailwindComplete: true,
    params: [
      { key: 'onColor', label: '开启颜色', type: 'color', cssProp: '--kw-on', tw: (v) => `checked:bg-[${v}]` },
      { key: 'offColor', label: '关闭颜色', type: 'color', cssProp: '--kw-off', tw: (v) => `bg-[${v}]` },
      { key: 'knobColor', label: '滑块颜色', type: 'color', cssProp: '--kw-knob', tw: (v) => `before:bg-[${v}]` },
    ],
    defaults: {
      onColor: '#4f8cff',
      offColor: '#c9ced6',
      knobColor: '#ffffff',
    },
    html: '<input class="{{cls}}" type="checkbox" />',
    twExtra: [
      "before:content-['']",
      'before:absolute',
      'before:top-[3px]',
      'before:left-[3px]',
      'before:w-[18px]',
      'before:h-[18px]',
      'before:rounded-full',
      'before:shadow-[0_1px_3px_rgba(0,0,0,0.3)]',
      'before:transition-transform',
      'checked:before:translate-x-[20px]',
    ],
    baseCss: [
      'appearance: none;',
      '-webkit-appearance: none;',
      'position: relative;',
      'display: inline-block;',
      'width: 44px;',
      'height: 24px;',
      'margin: 0;',
      'border-radius: 999px;',
      'background-color: var(--kw-off);',
      'cursor: pointer;',
      'transition: background-color 0.2s;',
    ],
    extraCss: `.{{cls}}::before {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: var(--kw-knob);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform 0.2s;
}

.{{cls}}:checked {
  background-color: var(--kw-on);
}

.{{cls}}:checked::before {
  transform: translateX(20px);
}`,
  },
  {
    id: 'range',
    name: '滑块',
    className: 'kw-range',
    group: '反馈与提示',
    themeRoles: { accent: 'primary' },
    params: [
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 120, max: 400, step: 10 },
      { key: 'accent', label: '主题色', type: 'color', cssProp: 'accent-color' },
    ],
    defaults: {
      width: 240,
      accent: '#4f8cff',
    },
    html: '<input class="{{cls}}" type="range" min="0" max="100" value="50" />',
  },
  {
    id: 'progress',
    name: '进度条',
    className: 'kw-progress',
    group: '反馈与提示',
    themeRoles: { track: 'track', fillColor: 'primary' },
    tailwindComplete: true,
    params: [
      {
        key: 'percent', label: '进度', type: 'number', cssProp: '--kw-fill', unit: '%', min: 0, max: 100, step: 5,
        tw: (v) => `[&>div]:w-[${v}%]`,
      },
      { key: 'width', label: '宽度', type: 'number', cssProp: 'width', unit: 'px', min: 140, max: 400, step: 10 },
      { key: 'thickness', label: '粗细', type: 'number', cssProp: 'height', unit: 'px', min: 4, max: 24, step: 1 },
      { key: 'track', label: '轨道色', type: 'color', cssProp: '--kw-track', tw: (v) => `bg-[${v}]` },
      { key: 'fillColor', label: '进度色', type: 'color', cssProp: '--kw-color', tw: (v) => `[&>div]:bg-[${v}]` },
    ],
    defaults: {
      percent: 60,
      width: 240,
      thickness: 10,
      track: '#e3e6eb',
      fillColor: '#4f8cff',
    },
    html: `<div class="{{cls}}">
  <div class="{{cls}}-bar"></div>
</div>`,
    twHtml: `<div class="{{cls}}">
  <div></div>
</div>`,
    twExtra: ['[&>div]:h-full', '[&>div]:rounded-full', '[&>div]:transition-[width]'],
    baseCss: [
      'overflow: hidden;',
      'border-radius: 999px;',
      'background-color: var(--kw-track);',
      'box-sizing: border-box;',
    ],
    extraCss: `.{{cls}}-bar {
  width: var(--kw-fill);
  height: 100%;
  border-radius: 999px;
  background-color: var(--kw-color);
  transition: width 0.3s;
}`,
  },
  {
    id: 'divider',
    name: '分割线',
    className: 'kw-divider',
    group: '展示',
    themeRoles: { color: 'border' },
    tailwindComplete: true,
    params: [
      { key: 'color', label: '颜色', type: 'color', cssProp: 'border-top-color' },
      { key: 'thickness', label: '粗细', type: 'number', cssProp: 'border-top-width', unit: 'px', min: 1, max: 6, step: 1 },
      {
        key: 'length', label: '长度', type: 'select', cssProp: 'width',
        options: [
          { label: '短', value: '50%' },
          { label: '中', value: '70%' },
          { label: '整行', value: '100%' },
        ],
      },
      {
        key: 'spacing', label: '上下间距', type: 'select', cssProp: 'margin',
        options: [
          { label: '小', value: '8px auto' },
          { label: '中', value: '16px auto' },
          { label: '大', value: '24px auto' },
        ],
      },
    ],
    defaults: {
      color: '#d5d9e0',
      thickness: 1,
      length: '100%',
      spacing: '16px auto',
    },
    html: '<hr class="{{cls}}" />',
    baseCss: ['border: none;', 'border-top-style: solid;'],
  },
  {
    id: 'avatar',
    name: '头像',
    className: 'kw-avatar',
    group: '展示',
    themeRoles: { bg: 'primary', color: 'onPrimary' },
    tailwindComplete: true,
    params: [
      { key: 'text', label: '文字（1~2 字）', type: 'text' },
      {
        key: 'size', label: '尺寸', type: 'number', cssProp: '--kw-size', unit: 'px', min: 24, max: 96, step: 4,
        tw: (v) => [`w-[${v}px]`, `h-[${v}px]`],
      },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'color', label: '文字颜色', type: 'color', cssProp: 'color' },
      {
        key: 'shape', label: '圆角形状', type: 'select', cssProp: '--kw-radius',
        options: [
          { label: '圆形', value: '50%' },
          { label: '圆角', value: '12px' },
          { label: '方形', value: '4px' },
        ],
        tw: (v) => {
          const map: Record<string, string> = { '50%': 'rounded-full', '12px': 'rounded-xl', '4px': 'rounded' };
          const key = String(v);
          return map[key] ?? `rounded-[${key}]`;
        },
      },
      { key: 'fontSize', label: '字号', type: 'number', cssProp: 'font-size', unit: 'px', min: 10, max: 40, step: 1 },
    ],
    defaults: {
      text: 'C',
      size: 48,
      bg: '#4f8cff',
      color: '#ffffff',
      shape: '50%',
      fontSize: 18,
    },
    html: '<div class="{{cls}}">{{text}}</div>',
    baseCss: [
      'display: inline-flex;',
      'align-items: center;',
      'justify-content: center;',
      'width: var(--kw-size);',
      'height: var(--kw-size);',
      'border-radius: var(--kw-radius);',
      'font-weight: 600;',
      'user-select: none;',
    ],
  },
  {
    id: 'tooltip',
    name: '气泡提示',
    className: 'kw-tooltip',
    group: '反馈与提示',
    themeRoles: { bg: 'text', color: 'surface' },
    tailwindComplete: true,
    params: [
      { key: 'text', label: '显示文字', type: 'text' },
      { key: 'tip', label: '气泡内容', type: 'text' },
      { key: 'bg', label: '气泡背景色', type: 'color', cssProp: '--kw-tip-bg', tw: (v) => `after:bg-[${v}]` },
      { key: 'color', label: '气泡文字色', type: 'color', cssProp: '--kw-tip-color', tw: (v) => `after:text-[${v}]` },
      { key: 'radius', label: '气泡圆角', type: 'number', cssProp: '--kw-tip-radius', unit: 'px', min: 0, max: 16, step: 1, tw: (v) => `after:rounded-[${v}px]` },
    ],
    defaults: {
      text: '悬停查看提示',
      tip: '这是一条气泡提示',
      bg: '#1f2329',
      color: '#ffffff',
      radius: 6,
    },
    html: '<span class="{{cls}}" data-tip="{{tip}}">{{text}}</span>',
    baseCss: ['position: relative;', 'display: inline-block;', 'cursor: help;'],
    extraCss: `.{{cls}}::after {
  content: attr(data-tip);
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  transform: translateX(-50%);
  white-space: nowrap;
  padding: 6px 10px;
  border-radius: var(--kw-tip-radius);
  background-color: var(--kw-tip-bg);
  color: var(--kw-tip-color);
  font-size: 12px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}

.{{cls}}:hover::after {
  opacity: 1;
}`,
    twExtra: [
      'after:content-[attr(data-tip)]',
      'after:absolute',
      'after:left-1/2',
      'after:bottom-[calc(100%+8px)]',
      'after:-translate-x-1/2',
      'after:whitespace-nowrap',
      'after:px-[10px]',
      'after:py-[6px]',
      'after:text-xs',
      'after:opacity-0',
      'after:pointer-events-none',
      'after:transition-opacity',
      'hover:after:opacity-100',
    ],
  },
  {
    id: 'spacer',
    name: '间距',
    className: 'kw-spacer',
    group: '排版',
    params: [
      { key: 'height', label: '高度', type: 'number', cssProp: 'height', unit: 'px', min: 4, max: 120, step: 4 },
    ],
    defaults: {
      height: 24,
    },
    html: '<div class="{{cls}}"></div>',
  },
  {
    id: 'row',
    name: '行',
    className: 'kw-row',
    group: '布局',
    container: true,
    tailwindComplete: true,
    params: [
      {
        key: 'dir', label: '排列方向', type: 'responsive', cssProp: 'flex-direction',
        options: [
          { label: '横向', value: 'row' },
          { label: '纵向', value: 'column' },
        ],
        tw: (v) => `flex-${v === 'column' ? 'col' : 'row'}`,
      },
      { key: 'gap', label: '间距', type: 'number', cssProp: 'gap', unit: 'px', min: 0, max: 48, step: 4 },
      {
        key: 'justify', label: '水平对齐', type: 'select', cssProp: 'justify-content',
        options: [
          { label: '起始', value: 'flex-start' },
          { label: '居中', value: 'center' },
          { label: '末尾', value: 'flex-end' },
          { label: '两端', value: 'space-between' },
        ],
      },
      {
        key: 'align', label: '垂直对齐', type: 'select', cssProp: 'align-items',
        options: [
          { label: '居中', value: 'center' },
          { label: '起始', value: 'flex-start' },
          { label: '末尾', value: 'flex-end' },
          { label: '拉伸', value: 'stretch' },
        ],
      },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '无', value: '0' },
          { label: '小', value: '8px' },
          { label: '中', value: '16px' },
          { label: '大', value: '24px' },
        ],
      },
      { key: 'wrap', label: '自动换行', type: 'toggle', cssProp: 'flex-wrap', valueOn: 'wrap' },
    ],
    defaults: {
      dir: { mobile: 'column', tablet: 'row', desktop: 'row' },
      gap: 16,
      justify: 'flex-start',
      align: 'center',
      padding: '0',
      wrap: false,
    },
    html: '<div class="{{cls}}">{{children}}</div>',
    baseCss: ['display: flex;', 'box-sizing: border-box;', 'min-height: 24px;'],
  },
  {
    id: 'column',
    name: '列',
    className: 'kw-column',
    group: '布局',
    container: true,
    tailwindComplete: true,
    params: [
      { key: 'gap', label: '间距', type: 'number', cssProp: 'gap', unit: 'px', min: 0, max: 48, step: 4 },
      {
        key: 'justify', label: '垂直对齐', type: 'select', cssProp: 'justify-content',
        options: [
          { label: '起始', value: 'flex-start' },
          { label: '居中', value: 'center' },
          { label: '末尾', value: 'flex-end' },
          { label: '两端', value: 'space-between' },
        ],
      },
      {
        key: 'align', label: '水平对齐', type: 'select', cssProp: 'align-items',
        options: [
          { label: '拉伸', value: 'stretch' },
          { label: '居中', value: 'center' },
          { label: '起始', value: 'flex-start' },
          { label: '末尾', value: 'flex-end' },
        ],
      },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '无', value: '0' },
          { label: '小', value: '8px' },
          { label: '中', value: '16px' },
          { label: '大', value: '24px' },
        ],
      },
    ],
    defaults: {
      gap: 12,
      justify: 'flex-start',
      align: 'stretch',
      padding: '0',
    },
    html: '<div class="{{cls}}">{{children}}</div>',
    baseCss: ['display: flex;', 'flex-direction: column;', 'box-sizing: border-box;', 'min-height: 24px;'],
  },
  {
    id: 'grid',
    name: '栅格',
    className: 'kw-grid',
    group: '布局',
    container: true,
    tailwindComplete: true,
    params: [
      {
        key: 'columns', label: '列数', type: 'responsive', cssProp: '--kw-cols',
        options: [
          { label: '1 列', value: '1' },
          { label: '2 列', value: '2' },
          { label: '3 列', value: '3' },
          { label: '4 列', value: '4' },
          { label: '5 列', value: '5' },
          { label: '6 列', value: '6' },
        ],
        tw: (v) => `grid-cols-${v}`,
      },
      { key: 'gap', label: '间距', type: 'number', cssProp: 'gap', unit: 'px', min: 0, max: 48, step: 4 },
      {
        key: 'align', label: '对齐', type: 'select', cssProp: 'align-items',
        options: [
          { label: '拉伸', value: 'stretch' },
          { label: '居中', value: 'center' },
          { label: '起始', value: 'flex-start' },
        ],
      },
      {
        key: 'padding', label: '内边距', type: 'select', cssProp: 'padding',
        options: [
          { label: '无', value: '0' },
          { label: '小', value: '8px' },
          { label: '中', value: '16px' },
          { label: '大', value: '24px' },
        ],
      },
    ],
    defaults: {
      columns: { mobile: '1', tablet: '2', desktop: '3' },
      gap: 16,
      align: 'stretch',
      padding: '0',
    },
    html: '<div class="{{cls}}">{{children}}</div>',
    baseCss: [
      'display: grid;',
      'grid-template-columns: repeat(var(--kw-cols), minmax(0, 1fr));',
      'box-sizing: border-box;',
      'min-height: 24px;',
    ],
  },
  {
    id: 'section',
    name: '区块',
    className: 'kw-section',
    group: '布局',
    container: true,
    tailwindComplete: true,
    themeRoles: { bg: 'surface' },
    params: [
      {
        key: 'padding', label: '内边距', type: 'responsive', cssProp: 'padding',
        options: [
          { label: '小', value: '12px' },
          { label: '中', value: '20px' },
          { label: '大', value: '28px' },
        ],
      },
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
      { key: 'radius', label: '圆角', type: 'number', cssProp: 'border-radius', unit: 'px', min: 0, max: 24, step: 1 },
      { key: 'maxWidth', label: '最大宽度', type: 'number', cssProp: 'max-width', unit: 'px', min: 280, max: 1000, step: 20 },
      { key: 'shadow', label: '阴影', type: 'toggle', cssProp: 'box-shadow', valueOn: '0 4px 16px rgba(0, 0, 0, 0.08)' },
      { key: 'border', label: '边框', type: 'toggle', cssProp: 'border', valueOn: '1px solid #e3e6eb' },
    ],
    defaults: {
      padding: { mobile: '12px', tablet: '20px', desktop: '20px' },
      bg: '#ffffff',
      radius: 12,
      maxWidth: 720,
      shadow: false,
      border: false,
    },
    html: '<div class="{{cls}}">{{children}}</div>',
    baseCss: [
      'display: flex;',
      'flex-direction: column;',
      'gap: 12px;',
      'box-sizing: border-box;',
      'width: 100%;',
      'min-height: 24px;',
    ],
  },
];

export function getComponent(id: string): ComponentDef | undefined {
  return components.find((c) => c.id === id);
}
