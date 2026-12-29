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
  TAILWIND_CDN,
} from './shared/formats.ts';
import type { OutputFormat, PageItem, PageLayout, ParamValues } from './shared/types.ts';

export function activate(context: vscode.ExtensionContext): void {
  const provider = new PanelProvider(context.extensionUri);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('keywordUi.panel', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('keywordUi.open', () => {
      void vscode.commands.executeCommand('keywordUi.panel.focus');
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
  items?: PageItem[];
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

class PanelProvider implements vscode.WebviewViewProvider {
  lastEditor: vscode.TextEditor | undefined;

  constructor(private readonly extensionUri: vscode.Uri) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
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
      if (msg.type === 'insertCode' && typeof msg.componentId === 'string') {
        void this.insertCode(msg.componentId, msg.values ?? {}, parseFormat(msg.format));
      } else if (msg.type === 'insertPage' && Array.isArray(msg.items)) {
        void this.insertPage(msg.items, parseFormat(msg.format), parseLayout(msg.layout));
      } else if (msg.type === 'copyCode' && typeof msg.text === 'string') {
        void vscode.env.clipboard.writeText(msg.text).then(() => {
          vscode.window.setStatusBarMessage('关键词 UI：代码已复制到剪贴板', 2000);
        });
      }
    });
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

    // 三个格式共用：Tailwind 输出只有工具类；html / vue 输出都挑一个目标文档里没被占用的唯一类名
    const className =
      editor && format !== 'tailwind'
        ? pickUniqueClassName(def.className, editor.document.getText())
        : undefined;
    const renameNote = className && className !== def.className ? `（已用唯一类名 .${className} 避免重名）` : '';
    const classOpts = className ? { className } : undefined;

    // Tailwind / Vue 格式
    if (format !== 'html') {
      const out = formatComponent(componentId, values, format, classOpts);
      if (out.error) {
        vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
        return;
      }
      if (format === 'tailwind' && isStyleDoc) {
        vscode.window.showWarningMessage(
          '关键词 UI：Tailwind 输出是 class 工具类，没有 CSS 规则可插；请在 HTML 等文件里插入，或切回原生格式',
        );
        return;
      }
      if (!editor) {
        const content = format === 'tailwind' ? this.tailwindPreviewDoc(out.code, def.name) : out.code;
        await this.openUntitled(format === 'vue' ? 'vue' : 'html', content);
        vscode.window.setStatusBarMessage(`关键词 UI：已新建「${def.name}」预览页`, 2500);
        return;
      }
      // 目标本身就是 .vue 文档：并入它已有的 <template> / <style>，不再叠一整块 SFC
      if (format === 'vue' && editor.document.languageId === 'vue') {
        const native = generateCode(componentId, values, classOpts);
        const ok = await this.insertIntoVueDoc(editor, native.html, native.css, out.code);
        if (ok) {
          vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}（Vue）${renameNote}`, 2500);
        } else {
          vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
        }
        return;
      }
      const snippet = out.code.endsWith('\n') ? out.code : `${out.code}\n`;
      const ok = await editor.edit((eb) => eb.insert(editor.selection.active, snippet));
      if (ok) {
        vscode.window.setStatusBarMessage(
          `关键词 UI：已插入 ${def.name}（${formatLabel(format)}）${renameNote}`,
          2500,
        );
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    // 原生 HTML+CSS
    let result;
    try {
      result = generateCode(componentId, values, classOpts);
    } catch (err) {
      vscode.window.showErrorMessage(`关键词 UI：生成代码失败 — ${String(err)}`);
      return;
    }

    if (!editor) {
      // 没有可插入的编辑器 → 新建未命名整页 HTML，直接能看到效果
      await this.openUntitled('html', result.previewDoc);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建「${def.name}」预览页`, 2500);
      return;
    }

    const snippet = isStyleDoc
      ? `${result.css}\n`
      : `<!-- 关键词 UI · ${def.name} -->\n<style>\n${result.css}\n</style>\n${result.html}\n`;

    const ok = await editor.edit((eb) => eb.insert(editor.selection.active, snippet));
    if (ok) {
      vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}${renameNote}`, 2500);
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

  private async insertPage(rawItems: PageItem[], format: OutputFormat, layout: PageLayout): Promise<void> {
    const items: PageItem[] = rawItems
      .filter((it) => it && typeof it.componentId === 'string' && getComponent(it.componentId))
      .map((it) => ({
        componentId: it.componentId,
        values: it.values && typeof it.values === 'object' ? it.values : {},
      }));
    if (items.length === 0) {
      vscode.window.showWarningMessage('关键词 UI：页面清单为空');
      return;
    }

    const editor = this.pickEditor();
    const isStyleDoc = editor !== undefined && STYLE_LANGS.has(editor.document.languageId);
    // 扫一遍目标文档：再次插入整页时接着往后编号（kw-btn-1 → kw-btn-2 …）
    const existingText = editor && format !== 'tailwind' ? editor.document.getText() : '';

    const out = formatPage(items, format, layout, existingText);
    if (out.error) {
      vscode.window.showWarningMessage(`关键词 UI：${out.error}`);
      return;
    }

    if (!editor) {
      await this.openUntitled(format === 'vue' ? 'vue' : 'html', out.code);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建整页预览文档（${items.length} 个组件）`, 2500);
      return;
    }

    if (format === 'vue' && editor.document.languageId === 'vue') {
      const page = generatePage(items, layout, existingText);
      const ok = await this.insertIntoVueDoc(editor, page.bodyHtml, page.css, out.code);
      if (ok) {
        vscode.window.setStatusBarMessage(`关键词 UI：已插入整页（${items.length} 个组件，Vue）`, 2000);
      } else {
        vscode.window.showWarningMessage('关键词 UI：插入失败，请重试');
      }
      return;
    }

    let snippet: string;
    if (format === 'html' && isStyleDoc) {
      snippet = `${generatePage(items, layout, existingText).css}\n`;
    } else {
      snippet = out.code.endsWith('\n') ? out.code : `${out.code}\n`;
    }

    const ok = await editor.edit((eb) => eb.insert(editor.selection.active, snippet));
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
