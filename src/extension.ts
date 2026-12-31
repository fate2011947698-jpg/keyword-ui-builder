import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import { generateCode } from './shared/generator.ts';
import { getComponent } from './shared/components.ts';
import {
  formatComponent,
  formatPage,
  generatePage,
  pickUniqueClassName,
  planVueInsertion,
  sanitizePageItems,
  TAILWIND_CDN,
} from './shared/formats.ts';
import {
  composeBlock,
  findBlockAt,
  parseBlocks,
  regenerateBlock,
  type BlockSpec,
  type LinkedMeta,
} from './shared/linked.ts';
import type { OutputFormat, PageLayout, ParamValues } from './shared/types.ts';

export function activate(context: vscode.ExtensionContext): void {
  const provider = new PanelProvider(context.extensionUri);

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

function parseFormat(raw: unknown): OutputFormat {
  return raw === 'tailwind' || raw === 'vue' ? raw : 'html';
}

function parseLayout(raw: unknown): PageLayout {
  return raw === 'column' || raw === 'row' ? raw : 'stack';
}

function formatLabel(format: OutputFormat): string {
  if (format === 'tailwind') return 'Tailwind';
  if (format === 'vue') return 'Vue';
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
  private pendingLoad: LinkedMeta | undefined;

  constructor(private readonly extensionUri: vscode.Uri) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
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
          void webview.postMessage({ type: 'loadBlock', meta: this.pendingLoad });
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
      void this.view.webview.postMessage({ type: 'loadBlock', meta: block.meta });
    } else {
      this.pendingLoad = block.meta;
    }
    void vscode.commands.executeCommand('keywordUi.panel.focus');
  }

  /** 面板点「更新到编辑器」：按新参数重新生成块内容，只替换该块所在范围 */
  private async updateBlock(msg: PanelMessage): Promise<void> {
    const post = (ok: boolean, error?: string) =>
      this.view?.webview.postMessage({ type: 'blockUpdated', ok, error });

    if (!this.linkedUri || !this.linkedSid) {
      post(false, '还没有关联的块，请用「编辑光标处的块」命令重新选择');
      return;
    }
    const doc = vscode.workspace.textDocuments.find(
      (d) => d.uri.toString() === this.linkedUri?.toString(),
    );
    if (!doc) {
      post(false, '联动块所在的原文档已关闭');
      return;
    }
    const text = doc.getText();
    const block = parseBlocks(text).find((b) => b.meta.sid === this.linkedSid);
    if (!block) {
      post(false, '联动块已被修改或删除');
      return;
    }

    const newMeta: LinkedMeta = { ...block.meta };
    if (block.meta.kind === 'component') {
      if (typeof msg.componentId !== 'string' || !getComponent(msg.componentId)) {
        post(false, '组件无效');
        return;
      }
      newMeta.componentId = msg.componentId;
      newMeta.values = msg.values ?? {};
      newMeta.format = parseFormat(msg.format);
    } else {
      const items = sanitizePageItems(msg.items);
      if (items.length === 0) {
        post(false, '页面清单为空');
        return;
      }
      newMeta.items = items;
      newMeta.format = parseFormat(msg.format);
      newMeta.layout = parseLayout(msg.layout);
    }

    // 类名避让只针对块外内容：旧块整体会被替换掉
    const outsideText = text.slice(0, block.start) + text.slice(block.end);
    const newText = regenerateBlock(newMeta, outsideText);
    if (newText === null) {
      post(false, '生成代码失败');
      return;
    }

    const edit = new vscode.WorkspaceEdit();
    edit.replace(doc.uri, new vscode.Range(doc.positionAt(block.start), doc.positionAt(block.end)), newText);
    const ok = await vscode.workspace.applyEdit(edit);
    if (ok) vscode.window.setStatusBarMessage('关键词 UI：已更新联动块', 2500);
    post(ok, ok ? undefined : '应用编辑失败');
  }

  /** 取当前应插入的编辑器：面板持有焦点时 activeTextEditor 可能为空，退回上一次活跃的编辑器 */
  private pickEditor(): vscode.TextEditor | undefined {
    let editor = vscode.window.activeTextEditor ?? this.lastEditor;
    if (editor?.document.isClosed) editor = undefined;
    return editor;
  }

  private async openUntitled(language: string, content: string): Promise<void> {
    const doc = await vscode.workspace.openTextDocument({ language, content });
    await vscode.window.showTextDocument(doc);
  }

  private tailwindPreviewDoc(inner: string, name: string): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>关键词 UI · ${name}（Tailwind）</title>
  <script src="${TAILWIND_CDN}"></script>
</head>
<body class="min-h-screen flex items-center justify-center bg-[#f5f6f8] p-6">
${inner}
</body>
</html>`;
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

    // 没有可插入的编辑器 → 新建未命名预览文档（一次性快照，不带联动标记）
    if (!editor) {
      if (format === 'tailwind') {
        const out = formatComponent(componentId, values, 'tailwind');
        if (out.error) {
          vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
          return;
        }
        await this.openUntitled('html', this.tailwindPreviewDoc(out.code, def.name));
      } else if (format === 'vue') {
        const out = formatComponent(componentId, values, 'vue');
        if (out.error) {
          vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
          return;
        }
        await this.openUntitled('vue', out.code);
      } else {
        await this.openUntitled('html', generateCode(componentId, values).previewDoc);
      }
      vscode.window.setStatusBarMessage(`关键词 UI：已新建「${def.name}」预览页`, 2500);
      return;
    }

    if (format === 'tailwind' && isStyleDoc) {
      vscode.window.showWarningMessage(
        '关键词 UI：Tailwind 输出是 class 工具类，没有 CSS 规则可插；请在 HTML 等文件里插入，或切回原生格式',
      );
      return;
    }

    // 目标是 .vue 文档 + Vue 格式：并入已有 <template> / <style>（不产生联动块）
    if (format === 'vue' && editor.document.languageId === 'vue') {
      const className = pickUniqueClassName(def.className, editor.document.getText());
      const out = formatComponent(componentId, values, 'vue', { className });
      if (out.error) {
        vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
        return;
      }
      const native = generateCode(componentId, values, { className });
      const ok = await this.insertIntoVueDoc(editor, native.html, native.css, out.code);
      if (ok) {
        vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}（Vue）`, 2500);
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    // 普通插入：生成带标记的联动块（之后可「编辑光标处的块」回来改）
    const spec: BlockSpec = {
      kind: 'component',
      sid: newSid(),
      componentId,
      values,
      format,
      cssOnly: format === 'html' && isStyleDoc,
    };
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

    const editor = this.pickEditor();
    const isStyleDoc = editor !== undefined && STYLE_LANGS.has(editor.document.languageId);

    // 没有编辑器 → 整页预览文档（一次性快照，不带标记）
    if (!editor) {
      const out = formatPage(items, format, layout);
      if (out.error) {
        vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
        return;
      }
      await this.openUntitled(format === 'vue' ? 'vue' : 'html', out.code);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建整页预览文档（${items.length} 个组件）`, 2500);
      return;
    }

    // .vue 文档 + Vue 格式：并入已有 template/style（不产生联动块）
    if (format === 'vue' && editor.document.languageId === 'vue') {
      const existingText = editor.document.getText();
      const out = formatPage(items, format, layout, existingText);
      if (out.error) {
        vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
        return;
      }
      const page = generatePage(items, layout, existingText);
      const ok = await this.insertIntoVueDoc(editor, page.bodyHtml, page.css, out.code);
      if (ok) {
        vscode.window.setStatusBarMessage(`关键词 UI：已插入整页（${items.length} 个组件，Vue）`, 2000);
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    // 普通插入：整页联动块
    const spec: BlockSpec = {
      kind: 'page',
      sid: newSid(),
      items,
      format,
      layout,
      cssOnly: format === 'html' && isStyleDoc,
    };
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
