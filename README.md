# 关键词 UI 搭建器

VS Code 插件：用前端关键词代替手写代码。侧边栏面板里选组件、用表单调 CSS 参数、实时预览、一键生成代码——支持**原生 HTML+CSS / Tailwind CSS / Vue 单文件组件**三种输出，还能把多个组件拼成整页。

## 内置关键词（14 个）

按钮、输入框、卡片、标签、**标题、段落**、提示框、导航栏、开关、滑块、进度条、分割线、头像、**间距**。

样式能力：悬停变亮/上浮、过渡动画、聚焦边框、渐变背景、阴影/边框开关等。

## 开发

需要 **Node 22.6+**（`npm test` 用 Node 原生类型擦除直接跑 `.ts` 测试；开发用 Node 26）。

```bash
npm install
npm run build        # 构建 dist/extension.cjs 和 dist/webview.js
npm run watch        # 监听改动自动重建
npm run typecheck    # tsc --noEmit
npm test             # 生成器 + 格式化单测（node --test）
```

调试运行：

- 用 VS Code 打开本项目目录，按 **F5**（选择「运行扩展」）启动开发宿主窗口
- 或者命令行直接开窗：`code --extensionDevelopmentPath="D:\DATA\Projects\keyword-ui-builder"`

在开发宿主窗口里点活动栏的「关键词 UI」图标打开面板。

## 使用

**「组件」页**：选一个关键词 → 改参数（预览实时变化）→ 选输出格式 → 「插入到编辑器」或「复制代码」。点「＋ 加入页面清单」把当前组件和参数定格下来，攒进页面清单。

**「页面清单」页**：列表里 ↑ ↓ 排序、✕ 移除；选择**页面布局**（居中堆叠 / 纵向靠左 760px / 横向排列）；整页预览；一键插入/复制整页（整页里同类组件的多个实例会自动用 `-1`、`-2` 序号类名避免互相干扰）。

插入规则：

- 原生 `.html` 编辑器：在光标处插入 `<style>` 块 + 标签；**若文档里已有同名规则（`.kw-btn {`）会自动改用 `.kw-btn-2` 等唯一类名**（三种格式与整页插入都会避让，再次插入整页时序号顺延）
- 原生 `.css/.scss/.less` 编辑器：只插入 CSS 规则
- 没有打开编辑器：新建未命名整页文档直接看效果（Tailwind 会带上 v4 CDN 脚本）
- Tailwind 输出：规范工具类（`bg-[..]`、`rounded-lg`、`px-[..] py-[..]`、`hover:brightness-[..]`、`bg-linear-to-br from-[..] to-[..]` 等）；卡片用子元素任意变体（`[&>h3]:text-base` 等）完整支持；开关/进度条/分割线/头像/导航栏暂不支持，会给出提示
- Vue 输出：静态 `<template>` + `<style scoped>` 单文件组件；插入目标是 `.vue` 文档时会并入已有的 `<template>` / `<style>`，不会叠出第二个 SFC 块

## 增加新关键词

只需要在 `src/shared/components.ts` 的 `components` 数组里加一条 `ComponentDef`：

- 参数类型：`color / text / textarea / number / select / toggle`，填了 `cssProp` 的会变成对应 CSS 声明
- `cssProp` 也可以是 CSS 自定义属性（如 `--kw-on`），配合 `extraCss` 里的 `var(--kw-on)` 实现伪元素、悬停、子元素等效果
- 条件输出：`skipValue`（值为 X 时不输出，如纯色不出 `background-image: none`）、`skipIf`（另一个参数为 X 时不输出，如渐变色只在选了渐变时生效）
- Tailwind：`tw` 给参数写专用映射（如 `hover:brightness-[..]`）；`twExtra` 附静态工具类（如子元素任意变体 `[&>h3]:text-base`）；`tailwindable: false` 表示不支持；`tailwindComplete: true` 表示 `extraCss` 已被完整覆盖
- HTML 模板里 `{{cls}}` 是最终类名，`{{key}}` 是参数值（自动 HTML 转义）
- 约定：主选择器自身的声明放 `baseCss` / 参数里，`extraCss` 只写主选择器以外的规则块（测试会检查主规则只出现一次）

面板列表、参数表单、预览、代码生成、整页组装会自动跟上。

## 目录

```
src/extension.ts          扩展宿主端：WebviewViewProvider、CSP、插入/复制/整页逻辑
src/shared/types.ts       参数/组件/页面 schema 类型
src/shared/components.ts  关键词组件注册表（14 个内置组件）
src/shared/generator.ts   generateCode：参数 → HTML/CSS/整页预览（支持唯一类名）
src/shared/formats.ts     Tailwind / Vue / 整页组装 格式化生成器
src/webview/main.ts       面板端：标签页、关键词网格、表单、Shadow DOM 预览、页面清单
media/webview.css         面板样式（跟随 VS Code 主题变量）
media/icon.svg            活动栏图标
tests/                    生成器与格式化单测（46 个）
examples/sample.html      手动试用页
.github/workflows/ci.yml  CI：typecheck + build + test
```

## 已知限制 / 后续方向

- 插入的代码是一次性快照，没有与面板的双向绑定（已用唯一类名避开重复插入冲突）
- 整页是平铺清单，不支持组件嵌套（做布局容器需要树形模型）
- Tailwind 输出暂不支持 开关/进度条/分割线/头像/导航栏 这 5 个组件（依赖伪元素，可用同样的 `tw` / `twExtra` 机制补）
- Vue 输出是静态片段，没有 props / 响应式
- webview 端暂无自动化测试；暂无 ESLint
