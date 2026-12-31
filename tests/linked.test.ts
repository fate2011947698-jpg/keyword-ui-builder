import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeBlock,
  decodeMeta,
  encodeMeta,
  findBlockAt,
  parseBlocks,
  regenerateBlock,
  type LinkedMeta,
} from '../src/shared/linked.ts';

test('元数据编码/解码：往返一致（含中文、引号、双横线、数字、布尔）', () => {
  const meta: LinkedMeta = {
    v: 1,
    sid: 'ab12cd34',
    kind: 'component',
    format: 'html',
    componentId: 'button',
    values: { text: '点"击"--我<br>', bg: '#ff0000', shadow: true, radius: 12 },
  };
  const token = encodeMeta(meta);
  assert.match(token, /^[A-Za-z0-9_-]+$/, 'token 必须是 base64url 字符');
  const back = decodeMeta(token);
  assert.ok(back);
  assert.equal(back.sid, meta.sid);
  assert.equal(back.kind, 'component');
  assert.equal(back.format, 'html');
  assert.equal(back.componentId, 'button');
  assert.deepEqual(back.values, meta.values);
});

test('元数据解码：损坏 / 未知组件 / 空页面 → null', () => {
  assert.equal(decodeMeta('not-base64!!'), null);
  const raw = (obj: unknown) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  assert.equal(decodeMeta(raw({ v: 1, sid: 'x', kind: 'component', componentId: 'ghost' })), null);
  assert.equal(decodeMeta(raw({ v: 1, sid: 'x', kind: 'page', items: [] })), null);
  assert.equal(decodeMeta(raw({ sid: 'x', kind: 'component', componentId: 'button' })), null);
  assert.equal(decodeMeta(raw({ v: 2, sid: 'x', kind: 'component', componentId: 'button' })), null);
});

test('composeBlock：组件 HTML 块带标记 / 样式 / 注释，可被 parseBlocks 找回', () => {
  const spec = { kind: 'component' as const, sid: 's1', componentId: 'button', values: { text: '点我' }, format: 'html' as const };
  const block = composeBlock(spec, '');
  assert.ok(block);
  assert.match(block!, /^<!-- kw-ui:begin [A-Za-z0-9_-]+ -->\n/);
  assert.match(block!, /<!-- kw-ui:end -->\n$/);
  assert.ok(block!.includes('<!-- 关键词 UI · 按钮 -->'));
  assert.ok(block!.includes('<style>'));
  assert.ok(block!.includes('<button class="kw-btn">点我</button>'));

  const doc = `<h1>前文</h1>\n${block}\n<p>后文</p>`;
  const blocks = parseBlocks(doc);
  assert.equal(blocks.length, 1);
  const b = blocks[0];
  assert.equal(b.style, 'html');
  assert.equal(b.meta.sid, 's1');
  assert.equal(b.meta.componentId, 'button');
  assert.deepEqual(b.meta.values, { text: '点我' });
  assert.ok(doc.slice(b.contentStart, b.contentEnd).includes('<button class="kw-btn">点我</button>'));
  // findBlockAt：块内任意位置命中，块外为空
  assert.equal(findBlockAt(blocks, b.start)?.meta.sid, 's1');
  assert.equal(findBlockAt(blocks, b.contentStart)?.meta.sid, 's1');
  assert.equal(findBlockAt(blocks, b.end)?.meta.sid, 's1');
  assert.equal(findBlockAt(blocks, 0), undefined);
  assert.equal(findBlockAt(blocks, doc.length), undefined);
});

test('composeBlock：CSS 块（.css 编辑器）用 CSS 注释标记，只含规则', () => {
  const spec = { kind: 'component' as const, sid: 's2', componentId: 'button', values: {}, format: 'html' as const, cssOnly: true };
  const block = composeBlock(spec, '');
  assert.ok(block!.startsWith('/* kw-ui:begin '));
  assert.ok(block!.includes('/* kw-ui:end */'));
  assert.ok(block!.includes('.kw-btn {'));
  assert.ok(!block!.includes('<button'));
  const blocks = parseBlocks(block!);
  assert.equal(blocks[0].style, 'css');
  assert.equal(blocks[0].meta.cssOnly, true);
});

test('composeBlock：已有类名避让（块外内容）', () => {
  const spec = { kind: 'component' as const, sid: 's3', componentId: 'button', values: {}, format: 'html' as const };
  const block = composeBlock(spec, '.kw-btn { color: red; }\n');
  assert.ok(block!.includes('.kw-btn-2 {'));
  assert.ok(block!.includes('<button class="kw-btn-2">'));
});

test('composeBlock：Tailwind 与 Vue 组件块同样带标记', () => {
  const tw = composeBlock({ kind: 'component', sid: 't1', componentId: 'button', values: {}, format: 'tailwind' }, '');
  assert.ok(tw!.includes('bg-[#4f8cff]'));
  assert.ok(tw!.includes('<!-- kw-ui:begin '));
  assert.equal(parseBlocks(tw!)[0].meta.format, 'tailwind');

  const vue = composeBlock({ kind: 'component', sid: 'v1', componentId: 'button', values: {}, format: 'vue' }, '');
  assert.ok(vue!.includes('<template>'));
  assert.ok(vue!.includes('.kw-btn {'));
  assert.equal(parseBlocks(vue!)[0].meta.format, 'vue');
});

test('composeBlock：整页块（含嵌套）可找回可再生成', () => {
  const items = [
    { componentId: 'row', values: {}, children: [{ componentId: 'button', values: { text: '进' } }] },
  ];
  const spec = { kind: 'page' as const, sid: 'p1', items, format: 'html' as const, layout: 'column' as const };
  const block = composeBlock(spec, '');
  assert.ok(block!.includes('<!DOCTYPE html>'));
  assert.ok(block!.includes('<div class="kw-row-1">'));
  const parsed = parseBlocks(block!);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].meta.kind, 'page');
  assert.equal(parsed[0].meta.layout, 'column');
  assert.equal(parsed[0].meta.items?.[0].children?.[0].componentId, 'button');
});

test('regenerateBlock：改参数后重新生成，sid 不变、内容更新、避让块外类名', () => {
  const spec = { kind: 'component' as const, sid: 'u1', componentId: 'button', values: { text: '旧' }, format: 'html' as const };
  const block = composeBlock(spec, '')!;
  const outside = '<style>\n.kw-btn { color: red; }\n</style>\n';
  const doc = `${outside}${block}\n<p>尾</p>`;

  // 模拟扩展端更新流程：找块 → 用块外文本重新生成 → 整块替换
  const oldBlock = parseBlocks(doc).find((b) => b.meta.sid === 'u1')!;
  const newMeta: LinkedMeta = { ...oldBlock.meta, values: { text: '新', bg: '#00ff00' } };
  const outsideText = doc.slice(0, oldBlock.start) + doc.slice(oldBlock.end);
  const newBlock = regenerateBlock(newMeta, outsideText);
  assert.ok(newBlock);
  const newDoc = doc.slice(0, oldBlock.start) + newBlock! + doc.slice(oldBlock.end);

  const reparsed = parseBlocks(newDoc);
  assert.equal(reparsed.length, 1);
  assert.equal(reparsed[0].meta.sid, 'u1');
  assert.equal(reparsed[0].meta.values?.text, '新');
  assert.ok(newDoc.includes('>新</button>'));
  assert.ok(newDoc.includes('background-color: #00ff00;'));
  // 块外的 .kw-btn 被避让 → 新块用 .kw-btn-2，块外内容原样保留
  assert.ok(newDoc.startsWith(outside));
  assert.ok(newBlock!.includes('.kw-btn-2 {'));
  assert.ok(newBlock!.includes('<button class="kw-btn-2">新</button>'));
  assert.ok(newDoc.endsWith('<p>尾</p>'));
});

test('regenerateBlock：整页块更新（嵌套 + 布局 + 避让）', () => {
  const items = [{ componentId: 'button', values: { text: 'A' } }];
  const spec = { kind: 'page' as const, sid: 'p2', items, format: 'html' as const, layout: 'stack' as const };
  const block = composeBlock(spec, '')!;
  const parsed = parseBlocks(block)[0];
  const newMeta: LinkedMeta = {
    ...parsed.meta,
    layout: 'row',
    items: [{ componentId: 'row', values: {}, children: [{ componentId: 'button', values: { text: 'B' } }] }],
  };
  const rebuilt = regenerateBlock(newMeta, '.kw-row-1 {}\n');
  assert.ok(rebuilt);
  assert.ok(rebuilt!.includes('flex-wrap: wrap') || rebuilt!.includes('flex-direction: row'));
  assert.ok(rebuilt!.includes('<div class="kw-row-2">'));
  assert.ok(rebuilt!.includes('>B</button>'));
});

test('空文档里的第一个块（从 offset 0 开始）也能被 parseBlocks / findBlockAt 识别', () => {
  const block = composeBlock({ kind: 'component', sid: 'first001', componentId: 'button', values: {}, format: 'html' }, '')!;
  assert.equal(block.indexOf('<!-- kw-ui:begin '), 0, '第一个块从文档开头开始');
  const blocks = parseBlocks(block);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].start, 0);
  assert.equal(findBlockAt(blocks, 0)?.meta.sid, 'first001');
  assert.equal(findBlockAt(blocks, block.length - 1)?.meta.sid, 'first001');
  // 没有编辑器时用 composeBlock(spec, "") 生成的未命名文档内容，同样是合法联动块
  const pageBlock = composeBlock(
    { kind: 'page', sid: 'pfirst01', items: [{ componentId: 'button', values: {} }], format: 'html', layout: 'stack' },
    '',
  )!;
  assert.equal(parseBlocks(pageBlock)[0].meta.sid, 'pfirst01');
});

test('parseBlocks：多块混合（html + css）按顺序解析，跳过损坏块', () => {
  const b1 = composeBlock({ kind: 'component', sid: 'a1', componentId: 'badge', values: {}, format: 'html' }, '')!;
  const b2 = composeBlock({ kind: 'component', sid: 'b2', componentId: 'button', values: {}, format: 'html', cssOnly: true }, '')!;
  const junk = '<!-- kw-ui:begin 损坏的token -->\n垃圾\n<!-- kw-ui:end -->\n';
  const doc = junk + b1 + '\n间隙\n' + b2;
  const blocks = parseBlocks(doc);
  assert.deepEqual(blocks.map((b) => b.meta.sid), ['a1', 'b2']);
  assert.deepEqual(blocks.map((b) => b.style), ['html', 'css']);
  assert.ok(blocks[0].end < blocks[1].start);
});
