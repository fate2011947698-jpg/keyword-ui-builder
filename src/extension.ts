import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import { getComponent } from './shared/components.ts';
import { formatPage, planVueInsertion, sanitizePageItems } from './shared/formats.ts';
import {
  applyRangeEdits,
  buildBlockUpdateEdits,
  composeBlock,
  composeVueDoc,
  findBlockAt,
  parseBlocks,
  type BlockSpec,
  type LinkedMeta,
} from './shared/linked.ts';
import type { OutputFormat, PageLayout, ParamValues } from './shared/types.ts';

export function activate(context: vscode.ExtensionContext): void {
  const provider = new PanelProvider(context.extensionUri);
  // 激活时已有编辑器打开的话先记下来：onDidChangeActiveTextEditor 只在激活之后才会触发
  if (vscode.window.activeTextEditor) provider.lastEditor = vscode.window.activeTextEditor;

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('keywordUi.panel', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('keywordUi.open', () => {
      void vscode.commands.executeCommand('keywordUi.panel.focus');
    }),
    vscode.commands.registerCommand('keywordUi.editBlock', () => {
      provider.editBlockAtCursor();
    }),
    // 「对比差异」用的虚拟文档：内容由 provider 按 uri 提供
    vscode.workspace.registerTextDocumentContentProvider('kw-ui-diff', {
      provideTextDocumentContent: (uri) => provider.getDiffContent(uri),
    }),
    // 记住最后一个活跃的文本编辑器：焦点进到侧边栏面板后 activeTextEditor 可能变 undefined
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) provider.lastEditor = editor;
    }),
  );
}

export function deactivate(): void {}

interface PanelMessage {
  type?: string;
  componentId?: string;
  values?: ParamValues;
  format?: string;
  layout?: string;
  items?: unknown;
  text?: string;
}

const STYLE_LANGS = new Set(['css', 'scss', 'less']);

/** 是否把它当作 .vue 文档：装了 Vue 语言扩展时 languageId 是 vue；没装时按 .vue 文件名兜底 */
function isVueDocument(doc: vscode.TextDocument): boolean {
  return doc.languageId === 'vue' || /\.vue$/i.test(doc.fileName);
}

function parseFormat(raw: unknown): OutputFormat {
  return raw === 'tailwind' || raw === 'vue' || raw === 'vue-props' ? raw : 'html';
}

function parseLayout(raw: unknown): PageLayout {
  return raw === 'column' || raw === 'row' ? raw : 'stack';
}

function formatLabel(format: OutputFormat): string {
  if (format === 'tailwind') return 'Tailwind';
  if (format === 'vue') return 'Vue';
  if (format === 'vue-props') return 'Vue props';
  return '原生';
}

function newSid(): string {
  return crypto.randomBytes(4).toString('hex');
}

class PanelProvider implements vscode.WebviewViewProvider {
  lastEditor: vscode.TextEditor | undefined;
  private view: vscode.WebviewView | undefined;
  /** 当前联动编辑的块所在文档与块 id */
  private linkedUri: vscode.Uri | undefined;
  private linkedSid: string | undefined;
  /** 面板还没初始化时要补发的 loadBlock */
  private pendingLoad: { meta: LinkedMeta; modified: boolean } | undefined;
  /** 「对比差异」虚拟文档内容 */
  private diffContents = new Map<string, string>();
  private diffSeq = 0;

  constructor(private readonly extensionUri: vscode.Uri) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    if (!this.lastEditor && vscode.window.activeTextEditor) {
      this.lastEditor = vscode.window.activeTextEditor;
    }
    const webview = webviewView.webview;
    webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, 'dist'),
        vscode.Uri.joinPath(this.extensionUri, 'media'),
      ],
    };
    webview.html = this.buildHtml(webview);

    webview.onDidReceiveMessage((raw: unknown) => {
      if (typeof raw !== 'object' || raw === null) return;
      const msg = raw as PanelMessage;
      if (msg.type === 'ready') {
        // webview 初始化完成：补发之前排队的 loadBlock
        if (this.pendingLoad) {
          void webview.postMessage({
            type: 'loadBlock',
            meta: this.pendingLoad.meta,
            modified: this.pendingLoad.modified,
          });
          this.pendingLoad = undefined;
        }
      } else if (msg.type === 'insertCode' && typeof msg.componentId === 'string') {
        void this.insertCode(msg.componentId, msg.values ?? {}, parseFormat(msg.format));
      } else if (msg.type === 'insertPage' && Array.isArray(msg.items)) {
        void this.insertPage(msg.items, parseFormat(msg.format), parseLayout(msg.layout));
      } else if (msg.type === 'updateBlock') {
        void this.updateBlock(msg);
      } else if (msg.type === 'copyCode' && typeof msg.text === 'string') {
        void vscode.env.clipboard.writeText(msg.text).then(() => {
          vscode.window.setStatusBarMessage('关键词 UI：代码已复制到剪贴板', 2000);
        });
      }
    });
  }

  /** 命令入口：把光标所在的联动块加载回面板（联动编辑） */
  editBlockAtCursor(): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showInformationMessage('关键词 UI：请先在编辑器里把光标放到联动块内再执行命令');
      return;
    }
    const doc = editor.document;
    const blocks = parseBlocks(doc.getText());
    const block = findBlockAt(blocks, doc.offsetAt(editor.selection.active));
    if (!block) {
      vscode.window.showWarningMessage(
        '关键词 UI：光标不在联动块里——把光标放进已插入的块（<!-- kw-ui:begin … --> 到 <!-- kw-ui:end --> 之间）再试',
      );
      return;
    }
    this.linkedUri = doc.uri;
    this.linkedSid = block.meta.sid;
    if (this.view) {
      void this.view.webview.postMessage({ type: 'loadBlock', meta: block.meta, modified: block.modified });
    } else {
      this.pendingLoad = { meta: block.meta, modified: block.modified };
    }
    void vscode.commands.executeCommand('keywordUi.panel.focus');
  }

  /** 面板点「更新到编辑器」：按新参数重新生成块内容，只替换该块所在范围 */
  private async updateBlock(msg: PanelMessage): Promise<void> {
    const post = (ok: boolean, extra?: { error?: string; canceled?: boolean }) =>
      this.view?.webview.postMessage({ type: 'blockUpdated', ok, ...extra });

    if (!this.linkedUri || !this.linkedSid) {
      post(false, { error: '还没有关联的块，请用「编辑光标处的块」命令重新选择' });
      return;
    }
    const doc = vscode.workspace.textDocuments.find(
      (d) => d.uri.toString() === this.linkedUri?.toString(),
    );
    if (!doc) {
      post(false, { error: '联动块所在的原文档已关闭' });
      return;
    }
    const text = doc.getText();
    const block = parseBlocks(text).find((b) => b.meta.sid === this.linkedSid);
    if (!block) {
      post(false, { error: '联动块已被修改或删除' });
      return;
    }

    const newMeta: LinkedMeta = { ...block.meta };
    if (block.meta.kind === 'component') {
      if (typeof msg.componentId !== 'string' || !getComponent(msg.componentId)) {
        post(false, { error: '组件无效' });
        return;
      }
      newMeta.componentId = msg.componentId;
      newMeta.values = msg.values ?? {};
      newMeta.format = parseFormat(msg.format);
    } else {
      const items = sanitizePageItems(msg.items);
      if (items.length === 0) {
        post(false, { error: '页面清单为空' });
        return;
      }
      newMeta.items = items;
      newMeta.format = parseFormat(msg.format);
      newMeta.layout = parseLayout(msg.layout);
    }
    // .vue 双标记块固定是 Vue 模板片段，不接受其它格式
    if (newMeta.vueMerge) newMeta.format = 'vue';

    const edits = buildBlockUpdateEdits(text, block, newMeta);
    if (!edits) {
      post(false, { error: '生成代码失败' });
      return;
    }

    // 块被手动修改过：先确认（可打开差异视图对比）
    if (block.modified) {
      const choice = await vscode.window.showWarningMessage(
        '这个联动块被手动修改过，继续更新会覆盖你的手动修改。',
        { modal: true },
        '覆盖更新',
        '对比差异',
      );
      if (choice === undefined) {
        post(false, { canceled: true });
        return;
      }
      if (choice === '对比差异') {
        this.openBlockDiff(doc, applyRangeEdits(text, edits));
        post(false, { canceled: true });
        return;
      }
    }

    const wsEdit = new vscode.WorkspaceEdit();
    for (const e of edits) {
      wsEdit.replace(doc.uri, new vscode.Range(doc.positionAt(e.start), doc.positionAt(e.end)), e.text);
    }
    const ok = await vscode.workspace.applyEdit(wsEdit);
    if (ok) vscode.window.setStatusBarMessage('关键词 UI：已更新联动块', 2500);
    post(ok, ok ? undefined : { error: '应用编辑失败' });
  }

  /** 「对比差异」虚拟文档的内容提供者 */
  getDiffContent(uri: vscode.Uri): string {
    return this.diffContents.get(uri.toString()) ?? '';
  }

  private openBlockDiff(doc: vscode.TextDocument, updatedText: string): void {
    const ext = doc.uri.path.includes('.') ? (doc.uri.path.split('.').pop() ?? 'txt') : 'txt';
    const uri = vscode.Uri.parse(`kw-ui-diff:/block-${++this.diffSeq}.${ext}`);
    this.diffContents.set(uri.toString(), updatedText);
    void vscode.commands.executeCommand('vscode.diff', doc.uri, uri, '联动块：当前 ↔ 更新后（未保存）');
  }

  /** 取当前应插入的编辑器：面板持有焦点时 activeTextEditor 可能为空，退回上一次活跃的编辑器 */
  private pickEditor(): vscode.TextEditor | undefined {
    let editor = vscode.window.activeTextEditor ?? this.lastEditor;
    // 最后兜底：当前可见的文本编辑器（首次激活且面板抢走焦点时 lastEditor 可能是空的）
    if (!editor) editor = vscode.window.visibleTextEditors.find((e) => !e.document.isClosed);
    if (editor?.document.isClosed) editor = undefined;
    return editor;
  }

  private async openUntitled(language: string, content: string): Promise<void> {
    const doc = await vscode.workspace.openTextDocument({ language, content });
    await vscode.window.showTextDocument(doc);
  }

  private async insertCode(
    componentId: string,
    values: ParamValues,
    format: OutputFormat,
  ): Promise<void> {
    const def = getComponent(componentId);
    if (!def) {
      vscode.window.showErrorMessage(`关键词 UI：未知组件 "${componentId}"`);
      return;
    }

    const editor = this.pickEditor();
    const isStyleDoc = editor !== undefined && STYLE_LANGS.has(editor.document.languageId);

    if (format === 'tailwind' && isStyleDoc) {
      vscode.window.showWarningMessage(
        '关键词 UI：Tailwind 输出是 class 工具类，没有 CSS 规则可插；请在 HTML 等文件里插入，或切回原生格式',
      );
      return;
    }

    // 目标是 .vue 文档 + Vue 格式：双标记并入（template 片段 + style 伴随区），同样可联动
    if (editor && format === 'vue' && isVueDocument(editor.document)) {
      const meta: LinkedMeta = {
        v: 1,
        sid: newSid(),
        kind: 'component',
        format: 'vue',
        vueMerge: true,
        componentId,
        values,
      };
      const parts = composeVueDoc(meta, editor.document.getText());
      if (!parts) {
        vscode.window.showWarningMessage('关键词 UI：生成 Vue 组件失败');
        return;
      }
      const ok = await this.insertIntoVueDoc(editor, parts.htmlBlock, parts.cssBlock, parts.fullSfc);
      if (ok) {
        vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}（Vue 联动块）`, 2500);
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    // 统一生成带标记的联动块（之后可「编辑光标处的块」回来改）；没有打开编辑器时新建未命名文档放这个块
    const spec: BlockSpec = {
      kind: 'component',
      sid: newSid(),
      componentId,
      values,
      format,
      cssOnly: format === 'html' && isStyleDoc,
    };

    if (!editor) {
      const content = composeBlock(spec, '');
      if (content === null) {
        vscode.window.showWarningMessage('关键词 UI：生成代码失败');
        return;
      }
      await this.openUntitled(format === 'vue' ? 'vue' : 'html', content);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建「${def.name}」联动块文档`, 2500);
      return;
    }

    const text = composeBlock(spec, editor.document.getText());
    if (text === null) {
      vscode.window.showWarningMessage('关键词 UI：生成代码失败');
      return;
    }
    const ok = await editor.edit((eb) => eb.insert(editor.selection.active, text));
    if (ok) {
      const suffix = format === 'html' ? '' : `（${formatLabel(format)}）`;
      vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}${suffix}`, 2500);
    } else {
      vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
    }
  }

  /** 往 .vue 文档里插入组件/整页：并入已有 <template> / <style>，没有骨架时插入整块 SFC */
  private async insertIntoVueDoc(
    editor: vscode.TextEditor,
    html: string,
    css: string,
    fallbackSfc: string,
  ): Promise<boolean> {
    const doc = editor.document;
    const edits = planVueInsertion(
      doc.getText(),
      html,
      css,
      fallbackSfc,
      doc.offsetAt(editor.selection.active),
    );
    return editor.edit((eb) => {
      for (const e of edits) {
        eb.insert(doc.positionAt(e.offset), e.text);
      }
    });
  }

  private async insertPage(rawItems: unknown, format: OutputFormat, layout: PageLayout): Promise<void> {
    const items = sanitizePageItems(rawItems);
    if (items.length === 0) {
      vscode.window.showWarningMessage('关键词 UI：页面清单为空');
      return;
    }

    if (format === 'vue-props') {
      const out = formatPage(items, format, layout);
      vscode.window.showWarningMessage(`关键词 UI：${out.error ?? '整页模式暂不支持该格式'}`);
      return;
    }

    const editor = this.pickEditor();
    const isStyleDoc = editor !== undefined && STYLE_LANGS.has(editor.document.languageId);

    // .vue 文档 + Vue 格式：双标记并入，同样可联动
    if (editor && format === 'vue' && isVueDocument(editor.document)) {
      const meta: LinkedMeta = {
        v: 1,
        sid: newSid(),
        kind: 'page',
        format: 'vue',
        vueMerge: true,
        items,
        layout,
      };
      const parts = composeVueDoc(meta, editor.document.getText());
      if (!parts) {
        vscode.window.showWarningMessage('关键词 UI：生成 Vue 整页失败');
        return;
      }
      const ok = await this.insertIntoVueDoc(editor, parts.htmlBlock, parts.cssBlock, parts.fullSfc);
      if (ok) {
        vscode.window.setStatusBarMessage(`关键词 UI：已插入整页（${items.length} 个组件，Vue 联动块）`, 2000);
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    // 统一生成带标记的整页联动块；没有编辑器时新建未命名文档放这个块
    const spec: BlockSpec = {
      kind: 'page',
      sid: newSid(),
      items,
      format,
      layout,
      cssOnly: format === 'html' && isStyleDoc,
    };

    if (!editor) {
      const content = composeBlock(spec, '');
      if (content === null) {
        vscode.window.showWarningMessage('关键词 UI：生成页面代码失败');
        return;
      }
      await this.openUntitled(format === 'vue' ? 'vue' : 'html', content);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建整页联动块文档（${items.length} 个组件）`, 2500);
      return;
    }

    const text = composeBlock(spec, editor.document.getText());
    if (text === null) {
      vscode.window.showWarningMessage('关键词 UI：生成页面代码失败');
      return;
    }
    const ok = await editor.edit((eb) => eb.insert(editor.selection.active, text));
    if (ok) {
      vscode.window.setStatusBarMessage(
        `关键词 UI：已插入整页（${items.length} 个组件，${formatLabel(format)}）`,
        2000,
      );
    } else {
      vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
    }
  }

  private buildHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('base64');
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js'),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'webview.css'),
    );
    const csp = [
      `default-src 'none'`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
    ].join('; ');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
  <title>关键词面板</title>
</head>
<body>
  <div id="app"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}
