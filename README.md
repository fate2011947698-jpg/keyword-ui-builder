# 关键词 UI 搭建器

[![CI](https://github.com/fate2011947698-jpg/keyword-ui-builder/actions/workflows/ci.yml/badge.svg)](https://github.com/fate2011947698-jpg/keyword-ui-builder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.122.0-007ACC)](https://code.visualstudio.com/)
[![Marketplace](https://img.shields.io/badge/Marketplace-v0.13.0-007ACC)](https://marketplace.visualstudio.com/items?itemName=fate2011947698.keyword-ui-builder)
[![Version](https://img.shields.io/badge/version-0.13.0-brightgreen)](CHANGELOG.md)

> 用前端「**关键词**」代替手写代码的 VS Code 插件：选组件、调 CSS 参数、实时预览，一键把生成的 **原生 HTML+CSS / Tailwind CSS / Vue 单文件组件** 插进编辑器，还能把多个组件拼成整页。

![实时预览与生成的代码](docs/images/screenshot-preview.png)

*调参数 → 实时预览 → 生成的代码同步刷新 → 一键插入到编辑器*

## ✨ 功能特性

- **23 个内置关键词组件**：按钮、输入框、下拉框、复选框、链接、卡片、标签、标题、段落、提示框、表格、导航栏、开关、滑块、进度条、分割线、头像、气泡提示、间距，以及 4 个可嵌套的布局容器——行、列、栅格、区块
- **参数表单 + 实时预览**：颜色取色器、滑块、下拉、开关，参数一改预览立刻变（Shadow DOM 隔离样式）；关键词搜索与分组、重置参数、6 套配色主题一键套用；预览区可切「手机 / 平板 / 桌面」宽度（375 / 768 / 1024px 画布，按模拟宽度拍平 @media）
- **响应式断点**：布局容器关键参数支持三档（手机 <768 / 平板 ≥768 / 桌面 ≥1024，对齐 Tailwind `md:`/`lg:`）——栅格列数（默认 1/2/3）、行方向（默认手机纵向堆叠、平板起横向）、区块内边距（12/20/20）；原生输出移动优先 `@media` 块，Tailwind 输出 `md:` / `lg:` 变体（与上一档相同自动省略）
- **四种输出格式**：原生 HTML+CSS / Tailwind CSS 工具类（含 `hover:` `focus:` 等变体与 `[&>h3]:` 子元素任意变体）/ Vue 单文件组件（静态）/ **Vue 组件（带 props）**——`defineProps` + `withDefaults`（面板当前参数即默认值）、文本走模板插值、CSS 值走 `:style` 变量绑定（首批：按钮、输入框、标签、标题、段落、提示框）
- **页面清单 + 容器嵌套**：把调好的组件「加入清单」，↑↓ 排序、→← 缩进 / 取消缩进（把元素放进行 / 列 / 栅格 / 区块容器，容器可再套容器）、✕ 移除；也支持**拖拽排序**（拖到容器行中间＝放进容器、靠上/靠下＝插到该行前/后）与容器**折叠 / 展开**（`▾/▸`）；三种整页布局（居中堆叠 / 纵向靠左 760px / 横向排列），一键生成整页
- **页面模板**：内置登录页 / 表单页 / 仪表盘 3 套整页模板，一键载入页面清单（含响应式栅格与嵌套容器），载入后照常拖拽 / 调参 / 生成代码
- **插入智能避让**：文档里已有同名规则时自动改用唯一类名（`.kw-btn-2`）；插入 `.vue` 文档时并入已有 `<template>` / `<style>`，不会叠出第二个 SFC 块
- **联动编辑（双向绑定）**：插入的块带 `kw-ui:begin/end` 注释标记，之后右键或命令面板「关键词 UI: 编辑光标处的块」把该块加载回面板，改完点「更新到编辑器」只替换这一块（整页块同样支持）；块被手动修改过会按内容指纹检测出来，更新前弹确认（覆盖更新 / 对比差异 / 取消）；`.vue` 文档里的 Vue 插入也走双标记联动
- **零运行时依赖**，产物小；125 个单测（含 jsdom 的 webview 面板集成测试）+ oxlint + GitHub Actions CI
- **安全**：HTML 全量转义、CSS 值注入拦截、webview CSP + nonce

## 📦 安装

**方式一：VS Code Marketplace（推荐）**

在 VS Code 扩展面板搜索「**关键词 UI 搭建器**」，或命令行：

```bash
code --install-extension fate2011947698.keyword-ui-builder
```

[Marketplace 页面](https://marketplace.visualstudio.com/items?itemName=fate2011947698.keyword-ui-builder)

**方式二：下载 `.vsix` 安装包**

到 [Releases](https://github.com/fate2011947698-jpg/keyword-ui-builder/releases/latest) 下载 `keyword-ui-builder-x.y.z.vsix`，然后：

- 命令行：`code --install-extension keyword-ui-builder-0.13.0.vsix`
- 或 VS Code 扩展面板右上角 `…` → `从 VSIX 安装…`

**方式三：源码运行 / 调试**

```bash
git clone https://github.com/fate2011947698-jpg/keyword-ui-builder.git
cd keyword-ui-builder
npm install
```

用 VS Code 打开本目录按 **F5**（启动扩展开发宿主），或者命令行：

```bash
code --extensionDevelopmentPath="<本仓库路径>"
```

在窗口里点活动栏的「**关键词 UI**」图标（三块积木）打开面板。

## 🚀 快速上手

![组件页：关键词网格与参数表单](docs/images/screenshot-panel.png)

**「组件」页**：选一个关键词 → 改参数（预览实时变化）→ 选输出格式 → 「插入到编辑器」或「复制代码」。点「＋ 加入页面清单」把当前组件和参数定格下来，攒进页面清单。

**「页面清单」页**：列表里 ↑ ↓ 排序、→ 缩进（把当前项放进上一个**容器**）、← 取消缩进、✕ 移除，也可以**直接拖拽**（容器行中间＝放进容器，靠上/靠下＝插到该行前/后，落点有蓝色高亮）；容器行左侧 `▾ / ▸` 折叠/展开子元素；选择**页面布局**；整页预览；一键插入/复制整页（整页里同类组件的多个实例自动用 `-1`、`-2` 序号类名避免互相干扰，嵌套层级同样避让）。顶部「**页面模板**」区可一键载入**登录页 / 表单页 / 仪表盘**（当前清单非空时需再点一次确认替换）。

插入规则：

- 原生 `.html` 编辑器：在光标处插入 `<style>` 块 + 标签；**若文档里已有同名规则（`.kw-btn {`）会自动改用 `.kw-btn-2` 等唯一类名**（三种格式与整页插入都会避让，再次插入整页时序号顺延，整页容器 `.kw-page` 也参与避让）
- 原生 `.css/.scss/.less` 编辑器：只插入 CSS 规则
- 没有打开编辑器：新建未命名文档并放入带标记的联动块（同样可联动编辑；页面清单则是整页联动块）
- Tailwind 输出：**23 个组件全部支持**——规范工具类（`bg-[..]`、`rounded-lg`、`px-[..] py-[..]`、`hover:brightness-[..]`、`bg-linear-to-br from-[..] to-[..]` 等）；卡片/导航栏/进度条用子元素任意变体（`[&>h3]:text-base`、`[&_a]:ml-[18px]`、`[&>div]:w-[60%]`）；开关用 `before:` / `checked:` 变体
- Vue 输出：静态 `<template>` + `<style scoped>` 单文件组件；插入目标是 `.vue` 文档时会并入已有的 `<template>` / `<style>`，不会叠出第二个 SFC 块
- 普通插入的块带 `<!-- kw-ui:begin … -->` … `<!-- kw-ui:end -->` 标记（`.css` 里只插规则时用 `/* */` 标记）；`.vue` 文档 + Vue 格式用**双标记**（template 里是标记块，`<style>` 里配套 `/* kw-ui:cssbegin <sid> */ … /* kw-ui:cssend */` 伴随区），同样可联动（按 `.vue` 文件名识别，不需要安装 Vue 语言扩展）
- Vue 组件（带 props）输出：完整 SFC（`<script setup lang="ts">` + `defineProps` + `<template>` + `<style scoped>`），单组件插入/联动同样支持（`kw-ui` 标记块）；整页模式与首批之外的组件会给出明确提示

**联动编辑（双向绑定）**：把光标放进任意一个插入的块 → 编辑器右键菜单或命令面板搜索「**关键词 UI: 编辑光标处的块**」→ 面板顶部出现「🔗 联动编辑中」横幅并载入该块的组件与参数（整页块会载入整个清单树）→ 改完点「**更新到编辑器**」，只替换这一块（一次撤销可回退）；「断开」退出联动。组件联动时切换关键词会自动退出。块被手动修改过时，横幅会标注「已手动修改过」，更新前弹窗确认：覆盖更新 / 对比差异（VS Code 原生 diff 看「当前 ↔ 更新后」）/ 取消。

## 🧩 内置关键词（23 个）

| 类别 | 组件 |
| --- | --- |
| 基础与表单 | 按钮、输入框、下拉框、复选框、链接、卡片、标签 |
| 排版 | 标题、段落、间距 |
| 反馈与提示 | 提示框、进度条、开关、滑块、气泡提示 |
| 展示 | 表格、导航栏、分割线、头像 |
| 布局容器 | 行（默认手机纵向堆叠、平板起横向）、列、栅格（默认 1/2/3 列）、区块（可嵌套子元素；关键参数支持响应式三档） |

样式能力：悬停变亮/上浮、过渡动画、聚焦边框、渐变背景、阴影/边框开关等。

## 🧪 开发

需要 **Node 22.6+**（`npm test` 用 Node 原生类型擦除直接跑 `.ts` 测试；开发用 Node 26）。

```bash
npm install
npm run build        # 构建 dist/extension.cjs 和 dist/webview.js
npm run watch        # 监听改动自动重建
npm run typecheck    # tsc --noEmit
npm run lint         # oxlint（TypeScript 原生，warning 也算失败）
npm test             # 生成器/格式化/主题/webview 测试（node --test + jsdom）
```

国内网络 `npm install` 卡住时加 `--registry=https://registry.npmmirror.com`。

## 📁 目录

```
src/extension.ts          扩展宿主端：WebviewViewProvider、CSP、插入/复制/整页逻辑
src/shared/types.ts       参数/组件/页面 schema 类型
src/shared/components.ts  关键词组件注册表（23 个内置组件）
src/shared/generator.ts   generateCode：参数 → HTML/CSS/整页预览（支持唯一类名）
src/shared/themes.ts      配色主题（6 套）与 themeRoles 映射
src/shared/templates.ts   页面模板（登录页 / 表单页 / 仪表盘）：预置 PageItem 树
src/shared/formats.ts     Tailwind / Vue / 整页组装 / 避让 / .vue 并入 格式化生成器
src/shared/linked.ts      联动块：标记编解码 / composeBlock / parseBlocks / regenerateBlock
src/webview/app.ts        面板逻辑：标签页、关键词网格、表单、Shadow DOM 预览、页面清单（导出 initApp）
src/webview/main.ts       webview 入口（调用 initApp）
media/webview.css         面板样式（跟随 VS Code 主题变量）
media/icon.svg            活动栏图标
tests/                    生成器/格式化/主题/linked/vueprops/webview 单测（125 个）
examples/sample.html      手动试用页
docs/ARCHITECTURE.md      架构与生成管线详解
CONTRIBUTING.md           贡献指南
CHANGELOG.md              更新日志
```

## 📄 文档

- [架构说明 docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：数据模型、生成管线、Tailwind 转换策略、安全设计
- [贡献指南 CONTRIBUTING.md](CONTRIBUTING.md)
- [更新日志 CHANGELOG.md](CHANGELOG.md)

## 增加新关键词

只需要在 `src/shared/components.ts` 的 `components` 数组里加一条 `ComponentDef`，面板列表、参数表单、预览、代码生成、整页组装会自动跟上。要点：

- 参数填了 `cssProp` 会变成对应 CSS 声明；`cssProp` 也可以是自定义属性 `--kw-xxx`，配合 `extraCss` 的 `var()` 实现伪元素/悬停/子元素
- 条件输出：`skipValue`（值为 X 时不输出）、`skipIf`（另一个参数为 X 时不输出）
- Tailwind：`tw` 参数级映射、`twExtra` 附加工具类、`twHtml` Tailwind 专用模板、`tailwindable: false` 表示不支持
- HTML 模板里 `{{cls}}` 是最终类名，`{{key}}` 是参数值（自动 HTML 转义）
- 容器组件：`container: true`，HTML 模板里用 `{{children}}` 占位——整页组装时会递归填入子元素
- 面板与主题：`group` 指定关键词分组；`themeRoles` 把颜色参数映射到主题角色（新增颜色参数时记得补，测试会检查）

细节见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## ⚠️ 已知限制

- 联动编辑基于注释标记块（「编辑光标处的块」命令）；不要手改 begin 标记里的元数据 token（会让块失效）
- 响应式断点只覆盖栅格列数 / 行方向 / 区块内边距这几个参数；子项比例仍以均分为主
- 静态 Vue 单文件组件没有 props；带 props 的版本首批仅支持 6 个简单组件（按钮/输入框/标签/标题/段落/提示框），整页与布局容器暂不支持

## 许可证

[MIT](LICENSE) © 2026 fate2011947698-jpg
