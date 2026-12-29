# 关键词 UI 搭建器

VS Code 插件：用前端关键词代替手写代码。侧边栏面板里选组件（按钮 / 输入框 / 卡片 / 标签），用表单调 CSS 参数，实时预览，一键把生成的原生 HTML+CSS 插入编辑器。

## 开发

```bash
npm install
npm run build        # 构建 dist/extension.js 和 dist/webview.js
npm run watch        # 监听改动自动重建
npm run typecheck    # tsc --noEmit
npm test             # 生成器单测（node --test）
```

调试运行：

- 用 VS Code 打开本项目目录，按 **F5**（选择「运行扩展」）启动开发宿主窗口
- 或者命令行直接开窗：`code --extensionDevelopmentPath="D:\DATA\Projects\keyword-ui-builder"`

在开发宿主窗口里点活动栏的「关键词 UI」图标打开面板。

## 使用

1. 点活动栏「关键词 UI」→ 侧边栏出现面板
2. 在关键词网格里选一个组件，改下面表单里的参数，预览区实时变化
3. 点「插入到编辑器」：
   - 当前编辑器是 `.html`：在光标处插入 `<style>` 块 + HTML 标签
   - 当前编辑器是 `.css` / `.scss` / `.less`：只插入 CSS 规则
   - 没有打开编辑器：新建一个未命名整页 HTML 预览文档
4. 点「复制代码」把 CSS+HTML 复制到剪贴板

## 增加新关键词

只需要在 `src/shared/components.ts` 的 `components` 数组里加一条 `ComponentDef`：
关键词名、类名、参数定义（`color / text / textarea / number / select / toggle`，填 `cssProp` 的会变成对应 CSS 声明）、HTML 模板（`{{key}}` 占位符）、默认值。面板列表、参数表单、预览、代码生成会自动跟上。

## 目录

```
src/extension.ts          扩展宿主端：WebviewViewProvider、CSP、插入/复制逻辑
src/shared/types.ts       参数/组件 schema 类型
src/shared/components.ts  关键词组件注册表（4 个内置组件）
src/shared/generator.ts   generateCode：参数 → HTML/CSS/整页预览
src/webview/main.ts       面板端：关键词网格、参数表单、Shadow DOM 预览、代码输出
media/webview.css         面板样式（跟随 VS Code 主题变量）
media/icon.svg            活动栏图标
tests/generator.test.ts   生成器单测
```
