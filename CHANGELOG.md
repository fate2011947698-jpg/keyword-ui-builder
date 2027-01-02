# 更新日志

## 0.13.0 — 2027-01-02

- 页面模板（第二阶段·差异化的第一步）：
  - 3 套内置整页模板：登录页（居中卡片 + 输入框 + 记住我 + 登录按钮）、表单页（项目信息表单：输入 / 下拉 / 复选框 / 提交）、仪表盘（导航栏 + 响应式三列指标卡 + 数据表格 + 进度条）
  - 「页面清单」页签顶部新增「页面模板」区：一键载入（深拷贝 PageItem 树 + 应用模板布局；当前清单非空时需连点两次确认替换）
  - 新增共享模块 `src/shared/templates.ts`（PageTemplate + pageTemplates + getTemplate）；模板就是普通 PageItem 树，后续用户自定义模板无缝接入
- 单测 121 → 125；文档同步

## 0.12.0 — 2027-01-02

- 新输出格式「Vue 组件（带 props）」：
  - 所有参数提升为 `defineProps<{...}>`，面板当前参数即 `withDefaults` 默认值；文本参数 → 模板插值 / 属性绑定（`:placeholder`）；CSS 值参数 → `var(--kwp-<key>)` + 根元素 `:style` 绑定；`--kw-*` 自定义属性直接进 `:style`；开关参数绑定 `key ? '预置值' : 'none'`
  - 首批支持 6 个组件：按钮 / 输入框 / 标签 / 标题 / 段落 / 提示框（`ComponentDef.vueProps` 标记，逐步扩充）；不支持的组件与整页模式给出明确报错
  - 复用 native 生成器（新增 `propValue` 钩子）+ 哨兵替换；单组件插入 / 联动（kw-ui 标记块）同样支持 vue-props 格式
  - 组件页与整页页签的输出格式下拉都新增该选项（整页会明确提示暂不支持）
- 单测 113 → 121；文档同步

## 0.11.1 — 2027-01-02

- 文档修正（无代码改动）：README / ARCHITECTURE 过期组件数（14/19 → 23）、消息协议清单补 updateBlock / loadBlock / blockUpdated、.vscodeignore 忽略 .gitignore——刷新 Marketplace 页面展示的 README

## 0.11.0 — 2026-01-01

- 页面清单排序增强：
  - 拖拽排序（HTML5 DnD）：同层 / 跨层拖动；落点按指针在行内位置判定——容器行中间 = 放进容器末尾，靠上 / 靠下 = 插到该行前 / 后；带落点高亮（上下蓝线 / 容器高亮）；拒绝拖进自己的子树
  - 容器折叠 / 展开：有子元素的容器行左侧出现 ▾ / ▸ 按钮（折叠时名称后显示「（已折叠 N 项）」），折叠状态为内存态；角标仍统计嵌套总数
  - 原有 ↑ ↓ → ← ✕ 按钮保留（精确操作 / 无障碍）
- 单测 111 → 113（折叠展开、拖拽三落点与子树保护）；文档同步

## 0.10.0 — 2026-01-01

- 响应式断点（手机 <768 / 平板 ≥768 / 桌面 ≥1024，移动优先，对齐 Tailwind md / lg）：
  - 新参数类型 `responsive`（三档值 `{ mobile, tablet, desktop }`）；`ParamValues` 允许嵌套响应式值，旧标量值自动兼容为三档相同
  - 栅格「列数」默认 手机 1 / 平板 2 / 桌面 3；行「排列方向」默认 手机纵向堆叠 / 平板·桌面横向；区块「内边距」默认 12 / 20 / 20
  - 原生输出：基础规则写手机值 + `@media (min-width:768px)` / `(min-width:1024px)` 覆盖块（与上一档相同自动省略）；Tailwind 输出 `md:` / `lg:` 变体
  - 面板表单：响应式参数渲染 手机 / 平板 / 桌面 三个小下拉
- 预览宽度切换：实时预览与整页预览加「手机 / 平板 / 桌面」开关（375 / 768 / 1024px 画布，超宽横向滚动）；新纯函数 `flattenCssForWidth` 按模拟宽度拍平 @media
- 单测 105 → 111；文档同步

## 0.9.1 — 2026-01-01

- 修复没装 Vue 语言扩展时 `.vue` 文件被当成 plaintext，Vue 格式插入走了「单标记整块 SFC」而不是双标记并入
  - `.vue` 文档判定改为 `languageId === "vue" || 文件名以 .vue 结尾`（insertCode / insertPage 两处）
  - 单标记整块 SFC 仍是合法联动块（可「编辑光标处的块」），但双标记并入现在是 `.vue` 文件的默认行为
  - 注意：同一 `.vue` 文件里不要混用旧单标记整块与新的双标记块（标记不支持嵌套配对），建议删旧重插

## 0.9.0 — 2026-01-01

- 双向编辑 · 手动修改检测：
  - 联动块元数据新增内容指纹 h（空白规范化后的 FNV-1a 哈希）；parseBlocks 重算比对 → modified（无 h 的旧块视为未修改；缩进 / CRLF / 格式化不算修改）
  - 「编辑光标处的块」载入时横幅标注「已手动修改过」
  - 手动改过的块点「更新到编辑器」会弹确认：覆盖更新 / 对比差异 / 取消；「对比差异」用 vscode.diff 打开 当前 ↔ 更新后预览（kw-ui-diff 虚拟文档）；取消回执显示「已取消更新」；更新成功后指纹刷新、modified 复位
- Vue 联动（.vue 双标记）：
  - `.vue` 文档里以 Vue 格式插入（组件/整页）不再是一次性并入：template 里放 `<!-- kw-ui:begin … -->…<!-- kw-ui:end -->`，`<style scoped>` 里配套 `/* kw-ui:cssbegin <sid> */ … /* kw-ui:cssend */`；空 .vue 文件插入带双标记的整块 SFC 骨架
  - parseBlocks 识别 vueMerge 块并关联伴随 CSS 区；指纹 = html 指纹 + `:` + css 指纹；更新时一次 WorkspaceEdit 同时替换两处；vueMerge 块固定 Vue 格式
  - 新增共享函数 composeVueDoc / parseVueCssRegions / buildBlockUpdateEdits / applyRangeEdits
- 单测 98 → 105；文档同步

## 0.8.1 — 2026-12-31

- 修复首次插入无法联动编辑：
  - 根因：扩展刚激活时 `lastEditor` 未初始化，面板拿到焦点后 `activeTextEditor` 为空 → `pickEditor()` 返回 undefined → 第一次插入总走「新建预览文档」分支，而该分支不带联动标记；新建文档成为活跃编辑器后，第二块开始才带标记
  - 修复：激活 / 面板打开时初始化 `lastEditor`，`pickEditor` 兜底 `visibleTextEditors`；无编辑器时新建的未命名文档也放入带标记的联动块（组件与整页统一走 `composeBlock`）
- README / ARCHITECTURE 同步（无编辑器新建不再是一次性快照）；单测 97 → 98（首个块在 offset 0 的回归测试）

## 0.8.0 — 2026-12-30

- 双向绑定（联动编辑）：
  - 插入到编辑器的块带 `kw-ui:begin/end` 注释标记（元数据 base64url 编进标记里；`.css` 文件用 `/* */` 标记）
  - 新命令「关键词 UI: 编辑光标处的块」（命令面板 / 编辑器右键菜单）：把光标所在的块加载回面板，调完参数点「更新到编辑器」只替换该块范围（一次撤销可回退）；整页块同样支持
  - 面板新增联动横幅（正在编辑的块 / 更新 / 断开）；组件联动时切换关键词自动退出联动；面板打开时 ready 握手补发排队的块
  - 新增共享模块 `src/shared/linked.ts`：encodeMeta / decodeMeta / composeBlock / parseBlocks / findBlockAt / regenerateBlock
  - 更新时类名避让基于「块外文本」，整块重新生成、sid 不变
  - 范围：`.vue` 并入与无编辑器新建的预览文档暂不支持联动（仍是一次性快照）
- 单测 85 → 97（linked 10 个 + webview 联动 2 个）；文档同步

## 0.7.0 — 2026-12-30

- 整页支持嵌套（树形模型）：
  - `PageItem.children[]` 递归同构；`ComponentDef.container` 标记容器；容器模板用 `{{children}}` 占位
  - 新增 4 个布局容器组件：行（flex 横排）、列（flex 纵排）、栅格（grid 等分列）、区块（背景/圆角/最大宽度/内边距）——共 23 个组件，全部三格式
  - `generatePage` / `formatPage` / `toTailwindHtml` 递归生成；类名按基类各自避让，嵌套层级同样处理；非容器组件的 children 被忽略
  - webview 页面清单改为树：每行 ↑ ↓ →（缩进到上一个容器）←（取消缩进）✕；角标统计含嵌套；旧状态自动兼容
  - 扩展端 `insertPage` 改用递归 `sanitizePageItems` 校验
  - `twUtility` 补 flex-direction / flex-wrap / max-width / min-height，display 支持 grid
- 单测 77 → 85；文档同步

## 0.6.0 — 2026-12-30

- webview 面板可测试化：`src/webview/main.ts` 拆为 `app.ts`（导出 `initApp()`）+ 2 行入口 `main.ts`
- 新增 `tests/webview.test.ts`：jsdom 环境下 11 个面板集成测试（关键词搜索/分组、表单联动防抖、格式切换、重置参数、配色主题、页面清单增删排序清空、postMessage 协议、状态持久化与恢复）
- 引入 oxlint（Rust 写的 ESLint 兼容 linter，原生支持 TS 7；typescript-eslint 目前仅支持 TS <6.1）：`npm run lint`（`--deny-warnings`）
- CI 与发布 workflow 增加 lint 步骤
- 单测 66 → 77

## 0.5.0 — 2026-12-30

- 面板体验增强：
  - 关键词搜索框 + 按分组显示（基础与表单 / 排版 / 反馈与提示 / 展示）
  - 「重置参数」按钮：恢复当前组件默认值
  - 「套用配色主题」：6 套配色（默认蓝 / 翡翠绿 / 紫罗兰 / 落日橙 / 玫红 / 暗夜）一键替换当前组件的颜色参数
- 新增 `src/shared/themes.ts`（ThemeRole 角色体系 + applyTheme）；`ComponentDef` 新增 `group` / `themeRoles`
- 单测 60 → 66（主题合法性、applyTheme、颜色参数映射完整性、分组完整性）

## 0.4.0 — 2026-12-30

- 新增 5 个关键词组件（共 19 个）：
  - 下拉框：原生 `<select>`，三个选项文字可改，聚焦边框色
  - 复选框：`label + input`，`accent-color` 勾选色、间距
  - 链接：href / 颜色 / 字号 / 字重、悬停下划线（可勾选始终下划线）
  - 表格：3 列 ×（表头 + 2 行数据），表头背景/文字色、边框色、圆角、宽度
  - 气泡提示：`data-tip` + `::after` 伪元素，悬停显示气泡
- 全部组件原生 / Tailwind / Vue 三格式；Tailwind 用 `[&_th]:…`、`after:…` 等任意变体表达
- `twUtility` 补 text-decoration / gap / border-collapse / border-spacing 映射
- 单测 53 → 60

## 0.3.0 — 2026-12-30

- 补全全部组件的 Tailwind 支持（14/14）：
  - 开关：`before:` 伪元素 + `checked:` / `checked:before:` 状态变体
  - 进度条：外层任意变体 `[&>div]:w-[60%]` 控制内层进度条
  - 分割线：`border-t-[Npx]` / `w-full` / `mx-auto my-[16px]`（依赖 Preflight 的 border 重置）
  - 头像：`w-[48px] h-[48px]`、`rounded-full`、`inline-flex items-center justify-center`
  - 导航栏：`[&>span:first-child]:…` / `[&_a]:…` 子元素变体
- 新增 `ComponentDef.twHtml`（Tailwind 专用 HTML 模板）；`twUtility` 补 items-*/justify-*/select-none/position/overflow/appearance/border-t-width/w-full/mx-auto 等映射；Tailwind 模式跳过含 var() 的 base 声明
- 修复 justify-content: space-between 映射成 `justify-between`
- 单测 47 → 53

## 0.2.4 — 2026-12-29

- 补齐 Marketplace 元信息：128×128 图标（`media/icon.png`）、`keywords`、分类改为 Snippets / Education / Other、`galleryBanner`、更完整的 `description`
- 首次发布 0.2.3 后由 Release 触发的 Trusted Publishing 自动发布（GitHub OIDC，无 PAT）

## 0.2.3 — 2026-12-29

- 声明 `capabilities.untrustedWorkspaces.supported: true`：在受限模式（未信任工作区，例如只打开一个单独的 .html 文件）下也显示「关键词 UI」面板并可用（插件不执行任何工作区代码）

## 0.2.2 — 2026-12-29

- 整页容器类名 `.kw-page` 参与唯一避让：往同一文档再插一页时改用 `.kw-page-2`，不再出现两份冲突的容器规则
- README 增加真实界面截图（`docs/images/`）；安装说明指向最新 Release

## 0.2.1 — 2026-12-29

- Tailwind 支持卡片：子元素样式用任意变体（`[&>h3]:text-base`、`[&>p]:leading-[1.6]` 等），悬停上浮映射 `hover:-translate-y-1`，渐变映射 `bg-linear-to-br from-.. to-..`；整页 Tailwind 可正常包含卡片
- Tailwind 输入框补 `focus:outline-none`（对应原生 `outline: none`）
- 避让统一：唯一类名选择提到三种格式共用入口；`generatePage` / `formatPage` 接收已有文档文本，再次插入整页时序号顺延（kw-btn-1 → kw-btn-2 …）
- 插入到 .vue 文档时并入已有 `<template>` / `<style>`（纯函数 `planVueInsertion`），连插两次不会叠出两个 SFC 块
- 修复：Tailwind 类名串不再走 HTML 转义（`[&>h3]` 不会被写成 `[&amp;&gt;h3]`，否则 Tailwind 扫不到候选类），仅转义双引号
- 单测 37 → 46 个

## 0.2.0 — 2026-12-29

打磨版：清理生成冗余、提升 Tailwind 输出质量、补排版组件与页面布局。

- 生成代码去冗余：`extraCss` 不再重复定义主选择器；纯色背景时不再输出 `background-image: none` 和无用的 `--kw-grad-*` 变量（新增 `skipValue` / `skipIf` 参数机制）
- Tailwind 输出质量：常见值映射为规范工具类（`font-semibold`、`text-sm`、`rounded-lg`、`px-[..] py-[..]`、`mb-[..]` 等）；按钮/输入框的悬停、聚焦、过渡映射为 `hover:` / `focus:` / `transition` 变体；渐变背景映射为 `bg-linear-to-* from-[..] to-[..]`；整页 CDN 升级为 Tailwind v4 浏览器版
- 插入避让：插入原生 HTML/CSS 时若当前文档已存在同名类规则，自动改用 `.kw-btn-2` 等唯一类名
- 新增「标题 / 段落 / 间距」三个排版组件（共 14 个关键词）
- 整页新增「页面布局」：居中堆叠 / 纵向靠左（最大 760px）/ 横向排列
- 工程：`package.json` 启用 `"type": "module"`（扩展产物改为 `dist/extension.cjs`），
  新增 LICENSE (MIT)、CHANGELOG、`.vscodeignore`、GitHub Actions CI；Vue 选项如实改名为「Vue 单文件组件（静态）」

## 0.1.0 — 2026-12-29

- 新增 7 个关键词组件：开关 / 滑块 / 进度条 / 提示框 / 分割线 / 头像 / 导航栏
- 样式增强：按钮/卡片悬停变亮与上浮、输入框聚焦边框、过渡动画、渐变背景
- 新增输出格式：Tailwind CSS 工具类、Vue SFC
- 新增「页面清单」标签页：加入/排序/移除组件，生成整页 HTML（唯一类名防冲突）
- 单测从 10 个扩到 27 个

## 0.0.1 — 2026-12-29

- 首个基准版本：4 个关键词组件（按钮 / 输入框 / 卡片 / 标签）、参数表单、实时预览、插入到编辑器
