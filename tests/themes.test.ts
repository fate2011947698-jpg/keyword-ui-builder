import test from 'node:test';
import assert from 'node:assert/strict';
import { components } from '../src/shared/components.ts';
import { themes, getTheme, applyTheme, type ThemeDef } from '../src/shared/themes.ts';

test('主题列表：6 套、id 唯一、颜色齐全且为合法十六进制', () => {
  assert.equal(themes.length, 6);
  assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
  const roles: (keyof ThemeDef['colors'])[] = ['primary', 'onPrimary', 'secondary', 'surface', 'text', 'border', 'soft', 'track'];
  for (const t of themes) {
    for (const r of roles) assert.match(t.colors[r], /^#[0-9a-f]{6}$/i, `${t.id}.${r}`);
  }
});

test('applyTheme：按钮按主题替换背景/文字/渐变色，不动其他参数', () => {
  const comp = components.find((c) => c.id === 'button')!;
  const next = applyTheme('button', { ...comp.defaults }, 'midnight');
  const t = getTheme('midnight')!;
  assert.equal(next.bg, t.colors.primary);
  assert.equal(next.color, t.colors.onPrimary);
  assert.equal(next.gradFrom, t.colors.primary);
  assert.equal(next.gradTo, t.colors.secondary);
  assert.equal(next.radius, comp.defaults.radius);
});

test('applyTheme：不改动原对象；未知主题/组件原样返回', () => {
  const values = { bg: '#123456', text: 'hi' };
  const out = applyTheme('button', values, 'emerald');
  assert.notEqual(out, values);
  assert.equal(values.bg, '#123456');
  assert.equal(applyTheme('button', values, 'nope'), values);
  assert.equal(applyTheme('ghost', values, 'emerald'), values);
});

test('所有组件的颜色参数都有 themeRoles，角色引用的参数都存在', () => {
  for (const c of components) {
    for (const p of c.params) {
      if (p.type === 'color') assert.ok(c.themeRoles?.[p.key], `${c.id}.${p.key} 缺 themeRole`);
    }
    for (const key of Object.keys(c.themeRoles ?? {})) {
      assert.ok(c.params.some((p) => p.key === key), `${c.id} 的 themeRoles 引用了不存在的参数 ${key}`);
    }
  }
});

test('default 主题套到按钮上 = 组件默认颜色', () => {
  const comp = components.find((c) => c.id === 'button')!;
  const next = applyTheme('button', { ...comp.defaults }, 'default');
  assert.equal(next.bg, comp.defaults.bg);
  assert.equal(next.color, comp.defaults.color);
  assert.equal(next.gradFrom, comp.defaults.gradFrom);
  assert.equal(next.gradTo, comp.defaults.gradTo);
});

test('每个组件都设置了分组', () => {
  for (const c of components) assert.ok(c.group, `${c.id} 缺 group`);
});
