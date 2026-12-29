import type { ComponentDef } from './types.ts';

/**
 * 关键词组件注册表。
 * 新增关键词只需在这里加一条定义，面板里的列表、参数表单、代码生成会自动跟上。
 */
export const components: ComponentDef[] = [
  {
    id: 'button',
    name: '按钮',
    className: 'kw-btn',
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
    },
    html: '<button class="kw-btn">{{text}}</button>',
    baseCss: ['border: none;', 'cursor: pointer;'],
  },
  {
    id: 'input',
    name: '输入框',
    className: 'kw-input',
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
      { key: 'bg', label: '背景色', type: 'color', cssProp: 'background-color' },
    ],
    defaults: {
      placeholder: '请输入内容…',
      width: 240,
      fontSize: 14,
      padding: '9px 14px',
      radius: 8,
      borderColor: '#c9ced6',
      bg: '#ffffff',
    },
    html: '<input class="kw-input" type="text" placeholder="{{placeholder}}" />',
    baseCss: ['border: 1px solid;'],
  },
  {
    id: 'card',
    name: '卡片',
    className: 'kw-card',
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
      { key: 'shadow', label: '阴影', type: 'toggle', cssProp: 'box-shadow', valueOn: '0 6px 20px rgba(0, 0, 0, 0.12)' },
      { key: 'border', label: '边框', type: 'toggle', cssProp: 'border', valueOn: '1px solid #e3e6eb' },
    ],
    defaults: {
      title: '卡片标题',
      body: '这里是卡片的正文内容，可以在上方表单里自由修改。',
      width: 260,
      radius: 12,
      padding: '18px',
      bg: '#ffffff',
      shadow: true,
      border: false,
    },
    html: `<div class="kw-card">
  <h3>{{title}}</h3>
  <p>{{body}}</p>
</div>`,
    extraCss: `.kw-card h3 {
  margin: 0 0 8px;
  font-size: 16px;
}

.kw-card p {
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
    ],
    defaults: {
      text: 'NEW',
      bg: '#4f8cff',
      color: '#ffffff',
      fontSize: 12,
      padding: '4px 12px',
      shape: '4px',
    },
    html: '<span class="kw-badge">{{text}}</span>',
    baseCss: ['display: inline-block;', 'font-weight: 600;', 'line-height: 1.4;'],
  },
];

export function getComponent(id: string): ComponentDef | undefined {
  return components.find((c) => c.id === id);
}
