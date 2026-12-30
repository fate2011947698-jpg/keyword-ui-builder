# 贡献指南

欢迎提 Issue 和 PR！这个项目很小，流程不复杂，按下面来就行。

## 环境

- Node **22.6+**（`npm test` 用 Node 原生类型擦除直接跑 `.ts` 测试）
- VS Code 1.122+
- 国内网络如果 `npm install` 卡住，加镜像：`npm install --registry=https://registry.npmmirror.com`

## 常用命令

```bash
npm install
npm run build        # 构建 dist/extension.cjs 和 dist/webview.js
npm run watch        # 监听改动自动重建
npm run typecheck    # tsc --noEmit
npm run lint         # oxlint（warning 也算失败）
npm test             # node --test 跑全部单测（含 jsdom 的 webview 测试）
```

本地调试扩展：VS Code 打开本目录按 **F5**，或命令行

```bash
code --extensionDevelopmentPath="<本仓库路径>"
```

改了 `src/` 之后要 `npm run build`，然后在开发宿主窗口 `Ctrl+Shift+P` → `Developer: Reload Window`。

## 提交 PR 前

1. `npm run typecheck` 0 错、`npm run lint` 0 警告
2. `npm test` 全绿
3. `npm run build` 成功
4. 改动了生成逻辑 / 组件定义，请顺手补或改单测
5. 改了对外行为，在 `CHANGELOG.md` 的 `Unreleased`（或最新版本）里记一笔

CI 会自动跑 typecheck + build + test。

## 加一个新关键词组件

只需要改 `src/shared/components.ts`（详见 `docs/ARCHITECTURE.md`）：

1. 在 `components` 数组里加一条 `ComponentDef`：`id`、`name`、`className`、`params`、`defaults`、`html`（类名用 `{{cls}}` 占位）、`baseCss`、`extraCss`（只写主选择器以外的规则）
2. 需要伪元素 / 悬停等效果：参数映射到自定义属性（`cssProp: '--kw-xxx'`），`extraCss` 里 `var(--kw-xxx)`
3. 想要支持 Tailwind：给参数写 `tw` 回调、给子元素样式写 `twExtra`；实在表达不了的设 `tailwindable: false`
4. 跑 `npm test`——全组件冒烟测试会自动覆盖新组件的三种格式

## 提交信息

参考 `git log` 里的风格：`feat: / fix: / docs: / chore:` 前缀 + 中文描述即可。

## 发现问题？

开 Issue 时请带上：VS Code 版本、插件版本、复现步骤、生成出来的代码（或截图）。
