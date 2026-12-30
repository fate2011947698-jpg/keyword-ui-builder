import type { ParamValues } from './types.ts';
import { getComponent } from './components.ts';

/**
 * 配色主题：一组按语义角色命名的颜色。
 * 组件通过 ComponentDef.themeRoles 把「某个颜色参数」映射到「某个角色」，
 * 套用主题时把当前组件的颜色参数一次性替换成主题里对应角色的值。
 */
export type ThemeRole =
  | 'primary' // 主色：按钮/标签背景、链接、强调元素
  | 'onPrimary' // 主色上的前景色（通常是白色）
  | 'secondary' // 次色：渐变终色
  | 'surface' // 表面色：卡片/输入框/导航栏背景
  | 'text' // 正文字色
  | 'border' // 边框/分隔线
  | 'soft' // 主色浅底：提示框背景、表头背景
  | 'track'; // 轨道/弱化背景：进度条轨道

export interface ThemeDef {
  id: string;
  name: string;
  colors: Record<ThemeRole, string>;
}

export const themes: ThemeDef[] = [
  {
    id: 'default',
    name: '默认蓝',
    colors: {
      primary: '#4f8cff',
      onPrimary: '#ffffff',
      secondary: '#8a5cff',
      surface: '#ffffff',
      text: '#1f2329',
      border: '#c9ced6',
      soft: '#e8f1ff',
      track: '#e3e6eb',
    },
  },
  {
    id: 'emerald',
    name: '翡翠绿',
    colors: {
      primary: '#10b981',
      onPrimary: '#ffffff',
      secondary: '#0ea5e9',
      surface: '#ffffff',
      text: '#0f2e24',
      border: '#c5d6cf',
      soft: '#e2f6ee',
      track: '#d9e7e2',
    },
  },
  {
    id: 'violet',
    name: '紫罗兰',
    colors: {
      primary: '#8b5cf6',
      onPrimary: '#ffffff',
      secondary: '#ec4899',
      surface: '#ffffff',
      text: '#23203a',
      border: '#d5d0e8',
      soft: '#efeaff',
      track: '#e5e0f5',
    },
  },
  {
    id: 'sunset',
    name: '落日橙',
    colors: {
      primary: '#f97316',
      onPrimary: '#ffffff',
      secondary: '#ef4444',
      surface: '#ffffff',
      text: '#33241a',
      border: '#e6d4c4',
      soft: '#fff0e3',
      track: '#eee1d5',
    },
  },
  {
    id: 'rose',
    name: '玫红',
    colors: {
      primary: '#ec4899',
      onPrimary: '#ffffff',
      secondary: '#f43f5e',
      surface: '#ffffff',
      text: '#331b28',
      border: '#e9cfdb',
      soft: '#fdecf4',
      track: '#f0dfe8',
    },
  },
  {
    id: 'midnight',
    name: '暗夜',
    colors: {
      primary: '#58a6ff',
      onPrimary: '#ffffff',
      secondary: '#a371f7',
      surface: '#161b22',
      text: '#e6edf3',
      border: '#3d444d',
      soft: '#1f2933',
      track: '#30363d',
    },
  },
];

export function getTheme(id: string): ThemeDef | undefined {
  return themes.find((t) => t.id === id);
}

/** 把主题套用到某个组件的参数值上：按 themeRoles 替换颜色参数，返回新的参数对象 */
export function applyTheme(componentId: string, values: ParamValues, themeId: string): ParamValues {
  const def = getComponent(componentId);
  const theme = getTheme(themeId);
  if (!def?.themeRoles || !theme) return values;
  const next: ParamValues = { ...values };
  for (const [key, role] of Object.entries(def.themeRoles)) {
    next[key] = theme.colors[role];
  }
  return next;
}
