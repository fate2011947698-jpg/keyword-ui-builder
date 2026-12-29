import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import { generateCode } from './shared/generator.ts';
import { getComponent } from './shared/components.ts';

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
  values?: Record<string, string | number | boolean>;
  text?: string;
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
        void this.insertCode(msg.componentId, msg.values ?? {});
      } else if (msg.type === 'copyCode' && typeof msg.text === 'string') {
        void vscode.env.clipboard.writeText(msg.text).then(() => {
          vscode.window.setStatusBarMessage('关键词 UI：代码已复制到剪贴板', 2000);
        });
      }
    });
  }

  private async insertCode(
    componentId: string,
    values: Record<string, string | number | boolean>,
  ): Promise<void> {
    const def = getComponent(componentId);
    if (!def) {
      vscode.window.showErrorMessage(`关键词 UI：未知组件 "${componentId}"`);
      return;
    }

    let result;
    try {
      result = generateCode(componentId, values);
    } catch (err) {
      vscode.window.showErrorMessage(`关键词 UI：生成代码失败 — ${String(err)}`);
      return;
    }

    // 面板持有焦点时 activeTextEditor 可能为空，退回上一次活跃的编辑器
    let editor = vscode.window.activeTextEditor ?? this.lastEditor;
    if (editor?.document.isClosed) editor = undefined;

    if (!editor) {
      // 没有可插入的编辑器 → 新建未命名整页 HTML，直接能看到效果
      const doc = await vscode.workspace.openTextDocument({
        language: 'html',
        content: result.previewDoc,
      });
      await vscode.window.showTextDocument(doc);
      vscode.window.setStatusBarMessage(`关键词 UI：已新建「${def.name}」预览页`, 2500);
      return;
    }

    const lang = editor.document.languageId;
    let snippet: string;
    if (lang === 'css' || lang === 'scss' || lang === 'less') {
      snippet = `${result.css}\n`;
    } else {
      snippet = `<!-- 关键词 UI · ${def.name} -->\n<style>\n${result.css}\n</style>\n${result.html}\n`;
    }

    const ok = await editor.edit((eb) => eb.insert(editor.selection.active, snippet));
    if (ok) {
      vscode.window.setStatusBarMessage(`关键词 UI：已插入 ${def.name}`, 2000);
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
