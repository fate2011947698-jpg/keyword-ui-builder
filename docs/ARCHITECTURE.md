# 架构说明

这份文档讲清楚三件事：整个插件怎么组成、代码怎么从参数变成最终产物、以及为什么这么设计。读完你应该能自己加组件或改造生成器。

## 总览

```
┌──────────────────────── VS Code 窗口 ────────────────────────┐
│                                                              │
│  侧边栏 webview 面板（src/webview/app.ts + main.ts + media/）           │
│   ├─ 关键词网格（23 个组件）                                   │
│   ├─ 参数表单（色块 / 滑块 / 下拉 / 开关 / 文本）                 │
│   ├─ Shadow DOM 实时预览                                      │
│   ├─ 输出格式选择（原生 / Tailwind / Vue）                      │
│   └─ 页面清单树（排序、缩进嵌套、整页预览、页面布局）                        │
│           │                                                    │
│           │  postMessage：insertCode / insertPage / updateBlock / copyCode（回推 loadBlock / blockUpdated）  │
│           ▼                                                    │
│  扩展宿主（src/extension.ts）                                   │
│   ├─ WebviewViewProvider + CSP(nonce) + localResourceRoots     │
│   ├─ 取"当前应插入的编辑器"（activeTextEditor ?? lastEditor）    │
│   ├─ 唯一类名避让 / .vue 并入 / 新建预览文档                     │
│   └─ 调 shared 层生成最终文本                                   │
│                                                              │
└──────────────────────────────────────────────────────────────┘
              ▲ 两端同源引用（esbuild 双入口打包）
              │
        src/shared/（纯逻辑，无 vscode / DOM 依赖）
        ├─ types.ts       类型定义
        ├─ components.ts  组件注册表（数据为主 + 参数级 tw 映射）
        ├─ generator.ts   原生生成：参数 → HTML / CSS / 整页预览
        ├─ formats.ts     Tailwind 转换、Vue SFC、整页组装、避让、.vue 并入计划
        ├─ linked.ts      联动块：标记编解码、composeBlock / parseBlocks / regenerateBlock
        ├─ vueprops.ts    「Vue 组件（带 props）」输出：defineProps + :style 变量绑定
        └─ templates.ts   页面模板（登录页 / 表单页 / 仪表盘）：预置 PageItem 树 + 布局
```

**为什么预览和插入不会「预览好看、插进去不一样」**：面板端（webview.js）和扩展端（extension.cjs）由 esbuild 分别打包，但引用的是同一份 `src/shared` 代码。面板展示的代码和点击按钮后真正插入的代码走的是同一条生成管线。

打包配置见 `esbuild.mjs`：

| 入口 | 产物 | 环境 | 格式 |
| --- | --- | --- | --- |
| `src/extension.ts` | `dist/extension.cjs` | Node（扩展宿主，`vscode` 外部化） | CJS |
| `src/webview/main.ts`（入口，调用 `app.ts` 的 `initApp()`） | `dist/webview.js` | 浏览器（webview，`<script nonce>` 加载） | IIFE |

项目 `package.json` 是 `"type": "module"`（让 Node 测试直接跑 `.ts` 无警告），所以扩展宿主入口显式用 `.cjs` 后缀。

## 数据模型

核心是 `src/shared/types.ts` 里的两个接口：

### `ParamDef`（一个可调参数）

| 字段 | 作用 |
| --- | --- |
| `key` / `label` / `type` | 参数键、表单标签、控件类型（`color` `text` `textarea` `number` `select` `toggle` `responsive`） |
| `cssProp` / `unit` | 映射到的 CSS 属性（也可以是自定义属性 `--kw-*`）和单位 |
| `min` / `max` / `step` / `options` | 数值范围或下拉选项 |
| `valueOn` | toggle 打开时写入的 CSS 值 |
| `skipValue` | 本体值等于它时不输出声明（如背景类型选「纯色」不出 `background-image`） |
| `skipIf` | 另一个参数等于某值时跳过本参数（如渐变色只在选了渐变时输出） |
| `tw` | Tailwind 模式专用映射回调，返回工具类或 `null` |

### `ComponentDef`（一个关键词组件）

| 字段 | 作用 |
| --- | --- |
| `id` / `name` / `className` | 组件 id、中文名、默认类名（如 `kw-btn`） |
| `group` | 面板关键词网格里的分组名（基础与表单 / 排版 / 反馈与提示 / 展示） |
| `themeRoles` | 颜色参数 key → 配色主题角色（primary / onPrimary / secondary / surface / text / border / soft / track） |
| `container` | 是否为可嵌套子元素的布局容器（行/列/栅格/区块）；模板里用 `{{children}}` 占位 |
| `params` / `defaults` | 参数定义与默认值 |
| `html` | HTML 模板：`{{cls}}` = 最终类名，`{{key}}` = 参数值（自动 HTML 转义） |
| `twHtml` | Tailwind 模式专用 HTML 模板（默认同 `html`）：去掉 `{{cls}}-xxx` 子类名，交给任意变体表达 |
| `baseCss` | 主规则体内固定不变的声明 |
| `extraCss` | 主选择器**以外**的规则块（`:hover`、`::before`、子元素），`{{cls}}` 会被替换 |
| `tailwindable` | `false` 表示 Tailwind 模式不支持（会给出明确报错） |
| `twExtra` | Tailwind 模式附加的静态工具类（如子元素任意变体 `[&>h3]:text-base`） |
| `tailwindComplete` | `true` 表示 `extraCss` 已被 Tailwind 映射完整覆盖，不再标注「精简」 |

约定：**主选择器自身的声明只放 `baseCss` / 参数生成里**，`extraCss` 不重复定义主选择器——单测 `每个组件的主规则只出现一次` 会盯着这条。

## 生成管线（原生）

`generateCode(id, values, { className? })`：

1. 合并默认值与传入值（`undefined` 视为未传）
2. 按顺序拼 CSS 声明：`baseCss` → 逐个有 `cssProp` 的参数（先过 `skipValue` / `skipIf` 判断，再过 `cssValue` 取值）
3. 拼主规则 `.cls { ... }`，追加以 `{{cls}}` 替换后的 `extraCss`
4. HTML 模板占位符替换：`{{cls}}` → 最终类名，其余 `{{key}}` → `escapeHtml(值)`
5. 生成整页 `previewDoc`（无编辑器时插入用）

**响应式参数**：`type: "responsive"` 的值为三档对象 `{ mobile, tablet, desktop }`（旧标量值按三档相同兼容，`normalizeResponsive` 负责规范化）。移动优先：基础规则写手机值，平板 / 桌面只在和上一档不同时分别输出 `@media (min-width: 768px)` / `@media (min-width: 1024px)` 覆盖块；Tailwind 对应 `md:` / `lg:` 变体（`tw` 对三档各调一次再自动加前缀）。`flattenCssForWidth(css, width)` 把 @media 按模拟宽度拍平（命中的并进来、没命中的去掉），供面板预览使用——Shadow DOM 里的 @media 跟整个窗口走，不能直接反映模拟宽度；`DEVICE_WIDTH` = 375 / 768 / 1024 对应 手机 / 平板 / 桌面 画布。

### CSS 自定义属性技巧

原生 CSS 主规则表达不了伪元素 / 悬停 / 子元素样式，统一模式是：

1. 参数映射到自定义属性：`{ key: 'onColor', cssProp: '--kw-on' }`
2. `extraCss` 里用 `var(--kw-on)` 写 `:checked`、`::before`、`:hover` 等规则
3. 条件参数用 `skipValue` / `skipIf` 避免输出用不到的变量

开关（`::before` 滑块 + `:checked`）、进度条（子元素宽度 `--kw-fill`）、按钮悬停（`--kw-hover-b` / `--kw-hover-y`）都靠这个模式，schema 本身不需要为它们开特例。

## Tailwind 转换

`toTailwindHtml(id, values)` 把一个组件变成「class 里全是 Tailwind 工具类」的 HTML：

1. **`baseCss` 与参数声明** → `twUtility(prop, value)` 映射：
   - 常规值映射规范类：`font-weight: 600` → `font-semibold`，`font-size: 14px` → `text-sm`，`border-radius: 8px` → `rounded-lg`，`padding: 10px 22px` → `px-[22px] py-[10px]`，`margin: 0 0 12px` → `mb-[12px]` 等
   - 未命中映射表的走兜底：Tailwind 任意属性 `[prop:value]`（空格转下划线）
   - `--kw-*` 自定义属性在 Tailwind 模式跳过（它们的值是给 `extraCss` 用的）
2. **渐变参数**特殊处理：`background-image` + `gradType` → `bg-linear-to-br from-[起色] to-[终色]`
3. **`p.tw` 回调**接管单个参数：`hoverBright` → `hover:brightness-[1.12]`，`focusColor` → `focus:outline-none focus:border-[#4f8cff]`，`transition` → `transition`
4. **`twExtra`** 追加静态工具类：卡片的子元素样式用任意变体表达（`[&>h3]:text-base`、`[&>p]:leading-[1.6]` 等）；开关用 `before:` / `checked:` 变体；进度条/导航栏的子元素变体配合 `twHtml` 去掉 `<div class="kw-progress-bar">` 这类子类名

> 注意：类名串**不能**走 `escapeHtml`——Tailwind 是扫源码文本找候选类的，`[&>h3]` 被转义成 `[&amp;&gt;h3]` 就认不出来了。只转义双引号防止属性逃逸。

现在 23 个组件全部支持 Tailwind 输出（开关：`before:`/`checked:` 变体；进度条：`[&>div]:w-[60%]`；导航栏：`[&_a]:ml-[18px]`；分割线：`border-t-[Npx]`，依赖 Tailwind Preflight 的 border 重置）。`tailwindable: false` 标记保留：未来遇到确实表达不了的组件时会直接报错说明原因，不会静默产出坏代码。

## Vue props 输出

`generateVuePropsSfc(id, values)`（`src/shared/vueprops.ts`）把组件变成真正的 Vue 组件：所有参数提升为 props，**面板当前参数即 `withDefaults` 的默认值**；文本参数在模板里留哨兵 `__KWPROP_<key>__` 再还原成 `{{ key }}`（属性位置还原成 `:placeholder="placeholder"`）；带普通 CSS 属性的参数经 `generateCode` 的 `propValue` 钩子写成 `var(--kwp-<key>)` 并用根元素 `:style` 绑定；本身就是 `--kw-*` 自定义属性的参数不进样式表，直接进 `:style`；开关参数绑定为 `key ? '预置值' : 'none'`（悬停变量 false 时为 undefined，声明自然失效）。首批支持 `vueProps: true` 的 6 个组件（按钮/输入框/标签/标题/段落/提示框），整页模式不支持该格式。

## 整页组装与类名避让

- `generatePage(items, layout, existingText)`：**递归**生成整棵树——每个节点按基类各自扫描取唯一类名（`kw-btn-1`、`kw-btn-2`…）；`container` 组件的子元素 HTML 填入 `{{children}}` 占位（先子后父拼 HTML，类名先序遍历分配），**非容器组件的 children 被忽略**；`existingText` 传入目标文档文本时，已占用的类名在所有层级都会被跳过
- Tailwind（`toTailwindHtml(id, values, { childrenHtml })`）与 Vue 同样递归；扩展端 `insertPage` 用递归的 `sanitizePageItems` 校验 webview 传来的清单（过滤未知组件、规范化 `children`）
- 面板的树编辑器用「缩进 / 取消缩进」按钮调整层级：`→` 把当前项变成前一个兄弟（必须是容器）的最后一个子元素，`←` 让它回到父级的下一位置；角标统计含嵌套总数；旧版保存的平铺状态在加载时自动补 `children: []`
- 树编辑器另支持 **HTML5 拖拽排序**与**容器折叠**：拖拽按指针在行内的相对位置决定落点（上半 before / 下半 after / 容器中间 inside，拒绝拖进自己的子树；`dropNode` / `nodeAt` / `isDescendantPath` 在 app.ts 内）；折叠用路径 key 的 `collapsed` Set（内存态，重载重置）
- 三种布局（`stack` 居中堆叠 / `column` 纵向靠左 760px / `row` 横向排列）由容器 `.kw-page` 的 CSS 规则控制；容器类名同样参与避让（文档已有 `.kw-page {` 时为 `.kw-page-2`）；Tailwind 版改由 body / main 的工具类表达
- 单组件插入同样避让：`pickUniqueClassName(base, documentText)` 检查 `.name {` 与 `class="name"`，三种输出格式共用这个入口
- 插入到 `.vue` 文档：`planVueInsertion(documentText, html, css, fallbackSfc, cursorOffset)` 返回纯文本编辑计划（偏移 + 文本）——有 `<template>` 就把 html 并到 `</template>` 前、有 `<style>` 就把 css 并进去（没有则末尾补 `<style scoped>`）；没有骨架（空文件）退回插入整块 SFC。因为是纯函数，可以直接单测「连插两次只有一个 `<template>`」

## 页面模板

`src/shared/templates.ts` 用普通的 `PageItem` 树 + `PageLayout` 定义整页模板（现有 3 套：登录页 / 表单页 / 仪表盘），和整页生成管线完全同构。面板「页面模板」区点击后 `clonePageTree` 深拷贝（避免编辑清单污染模板定义）→ 替换 `state.page` 并应用 `layout`；当前清单非空时需连点两次确认。单测校验模板引用的组件都存在、三格式可生成、sanitize 不丢节点。新增模板只需往 `pageTemplates` 加一条。

## 配色主题

`src/shared/themes.ts` 定义了 6 套按语义角色命名的配色（primary / onPrimary / secondary / surface / text / border / soft / track）。组件的 `themeRoles` 把颜色参数映射到角色，`applyTheme(componentId, values, themeId)` 按映射替换参数返回新值；面板的「套用配色主题」下拉调用它。单测强制**每个颜色参数都有 themeRoles** 且角色引用的参数存在，新增颜色参数漏映射会直接挂测试。

## 联动块（双向绑定）

插入到编辑器的块默认带一对注释标记：

- HTML 块：`<!-- kw-ui:begin <base64url(JSON 元数据)> -->` … `<!-- kw-ui:end -->`
- CSS 块（.css 等编辑器里只插规则时）：`/* kw-ui:begin … */` … `/* kw-ui:end */`

元数据 `LinkedMeta` 包含 sid（块短 id）、kind（component / page）、format、cssOnly、vueMerge、内容指纹 h，以及 componentId+values 或整页 items+layout——**文件本身是唯一事实来源**，不依赖扩展进程内存，跨会话也能找回。

**内容指纹（手动修改检测）**：生成时对「标记之间的内容」做空白规范化（统一 LF、每行 trim、去空行）后算 FNV-1a 哈希写进 `h`；`parseBlocks` 重算比对得到 `modified`（无 `h` 的旧块视为未修改；缩进 / CRLF / 格式化变化不算修改）。`updateBlock` 遇到 `modified` 会弹 modal 确认：覆盖更新 / 对比差异 / 取消；「对比差异」通过 `kw-ui-diff:` 虚拟文档 + `vscode.diff` 打开「当前 ↔ 更新后（未保存）」；取消回执 `{canceled:true}`。

**.vue 双标记（`vueMerge`）**：`.vue` 文档里以 Vue 格式插入（组件/整页）时，template 里放 HTML 标记块（只含 html 片段），`<style>` 里配套 `/* kw-ui:cssbegin <sid> */ … /* kw-ui:cssend */` 伴随区；指纹 = html 指纹 + `:` + css 指纹。`composeVueDoc(meta, existingText)` 生成 `{ htmlBlock, cssBlock, fullSfc }`（空 .vue 文件用 fullSfc 骨架）；`parseVueCssRegions` 扫描伴随区，`parseBlocks` 给 vueMerge 块挂上 `cssRegion`；更新用 `buildBlockUpdateEdits(documentText, block, newMeta)`（普通块 1 处替换、vueMerge 2 处）→ `applyRangeEdits` 可先算出预览文本。

- `composeBlock(spec, existingText)`：插入时生成整块（标记 + 内容），类名避让基于插入前的文档文本
- `parseBlocks(text)` / `findBlockAt(blocks, offset)`：扫描文档里的合法块（解码失败 / 组件已不存在 / 空页面的块会被忽略），供命令定位光标所在块
- `regenerateBlock(meta, existingText)`：按新 meta 重新生成整块；更新时 existingText 是**去掉旧块之后**的文档文本——整块（含类名）重新生成，自洽且不与块外内容冲突，sid 保持不变
- 命令 `keywordUi.editBlock`（命令面板 / 编辑器右键菜单）→ postMessage `{type:"loadBlock", meta}` → 面板进入联动状态（`state.linked`），加载组件参数或整页清单树
- 面板点「更新到编辑器」→ postMessage `{type:"updateBlock"}` → 扩展端按 `linkedSid` 找回块 → `WorkspaceEdit.replace(块范围)` 一次替换（可撤销）→ 回执 `{type:"blockUpdated", ok}`
- 面板 → 扩展的 `ready` 握手：面板首次打开时由扩展端补发排队的 loadBlock
- `.vue` 并入现在也走双标记、可联动（vueMerge 块固定 Vue 格式）；没有编辑器时新建的未命名文档同样放入联动块（`composeBlock(spec, "")`）

## 安全

- **HTML 文本全量转义**：`escapeHtml` 覆盖 `& < > " '`；模板占位符值一律过一遍
- **CSS 值注入拦截**：`cssValue` 对含 `; { } < >` 或换行的值直接丢弃该条声明
- **Tailwind 类名串**：只转义 `"`（理由见上）
- **webview CSP**：`default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-…'`，脚本带 nonce，`localResourceRoots` 只开放 `dist/` 和 `media/`
- **扩展端不信 webview 产物**：webview 只发「组件 id + 参数值」，最终文本在扩展端用同一份 shared 代码重新生成；插入前校验组件 id、格式、布局、清单项

## 测试

`npm test` 用 Node 22.6+ 原生的 TypeScript 类型擦除直接跑 `tests/*.test.ts`（`node --test`），不依赖测试框架：

- `tests/generator.test.ts`：默认生成、参数生效、HTML 转义、toggle、注入拦截、`{{cls}}` 覆盖、主规则唯一、渐变/过渡跳过
- `tests/formats.test.ts`：Tailwind 映射与变体、Vue SFC、整页与布局、嵌套递归（原生/Tailwind/Vue）、唯一类名避让、`sanitizePageItems`、`planVueInsertion` 合并逻辑、响应式（@media / md:lg: / `flattenCssForWidth`）、全组件三格式冒烟
- `tests/linked.test.ts`：元数据编解码与损坏校验、composeBlock（html/css/tailwind/vue/整页）、parseBlocks / findBlockAt、regenerateBlock 更新与块外避让、内容指纹（修改/CRLF/旧块）、.vue 双标记（composeVueDoc / 伴随区 / 双区间更新）
- `tests/vueprops.test.ts`：「Vue 组件（带 props）」输出——SFC 结构、props 类型与默认值、:style 绑定、var 样式、placeholder 属性绑定、不支持组件/整页报错、vueProps 标记一致性
- `tests/themes.test.ts`：主题合法性、`applyTheme`、颜色参数与主题角色映射完整性、分组完整性
- `tests/webview.test.ts`：jsdom 环境下对 `initApp()` 的集成测试——关键词搜索/分组、表单联动（防抖）、格式切换、重置参数、配色主题、页面清单增删排序清空与嵌套（缩进/取消缩进/移除容器带子元素）、拖拽落点与折叠、postMessage 协议、状态持久化与恢复

CI（`.github/workflows/ci.yml`）在 push / PR 时跑 `npm ci` → `lint`（oxlint）→ `typecheck` → `build` → `test`。

## 已知限制与后续方向

- 插入的代码是一次性快照（无双向绑定）——需要 source map / AST 级方案
- 整页是平铺清单，不支持嵌套布局——需要树形模型 + 拖拽
- Vue 输出是静态 SFC，无 props / 响应式
