// 调用流程（Call Flow）：从 AST 确定性提取「函数定义 + 调用点」，按调用栈展开成流程图。
// 只递归当前文件内部的函数；跨文件调用交给 resolver 解析到工程索引里的定义，
// 作为可点击的终点节点，不继续展开。没有被任何入口调用到的函数单独成组（游离流程）。

import type Parser from 'web-tree-sitter';
import type { SemanticUnit } from '../model/types';
import type { LanguageId } from '../lang/languages';
import { bodyNodeOf, nameOfNode, syntaxProfile } from '../parser/genericUnits';
import { nodeEndLine, nodeStartLine, oneLine } from '../parser/tree';

type SN = Parser.SyntaxNode;

export interface FlowTarget {
  /** 相对工作区路径 */
  file: string;
  /** 1-based 定义行 */
  line: number;
  /** 用于打开的 URI 字符串 */
  uri?: string;
}

export interface FlowResolver {
  /** 当前文件解析不到 callee 时，到工程索引里找它的定义 */
  resolveExternal(callee: string): FlowTarget | undefined;
}

export type FlowNodeKind = 'module' | 'function' | 'external' | 'unresolved';

export interface FlowNode {
  id: string;
  kind: FlowNodeKind;
  /** 原始函数名（外部节点为被调用的名字） */
  name: string;
  /** 展示名（可能带类名前缀） */
  display: string;
  file: string;
  uri?: string;
  /** 定义行；外部/未解析节点为调用行或定义行 */
  line: number;
  endLine: number;
  /** 触发本次调用的调用行（根节点为空） */
  callLine?: number;
  /** 调用表达式文本 */
  callText?: string;
  /** 当前文件中的函数语义单元下标，用于定位阶梯解释 */
  unitIndex?: number;
  /** 已在调用栈中（递归 / 环） */
  cycle?: boolean;
  /** 达到深度或节点上限，停止展开 */
  truncated?: boolean;
  children: FlowNode[];
}

/** 流程图生成的 token 用量；当前纯 AST 生成，固定为 0 */
export interface FlowUsage {
  prompt: number;
  completion: number;
  total: number;
  estimated: boolean;
}

export interface CallFlow {
  file: string;
  fileUri?: string;
  lang: LanguageId;
  /** 主流程入口类型 */
  entry: 'module' | 'main' | 'none';
  roots: FlowNode[];
  /** 游离函数 / 游离流程（各自作为一棵树的根） */
  orphans: FlowNode[];
  stats: {
    functions: number;
    calls: number;
    local: number;
    external: number;
    unresolved: number;
    orphans: number;
  };
  /** 与阶梯面板独立统计；AST-only 下为 0 */
  usage: FlowUsage;
  truncated: boolean;
}

export interface CallFlowOptions {
  root: SN;
  lang: LanguageId;
  units: SemanticUnit[];
  relPath: string;
  fileUri?: string;
  resolver?: FlowResolver;
}

interface CallSite {
  line: number;
  callee: string;
  text: string;
  target?: FnDef;
  external?: FlowTarget;
}

interface FnDef {
  id: string;
  name: string;
  display: string;
  line: number;
  endLine: number;
  unitIndex: number;
  calls: CallSite[];
}

const MAX_NODES = 400;
const MAX_DEPTH = 32;

/** 从调用表达式里取最末一段标识符，例如 `self.foo` → `foo`、`a::b` → `b` */
export function calleeBaseName(callee: string): string {
  const flat = callee
    .replace(/::<[^>]*>/g, '')
    .replace(/<[^<>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /([A-Za-z_$][\w$]*)\s*$/.exec(flat);
  return m ? m[1] : flat;
}

/** 提取当前文件的函数定义与调用点，并展开为调用流程 */
export function buildCallFlow(options: CallFlowOptions): CallFlow {
  const { root, lang, units, relPath, fileUri, resolver } = options;
  const profile = syntaxProfile(lang);
  const functions: FnDef[] = [];
  const moduleCalls: CallSite[] = [];
  let fnCounter = 0;

  const isFunctionNode = (type: string): boolean =>
    profile.functionNodes.includes(type) || profile.methodNodes.includes(type);
  const isClassNode = (type: string): boolean => profile.classNodes.includes(type);
  const isCallNode = (type: string): boolean =>
    profile.callNodes.includes(type) || type === 'macro_invocation';

  const functionNameOf = (node: SN): string => nameOfNode(node);

  const calleeOf = (node: SN): string => {
    const fn = node.childForFieldName('function');
    if (fn) {
      return oneLine(fn);
    }
    const object = node.childForFieldName('object');
    const name = node.childForFieldName('name');
    if (name) {
      return `${object ? `${oneLine(object)}.` : ''}${oneLine(name)}`;
    }
    for (const field of ['constructor', 'type', 'macro', 'method']) {
      const target = node.childForFieldName(field);
      if (target) {
        return oneLine(target);
      }
    }
    const text = oneLine(node);
    const paren = text.indexOf('(');
    return (paren > 0 ? text.slice(0, paren) : text).trim();
  };

  const walk = (node: SN, owner: FnDef | null, className: string | undefined): void => {
    const type = node.type;
    if (profile.commentTypes.includes(type) || profile.skipNodes.includes(type)) {
      return;
    }
    // 装饰器 / 注解本身不是业务调用，跳过避免把路由注册等噪声画进流程
    if (type === 'decorator' || type === 'annotation' || type === 'marker_annotation') {
      return;
    }

    // TS / JS 中 `const handler = () => {}` 也是可调用函数
    if ((lang === 'typescript' || lang === 'tsx') && type === 'variable_declarator') {
      const value = node.childForFieldName('value');
      if (value && (value.type === 'arrow_function' || value.type === 'function_expression')) {
        const name = nameOfNode(node);
        if (name) {
          const fn: FnDef = {
            id: `f${fnCounter++}`,
            name,
            display: className ? `${className}.${name}` : name,
            line: nodeStartLine(node),
            endLine: nodeEndLine(value),
            unitIndex: -1,
            calls: [],
          };
          functions.push(fn);
          const body = bodyNodeOf(value);
          if (body) {
            walk(body, fn, className);
          }
          return;
        }
      }
    }

    if (isFunctionNode(type)) {
      const name = functionNameOf(node);
      if (name) {
        const fn: FnDef = {
          id: `f${fnCounter++}`,
          name,
          display: className ? `${className}.${name}` : name,
          line: nodeStartLine(node),
          endLine: nodeEndLine(node),
          unitIndex: -1,
          calls: [],
        };
        functions.push(fn);
        const body = bodyNodeOf(node);
        if (body) {
          walk(body, fn, className);
        }
        return;
      }
    }

    if (isClassNode(type)) {
      const classHere = functionNameOf(node) || className;
      const body = bodyNodeOf(node);
      if (body) {
        walk(body, owner, classHere);
        return;
      }
    }

    if (isCallNode(type)) {
      const callee = calleeOf(node);
      if (callee) {
        const site: CallSite = { line: nodeStartLine(node), callee, text: oneLine(node) };
        if (owner) {
          owner.calls.push(site);
        } else {
          moduleCalls.push(site);
        }
      }
      // 参数里的嵌套调用（如 foo(bar())）也要算作独立调用点
      for (const child of node.namedChildren) {
        walk(child, owner, className);
      }
      return;
    }

    for (const child of node.namedChildren) {
      walk(child, owner, className);
    }
  };

  for (const child of root.namedChildren) {
    walk(child, null, undefined);
  }

  // 函数定义 → 语义单元下标，点击节点时用于定位阶梯解释
  for (const fn of functions) {
    fn.unitIndex = findFunctionUnit(units, fn);
  }

  // ---- 调用目标解析：先当前文件，再工程索引 ----
  const localByDisplay = new Map<string, FnDef>();
  const localByRaw = new Map<string, FnDef[]>();
  for (const fn of functions) {
    localByDisplay.set(fn.display.replace(/\s+/g, ''), fn);
    const list = localByRaw.get(fn.name) ?? [];
    list.push(fn);
    localByRaw.set(fn.name, list);
  }

  const resolveLocal = (callee: string): FnDef | undefined => {
    const exact = localByDisplay.get(callee.replace(/\s+/g, '').replace(/::<[^>]*>/g, ''));
    if (exact) {
      return exact;
    }
    const base = calleeBaseName(callee);
    return localByRaw.get(base)?.[0];
  };

  const allSites: CallSite[] = [...moduleCalls, ...functions.flatMap((f) => f.calls)];
  let localCount = 0;
  let externalCount = 0;
  let unresolvedCount = 0;
  for (const site of allSites) {
    const target = resolveLocal(site.callee);
    if (target) {
      site.target = target;
      localCount++;
      continue;
    }
    const external = resolver?.resolveExternal(site.callee);
    if (external) {
      site.external = external;
      externalCount++;
    } else {
      unresolvedCount++;
    }
  }

  const ordered = [...functions].sort((a, b) => a.line - b.line);
  const localEdges = new Map<string, string[]>();
  for (const fn of ordered) {
    const targets = new Set<string>();
    for (const site of fn.calls) {
      if (site.target) {
        targets.add(site.target.id);
      }
    }
    localEdges.set(fn.id, [...targets]);
  }

  // ---- 入口：模块级调用 + main 函数（可能并存，形成多个入口流程） ----
  const reachable = new Set<string>();
  const markReachable = (ids: string[]): void => {
    const stack = [...ids];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      if (reachable.has(id)) {
        continue;
      }
      reachable.add(id);
      for (const next of localEdges.get(id) ?? []) {
        stack.push(next);
      }
    }
  };

  const moduleTargets = moduleCalls
    .map((site) => site.target?.id)
    .filter((id): id is string => !!id);
  markReachable(moduleTargets);

  const mainFunctions = ordered.filter((fn) => /^main$/i.test(fn.name));
  const extraMains = mainFunctions.filter((fn) => !reachable.has(fn.id));
  markReachable(extraMains.map((fn) => fn.id));

  let nodeCount = 0;
  let nodeSeq = 0;
  let truncatedFlag = false;

  const makeFunctionNode = (fn: FnDef, site?: CallSite): FlowNode => ({
    id: `n${nodeSeq++}`,
    kind: 'function',
    name: fn.name,
    display: fn.display,
    file: relPath,
    uri: fileUri,
    line: fn.line,
    endLine: fn.endLine,
    callLine: site?.line,
    callText: site?.text,
    unitIndex: fn.unitIndex >= 0 ? fn.unitIndex : undefined,
    children: [],
  });

  const makeExternalNode = (site: CallSite): FlowNode => {
    const external = site.external as FlowTarget;
    const name = calleeBaseName(site.callee) || site.callee;
    return {
      id: `n${nodeSeq++}`,
      kind: 'external',
      name,
      display: name,
      file: external.file,
      uri: external.uri,
      line: external.line,
      endLine: external.line,
      callLine: site.line,
      callText: site.text,
      children: [],
    };
  };

  const makeUnresolvedNode = (site: CallSite): FlowNode => {
    const name = calleeBaseName(site.callee) || site.callee;
    return {
      id: `n${nodeSeq++}`,
      kind: 'unresolved',
      name,
      display: site.callee || name,
      file: relPath,
      uri: fileUri,
      line: site.line,
      endLine: site.line,
      callLine: site.line,
      callText: site.text,
      children: [],
    };
  };

  const fillChildren = (
    node: FlowNode,
    calls: CallSite[],
    path: Set<string>,
    depth: number,
  ): void => {
    for (const site of calls) {
      if (nodeCount >= MAX_NODES) {
        truncatedFlag = true;
        node.truncated = true;
        break;
      }
      node.children.push(nodeForCall(site, path, depth));
    }
  };

  function nodeForCall(site: CallSite, path: Set<string>, depth: number): FlowNode {
    nodeCount++;
    if (site.target) {
      const node = makeFunctionNode(site.target, site);
      if (path.has(site.target.id)) {
        node.cycle = true;
        return node;
      }
      if (depth >= MAX_DEPTH) {
        node.truncated = true;
        truncatedFlag = true;
        return node;
      }
      const next = new Set(path);
      next.add(site.target.id);
      fillChildren(node, site.target.calls, next, depth + 1);
      return node;
    }
    if (site.external) {
      return makeExternalNode(site);
    }
    return makeUnresolvedNode(site);
  }

  const roots: FlowNode[] = [];
  if (moduleCalls.length > 0) {
    // 模块入口是"文件加载时执行的顶层语句"这一虚拟节点，不是函数，也不对应某段连续代码；
    // 只锚定首个顶层调用行，避免选中从第一个顶层调用到最后一个顶层调用的整段文件。
    const startLine = moduleCalls.reduce((min, site) => Math.min(min, site.line), moduleCalls[0].line);
    const moduleRoot: FlowNode = {
      id: `n${nodeSeq++}`,
      kind: 'module',
      name: '__module__',
      display: '__module__',
      file: relPath,
      uri: fileUri,
      line: startLine,
      endLine: startLine,
      children: [],
    };
    nodeCount++;
    fillChildren(moduleRoot, moduleCalls, new Set<string>(), 0);
    roots.push(moduleRoot);
  }
  for (const fn of extraMains) {
    const rootNode = makeFunctionNode(fn);
    nodeCount++;
    fillChildren(rootNode, fn.calls, new Set<string>([fn.id]), 1);
    roots.push(rootNode);
  }

  // ---- 游离函数 / 游离流程：从入口不可达的函数单独成树 ----
  const orphanCandidates = ordered.filter((fn) => !reachable.has(fn.id));
  const orphanCovered = new Set<string>();
  const floodOrphan = (startId: string): void => {
    const stack = [startId];
    while (stack.length > 0) {
      const id = stack.pop() as string;
      if (orphanCovered.has(id)) {
        continue;
      }
      orphanCovered.add(id);
      for (const next of localEdges.get(id) ?? []) {
        stack.push(next);
      }
    }
  };

  const orphanRootFns: FnDef[] = [];
  for (const fn of orphanCandidates) {
    if (orphanCovered.has(fn.id)) {
      continue;
    }
    const hasUncoveredCaller = orphanCandidates.some(
      (other) =>
        other.id !== fn.id
        && !orphanCovered.has(other.id)
        && (localEdges.get(other.id) ?? []).includes(fn.id),
    );
    if (hasUncoveredCaller) {
      continue;
    }
    orphanRootFns.push(fn);
    floodOrphan(fn.id);
  }
  // 互相调用的游离环：没有外部入口，取最早出现的函数作为该游离流程的根
  for (const fn of orphanCandidates) {
    if (!orphanCovered.has(fn.id)) {
      orphanRootFns.push(fn);
      floodOrphan(fn.id);
    }
  }

  const orphans: FlowNode[] = orphanRootFns.map((fn) => {
    const node = makeFunctionNode(fn);
    nodeCount++;
    fillChildren(node, fn.calls, new Set<string>([fn.id]), 1);
    return node;
  });

  return {
    file: relPath,
    fileUri,
    lang,
    entry: moduleCalls.length > 0 ? 'module' : (mainFunctions.length > 0 ? 'main' : 'none'),
    roots,
    orphans,
    stats: {
      functions: ordered.length,
      calls: allSites.length,
      local: localCount,
      external: externalCount,
      unresolved: unresolvedCount,
      orphans: orphanCandidates.length,
    },
    // 流程图只做 AST 提取与索引解析，不调用模型
    usage: { prompt: 0, completion: 0, total: 0, estimated: false },
    truncated: truncatedFlag,
  };
}

/** 找到函数定义对应的语义单元下标（同名函数取行号最贴近的那个） */
function findFunctionUnit(units: SemanticUnit[], fn: FnDef): number {
  let best = -1;
  let bestSpan = Number.POSITIVE_INFINITY;
  units.forEach((unit, index) => {
    if (unit.facts.kind !== 'function' || unit.facts.name !== fn.name) {
      return;
    }
    const range = unit.lines[0];
    if (!range || fn.line < range.start || fn.line > range.end) {
      return;
    }
    const span = range.end - range.start;
    if (span < bestSpan) {
      bestSpan = span;
      best = index;
    }
  });
  return best;
}
