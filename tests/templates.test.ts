import test from 'node:test';
import assert from 'node:assert/strict';
import { pageTemplates, getTemplate } from '../src/shared/templates.ts';
import { getComponent } from '../src/shared/components.ts';
import { formatPage, generatePage, sanitizePageItems } from '../src/shared/formats.ts';
import type { PageItem } from '../src/shared/types.ts';

function walk(items: PageItem[], cb: (it: PageItem) => void): void {
  for (const it of items) {
    cb(it);
    walk(it.children ?? [], cb);
  }
}

test('页面模板：3 套、id 唯一、引用的组件都存在且 sanitize 不丢节点', () => {
  assert.deepEqual(
    pageTemplates.map((t) => t.id),
    ['login', 'form', 'dashboard'],
  );
  for (const t of pageTemplates) {
    assert.ok(t.name && t.description);
    assert.ok(t.items.length > 0);
    let count = 0;
    walk(t.items, (it) => {
      count++;
      assert.ok(getComponent(it.componentId), `${t.id}: 未知组件 ${it.componentId}`);
    });
    const sanitized = sanitizePageItems(t.items);
    let sCount = 0;
    walk(sanitized, () => {
      sCount++;
    });
    assert.equal(sCount, count, `${t.id} sanitize 不应丢节点`);
  }
  assert.equal(getTemplate('login')?.name, '登录页');
  assert.equal(getTemplate('nope'), undefined);
});

test('页面模板：三格式都能生成（原生 / Tailwind / Vue）', () => {
  for (const t of pageTemplates) {
    const html = formatPage(t.items, 'html', t.layout);
    assert.equal(html.error, undefined, `${t.id} html: ${html.error}`);
    assert.ok(html.code.includes('<!DOCTYPE html>'));
    const tw = formatPage(t.items, 'tailwind', t.layout);
    assert.equal(tw.error, undefined, `${t.id} tailwind: ${tw.error}`);
    const vue = formatPage(t.items, 'vue', t.layout);
    assert.equal(vue.error, undefined, `${t.id} vue: ${vue.error}`);
    const page = generatePage(t.items, t.layout);
    assert.ok(page.css.length > 0);
  }
});

test('页面模板：内容与结构特征', () => {
  const login = getTemplate('login')!;
  const loginHtml = formatPage(login.items, 'html', login.layout).code;
  for (const s of ['欢迎回来', '邮箱 / 用户名', '记住我', '忘记密码', '登 录', '立即注册']) {
    assert.ok(loginHtml.includes(s), `登录页缺: ${s}`);
  }

  const form = getTemplate('form')!;
  const formHtml = formatPage(form.items, 'html', form.layout).code;
  for (const s of ['新建项目', '项目名称', '创建项目', '服务条款', '内部工具']) {
    assert.ok(formHtml.includes(s), `表单页缺: ${s}`);
  }

  const dash = getTemplate('dashboard')!;
  const dashHtml = formatPage(dash.items, 'html', dash.layout).code;
  for (const s of ['数据面板', '今日访问', '最近订单', 'A-1024', '实时']) {
    assert.ok(dashHtml.includes(s), `仪表盘缺: ${s}`);
  }
  // 仪表盘栅格是响应式的 1/2/3 列
  const dashTw = formatPage(dash.items, 'tailwind', dash.layout).code;
  assert.ok(dashTw.includes('grid-cols-1'));
  assert.ok(dashTw.includes('md:grid-cols-2'));
  assert.ok(dashTw.includes('lg:grid-cols-3'));
  // 原生整页里带媒体块
  assert.match(dashHtml, /@media \(min-width: 768px\)/);
});
