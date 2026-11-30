// 选中代码的事实采集：类型判定 + 定义位置 + 引用位置。
// 类型优先由 AST 判定；定义 / 引用优先走 VS Code 语言服务（不同语言插件提供），
// 语言服务不可用时退回工程索引与当前文件文本扫描，并在面板上标注「本地推断」。

import * as vscode from 'vscode';
import type Parser from 'web-tree-sitter';
import type { LanguageId } from '../lang/languages';
import { displayName } from '../lang/languages';
import type { LineRange } from '../model/types';
import { ensureParser, nodeEndLine, nodeStartLine, parseSource } from '../parser/tree';
import { collectDeclarations, headerText, nameOfNode, syntaxProfile } from '../parser/genericUnits';
import type { SyntaxProfile } from '../parser/genericUnits';
import type { ProjectIndex } from '../index/projectIndex';

type SN = Parser.SyntaxNode;

export type SelectionKind = 'function' | 'class' | 'variable' | 'symbol' | 'snippet';

/** 面板上的一个可点击位置（定义 / 引用共用） */
export interface CodeLocation {
  uri: string;
  relPath: string;
  line: number;
  endLine: number;
  preview: string;
}

/** 工程索引给出的相关文件（谁 import 了定义所在文件） */
export interface RelatedFile {
  relPath: string;
  names: string[];
}

export interface SelectionFacts {
  kind: SelectionKind;
  name: string;
  languageName: string;
  relPath: string;
  range: LineRange;
  code: string;
  signature: string;
  doc: string;
  container?: string;
  containerRange?: LineRange;
  definitions: CodeLocation[];
  references: CodeLocation[];
  referenceTotal: number;
  related: RelatedFile[];
  /** 定义 / 引用来自语言服务；false 表示本地推断 */
  precise: boolean;
}

const WORD_RE = /[A-Za-z_$][A-Za-z0-9_$]*/;
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const DEF_LIMIT = 10;
const REF_LIMIT = 200;
const REF_SHOW = 80;
const PREVIEW_LIMIT = 24;
const LOCAL_REF_LIMIT = 120;

/**
 * 采集编辑器当前选区（或光标所在标识符）的事实。
 * 没有选中内容、光标也不在标识符上时返回 undefined，由调用方提示用户。
 */
export async function collectSelectionFacts(
  editor: vscode.TextEditor,
  lang: LanguageId,
  index: ProjectIndex,
): Promise<SelectionFacts | undefined> {
  const doc = editor.document;
  const sel = editor.selection;
  const rawSelected = doc.getText(sel);
  const trimmed = rawSelected.trim();
  const isWordSelection = trimmed.length > 0 && IDENT_RE.test(trimmed) && sel.start.line === sel.end.line;

  let mode: 'symbol' | 'snippet';
  let name = '';
  let lookup: vscode.Position;
  if (!trimmed) {
    const word = doc.getWordRangeAtPosition(sel.start, WORD_RE);
    if (!word) {
      return undefined;
    }
    name = doc.getText(word);
    lookup = word.start;
    mode = 'symbol';
  } else if (isWordSelection) {
    name = trimmed;
    const word = doc.getWordRangeAtPosition(sel.start, WORD_RE);
    lookup = word ? word.start : sel.start;
    mode = 'symbol';
  } else {
    lookup = sel.start;
    mode = 'snippet';
  }

  const relPath = index.getByUri(doc.uri)?.relPath
    ?? vscode.workspace.asRelativePath(doc.uri, false).replace(/\\/g, '/');

  let rangeStart = sel.start.line + 1;
  let rangeEnd = sel.end.line + 1;
  if (!sel.isEmpty && sel.end.character === 0 && sel.end.line > sel.start.line) {
    rangeEnd -= 1;
  }
  if (sel.isEmpty) {
    rangeEnd = rangeStart;
  }

  await ensureParser(lang);
  const parsed = parseSource(lang, doc.getText());
  let kind: SelectionKind = mode === 'snippet' ? 'snippet' : 'symbol';
  let scopedName = name;
  let decl: SN | undefined;
  let container: SN | undefined;
  let lookupPos = lookup;
  let containerName = '';
  let containerRange: LineRange | undefined;
  let signature = '';

  try {
    const root = parsed.root;
    const profile = syntaxProfile(lang);
    const declarations = collectDeclarations(root, lang);

    if (mode === 'symbol') {
      const lookupOffset = doc.offsetAt(lookup);
      const hit = declarations
        .filter((d) => d.name === name && d.node.startIndex <= lookupOffset && d.node.endIndex >= lookupOffset)
        .sort((a, b) => nodeSize(a.node) - nodeSize(b.node))[0];
      if (hit) {
        decl = hit.node;
        kind = hit.kind;
        rangeStart = nodeStartLine(hit.node);
        rangeEnd = nodeEndLine(hit.node);
      } else {
        kind = guessKind(root, profile, lookup, name);
      }
      container = enclosingScope(root, profile, lookup, decl);
    } else {
      const selStart = doc.offsetAt(sel.start);
      const selEnd = doc.offsetAt(sel.end);
      // 用户整段选中了一个函数 / 类：按该声明解释，而不是当成匿名片段
      const contained = declarations
        .filter((d) => d.node.startIndex >= selStart - 2 && d.node.endIndex <= selEnd + 2)
        .sort((a, b) => nodeSize(a.node) - nodeSize(b.node))[0];
      if (contained) {
        decl = contained.node;
        kind = contained.kind;
        scopedName = contained.name;
        rangeStart = nodeStartLine(contained.node);
        rangeEnd = nodeEndLine(contained.node);
        container = enclosingScope(root, profile, new vscode.Position(rangeStart - 1, 0), decl);
      } else {
        kind = 'snippet';
        container = enclosingScope(root, profile, sel.start, undefined);
        // 整段选中一个调用表达式（如 foo(a, b)）时，按被调函数解释
        const call = callSelectionAt(root, profile, sel.start, selStart, selEnd);
        const fnNode = call?.childForFieldName('function') ?? call?.childForFieldName('name');
        const callee = fnNode ? lastIdentifier(fnNode.text) : '';
        if (callee) {
          scopedName = callee;
          kind = 'function';
          const idx = doc.getText(sel).indexOf(callee);
          if (idx >= 0) {
            lookupPos = doc.positionAt(selStart + idx);
          }
        }
      }
    }

    if (decl) {
      // 在声明文本里定位名称，语言服务在名称上才能正确解析
      const idx = decl.text.indexOf(scopedName);
      if (idx >= 0) {
        lookupPos = doc.positionAt(decl.startIndex + idx);
      }
    }

    // 必须在 tree.delete() 之前读取节点文本 / 行号
    if (container) {
      containerName = nameOfNode(container);
      containerRange = { start: nodeStartLine(container), end: nodeEndLine(container) };
    }
    signature = decl ? headerText(decl) : '';
  } finally {
    parsed.tree.delete();
  }

  const code = rangeOf(doc, rangeStart, rangeEnd);

  // ---- 定义 / 引用：语言服务优先，工程索引与本地扫描兜底 ----
  const lspDefs = scopedName ? await lspDefinitions(doc.uri, lookupPos) : [];
  const lspRefs = scopedName ? await lspReferences(doc.uri, lookupPos) : [];

  if (kind === 'symbol' && lspDefs.length > 0) {
    const refined = await kindAtDefinition(lspDefs[0]);
    if (refined) {
      kind = refined;
    }
  }

  let definitions: CodeLocation[] = [];
  if (lspDefs.length > 0) {
    definitions = await toCodeLocations(lspDefs, DEF_LIMIT, PREVIEW_LIMIT);
  }
  if (definitions.length === 0 && scopedName) {
    const indexed = index.findSymbols(scopedName).slice(0, DEF_LIMIT);
    definitions = indexed.map((entry) => ({
      uri: entry.uri.toString(),
      relPath: entry.relPath,
      line: entry.info.line,
      endLine: entry.info.line,
      preview: (entry.info.signature || entry.info.doc).slice(0, 120),
    }));
  }
  if (definitions.length === 0 && scopedName && kind !== 'snippet') {
    // 变量没有工程级声明索引：把当前文件里第一次出现的位置当作推断定义
    const local = scanLocal(doc, scopedName, 1);
    definitions = local.slice(0, 1);
  }

  const defKeys = new Set(definitions.map((d) => `${d.uri}|${d.line}`));
  let references: CodeLocation[] = [];
  if (lspRefs.length > 0) {
    references = (await toCodeLocations(lspRefs, REF_LIMIT, PREVIEW_LIMIT))
      .filter((r) => !defKeys.has(`${r.uri}|${r.line}`));
  } else if (scopedName && kind !== 'snippet') {
    references = scanLocal(doc, scopedName, LOCAL_REF_LIMIT)
      .filter((r) => !defKeys.has(`${r.uri}|${r.line}`));
  }
  const referenceTotal = references.length;

  if (!signature) {
    signature = (definitions[0]?.preview || doc.lineAt(Math.min(rangeStart, doc.lineCount) - 1).text)
      .trim()
      .slice(0, 220);
  }

  const docComment = scopedName
    ? (index.getByUri(doc.uri)?.symbols.find((s) => s.name === scopedName)?.doc ?? '')
    : '';

  return {
    kind,
    name: scopedName,
    languageName: displayName(lang),
    relPath,
    range: { start: rangeStart, end: rangeEnd },
    code,
    signature,
    doc: docComment,
    container: containerName || undefined,
    containerRange,
    definitions,
    references: references.slice(0, REF_SHOW),
    referenceTotal,
    related: relatedFiles(index, relPath, scopedName),
    precise: lspDefs.length > 0 || lspRefs.length > 0,
  };
}

/** 最近的函数 / 类作用域；exclude 用于跳过“当前声明自身” */
function enclosingScope(
  root: SN,
  profile: SyntaxProfile,
  pos: vscode.Position,
  exclude?: SN,
): SN | undefined {
  let node: SN | null = root.descendantForPosition({ row: pos.line, column: pos.character });
  while (node) {
    if (node !== exclude && isScopeNode(node, profile)) {
      return node;
    }
    node = node.parent;
  }
  return undefined;
}

/** 没有声明可匹配时，用祖先节点猜测类型：调用 → 函数；赋值 / 参数 → 变量 */
function guessKind(
  root: SN,
  profile: SyntaxProfile,
  pos: vscode.Position,
  name: string,
): SelectionKind {
  const at = root.descendantForPosition({ row: pos.line, column: pos.character });

  for (let node: SN | null = at; node; node = node.parent) {
    // 嵌套函数 / 未被 collectDeclarations 收录的声明
    if (profile.functionNodes.includes(node.type) || profile.methodNodes.includes(node.type)) {
      if (nameOfNode(node) === name) {
        return 'function';
      }
    }
    if (profile.classNodes.includes(node.type) && nameOfNode(node) === name) {
      return 'class';
    }
    if (!profile.callNodes.includes(node.type)) {
      continue;
    }
    const fn = node.childForFieldName('function') ?? node.childForFieldName('name');
    if (fn) {
      if (isWithin(fn, at)) {
        return 'function';
      }
      continue;
    }
    const args = node.childForFieldName('arguments');
    if (!args || !isWithin(args, at)) {
      return 'function';
    }
  }

  for (let node: SN | null = at; node; node = node.parent) {
    // const foo = () => {} / const foo = function () {}：名称本身就是函数
    if (node.type === 'variable_declarator') {
      const value = node.childForFieldName('value');
      if (
        value
        && !isWithin(value, at)
        && (value.type === 'arrow_function' || value.type === 'function_expression' || value.type === 'function')
      ) {
        return 'function';
      }
    }
    if (
      profile.variableNodes.includes(node.type)
      || profile.fieldNodes.includes(node.type)
      || profile.assignmentNodes.includes(node.type)
      || node.type === 'parameters'
      || node.type.includes('parameter')
    ) {
      return 'variable';
    }
  }
  return 'symbol';
}

function isScopeNode(node: SN, profile: SyntaxProfile): boolean {
  return profile.classNodes.includes(node.type)
    || profile.functionNodes.includes(node.type)
    || profile.methodNodes.includes(node.type);
}

/** node 是否包含 target（含自身） */
function isWithin(node: SN, target: SN): boolean {
  return node.startIndex <= target.startIndex && node.endIndex >= target.endIndex;
}

function nodeSize(node: SN): number {
  return node.endIndex - node.startIndex;
}

/** 选区恰好覆盖一个调用表达式时返回该节点 */
function callSelectionAt(
  root: SN,
  profile: SyntaxProfile,
  start: vscode.Position,
  startOffset: number,
  endOffset: number,
): SN | undefined {
  let node: SN | null = root.descendantForPosition({ row: start.line, column: start.character });
  while (node) {
    if (
      profile.callNodes.includes(node.type)
      && Math.abs(node.startIndex - startOffset) <= 2
      && Math.abs(node.endIndex - endOffset) <= 2
    ) {
      return node;
    }
    if (node.startIndex < startOffset) {
      break;
    }
    node = node.parent;
  }
  return undefined;
}

function lastIdentifier(text: string): string {
  const matches = text.match(/[A-Za-z_$][A-Za-z0-9_$]*/g);
  return matches && matches.length > 0 ? matches[matches.length - 1] : '';
}

function rangeOf(doc: vscode.TextDocument, startLine: number, endLine: number): string {
  const start = Math.max(1, Math.min(startLine, doc.lineCount));
  const end = Math.max(start, Math.min(endLine, doc.lineCount));
  return doc.getText(new vscode.Range(start - 1, 0, end - 1, doc.lineAt(end - 1).text.length));
}

async function lspDefinitions(uri: vscode.Uri, pos: vscode.Position): Promise<vscode.Location[]> {
  try {
    const raw = await vscode.commands.executeCommand<unknown>('vscode.executeDefinitionProvider', uri, pos);
    return normalizeLocations(raw);
  } catch {
    return [];
  }
}

async function lspReferences(uri: vscode.Uri, pos: vscode.Position): Promise<vscode.Location[]> {
  try {
    const raw = await vscode.commands.executeCommand<unknown>(
      'vscode.executeReferenceProvider',
      uri,
      pos,
      { includeDeclaration: false },
    );
    return normalizeLocations(raw);
  } catch {
    return [];
  }
}

/** executeDefinitionProvider 可能返回 Location 或 LocationLink */
function normalizeLocations(raw: unknown): vscode.Location[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: vscode.Location[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const entry = item as {
      uri?: vscode.Uri;
      range?: vscode.Range;
      targetUri?: vscode.Uri;
      targetRange?: vscode.Range;
      targetSelectionRange?: vscode.Range;
    };
    if (entry.uri && entry.range) {
      out.push(new vscode.Location(entry.uri, entry.range));
    } else if (entry.targetUri && (entry.targetSelectionRange || entry.targetRange)) {
      out.push(new vscode.Location(entry.targetUri, entry.targetSelectionRange ?? entry.targetRange!));
    }
  }
  return out;
}

async function toCodeLocations(
  locations: vscode.Location[],
  cap: number,
  previewLimit: number,
): Promise<CodeLocation[]> {
  const seen = new Set<string>();
  const cache = new Map<string, vscode.TextDocument | null>();
  const out: CodeLocation[] = [];
  for (const loc of locations) {
    if (out.length >= cap) {
      break;
    }
    const line = loc.range.start.line + 1;
    const endLine = Math.max(line, loc.range.end.line + 1);
    const key = `${loc.uri.toString()}|${line}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const preview = out.length < previewLimit ? await previewOf(loc.uri, line, cache) : '';
    out.push({
      uri: loc.uri.toString(),
      relPath: relPathOf(loc.uri),
      line,
      endLine,
      preview,
    });
  }
  return out;
}

async function previewOf(
  uri: vscode.Uri,
  line: number,
  cache: Map<string, vscode.TextDocument | null>,
): Promise<string> {
  const key = uri.toString();
  let doc = cache.get(key);
  if (doc === undefined) {
    try {
      doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === key)
        ?? await vscode.workspace.openTextDocument(uri);
    } catch {
      doc = null;
    }
    cache.set(key, doc);
  }
  if (!doc || line < 1 || line > doc.lineCount) {
    return '';
  }
  return doc.lineAt(line - 1).text.trim().slice(0, 120);
}

/** 本地兜底：当前文件里按词边界找出现位置 */
function scanLocal(doc: vscode.TextDocument, name: string, limit: number): CodeLocation[] {
  const pattern = new RegExp(`\\b${escapeRegExp(name)}\\b`);
  const relPath = relPathOf(doc.uri);
  const out: CodeLocation[] = [];
  for (let i = 0; i < doc.lineCount && out.length < limit; i++) {
    const text = doc.lineAt(i).text;
    if (!pattern.test(text)) {
      continue;
    }
    out.push({
      uri: doc.uri.toString(),
      relPath,
      line: i + 1,
      endLine: i + 1,
      preview: text.trim().slice(0, 120),
    });
  }
  return out;
}

/** 定义落在哪个文档符号上：用于把跨文件调用识别成函数 / 变量 */
async function kindAtDefinition(loc: vscode.Location): Promise<SelectionKind | undefined> {
  const symbols = await documentSymbols(loc.uri);
  const hit = symbols
    .filter((s) => containsPosition(s.range, loc.range.start))
    .sort((a, b) => rangeSize(a.range) - rangeSize(b.range))[0];
  return hit ? mapSymbolKind(hit.kind) : undefined;
}

interface FlatSymbol {
  name: string;
  kind: vscode.SymbolKind;
  range: vscode.Range;
}

async function documentSymbols(uri: vscode.Uri): Promise<FlatSymbol[]> {
  try {
    const raw = await vscode.commands.executeCommand<unknown>('vscode.executeDocumentSymbolProvider', uri);
    return flattenSymbols(raw);
  } catch {
    return [];
  }
}

function flattenSymbols(raw: unknown): FlatSymbol[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: FlatSymbol[] = [];
  const visit = (item: unknown): void => {
    if (!item || typeof item !== 'object') {
      return;
    }
    const entry = item as {
      name?: string;
      kind?: vscode.SymbolKind;
      range?: vscode.Range;
      location?: { range?: vscode.Range };
      children?: unknown[];
    };
    const range = entry.range ?? entry.location?.range;
    if (typeof entry.name === 'string' && typeof entry.kind === 'number' && range) {
      out.push({ name: entry.name, kind: entry.kind, range });
    }
    if (Array.isArray(entry.children)) {
      entry.children.forEach(visit);
    }
  };
  raw.forEach(visit);
  return out;
}

function mapSymbolKind(kind: vscode.SymbolKind): SelectionKind | undefined {
  switch (kind) {
    case vscode.SymbolKind.Function:
    case vscode.SymbolKind.Method:
    case vscode.SymbolKind.Constructor:
      return 'function';
    case vscode.SymbolKind.Class:
    case vscode.SymbolKind.Interface:
    case vscode.SymbolKind.Struct:
    case vscode.SymbolKind.Enum:
    case vscode.SymbolKind.Namespace:
    case vscode.SymbolKind.Module:
      return 'class';
    case vscode.SymbolKind.Variable:
    case vscode.SymbolKind.Constant:
    case vscode.SymbolKind.Field:
    case vscode.SymbolKind.Property:
      return 'variable';
    default:
      return undefined;
  }
}

function containsPosition(range: vscode.Range, pos: vscode.Position): boolean {
  return range.contains(pos);
}

function rangeSize(range: vscode.Range): number {
  return (range.end.line - range.start.line) * 10_000 + (range.end.character - range.start.character);
}

function relPathOf(uri: vscode.Uri): string {
  return vscode.workspace.asRelativePath(uri, false).replace(/\\/g, '/');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 工程索引：定义所在文件 / 当前文件被哪些文件 import */
function relatedFiles(index: ProjectIndex, relPath: string, name: string): RelatedFile[] {
  const targets = new Set<string>();
  for (const entry of name ? index.findSymbols(name) : []) {
    targets.add(entry.relPath);
  }
  if (targets.size === 0) {
    targets.add(relPath);
  }

  const seen = new Set<string>([relPath]);
  const out: RelatedFile[] = [];
  for (const target of targets) {
    for (const importer of index.getImporters(target)) {
      if (seen.has(importer.relPath)) {
        continue;
      }
      seen.add(importer.relPath);
      out.push({
        relPath: importer.relPath,
        names: name ? index.importedNames(importer, target) : [],
      });
      if (out.length >= 8) {
        return out;
      }
    }
  }
  return out;
}
