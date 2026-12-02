// 运行时双语支持：设置项 codeLadder.language = auto | zh | en。
// auto 时跟随 IDE 显示语言（zh* → 中文，其余 → 英文）。

import * as vscode from 'vscode';

export type Lang = 'zh' | 'en';

export function getLang(): Lang {
  const raw = vscode.workspace.getConfiguration('codeLadder').get<string>('language') ?? 'auto';
  if (raw === 'zh' || raw === 'en') {
    return raw;
  }
  return (vscode.env.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export interface TierText {
  name: string;
  desc: string;
}

export interface UiText {
  locale: string;
  windowTitle: string;
  sub: string;
  /** 顶部视图切换条 */
  viewLadder: string;
  viewFlow: string;
  legendOk: string;
  legendAi: string;
  hint: string;
  /** token 用量徽标 */
  tokenUnit: string;
  tokenTip: string;
  tokenInput: string;
  tokenOutput: string;
  tokenEstimated: string;
  tokenCached: string;
  contextTitle: string;
  techTitle: string;
  contextBasis: string;
  ctxToggle: string;
  fidOk: string;
  fidInferred: string;
  fidAi: string;
  fidNoModel: string;
  fidFailed: string;
  /** 语义层未就绪时的阻断提示（业务背景 / L1 / L2 必须由模型生成） */
  llmNoModelTitle: string;
  llmNoModelBody: string;
  llmFailedTitle: string;
  llmFailedBody: string;
  llmLoadingTitle: string;
  llmLoadingBody: string;
  btnConfigure: string;
  btnRetry: string;
  btnReparse: string;
  btnReparseTip: string;
  msgNoModel: string;
  msgLlmFailed: (detail: string) => string;
  empty: string;
  tiers: Record<'L1' | 'L2' | 'L3' | 'L4', TierText>;
  progressIndexing: string;
  progressRebuild: string;
  statusLlm: string;
  statusLlmCached: string;
  statusLlmIncremental: (count: number, total: number) => string;
  statusLlmPartial: (done: number, total: number) => string;
  msgIndexed: (count: number) => string;
  msgUnsupported: string;
  msgNoEditor: string;
  msgNoUnits: string;
  msgConfigHint: string;
  errPrefix: string;
  /** 生成阶梯后询问是否同时绘制调用流程图 */
  flowOffer: string;
  flowOpen: string;
  flowLater: string;
  flowProgress: string;
  flowCrossFile: string;
  /** 流程图 LLM 语义升级询问 */
  flowLlmAsk: string;
  flowLlmYes: string;
  flowLlmNo: string;
  flowLlmNoModel: string;
}

/** 独立调用流程图面板的文案（全部为可序列化字符串） */
export interface FlowText {
  locale: string;
  windowTitle: string;
  sub: string;
  /** 顶部视图切换条 */
  viewLadder: string;
  viewFlow: string;
  entryTitle: string;
  entryEmpty: string;
  orphanTitle: string;
  orphanEmpty: string;
  kindEntry: string;
  kindModule: string;
  kindFunction: string;
  kindExternal: string;
  kindUnresolved: string;
  cycle: string;
  truncated: string;
  callAt: string;
  statFunctions: string;
  statCalls: string;
  statExternal: string;
  statOrphans: string;
  showExternal: string;
  showUnresolved: string;
  hint: string;
  empty: string;
  truncatedNote: string;
  tokenUnit: string;
  tokenTip: string;
  tokenInput: string;
  tokenOutput: string;
  tokenEstimated: string;
  tokenZero: string;
  tiers: Record<'L1' | 'L2' | 'L3' | 'L4', { name: string; desc: string }>;
  usageDraw: string;
  usageSemantic: string;
  usageSemanticTip: string;
  moduleLabel: string;
  llmMissing: string;
  tierLocked: string;
  llmGate: string;
  llmUpgrade: string;
  llmUpgrading: string;
  edgeCalls: string;
}

export interface SelectionLabels {
  locale: string;
  panelTitle: string;
  kinds: Record<'function' | 'class' | 'variable' | 'symbol' | 'snippet', string>;
  badgeAi: string;
  badgeLoading: string;
  badgeNoModel: string;
  badgeFailed: string;
  explainTitle: string;
  defTitle: string;
  refTitle: string;
  factsTitle: string;
  relatedTitle: string;
  codeTitle: string;
  defEmpty: string;
  refEmpty: string;
  loadingBody: string;
  noModelTitle: string;
  noModelBody: string;
  failedTitle: string;
  failedBody: string;
  btnConfigure: string;
  btnRetry: string;
  labelInputs: string;
  labelOutput: string;
  labelUsage: string;
  labelCautions: string;
  preciseNote: string;
  inferredNote: string;
  unnamed: string;
  defSummaryTpl: string;
  refSummaryTpl: string;
  moreRefsTpl: string;
  codeRangeTpl: string;
  tokenUnit: string;
  tokenTip: string;
  tokenInput: string;
  tokenOutput: string;
  tokenEstimated: string;
}

/** 选区解释弹窗的文案；labels 会原样发给 Webview，必须全部是可序列化字符串 */
export interface SelectionText {
  labels: SelectionLabels;
  msgNoEditor: string;
  msgUnsupported: string;
  msgNoSelection: string;
  msgNoModel: string;
  msgFailed: (detail: string) => string;
  statusAnalyzing: string;
}

const ZH: UiText = {
  locale: 'zh-CN',
  windowTitle: 'CodeLadder · 四档代码学习',
  sub: '四档投影 L1–L4 · 逐级从白话读懂代码',
  viewLadder: '四档解释',
  viewFlow: '调用流程',
  legendOk: '✓ 确定性（AST 推导）',
  legendAi: '⚠ AI 归纳（需模型）',
  hint: 'L1→L4 颜色由浅到深（越深越接近真实代码） · 点击解释块跳转并高亮整块 · 点行号徽章定位单行',
  tokenUnit: 'tokens',
  tokenTip: '本次分析消耗',
  tokenInput: '输入',
  tokenOutput: '输出',
  tokenEstimated: '按字符估算',
  tokenCached: '本次未调用模型（复用缓存）',
  contextTitle: '业务背景',
  techTitle: '技术背景',
  contextBasis: '依据：',
  ctxToggle: '点击收起 / 展开背景信息',
  fidOk: '✓ 确定性',
  fidInferred: '⚠ 推断',
  fidAi: '⚠ AI 归纳',
  fidNoModel: '⚠ 未接入模型',
  fidFailed: '⚠ 生成失败',
  llmNoModelTitle: '业务背景、意图与步骤需要模型生成',
  llmNoModelBody: 'CodeLadder 不再用模板猜测业务含义。配置一个 OpenAI 兼容端点（baseUrl / apiKey / model）后即可生成；未接入模型时只提供 L3 结构与 L4 代码。',
  llmFailedTitle: '模型调用失败',
  llmFailedBody: '请检查端点地址、API Key、模型名称与网络后重试。',
  llmLoadingTitle: '正在结合工程上下文归纳…',
  llmLoadingBody: '结构与行号已就绪，业务背景与 L1 / L2 正在生成。',
  btnConfigure: '配置模型',
  btnRetry: '重试',
  btnReparse: '重新解析',
  btnReparseTip: '忽略缓存重新解析当前文件，并重新生成全部解释',
  msgNoModel: 'CodeLadder：业务背景与 L1 / L2 需要接入模型后才能生成。',
  msgLlmFailed: (detail) => `CodeLadder：模型调用失败${detail ? `（${detail}）` : ''}。`,
  empty: '在受支持的文件里运行「CodeLadder：生成四档解释」',
  tiers: {
    L1: { name: '意图', desc: '纯白话 · 零术语' },
    L2: { name: '步骤', desc: '业务词汇 · 分步' },
    L3: { name: '逻辑', desc: '结构化 · 控制流' },
    L4: { name: '代码', desc: '真实实现' },
  },
  progressIndexing: 'CodeLadder：正在通读工程代码…',
  progressRebuild: 'CodeLadder：重建工程索引…',
  statusLlm: 'CodeLadder：LLM 正在结合工程上下文归纳…',
  statusLlmCached: 'CodeLadder：已复用上次分析，未调用模型',
  statusLlmIncremental: (count, total) => `CodeLadder：增量分析 ${count}/${total} 个变更单元…`,
  statusLlmPartial: (done, total) => `CodeLadder：本次分析了 ${done}/${total} 段，再次生成可继续补齐。`,
  msgIndexed: (count) => `CodeLadder：已索引 ${count} 个源码文件。`,
  msgUnsupported: 'CodeLadder 已支持 Python、TypeScript、C、C++、Java、Rust、Go 文件。',
  msgNoEditor: 'CodeLadder：请先打开一个受支持的源码文件。',
  msgNoUnits: 'CodeLadder：未能从该文件解析出可解释的代码块。',
  msgConfigHint: 'CodeLadder：在设置 codeLadder.language 中切换中英文（auto 跟随 IDE 语言）。',
  errPrefix: 'CodeLadder 解析失败：',
  flowOffer: 'CodeLadder：要同时绘制这个文件的调用流程图吗？',
  flowOpen: '生成流程图',
  flowLater: '暂不需要',
  flowProgress: 'CodeLadder：正在构建调用流程图…',
  flowCrossFile: 'CodeLadder：已打开定义位置。',
  flowLlmAsk: 'CodeLadder：流程图将调用模型生成 L1/L2 语义，可能消耗 token，是否继续？',
  flowLlmYes: '继续',
  flowLlmNo: '取消',
  flowLlmNoModel: 'CodeLadder：当前没有可用的模型，请先配置 CodeLadder LLM 或 IDE 模型。',
};

const EN: UiText = {
  locale: 'en',
  windowTitle: 'CodeLadder · Four-tier code reading',
  sub: 'Four tiers L1–L4 · climb from plain language to code',
  viewLadder: 'Ladder',
  viewFlow: 'Call flow',
  legendOk: '✓ Deterministic (from AST)',
  legendAi: '⚠ AI-written (needs a model)',
  hint: 'L1→L4 colors get darker as you approach real code · Click a block to jump and highlight it · Click a line badge to jump to that line',
  tokenUnit: 'tokens',
  tokenTip: 'Tokens used this run',
  tokenInput: 'Input',
  tokenOutput: 'Output',
  tokenEstimated: 'estimated from characters',
  tokenCached: 'No model call this run (reused cache)',
  contextTitle: 'Business context',
  techTitle: 'Technical context',
  contextBasis: 'Based on: ',
  ctxToggle: 'Click to collapse or expand background info',
  fidOk: '✓ Deterministic',
  fidInferred: '⚠ Inferred',
  fidAi: '⚠ AI-written',
  fidNoModel: '⚠ No model',
  fidFailed: '⚠ Failed',
  llmNoModelTitle: 'Business context, intent and steps need a model',
  llmNoModelBody: 'CodeLadder no longer guesses business meaning from templates. Configure an OpenAI-compatible endpoint (baseUrl / apiKey / model) to generate them; without a model only L3 structure and L4 code are shown.',
  llmFailedTitle: 'Model request failed',
  llmFailedBody: 'Check the endpoint URL, API key, model name and network, then retry.',
  llmLoadingTitle: 'Reading the project and generating…',
  llmLoadingBody: 'Structure and line numbers are ready; business context and L1 / L2 are being written.',
  btnConfigure: 'Configure model',
  btnRetry: 'Retry',
  btnReparse: 'Re-analyze',
  btnReparseTip: 'Ignore the cache, re-parse this file and regenerate every explanation',
  msgNoModel: 'CodeLadder: business context and L1 / L2 require a model. Configure one to generate them.',
  msgLlmFailed: (detail) => `CodeLadder: model request failed${detail ? ` (${detail})` : ''}.`,
  empty: 'Open a supported file and run "CodeLadder: Generate Four Tiers"',
  tiers: {
    L1: { name: 'Intent', desc: 'Plain words · no jargon' },
    L2: { name: 'Steps', desc: 'Business terms · step by step' },
    L3: { name: 'Logic', desc: 'Structure · control flow' },
    L4: { name: 'Code', desc: 'Actual implementation' },
  },
  progressIndexing: 'CodeLadder: reading the project…',
  progressRebuild: 'CodeLadder: rebuilding project index…',
  statusLlm: 'CodeLadder: LLM is summarizing with project context…',
  statusLlmCached: 'CodeLadder: reused the previous analysis; no model call',
  statusLlmIncremental: (count, total) => `CodeLadder: analyzing ${count}/${total} changed units…`,
  statusLlmPartial: (done, total) => `CodeLadder: analyzed ${done}/${total} units; run again to continue.`,
  msgIndexed: (count) => `CodeLadder: indexed ${count} source files.`,
  msgUnsupported: 'CodeLadder supports Python, TypeScript, C, C++, Java, Rust and Go files.',
  msgNoEditor: 'CodeLadder: open a supported source file first.',
  msgNoUnits: 'CodeLadder: no explainable code units found in this file.',
  msgConfigHint: 'CodeLadder: switch language with the codeLadder.language setting (auto follows the IDE language).',
  errPrefix: 'CodeLadder failed to parse: ',
  flowOffer: 'CodeLadder: also draw the call flow for this file?',
  flowOpen: 'Show call flow',
  flowLater: 'Not now',
  flowProgress: 'CodeLadder: building the call flow…',
  flowCrossFile: 'CodeLadder: opened the definition.',
  flowLlmAsk: 'CodeLadder: the flow will call the model to generate L1/L2 semantics and may consume tokens. Continue?',
  flowLlmYes: 'Continue',
  flowLlmNo: 'Cancel',
  flowLlmNoModel: 'CodeLadder: no model is available. Configure CodeLadder LLM or an IDE model first.',
};

export function uiText(lang: Lang): UiText {
  return lang === 'zh' ? ZH : EN;
}

const SELECTION_ZH: SelectionText = {
  labels: {
    locale: 'zh-CN',
    panelTitle: '解释选中代码',
    kinds: {
      function: '函数',
      class: '类',
      variable: '变量',
      symbol: '符号',
      snippet: '代码片段',
    },
    badgeAi: '⚠ AI 归纳',
    badgeLoading: '生成中',
    badgeNoModel: '⚠ 未接入模型',
    badgeFailed: '⚠ 生成失败',
    explainTitle: '解释',
    defTitle: '定义位置',
    refTitle: '引用位置',
    factsTitle: '确定事实',
    relatedTitle: '相关文件',
    codeTitle: '选中代码',
    defEmpty: '未找到定义（语言服务不可用，本地也未匹配到声明）',
    refEmpty: '未找到引用（语言服务不可用时会退回当前文件文本匹配）',
    loadingBody: '正在结合定义与引用位置生成解释…',
    noModelTitle: '解释需要模型生成',
    noModelBody: '定义与引用位置已经就绪；接入模型后会结合这些事实生成解释。',
    failedTitle: '模型调用失败',
    failedBody: '请检查端点地址、API Key、模型名称与网络后重试。',
    btnConfigure: '配置模型',
    btnRetry: '重试',
    labelInputs: '输入 / 参数',
    labelOutput: '输出 / 结果',
    labelUsage: '使用场景',
    labelCautions: '注意',
    preciseNote: '定义与引用来自语言服务',
    inferredNote: '语言服务不可用，定义与引用为本地推断',
    unnamed: '（未命名）',
    defSummaryTpl: '{n} 处',
    refSummaryTpl: '{n} 处引用 · {f} 个文件',
    moreRefsTpl: '另有 {n} 处未列出',
    codeRangeTpl: 'L{start}-L{end}',
    tokenUnit: 'tokens',
    tokenTip: '本次解释消耗',
    tokenInput: '输入',
    tokenOutput: '输出',
    tokenEstimated: '按字符估算',
  },
  msgNoEditor: 'CodeLadder：请先打开一个受支持的源码文件。',
  msgUnsupported: 'CodeLadder 已支持 Python、TypeScript、C、C++、Java、Rust、Go 文件。',
  msgNoSelection: 'CodeLadder：请先选中一段代码，或把光标放在要解释的标识符上。',
  msgNoModel: 'CodeLadder：解释选中代码需要接入模型。',
  msgFailed: (detail) => `CodeLadder：生成解释失败${detail ? `（${detail}）` : ''}。`,
  statusAnalyzing: 'CodeLadder：正在生成选中代码的解释…',
};

const SELECTION_EN: SelectionText = {
  labels: {
    locale: 'en',
    panelTitle: 'Explain selection',
    kinds: {
      function: 'function',
      class: 'class',
      variable: 'variable',
      symbol: 'symbol',
      snippet: 'code snippet',
    },
    badgeAi: '⚠ AI-written',
    badgeLoading: 'Generating',
    badgeNoModel: '⚠ No model',
    badgeFailed: '⚠ Failed',
    explainTitle: 'Explanation',
    defTitle: 'Definitions',
    refTitle: 'References',
    factsTitle: 'Deterministic facts',
    relatedTitle: 'Related files',
    codeTitle: 'Selected code',
    defEmpty: 'No definition found (the language server is unavailable and nothing matched locally).',
    refEmpty: 'No references found (falls back to a text scan of the current file without a language server).',
    loadingBody: 'Reading definitions and references, then writing the explanation…',
    noModelTitle: 'Explanations need a model',
    noModelBody: 'Definitions and references are ready; configure a model to turn them into an explanation.',
    failedTitle: 'Model request failed',
    failedBody: 'Check the endpoint URL, API key, model name and network, then retry.',
    btnConfigure: 'Configure model',
    btnRetry: 'Retry',
    labelInputs: 'Inputs / parameters',
    labelOutput: 'Output / result',
    labelUsage: 'Where it is used',
    labelCautions: 'Cautions',
    preciseNote: 'Definitions and references from the language server',
    inferredNote: 'Language server unavailable; definitions and references inferred locally',
    unnamed: '(unnamed)',
    defSummaryTpl: '{n} found',
    refSummaryTpl: '{n} references · {f} files',
    moreRefsTpl: '{n} more not listed',
    codeRangeTpl: 'L{start}-L{end}',
    tokenUnit: 'tokens',
    tokenTip: 'Tokens used for this explanation',
    tokenInput: 'Input',
    tokenOutput: 'Output',
    tokenEstimated: 'estimated from characters',
  },
  msgNoEditor: 'CodeLadder: open a supported source file first.',
  msgUnsupported: 'CodeLadder supports Python, TypeScript, C, C++, Java, Rust and Go files.',
  msgNoSelection: 'CodeLadder: select a code snippet or place the cursor on an identifier first.',
  msgNoModel: 'CodeLadder: explaining a selection requires a model.',
  msgFailed: (detail) => `CodeLadder: failed to generate the explanation${detail ? ` (${detail})` : ''}.`,
  statusAnalyzing: 'CodeLadder: explaining the selected code…',
};

export function selectionText(lang: Lang): SelectionText {
  return lang === 'zh' ? SELECTION_ZH : SELECTION_EN;
}

const FLOW_ZH: FlowText = {
  locale: 'zh-CN',
  windowTitle: 'CodeLadder · 调用流程',
  sub: '从入口按调用顺序展开 · 点击节点跳转定义，不切换视图',
  viewLadder: '四档解释',
  viewFlow: '调用流程',
  entryTitle: '入口流程',
  entryEmpty: '没有识别到入口调用（既没有模块级调用，也没有 main 函数）。',
  orphanTitle: '游离函数 / 游离流程',
  orphanEmpty: '没有游离函数：文件里的函数都能从入口走到。',
  kindEntry: '入口',
  kindModule: '模块级代码',
  kindFunction: '函数',
  kindExternal: '外部文件',
  kindUnresolved: '未解析',
  cycle: '↩ 已在上层调用栈',
  truncated: '… 展开已截断',
  callAt: '调用处',
  statFunctions: '{n} 个函数',
  statCalls: '{n} 个调用点',
  statExternal: '{n} 个外部 / 未解析',
  statOrphans: '{n} 个游离函数',
  showExternal: '包含外部调用',
  showUnresolved: '包含未解析调用',
  hint: '点击节点跳到源代码定义；点「调用处」跳到调用行。流程图由 AST 确定性生成，不调用模型。',
  empty: '这个文件里没有可绘制的函数调用。',
  truncatedNote: '调用关系过多，流程图只展开了前 {n} 个节点。',
  tokenUnit: 'tokens',
  tokenTip: '流程图生成消耗',
  tokenInput: '输入',
  tokenOutput: '输出',
  tokenEstimated: '按字符估算',
  tokenZero: '未调用模型（AST 确定性生成）',
  tiers: {
    L1: { name: '意图', desc: '纯白话 · 零术语' },
    L2: { name: '步骤', desc: '业务词汇 · 分步' },
    L3: { name: '逻辑', desc: '结构化 · 控制流' },
    L4: { name: '代码', desc: '真实实现' },
  },
  usageDraw: '绘制',
  usageSemantic: 'L1/L2 语义',
  usageSemanticTip: 'L1/L2 语义生成消耗（复用阶梯分析）',
  moduleLabel: '模块级代码',
  llmMissing: 'LLM 语义未生成',
  tierLocked: '需要 LLM 语义',
  llmGate: 'L1 / L2 档需要当前文件的语义数据；生成四档解释后会显示在这里。',
  llmUpgrade: '生成并升级',
  llmUpgrading: '正在生成…',
  edgeCalls: '调用 ×{n}',
};

const FLOW_EN: FlowText = {
  locale: 'en',
  windowTitle: 'CodeLadder · Call flow',
  sub: 'Expanded from the entry by call order · Click a node to open its definition; the view stays put',
  viewLadder: 'Ladder',
  viewFlow: 'Call flow',
  entryTitle: 'Entry flows',
  entryEmpty: 'No entry call found (no module-level calls and no main function).',
  orphanTitle: 'Orphan functions / flows',
  orphanEmpty: 'No orphan functions: every function is reachable from an entry.',
  kindEntry: 'Entry',
  kindModule: 'Module-level code',
  kindFunction: 'Function',
  kindExternal: 'Other file',
  kindUnresolved: 'Unresolved',
  cycle: '↩ Already on the call stack',
  truncated: '… Expansion truncated',
  callAt: 'call at',
  statFunctions: '{n} functions',
  statCalls: '{n} call sites',
  statExternal: '{n} external / unresolved',
  statOrphans: '{n} orphan functions',
  showExternal: 'Include external calls',
  showUnresolved: 'Include unresolved calls',
  hint: 'Click a node to jump to its source definition; click "call at" to jump to the call line. The flow is derived deterministically from the AST and does not call a model.',
  empty: 'No function calls to draw in this file.',
  truncatedNote: 'Too many calls; the flow stops after {n} nodes.',
  tokenUnit: 'tokens',
  tokenTip: 'Flow generation usage',
  tokenInput: 'Input',
  tokenOutput: 'Output',
  tokenEstimated: 'estimated from characters',
  tokenZero: 'No model call (deterministic AST)',
  tiers: {
    L1: { name: 'Intent', desc: 'Plain words · no jargon' },
    L2: { name: 'Steps', desc: 'Business terms · step by step' },
    L3: { name: 'Logic', desc: 'Structure · control flow' },
    L4: { name: 'Code', desc: 'Actual implementation' },
  },
  usageDraw: 'Draw',
  usageSemantic: 'L1/L2 semantics',
  usageSemanticTip: 'L1 / L2 semantic generation usage (reuses the ladder analysis)',
  moduleLabel: 'Module code',
  llmMissing: 'LLM semantics not generated',
  tierLocked: 'Needs LLM semantics',
  llmGate: 'The L1 / L2 view needs semantic data for this file. It appears here after the four tiers are generated.',
  llmUpgrade: 'Generate and upgrade',
  llmUpgrading: 'Generating…',
  edgeCalls: '{n} calls',
};

export function flowText(lang: Lang): FlowText {
  return lang === 'zh' ? FLOW_ZH : FLOW_EN;
}
