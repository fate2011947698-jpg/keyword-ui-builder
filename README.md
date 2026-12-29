# 关键词 UI 搭建器

VS Code 插件：用前端关键词代替手写代码。侧边栏面板里选组件、用表单调 CSS 参数、实时预览、一键生成代码——支持**原生 HTML+CSS / Tailwind CSS / Vue 组件**三种输出，还能把多个组件拼成整页。

## 内置关键词（11 个）

按钮、输入框、卡片、标签、开关、滑块、进度条、提示框、分割线、头像、导航栏。

样式能力：悬停变亮/上浮、过渡动画、聚焦边框、渐变背景、阴影/边框开关等。

## 开发

```bash
npm install
npm run build        # 构建 dist/extension.js 和 dist/webview.js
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

**「页面清单」页**：列表里 ↑ ↓ 排序、✕ 移除；整页预览；一键插入/复制整页（整页里同类组件的多个实例会自动用 `-1`、`-2` 序号类名避免互相干扰）。

插入规则：

- 原生 `.html` 编辑器：在光标处插入 `<style>` 块 + 标签
- 原生 `.css/.scss/.less` 编辑器：只插入 CSS 规则
- 没有打开编辑器：新建未命名整页文档直接看效果（Tailwind 会带上 CDN 脚本）
- Vue 输出：插入 `<template>` + `<style scoped>` 单文件组件
- Tailwind 输出：插入带工具类的 HTML（卡片/开关/进度条等依赖伪元素、子元素的组件不支持，会给出提示）

## 增加新关键词

只需要在 `src/shared/components.ts` 的 `components` 数组里加一条 `ComponentDef`：

- 参数类型：`color / text / textarea / number / select / toggle`，填了 `cssProp` 的会变成对应 CSS 声明
- `cssProp` 也可以是 CSS 自定义属性（如 `--kw-on`），配合 `extraCss` 里的 `var(--kw-on)` 实现伪元素、悬停、子元素等效果
- HTML 模板里 `{{cls}}` 是最终类名，`{{key}}` 是参数值（自动 HTML 转义）
- `extraCss` 里同样用 `{{cls}}` 引用最终类名；依赖伪元素/子元素的组件标 `tailwindable: false`

面板列表、参数表单、预览、代码生成、整页组装会自动跟上。

## 目录

```
src/extension.ts          扩展宿主端：WebviewViewProvider、CSP、插入/复制/整页逻辑
src/shared/types.ts       参数/组件/页面 schema 类型
src/shared/components.ts  关键词组件注册表（11 个内置组件）
src/shared/generator.ts   generateCode：参数 → HTML/CSS/整页预览（支持唯一类名）
src/shared/formats.ts     Tailwind / Vue / 整页组装 格式化生成器
src/webview/main.ts       面板端：标签页、关键词网格、表单、Shadow DOM 预览、页面清单
media/webview.css         面板样式（跟随 VS Code 主题变量）
media/icon.svg            活动栏图标
tests/                    生成器与格式化单测
examples/sample.html      手动试用页
```
