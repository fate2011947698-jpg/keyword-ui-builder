import type { PageItem, PageLayout } from './types.ts';

/**
 * 页面模板：预置的整页配方。
 * 就是一份普通的 PageItem 树 + 页面布局——载入到「页面清单」后照常拖拽 / 改参数 / 生成代码。
 * 新增模板只需在 pageTemplates 里加一条定义（可复用现有 23 个组件）。
 */
export interface PageTemplate {
  id: string;
  name: string;
  description: string;
  layout: PageLayout;
  items: PageItem[];
}

export const pageTemplates: PageTemplate[] = [
  {
    id: 'login',
    name: '登录页',
    description: '居中卡片 · 账号密码输入 · 记住我 · 登录按钮',
    layout: 'stack',
    items: [
      {
        componentId: 'section',
        values: {
          padding: { mobile: '20px', tablet: '28px', desktop: '28px' },
          bg: '#ffffff',
          radius: 16,
          maxWidth: 380,
          shadow: true,
        },
        children: [
          {
            componentId: 'heading',
            values: { text: '欢迎回来', fontSize: 24, align: 'center', weight: '800', spacing: '0 0 6px' },
          },
          {
            componentId: 'paragraph',
            values: {
              text: '登录你的账号以继续使用',
              fontSize: 13,
              color: '#667085',
              align: 'center',
              width: 280,
              lineHeight: '1.4',
            },
          },
          { componentId: 'spacer', values: { height: 8 } },
          { componentId: 'input', values: { placeholder: '邮箱 / 用户名', width: 320 } },
          { componentId: 'input', values: { placeholder: '密码', width: 320 } },
          {
            componentId: 'row',
            values: { justify: 'space-between', align: 'center', gap: 8 },
            children: [
              { componentId: 'checkbox', values: { text: '记住我', fontSize: 13 } },
              { componentId: 'link', values: { text: '忘记密码？', fontSize: 13 } },
            ],
          },
          { componentId: 'button', values: { text: '登 录' } },
          {
            componentId: 'row',
            values: { justify: 'center', gap: 4 },
            children: [{ componentId: 'link', values: { text: '还没有账号？立即注册', fontSize: 13, weight: '400' } }],
          },
        ],
      },
    ],
  },
  {
    id: 'form',
    name: '表单页',
    description: '项目信息表单 · 输入框 / 下拉 / 复选框 / 提交按钮',
    layout: 'stack',
    items: [
      {
        componentId: 'section',
        values: {
          padding: { mobile: '12px', tablet: '20px', desktop: '20px' },
          bg: '#ffffff',
          radius: 12,
          maxWidth: 480,
          shadow: true,
        },
        children: [
          { componentId: 'heading', values: { text: '新建项目', fontSize: 22, weight: '800', spacing: '0 0 4px' } },
          {
            componentId: 'paragraph',
            values: {
              text: '填写以下信息，创建你的新项目。',
              fontSize: 13,
              color: '#667085',
              width: 430,
              lineHeight: '1.4',
            },
          },
          { componentId: 'spacer', values: { height: 4 } },
          {
            componentId: 'column',
            values: { gap: 6 },
            children: [
              { componentId: 'heading', values: { text: '项目名称', fontSize: 13, weight: '600', spacing: '0 0 4px' } },
              { componentId: 'input', values: { placeholder: '例如：官网改版', width: 400 } },
            ],
          },
          {
            componentId: 'column',
            values: { gap: 6 },
            children: [
              { componentId: 'heading', values: { text: '项目类型', fontSize: 13, weight: '600', spacing: '0 0 4px' } },
              {
                componentId: 'select',
                values: { opt1: '官网改版', opt2: '活动页', opt3: '内部工具', width: 220 },
              },
            ],
          },
          {
            componentId: 'column',
            values: { gap: 6 },
            children: [
              { componentId: 'heading', values: { text: '项目说明', fontSize: 13, weight: '600', spacing: '0 0 4px' } },
              { componentId: 'input', values: { placeholder: '一句话描述这个项目', width: 400 } },
            ],
          },
          { componentId: 'checkbox', values: { text: '我已阅读并同意服务条款', fontSize: 13 } },
          {
            componentId: 'row',
            values: { justify: 'flex-end', align: 'center', gap: 12 },
            children: [
              { componentId: 'link', values: { text: '取消', color: '#667085', weight: '400' } },
              { componentId: 'button', values: { text: '创建项目' } },
            ],
          },
        ],
      },
      { componentId: 'alert', values: { text: '提交后可在「项目设置」中随时修改这些信息。', width: 400 } },
    ],
  },
  {
    id: 'dashboard',
    name: '仪表盘',
    description: '导航栏 · 响应式三列指标卡 · 数据表格 · 进度条',
    layout: 'column',
    items: [
      {
        componentId: 'navbar',
        values: { brand: '数据面板', link1: '概览', link2: '报表', link3: '设置' },
      },
      { componentId: 'spacer', values: { height: 4 } },
      {
        componentId: 'grid',
        values: { columns: { mobile: '1', tablet: '2', desktop: '3' }, gap: 16 },
        children: [
          {
            componentId: 'card',
            values: { title: '今日访问', body: '12,480 次（较昨日 +12%）', width: 220, padding: '18px' },
          },
          {
            componentId: 'card',
            values: { title: '新增用户', body: '356 人（较昨日 +8%）', width: 220, padding: '18px' },
          },
          {
            componentId: 'card',
            values: { title: '订单转化', body: '3.2%（较昨日 -0.4%）', width: 220, padding: '18px' },
          },
        ],
      },
      {
        componentId: 'row',
        values: { align: 'center', gap: 10 },
        children: [
          { componentId: 'heading', values: { text: '最近订单', fontSize: 20, spacing: '0 0 6px' } },
          { componentId: 'badge', values: { text: '实时', bg: '#10b981' } },
        ],
      },
      {
        componentId: 'table',
        values: {
          h1: '订单号',
          h2: '客户',
          h3: '金额',
          r1c1: 'A-1024',
          r1c2: '张三',
          r1c3: '¥ 299',
          r2c1: 'A-1023',
          r2c2: '李四',
          r2c3: '¥ 1,280',
          width: 720,
        },
      },
      {
        componentId: 'row',
        values: { align: 'center', gap: 12 },
        children: [
          { componentId: 'progress', values: { percent: 60, width: 260 } },
          {
            componentId: 'paragraph',
            values: { text: '本月配额已用 60%', fontSize: 13, color: '#667085', width: 240, lineHeight: '1.4' },
          },
        ],
      },
    ],
  },
];

export function getTemplate(id: string): PageTemplate | undefined {
  return pageTemplates.find((t) => t.id === id);
}
