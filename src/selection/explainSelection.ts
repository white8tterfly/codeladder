// 选中代码解释：右键 / 快捷键 → 采集事实 → 弹窗展示 → 结合模型生成解释。
// 弹窗与源码分列显示，点击定义 / 引用位置可直接跳转。

import * as vscode from 'vscode';
import type { ProjectIndex } from '../index/projectIndex';
import type { HighlightManager } from '../highlight/decorator';
import { getLang, selectionText, uiText } from '../i18n';
import type { Lang } from '../i18n';
import { fromVscodeLanguageId } from '../lang/languages';
import { SelectionPanel } from '../ui/selectionPanel';
import type { SelectionState, SelectionViewModel } from '../ui/selectionPanel';
import { collectSelectionFacts } from './selectionFacts';
import type { SelectionFacts } from './selectionFacts';
import { explainSelectionWithLlm } from '../llm/client';
import type { SelectionExplainRequest, SelectionExplanation, TokenUsage } from '../llm/client';
import type { LineRange } from '../model/types';

interface ExplainerOptions {
  index: ProjectIndex;
  highlight?: HighlightManager;
}

interface LastRequest {
  uri: vscode.Uri;
  selection: vscode.Selection;
  viewColumn?: vscode.ViewColumn;
}

export function registerSelectionExplainer(options: ExplainerOptions): vscode.Disposable {
  const panel = new SelectionPanel();
  let lastRequest: LastRequest | undefined;
  let runToken = 0;

  const retry = async (): Promise<void> => {
    const last = lastRequest;
    if (!last) {
      return;
    }
    let editor = vscode.window.visibleTextEditors.find(
      (e) => e.document.uri.toString() === last.uri.toString(),
    );
    if (!editor) {
      try {
        const doc = await vscode.workspace.openTextDocument(last.uri);
        editor = await vscode.window.showTextDocument(doc, {
          viewColumn: last.viewColumn ?? vscode.ViewColumn.One,
          preview: false,
          preserveFocus: true,
        });
      } catch {
        return;
      }
    }
    editor.selection = clampSelection(editor.document, last.selection);
    await run(editor);
  };

  const run = async (editor: vscode.TextEditor): Promise<void> => {
    const lang = getLang();
    const text = selectionText(lang);
    const languageId = fromVscodeLanguageId(editor.document.languageId);
    if (!languageId) {
      void vscode.window.showWarningMessage(text.msgUnsupported);
      return;
    }

    const token = ++runToken;
    lastRequest = {
      uri: editor.document.uri,
      selection: editor.selection,
      viewColumn: editor.viewColumn,
    };

    try {
      // 工程索引用于跨文件定义与相关文件提示；首次运行会先通读工程
      if (options.index.size === 0) {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: uiText(lang).progressIndexing },
          () => options.index.ensure(),
        );
      } else {
        await options.index.ensure();
      }

      const facts = await collectSelectionFacts(editor, languageId, options.index);
      if (!facts) {
        void vscode.window.showInformationMessage(text.msgNoSelection);
        return;
      }
      if (token !== runToken) {
        return;
      }

      panel.show(panelTitle(text.labels.panelTitle, text.labels.kinds[facts.kind], facts.name));
      panel.render(buildModel(facts, 'loading', lang));

      const status = vscode.window.setStatusBarMessage(text.statusAnalyzing);
      let outcome;
      try {
        outcome = await explainSelectionWithLlm(toRequest(facts, lang), lang);
      } finally {
        status.dispose();
      }
      if (token !== runToken) {
        return;
      }

      if (!outcome.ok) {
        panel.render(buildModel(
          facts,
          outcome.reason === 'no-model' ? 'no-model' : 'failed',
          lang,
          undefined,
          outcome.detail,
        ));
        const message = outcome.reason === 'no-model'
          ? text.msgNoModel
          : text.msgFailed(outcome.detail ?? '');
        const action = await vscode.window.showWarningMessage(
          message,
          text.labels.btnConfigure,
          text.labels.btnRetry,
        );
        if (action === text.labels.btnConfigure) {
          await openSettings();
        } else if (action === text.labels.btnRetry) {
          await retry();
        }
        return;
      }

      panel.render(buildModel(facts, 'ready', lang, outcome.explanation, undefined, outcome.usage));
    } catch (err) {
      if (token !== runToken) {
        return;
      }
      void vscode.window.showErrorMessage(
        text.msgFailed(err instanceof Error ? err.message : String(err)),
      );
    }
  };

  panel.setMessageHandler((msg) => {
    if (!msg || typeof msg !== 'object') {
      return;
    }
    switch (msg.type) {
      case 'open':
        void openLocation(options, msg, lastRequest?.viewColumn);
        break;
      case 'retry':
        void retry();
        break;
      case 'openSettings':
        void openSettings();
        break;
      default:
        break;
    }
  });

  const command = vscode.commands.registerCommand('codeReadable.explainSelection', () => {
    const text = selectionText(getLang());
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showInformationMessage(text.msgNoEditor);
      return;
    }
    if (!fromVscodeLanguageId(editor.document.languageId)) {
      void vscode.window.showWarningMessage(text.msgUnsupported);
      return;
    }
    void run(editor);
  });

  return vscode.Disposable.from(command, panel);
}

async function openLocation(
  options: ExplainerOptions,
  msg: { uri?: unknown; line?: unknown; endLine?: unknown },
  viewColumn?: vscode.ViewColumn,
): Promise<void> {
  if (typeof msg.uri !== 'string') {
    return;
  }
  let doc: vscode.TextDocument;
  try {
    doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(msg.uri));
  } catch {
    return;
  }
  const editor = await vscode.window.showTextDocument(doc, {
    viewColumn: viewColumn ?? vscode.ViewColumn.One,
    preview: false,
  });
  const lastLine = Math.max(1, doc.lineCount);
  const startLine = clampLine(Number(msg.line) || 1, lastLine);
  const endLine = clampLine(Number(msg.endLine) || startLine, lastLine);
  const start = new vscode.Position(startLine - 1, 0);
  const end = new vscode.Position(Math.max(startLine, endLine) - 1, doc.lineAt(Math.max(startLine, endLine) - 1).text.length);
  editor.selection = new vscode.Selection(start, end);
  editor.revealRange(new vscode.Range(start, end), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  options.highlight?.pin(editor, [{ start: startLine, end: Math.max(startLine, endLine) }]);
}

function clampLine(line: number, max: number): number {
  return Math.min(Math.max(1, Math.floor(line)), max);
}

function clampSelection(doc: vscode.TextDocument, selection: vscode.Selection): vscode.Selection {
  const clamp = (pos: vscode.Position): vscode.Position => {
    const line = Math.min(Math.max(pos.line, 0), Math.max(0, doc.lineCount - 1));
    const character = Math.min(Math.max(pos.character, 0), doc.lineAt(line).text.length);
    return new vscode.Position(line, character);
  };
  return new vscode.Selection(clamp(selection.start), clamp(selection.end));
}

async function openSettings(): Promise<void> {
  await vscode.commands.executeCommand('workbench.action.openSettings', 'codeLadder.llm');
}

function buildModel(
  facts: SelectionFacts,
  state: SelectionState,
  lang: Lang,
  explanation?: SelectionExplanation,
  error?: string,
  usage?: TokenUsage | null,
): SelectionViewModel {
  const labels = selectionText(lang).labels;
  const files = new Set(facts.references.map((r) => r.relPath)).size;
  const codeRange = labels.codeRangeTpl
    .replace('{start}', String(facts.range.start))
    .replace('{end}', String(facts.range.end));
  const badgeByState: Record<SelectionState, string> = {
    loading: labels.badgeLoading,
    ready: labels.badgeAi,
    'no-model': labels.badgeNoModel,
    failed: labels.badgeFailed,
  };
  const usageText = usage
    ? `${usage.estimated ? '≈' : ''}${usage.total.toLocaleString()} ${labels.tokenUnit}`
    : '';
  const usageTip = usage
    ? [
      labels.tokenTip,
      `${labels.tokenInput} ${usage.prompt.toLocaleString()}`,
      `${labels.tokenOutput} ${usage.completion.toLocaleString()}`,
      ...(usage.estimated ? [labels.tokenEstimated] : []),
    ].join(' · ')
    : '';

  return {
    labels,
    state,
    kindLabel: labels.kinds[facts.kind],
    name: facts.name,
    meta: `${facts.relPath} · ${codeRange}`,
    badge: badgeByState[state],
    badgeClass: state === 'ready' ? 'ai' : state,
    sourceNote: facts.definitions.length > 0 || facts.references.length > 0
      ? (facts.precise ? labels.preciseNote : labels.inferredNote)
      : '',
    defSummary: facts.definitions.length > 0
      ? labels.defSummaryTpl.replace('{n}', String(facts.definitions.length))
      : '',
    refSummary: facts.referenceTotal > 0
      ? labels.refSummaryTpl.replace('{n}', String(facts.referenceTotal)).replace('{f}', String(files))
      : '',
    moreRefs: facts.referenceTotal > facts.references.length
      ? labels.moreRefsTpl.replace('{n}', String(facts.referenceTotal - facts.references.length))
      : '',
    definitions: facts.definitions,
    references: facts.references,
    facts: factLines(facts, lang),
    related: facts.related,
    code: clipCode(facts.code),
    codeStart: facts.range.start,
    codeRange,
    explanation,
    error,
    usageText,
    usageTip,
  };
}

/** 确定事实：面板与模型提示共用，避免两边口径不一致 */
function factLines(facts: SelectionFacts, lang: Lang): string[] {
  const labels = selectionText(lang).labels;
  const out: string[] = [];
  out.push(lang === 'zh'
    ? `文件：${facts.relPath}（${facts.languageName}）`
    : `File: ${facts.relPath} (${facts.languageName})`);
  out.push(lang === 'zh'
    ? `类型：${labels.kinds[facts.kind]}`
    : `Kind: ${labels.kinds[facts.kind]}`);
  if (facts.name) {
    out.push(lang === 'zh' ? `名称：${facts.name}` : `Name: ${facts.name}`);
  }
  if (facts.signature) {
    out.push(lang === 'zh' ? `签名：${facts.signature}` : `Signature: ${facts.signature}`);
  }
  if (facts.doc) {
    out.push(lang === 'zh' ? `原始说明：${facts.doc}` : `Original note: ${facts.doc}`);
  }
  if (facts.container) {
    const range = facts.containerRange ? `（${lineLabel(facts.containerRange)}）` : '';
    const rangeEn = facts.containerRange ? ` (${lineLabel(facts.containerRange)})` : '';
    out.push(lang === 'zh'
      ? `所在作用域：${facts.container}${range}`
      : `Enclosing scope: ${facts.container}${rangeEn}`);
  }
  if (facts.definitions.length > 0) {
    const list = facts.definitions
      .slice(0, 3)
      .map((d) => `${d.relPath}:L${d.line}`)
      .join(lang === 'zh' ? '、' : ', ');
    out.push(lang === 'zh' ? `定义：${list}` : `Definitions: ${list}`);
  }
  if (facts.referenceTotal > 0) {
    const files = new Set(facts.references.map((r) => r.relPath)).size;
    out.push(lang === 'zh'
      ? `引用：共 ${facts.referenceTotal} 处，分布在 ${files} 个文件`
      : `References: ${facts.referenceTotal} across ${files} files`);
  }
  if (!facts.precise && facts.kind !== 'snippet') {
    out.push(lang === 'zh'
      ? '来源：语言服务不可用，定义与引用为本地推断'
      : 'Source: language server unavailable; definitions and references inferred locally');
  }
  return out;
}

function toRequest(facts: SelectionFacts, lang: Lang): SelectionExplainRequest {
  const container = facts.container
    ? `${facts.container}${facts.containerRange ? ` (${lineLabel(facts.containerRange)})` : ''}`
    : '';
  return {
    relPath: facts.relPath,
    languageName: facts.languageName,
    kind: facts.kind,
    name: facts.name,
    signature: facts.signature,
    container,
    code: clipCode(facts.code),
    codeStartLine: facts.range.start,
    definitions: facts.definitions
      .slice(0, 6)
      .map((d) => ({ relPath: d.relPath, line: d.line, preview: d.preview })),
    references: facts.references
      .slice(0, 20)
      .map((r) => ({ relPath: r.relPath, line: r.line, preview: r.preview })),
    referenceTotal: facts.referenceTotal,
    facts: factLines(facts, lang),
  };
}

function clipCode(code: string): string {
  const lines = code.split('\n');
  if (lines.length > 400) {
    return `${lines.slice(0, 400).join('\n')}\n…`;
  }
  if (code.length > 12_000) {
    return `${code.slice(0, 12_000)}\n…`;
  }
  return code;
}

function lineLabel(range: LineRange): string {
  return range.start === range.end ? `L${range.start}` : `L${range.start}-L${range.end}`;
}

function panelTitle(base: string, kind: string, name: string): string {
  const title = `${base} · ${name ? `${kind} ${name}` : kind}`;
  return title.length > 80 ? `${title.slice(0, 79)}…` : title;
}
