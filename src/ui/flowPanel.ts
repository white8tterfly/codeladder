// 调用流程视图模板：与四档解释共用同一个 Webview 页面，由顶部 Viewbar 切换。
// AST 图默认生成；LLM/L1/L2 语义标签需要四档数据，缺失时由扩展询问后再生成。
// 节点点击 → 打开源代码定义；调用行徽标 → 跳到调用行；两者都不切换视图。

import type { FlowText } from '../i18n';

/** 当前文件四档投影中可供流程图使用的语义文本（按语义单元下标索引） */
export interface FlowSemantic {
  available: boolean;
  l1?: Record<number, string>;
  l2?: Record<number, string>;
  l3?: Record<number, string>;
  l4?: Record<number, string>;
}

/** 流程视图的完整 HTML 文档；宿主面板切换视图时直接替换 webview.html */
export function flowPanelHtml(ui: FlowText): string {
  const js = FLOW_JS.replace('__UI__', JSON.stringify(ui));
  return `<!DOCTYPE html>
<html lang="${ui.locale}" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
<title>CodeLadder</title>
<style>${FLOW_CSS}</style>
</head>
<body>
<header>
  <div class="brand">
    <svg class="mark" viewBox="0 0 28 28" aria-hidden="true">
      <rect x=".75" y=".75" width="26.5" height="26.5" rx="8" fill="none" stroke="currentColor" stroke-opacity=".22"/>
      <rect x="7" y="5.5" width="14" height="5.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/>
      <rect x="7" y="19" width="6" height="5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/>
      <rect x="15" y="19" width="6" height="5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/>
      <path d="M14 11v3.6M10 19v-2.2h8V19" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <div class="brand-text">
      <h1>CodeLadder</h1>
      <p class="sub" id="sub">${ui.sub}</p>
    </div>
  </div>
  <div class="usage-group" id="usage"></div>
  <span class="file" id="file"></span>
</header>
<nav class="viewbar" id="viewbar" role="tablist">
  <button type="button" data-view="ladder" role="tab" aria-selected="false">${ui.viewLadder}</button>
  <button type="button" data-view="flow" class="on" role="tab" aria-selected="true">${ui.viewFlow}</button>
</nav>
<div class="tierbar" id="tierbar" role="tablist"></div>
<div class="toolbar">
  <div class="stats" id="stats"></div>
  <div class="toggles">
    <label class="toggle"><input type="checkbox" id="show-external" checked><span id="show-external-label"></span></label>
    <label class="toggle"><input type="checkbox" id="show-unresolved" checked><span id="show-unresolved-label"></span></label>
  </div>
</div>
<div class="hint" id="hint">${ui.hint}</div>
<div class="tabs" id="tabs"></div>
<main>
  <div id="gate"></div>
  <div class="graph" id="graph"></div>
  <div class="empty" id="empty"></div>
  <div class="note" id="note"></div>
</main>
<script>${js}</script>
</body>
</html>`;
}

const FLOW_CSS = `
:root{
  --bg:#f4f7fa;--surface:#ffffff;--surface-2:#f7fafc;--surface-3:#e9eff6;
  --line:#e3e9f1;--line-strong:#cbd6e2;--edge:#94a3b8;
  --ink:#101b2b;--ink-2:#3a4c62;--ink-3:#55677c;
  --brand:#0f766e;--focus:#0d9488;
  --ok:#147a42;--ok-bg:#e6f6ec;--ai:#9a5a06;--ai-bg:#fdf3e2;
  --shadow-1:0 1px 2px rgba(16,38,58,.05);
  --shadow-2:0 10px 26px -14px rgba(16,38,58,.35);
  --tier:#0d9488;--tier-soft:#e8f7f4;--tier-ink:#0f6b63;--tier-line:#b9e6de;
  --mono:ui-monospace,'Cascadia Mono','Cascadia Code','SF Mono',Consolas,'Liberation Mono',monospace;
  --sans:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Noto Sans SC','Hiragino Sans GB','Microsoft YaHei UI','Microsoft YaHei',sans-serif;
  --reading:'霞鹜文楷 屏幕阅读版','LXGW WenKai Screen','霞鹜文楷','LXGW WenKai',var(--sans);
}
:root[data-theme="dark"]{
  --bg:#0a111c;--surface:#0f1826;--surface-2:#131f30;--surface-3:#1b2a3d;
  --line:#1e2c3f;--line-strong:#2f4258;--edge:#54708e;
  --ink:#edf3fa;--ink-2:#b6c4d6;--ink-3:#96a8bc;
  --brand:#5eead4;--focus:#5eead4;
  --ok:#5ed69a;--ok-bg:rgba(52,211,153,.14);--ai:#f0b95e;--ai-bg:rgba(245,158,11,.16);
  --shadow-1:0 1px 2px rgba(0,0,0,.35);
  --shadow-2:0 16px 34px -20px rgba(0,0,0,.9);
  --tier:#2dd4bf;--tier-soft:rgba(45,212,191,.10);--tier-ink:#5eead4;--tier-line:rgba(45,212,191,.35);
}
/* 视图档位只保留两档：显示 L1 = 原 L2（步骤），L2 = 原 L4（代码） */
:root[data-tier="L1"]{--tier:#0d9488;--tier-soft:#ddf3ee;--tier-ink:#0c635c;--tier-line:#a0e1d7}
:root[data-tier="L2"]{--tier:#115e59;--tier-soft:#c5eae3;--tier-ink:#0a4641;--tier-line:#74ccbf}
:root[data-theme="dark"][data-tier="L1"]{--tier:#2dd4bf;--tier-soft:rgba(45,212,191,.10);--tier-ink:#7de9d8;--tier-line:rgba(125,233,216,.3)}
:root[data-theme="dark"][data-tier="L2"]{--tier:#99f6e4;--tier-soft:rgba(153,246,228,.16);--tier-ink:#ccfbf1;--tier-line:rgba(204,251,241,.35)}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;position:relative;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.7;letter-spacing:0;font-kerning:normal;-webkit-font-smoothing:antialiased}
body::before{content:'';position:fixed;inset:0;pointer-events:none;z-index:0;
  background:
    radial-gradient(900px 260px at 18% -140px,rgba(13,148,136,.10),transparent 70%),
    linear-gradient(var(--line) 1px,transparent 1px) 0 0/100% 44px,
    linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/44px 100%;
  opacity:.5;mask-image:linear-gradient(180deg,rgba(0,0,0,.55),transparent 320px)}
:root[data-theme="dark"] body::before{opacity:.35}
*:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:8px}

header{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;gap:12px;flex-wrap:wrap;row-gap:6px;padding:14px 20px 12px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--surface),transparent)}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.mark{width:26px;height:26px;flex:0 0 auto;color:var(--brand)}
.brand-text{display:flex;flex-direction:column;min-width:0}
.brand h1{margin:0;font-size:15px;font-weight:700;letter-spacing:0;line-height:1.35}
.brand .sub{margin:2px 0 0;font-size:11.5px;line-height:1.45;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.usage-group{margin-left:auto;display:flex;align-items:center;gap:6px;flex:0 0 auto}
.usage{display:inline-flex;align-items:center;flex:0 0 auto;white-space:nowrap;font:600 11px var(--mono);font-variant-numeric:tabular-nums;color:var(--tier-ink);background:var(--tier-soft);border:1px solid var(--tier-line);border-radius:999px;padding:3px 9px}
.file{flex:0 0 auto;max-width:38%;font:11.5px var(--mono);color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:3px 9px}

/* ---- 视图切换条：与阶梯视图同款 ---- */
.viewbar{position:relative;z-index:1;flex:0 0 auto;display:flex;gap:2px;padding:6px 20px 0;border-bottom:1px solid var(--line)}
.viewbar button{appearance:none;border:0;background:transparent;font:600 13px var(--sans);color:var(--ink-3);padding:7px 12px 10px;cursor:pointer;border-radius:8px 8px 0 0;position:relative;transition:color .15s ease,background .15s ease}
.viewbar button:hover{color:var(--ink-2);background:var(--surface-2)}
.viewbar button.on{color:var(--tier-ink)}
.viewbar button.on::after{content:'';position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--tier)}

/* ---- 两档卡片：与阶梯面板同款 ---- */
.tierbar{position:relative;z-index:1;flex:0 0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:12px 20px 0}
.tier-tab{position:relative;display:flex;flex-direction:column;gap:1px;padding:9px 11px 9px;font-family:inherit;color:var(--ink);text-align:left;cursor:pointer;background:var(--surface);border:1px solid var(--line);border-radius:11px;box-shadow:var(--shadow-1);transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease}
.tier-tab::after{content:'';position:absolute;left:11px;right:11px;top:-1px;height:2px;border-radius:2px;background:var(--tab);opacity:.18;transition:opacity .16s ease}
.tier-tab:hover{transform:translateY(-1px);border-color:var(--line-strong)}
.tier-tab.active{border-color:var(--tab);box-shadow:inset 0 0 0 1px var(--tab),var(--shadow-1)}
.tier-tab.active::after{opacity:1}
.tier-tab.locked{opacity:.7}
.tier-key{font:600 11px var(--mono);letter-spacing:.12em;color:var(--ink-3);transition:color .16s ease}
.tier-tab.active .tier-key{color:var(--tab)}
.tier-name{font-size:13.5px;font-weight:700;letter-spacing:0;line-height:1.4}
.tier-desc{font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tier-meter{display:flex;gap:3px;margin-top:6px}
.tier-meter i{height:3px;flex:1;border-radius:2px;background:var(--surface-3)}
.tier-meter i.on{background:var(--tab);opacity:.85}
.tier-tab[data-tier="L1"]{--tab:#0d9488}
.tier-tab[data-tier="L2"]{--tab:#115e59}
:root[data-theme="dark"] .tier-tab[data-tier="L1"]{--tab:#5eead4}
:root[data-theme="dark"] .tier-tab[data-tier="L2"]{--tab:#99f6e4}

.toolbar{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 20px 0}
.stats{display:flex;flex-wrap:wrap;gap:6px}
.stat{font:600 11px/1 var(--mono);color:var(--ink-2);background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:3px 9px;white-space:nowrap}
.toggles{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.toggle{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--ink-2);cursor:pointer;user-select:none;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:3px 9px 3px 7px}
.toggle input{accent-color:var(--tier);margin:0}
.hint{position:relative;z-index:1;flex:0 0 auto;padding:9px 20px 11px;font-size:12px;line-height:1.6;color:var(--ink-3)}

.tabs{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 20px 12px}
.tabs:empty{display:none}
.tabs-label{font:600 11px/1 var(--sans);letter-spacing:.02em;color:var(--ink-3);margin-right:2px}
.tabs button{display:inline-flex;align-items:center;gap:6px;appearance:none;border:1px solid var(--line);background:var(--surface);color:var(--ink-2);font:600 11.5px/1 var(--mono);letter-spacing:.02em;border-radius:999px;padding:5px 10px;cursor:pointer;white-space:nowrap;box-shadow:var(--shadow-1);transition:transform .15s ease,background .15s ease,color .15s ease,border-color .15s ease,box-shadow .15s ease}
.tabs button::before{content:'';width:5px;height:5px;border-radius:50%;background:var(--line-strong);transition:background .15s ease}
.tabs button:hover{transform:translateY(-1px);border-color:var(--line-strong);color:var(--ink);box-shadow:var(--shadow-2)}
.tabs button.on{background:var(--tier-soft);border-color:var(--tier);color:var(--ink)}
.tabs button.on::before{background:var(--tier)}

main{position:relative;z-index:1;flex:1 1 auto;overflow:auto;min-height:0;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent}
.graph{position:relative;margin:0 auto 24px;min-height:140px}
#edges{position:absolute;inset:0;overflow:visible;pointer-events:none}
.edge{fill:none;stroke:var(--edge);stroke-width:1.4;opacity:.9}
.edge.back{stroke-dasharray:4 4;opacity:.55}
.edge-label{font:9.5px var(--mono);fill:var(--ink-3);paint-order:stroke;stroke:var(--bg);stroke-width:3px;stroke-linejoin:round}

.gnode{position:absolute;display:flex;flex-direction:column;gap:3px;padding:8px 10px 20px 12px;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow-1);cursor:pointer;overflow:hidden;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease,background .16s ease}
.gnode::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:2px;border-radius:0 2px 2px 0;background:var(--tier);opacity:.45;transition:opacity .16s ease,width .16s ease}
.gnode:hover{transform:translateY(-1px);border-color:var(--line-strong);box-shadow:var(--shadow-2)}
.gnode:hover::before{opacity:.8;width:3px}
.gnode.is-external{border-style:dashed;background:transparent}
.gnode.is-external::before{display:none}
.gnode.is-external:hover{border-color:var(--ai)}
.gnode .top{display:flex;align-items:center;gap:6px;min-width:0;padding-right:22px}
.gnode .name{min-width:0;font:700 12.5px var(--mono);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gnode .meta{font:10.5px var(--mono);color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gnode .label{font-family:var(--reading);font-size:11.5px;line-height:1.5;color:var(--ink-2);white-space:pre-line;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:1.5em}
.kind{flex:0 0 auto;font:700 10.5px/1 var(--sans);letter-spacing:.03em;border-radius:999px;padding:2px 7px;white-space:nowrap;color:var(--tier-ink);background:var(--tier-soft);border:1px solid var(--tier-line)}
.kind.module{color:var(--tier-ink);background:var(--tier-soft)}
.kind.function{color:var(--ok);background:var(--ok-bg);border-color:transparent}
.kind.external{color:var(--ai);background:var(--ai-bg);border-color:transparent}
.kind.unresolved{color:var(--ink-3);background:var(--surface-3);border-color:transparent}
.gcall{position:absolute;right:7px;bottom:5px;appearance:none;font:600 11px/1 var(--mono);font-variant-numeric:tabular-nums;color:var(--tier-ink);background:var(--tier-soft);border:1px solid transparent;border-radius:6px;padding:1px 6px;cursor:pointer;transition:border-color .12s ease,background .12s ease}
.gcall:hover{border-color:var(--tier);background:var(--surface)}
.flag{position:absolute;right:6px;top:6px;font:700 9.5px/1 var(--sans);border-radius:999px;padding:2px 7px;white-space:nowrap}
.flag.cycle{color:var(--ai);background:var(--ai-bg)}
.flag.trunc{color:var(--ink-3);background:var(--surface-3)}

.gate{position:relative;z-index:1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 20px 10px;padding:10px 14px;border:1px dashed var(--line-strong);background:var(--surface);border-radius:12px;box-shadow:var(--shadow-1);font-size:12.5px;line-height:1.7;color:var(--ink-2)}
.gate:empty{display:none}
.gate button{appearance:none;border:1px solid var(--tier);background:var(--tier);color:#062320;font:600 12px/1 var(--sans);border-radius:8px;padding:7px 12px;cursor:pointer;transition:transform .15s ease,opacity .15s ease}
.gate button:hover{transform:translateY(-1px)}
.gate button:active{transform:none}
.gate button:disabled{opacity:.55;cursor:default;transform:none}

.empty{display:none;flex-direction:column;align-items:center;gap:12px;margin:0 20px 24px;padding:56px 24px;text-align:center;color:var(--ink-3);font-size:13.5px;line-height:1.8}
.note{margin:0 20px 24px;font-size:11.5px;line-height:1.6;color:var(--ink-3)}
.note:empty{display:none}

@media (max-width:700px){
  header{padding:12px 14px 10px}
  .brand .sub{display:none}
  .file{display:none}
  .tierbar{grid-template-columns:repeat(2,minmax(0,1fr));padding:10px 14px 0}
  .toolbar{padding:9px 14px 0}
  .hint{padding:8px 14px 10px}
  .tabs{padding:0 14px 8px}
  .gate,.empty,.note{margin-left:14px;margin-right:14px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

const FLOW_JS = `
(function(){
  var vscode = acquireVsCodeApi();
  var UI = __UI__;
  var flow = null;
  var semantic = null;
  var semanticUsage = null;
  /** 模型为未解析调用推断的用途，按节点展示名索引 */
  var unresolvedText = {};
  var showExternal = true;
  var showUnresolved = true;
  var activeTier = 'L1';
  /** 视图只保留两档：L1 = 原 L2（步骤），L2 = 原 L4（代码） */
  var TIER_ORDER = ['L1', 'L2'];
  var components = [];
  var activeComponent = 0;
  /** 最近一次布局的节点索引：档位切换只改标签，不重新布局 */
  var currentNodes = {};

  function syncTheme(){
    var cls = document.body.className || '';
    var light = /vscode-(light|high-contrast-light)/.test(cls);
    var dark = !light && /vscode-(dark|high-contrast)/.test(cls);
    if(!light && !dark && window.matchMedia){
      dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  syncTheme();
  if(window.MutationObserver){
    new MutationObserver(syncTheme).observe(document.body, {attributes:true, attributeFilter:['class']});
  }

  function esc(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function attr(s){
    return esc(s).replace(/"/g,'&quot;');
  }
  function tpl(text, n){
    return String(text).replace('{n}', String(n));
  }
  function lineLabel(line, end){
    return line === end ? ('L' + line) : ('L' + line + '-L' + end);
  }
  function isHidden(node){
    if(node.kind === 'external'){ return !showExternal; }
    if(node.kind === 'unresolved'){ return !showUnresolved; }
    return false;
  }
  function keyOf(node){
    if(node.kind === 'external' || node.kind === 'unresolved'){
      return [node.kind, node.uri || '', node.display || node.name].join('|');
    }
    return [node.kind, node.uri || '', node.unitIndex == null ? -1 : node.unitIndex, node.line, node.name].join('|');
  }
  function llmAvailable(){
    return !!(semantic && semantic.available);
  }
  function needsLlm(tier){
    return tier === 'L1' || tier === 'L2';
  }
  function semanticMap(tier){
    if(!semantic){ return null; }
    // 视图档位与四档解释的映射：L1 → 原 L2（步骤），L2 → 原 L4（代码）
    if(tier === 'L1'){ return semantic.l2 || null; }
    if(tier === 'L2'){ return semantic.l4 || null; }
    return null;
  }
  function semanticText(node){
    var map = semanticMap(activeTier);
    if(!map || node.unitIndex == null){ return ''; }
    var value = map[node.unitIndex];
    return value ? String(value).replace(/\\s*\\n+\\s*/g, ' · ') : '';
  }
  function labelFor(node){
    if(node.kind === 'external'){ return UI.kindExternal; }
    if(node.kind === 'unresolved'){
      return unresolvedText[node.display || node.name] || UI.kindUnresolved;
    }
    // 模块级入口的名称已经说明了身份，不再重复一行标签
    if(node.kind === 'module'){ return ''; }
    var text = semanticText(node);
    if(text){ return text; }
    return needsLlm(activeTier) ? UI.llmMissing : '';
  }
  function kindLabel(kind){
    if(kind === 'module'){ return UI.kindEntry; }
    if(kind === 'external'){ return UI.kindExternal; }
    if(kind === 'unresolved'){ return UI.kindUnresolved; }
    return UI.kindFunction;
  }
  function stat(text, n){
    return '<span class="stat">' + esc(tpl(text, n)) + '</span>';
  }

  function renderStats(){
    if(!flow){ return; }
    var s = flow.stats || {};
    var box = document.getElementById('stats');
    box.innerHTML = stat(UI.statFunctions, s.functions || 0) +
      stat(UI.statCalls, s.calls || 0) +
      stat(UI.statExternal, (s.external || 0) + (s.unresolved || 0)) +
      stat(UI.statOrphans, s.orphans || 0);
  }

  // 只展示累计 token 消耗，不区分绘制/语义，与阶梯面板保持一致
  function usageChip(text, tip){
    return '<span class="usage" title="' + attr(tip) + '">' + esc(text) + '</span>';
  }
  function renderUsage(){
    var el = document.getElementById('usage');
    if(!el || !flow){ return; }
    var u = semanticUsage;
    var total = u ? (Number(u.total) || 0) : 0;
    if(!u || !total){
      el.innerHTML = '';
      return;
    }
    var tip = [
      UI.tokenTip,
      UI.tokenInput + ' ' + (Number(u.prompt) || 0).toLocaleString(),
      UI.tokenOutput + ' ' + (Number(u.completion) || 0).toLocaleString()
    ];
    if(u.estimated){ tip.push(UI.tokenEstimated); }
    el.innerHTML = usageChip((u.estimated ? '≈' : '') + total.toLocaleString() + ' ' + UI.tokenUnit, tip.join('\\n'));
  }

  function buildComponents(){
    var list = [];
    var roots = flow.roots || [];
    var i;
    for(i = 0; i < roots.length; i++){
      list.push({kind: 'entry', root: roots[i], title: tabTitle(roots[i], false, i)});
    }
    var orphans = flow.orphans || [];
    for(i = 0; i < orphans.length; i++){
      list.push({kind: 'orphan', root: orphans[i], title: tabTitle(orphans[i], true, i)});
    }
    return list;
  }
  function tabTitle(node, orphan, index){
    var base = node.kind === 'module' ? UI.kindModule : (node.display || node.name || UI.kindFunction);
    return orphan ? (UI.orphanTab + ' · ' + base) : base;
  }

  function buildGraph(root){
    var nodes = {};
    var edges = [];
    var edgeMap = {};
    var order = 0;
    var rootKey = keyOf(root);
    function visit(node, parentKey){
      if(!node || isHidden(node)){ return; }
      var key = keyOf(node);
      var rec = nodes[key];
      if(!rec){
        rec = {key: key, node: node, depth: 0, order: order++, parents: [], children: [], expanded: false, selfLoop: false};
        nodes[key] = rec;
      } else {
        rec.node.cycle = !!(rec.node.cycle || node.cycle);
        rec.node.truncated = !!(rec.node.truncated || node.truncated);
      }
      if(parentKey && parentKey !== key){
        var ek = parentKey + '>' + key;
        var edge = edgeMap[ek];
        if(!edge){
          edge = {from: parentKey, to: key, lines: [], count: 0};
          edgeMap[ek] = edge;
          edges.push(edge);
        }
        edge.count++;
        if(node.callLine && edge.lines.indexOf(node.callLine) < 0){
          edge.lines.push(node.callLine);
        }
        if(rec.parents.indexOf(parentKey) < 0){ rec.parents.push(parentKey); }
        var parent = nodes[parentKey];
        if(parent && parent.children.indexOf(key) < 0){ parent.children.push(key); }
      } else if(parentKey === key){
        rec.selfLoop = true;
      }
      if(rec.expanded){ return; }
      rec.expanded = true;
      var kids = node.children || [];
      for(var i = 0; i < kids.length; i++){
        visit(kids[i], key);
      }
    }
    visit(root, null);
    if(!nodes[rootKey]){
      return {nodes: {}, edges: []};
    }
    // 用最短调用深度分层；共享函数/环回到浅层时作为回边
    var depth = {};
    depth[rootKey] = 0;
    var queue = [rootKey];
    while(queue.length){
      var k = queue.shift();
      var rec2 = nodes[k];
      if(!rec2){ continue; }
      var d = depth[k];
      for(var c = 0; c < rec2.children.length; c++){
        var childKey = rec2.children[c];
        if(depth[childKey] == null || depth[childKey] > d + 1){
          depth[childKey] = d + 1;
          queue.push(childKey);
        }
      }
    }
    Object.keys(nodes).forEach(function(k2){
      if(depth[k2] == null){ depth[k2] = 0; }
      nodes[k2].depth = depth[k2];
    });
    return {nodes: nodes, edges: edges};
  }

  function layoutGraph(graph){
    var keys = Object.keys(graph.nodes);
    var list = [];
    var depthSet = {};
    var i;
    for(i = 0; i < keys.length; i++){
      var rec = graph.nodes[keys[i]];
      list.push(rec);
      depthSet[rec.depth] = true;
    }
    var depths = [];
    Object.keys(depthSet).forEach(function(d){ depths.push(Number(d)); });
    depths.sort(function(a, b){ return a - b; });
    var layerOf = {};
    for(i = 0; i < depths.length; i++){ layerOf[depths[i]] = i; }
    var layers = [];
    for(i = 0; i < depths.length; i++){ layers.push([]); }
    list.sort(function(a, b){ return a.order - b.order; });
    for(i = 0; i < list.length; i++){
      layers[layerOf[list[i].depth]].push(list[i]);
    }
    var NODE_W = 210;
    var NODE_H = 96;
    var GAP_X = 30;
    var GAP_Y = 62;
    var PAD = 24;
    var maxCols = 1;
    for(i = 0; i < layers.length; i++){
      if(layers[i].length > maxCols){ maxCols = layers[i].length; }
    }
    var W = Math.max(320, PAD * 2 + maxCols * NODE_W + (maxCols - 1) * GAP_X);
    var H = Math.max(160, PAD * 2 + layers.length * NODE_H + (layers.length - 1) * GAP_Y);
    var pos = {};
    for(var li = 0; li < layers.length; li++){
      var layer = layers[li];
      var lw = layer.length * NODE_W + (layer.length - 1) * GAP_X;
      var start = (W - lw) / 2;
      for(i = 0; i < layer.length; i++){
        pos[layer[i].key] = {
          x: start + i * (NODE_W + GAP_X),
          y: PAD + li * (NODE_H + GAP_Y),
          layer: li
        };
      }
    }
    return {keys: keys, nodes: list, edges: graph.edges, layers: layers, pos: pos, W: W, H: H, NODE_W: NODE_W, NODE_H: NODE_H};
  }

  function edgePath(s, t, back, same, w, h){
    var sx;
    var sy;
    var tx;
    var ty;
    if(back){
      var rightSide = (s.x + w / 2) < 160;
      var bx = rightSide ? Math.max(s.x + w, t.x + w) + 18 : Math.min(s.x, t.x) - 18;
      sx = rightSide ? s.x + w : s.x;
      sy = s.y + h / 2;
      tx = rightSide ? t.x + w : t.x;
      ty = t.y + h / 2;
      return 'M' + sx + ' ' + sy + ' L' + bx + ' ' + sy + ' L' + bx + ' ' + ty + ' L' + tx + ' ' + ty;
    }
    if(same){
      var toRight = t.x > s.x;
      sx = toRight ? s.x + w : s.x;
      sy = s.y + h / 2;
      tx = toRight ? t.x : t.x + w;
      ty = t.y + h / 2;
      var mx = (sx + tx) / 2;
      return 'M' + sx + ' ' + sy + ' C' + mx + ' ' + sy + ' ' + mx + ' ' + ty + ' ' + tx + ' ' + ty;
    }
    sx = s.x + w / 2;
    sy = s.y + h;
    tx = t.x + w / 2;
    ty = t.y;
    if(Math.abs(sx - tx) < 1){
      return 'M' + sx + ' ' + sy + ' L' + tx + ' ' + ty;
    }
    var my = (sy + ty) / 2;
    return 'M' + sx + ' ' + sy + ' C' + sx + ' ' + my + ' ' + tx + ' ' + my + ' ' + tx + ' ' + ty;
  }

  function edgeMid(s, t, back, same, w, h){
    if(back){
      return {x: Math.min(s.x, t.x) - 12, y: (s.y + t.y) / 2 + h / 2};
    }
    if(same){
      return {x: (s.x + t.x) / 2 + w / 2, y: s.y + h / 2};
    }
    return {x: (s.x + t.x) / 2 + w / 2, y: (s.y + t.y) / 2 + h / 2};
  }

  function svgFor(layout){
    var parts = ['<svg id="edges" width="' + layout.W + '" height="' + layout.H + '" viewBox="0 0 ' + layout.W + ' ' + layout.H + '" aria-hidden="true">',
      '<defs>',
      '<marker id="arrow" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L9,4.5 L0,9 Z" fill="var(--edge)"/></marker>',
      '<marker id="arrow-back" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L9,4.5 L0,9 Z" fill="var(--edge)"/></marker>',
      '</defs>'];
    var showLabels = layout.edges.length <= 40;
    for(var i = 0; i < layout.edges.length; i++){
      var edge = layout.edges[i];
      var s = layout.pos[edge.from];
      var t = layout.pos[edge.to];
      if(!s || !t || edge.from === edge.to){ continue; }
      var back = t.layer < s.layer;
      var same = t.layer === s.layer;
      var d = edgePath(s, t, back, same, layout.NODE_W, layout.NODE_H);
      parts.push('<path class="edge' + (back ? ' back' : '') + '" d="' + d + '" marker-end="url(#' + (back ? 'arrow-back' : 'arrow') + ')"></path>');
      if(showLabels && edge.lines && edge.lines.length){
        var mid = edgeMid(s, t, back, same, layout.NODE_W, layout.NODE_H);
        var label = edge.lines.length === 1 ? ('L' + edge.lines[0]) : tpl(UI.edgeCalls, edge.lines.length);
        parts.push('<text class="edge-label" x="' + mid.x + '" y="' + mid.y + '">' + esc(label) + '</text>');
      }
    }
    parts.push('</svg>');
    return parts.join('');
  }

  function nodesFor(layout){
    var html = '';
    for(var i = 0; i < layout.nodes.length; i++){
      var rec = layout.nodes[i];
      var node = rec.node;
      var p = layout.pos[rec.key];
      if(!p){ continue; }
      var name = node.kind === 'module' ? UI.kindModule : (node.display || node.name);
      var filePrefix = (node.file && flow && node.file !== flow.file) ? (node.file + ' · ') : '';
      var meta = esc(filePrefix + lineLabel(node.line, node.endLine));
      var call = node.callLine
        ? '<button type="button" class="gcall" data-call="' + node.callLine + '">' + esc(UI.callAt) + ' L' + node.callLine + '</button>'
        : '';
      var flags = '';
      if(node.cycle || rec.selfLoop){
        flags += '<span class="flag cycle">' + esc(UI.cycle) + '</span>';
      }
      if(node.truncated){
        flags += '<span class="flag trunc">' + esc(UI.truncated) + '</span>';
      }
      var external = node.kind === 'external' || node.kind === 'unresolved';
      var label = labelFor(node);
      var title = node.kind === 'module' ? ' title="' + attr(UI.moduleHint) + '"' : '';
      html += '<div class="gnode' + (external ? ' is-external' : '') + '"' +
        ' role="button" tabindex="0"' + title +
        ' style="left:' + p.x + 'px;top:' + p.y + 'px;width:' + layout.NODE_W + 'px;height:' + layout.NODE_H + 'px"' +
        ' data-key="' + attr(rec.key) + '"' +
        ' data-uri="' + attr(node.uri || '') + '" data-line="' + node.line + '" data-end="' + node.endLine + '">' +
        '<div class="top"><span class="kind ' + node.kind + '">' + esc(kindLabel(node.kind)) + '</span>' +
        '<span class="name">' + esc(name) + '</span></div>' +
        (meta ? '<div class="meta">' + meta + '</div>' : '') +
        (label ? '<div class="label">' + esc(label) + '</div>' : '') +
        call + flags + '</div>';
    }
    return html;
  }

  function renderTabs(){
    var box = document.getElementById('tabs');
    if(!box){ return; }
    if(components.length <= 1){
      box.innerHTML = '';
      return;
    }
    var html = '<span class="tabs-label">' + esc(UI.tabsLabel) + '</span>';
    for(var i = 0; i < components.length; i++){
      html += '<button type="button" data-comp="' + i + '" aria-pressed="' + (i === activeComponent) + '" class="' + (i === activeComponent ? 'on' : '') + '">' +
        esc(components[i].title) + '</button>';
    }
    box.innerHTML = html;
  }

  function tierButton(tier){
    var meta = (UI.tiers && UI.tiers[tier]) || {name: tier, desc: ''};
    var locked = needsLlm(tier) && !llmAvailable();
    var idx = 0;
    for(var j = 0; j < TIER_ORDER.length; j++){ if(TIER_ORDER[j] === tier){ idx = j; } }
    var meter = '';
    for(var k = 0; k < TIER_ORDER.length; k++){
      meter += '<i' + (k <= idx ? ' class="on"' : '') + '></i>';
    }
    return '<button type="button" class="tier-tab' + (activeTier === tier ? ' active' : '') + (locked ? ' locked' : '') + '"' +
      ' data-tier="' + tier + '" role="tab" aria-pressed="' + (activeTier === tier) + '"' +
      (locked ? ' title="' + attr(UI.tierLocked) + '"' : '') + '>' +
      '<span class="tier-key">' + tier + '</span>' +
      '<span class="tier-name">' + esc(meta.name) + '</span>' +
      '<span class="tier-desc">' + esc(meta.desc) + '</span>' +
      '<span class="tier-meter" aria-hidden="true">' + meter + '</span></button>';
  }

  function renderTierbar(){
    document.documentElement.setAttribute('data-tier', activeTier);
    var bar = document.getElementById('tierbar');
    if(!bar){ return; }
    var html = '';
    for(var i = 0; i < TIER_ORDER.length; i++){
      html += tierButton(TIER_ORDER[i]);
    }
    bar.innerHTML = html;
  }

  function renderGate(){
    var gate = document.getElementById('gate');
    if(!gate){ return; }
    if(needsLlm(activeTier) && !llmAvailable()){
      gate.innerHTML = '<div class="gate"><span>' + esc(UI.llmGate) + '</span>' +
        '<button type="button" id="upgrade">' + esc(UI.llmUpgrade) + '</button></div>';
    } else {
      gate.innerHTML = '';
    }
  }

  function renderGraph(){
    var graphEl = document.getElementById('graph');
    var emptyEl = document.getElementById('empty');
    var noteEl = document.getElementById('note');
    currentNodes = {};
    if(!flow || !components.length){
      graphEl.innerHTML = '';
      graphEl.style.width = '0';
      graphEl.style.height = '0';
      emptyEl.style.display = 'flex';
      emptyEl.textContent = UI.empty;
      noteEl.textContent = '';
      return;
    }
    if(activeComponent >= components.length){ activeComponent = 0; }
    var graph = buildGraph(components[activeComponent].root);
    var layout = layoutGraph(graph);
    if(!layout.nodes.length){
      graphEl.innerHTML = '';
      graphEl.style.width = '0';
      graphEl.style.height = '0';
      emptyEl.style.display = 'flex';
      emptyEl.textContent = UI.empty;
      noteEl.textContent = '';
      return;
    }
    emptyEl.style.display = 'none';
    graphEl.style.width = layout.W + 'px';
    graphEl.style.height = layout.H + 'px';
    for(var ni = 0; ni < layout.nodes.length; ni++){
      currentNodes[layout.nodes[ni].key] = layout.nodes[ni].node;
    }
    graphEl.innerHTML = svgFor(layout) + nodesFor(layout);
    renderGate();
    noteEl.textContent = flow.truncated ? tpl(UI.truncatedNote, 400) : '';
  }

  /** 档位切换只更新节点标签与门禁，复用已有布局，避免整图重建卡顿 */
  function refreshLabels(){
    var cards = document.querySelectorAll('#graph .gnode');
    for(var i = 0; i < cards.length; i++){
      var card = cards[i];
      var node = currentNodes[card.getAttribute('data-key')];
      if(!node){ continue; }
      var label = labelFor(node);
      var el = card.querySelector('.label');
      if(label && !el){
        el = document.createElement('div');
        el.className = 'label';
        var call = card.querySelector('.gcall');
        if(call){ card.insertBefore(el, call); } else { card.appendChild(el); }
      }
      if(!label){
        if(el){ el.parentNode.removeChild(el); }
        continue;
      }
      if(el.textContent !== label){ el.textContent = label; }
    }
    renderGate();
  }

  function render(){
    if(!flow){ return; }
    var file = document.getElementById('file');
    if(file){ file.textContent = flow.file || ''; }
    var extLabel = document.getElementById('show-external-label');
    if(extLabel){ extLabel.textContent = UI.showExternal; }
    var extCheck = document.getElementById('show-external');
    if(extCheck){ extCheck.checked = showExternal; }
    var unLabel = document.getElementById('show-unresolved-label');
    if(unLabel){ unLabel.textContent = UI.showUnresolved; }
    var unCheck = document.getElementById('show-unresolved');
    if(unCheck){ unCheck.checked = showUnresolved; }
    var hint = document.getElementById('hint');
    if(hint){ hint.textContent = UI.hint; }
    var sub = document.getElementById('sub');
    if(sub){ sub.textContent = UI.sub; }
    var vb = document.getElementById('viewbar');
    if(vb){
      var lb = vb.querySelector('button[data-view="ladder"]');
      if(lb){ lb.textContent = UI.viewLadder; }
      var fb = vb.querySelector('button[data-view="flow"]');
      if(fb){ fb.textContent = UI.viewFlow; }
    }
    document.documentElement.lang = UI.locale || 'zh-CN';

    renderStats();
    renderUsage();
    renderTabs();
    renderTierbar();
    var stats = flow.stats || {};
    if(!stats.functions && !stats.calls){
      var graphEl = document.getElementById('graph');
      var emptyEl = document.getElementById('empty');
      graphEl.innerHTML = '';
      graphEl.style.width = '0';
      graphEl.style.height = '0';
      emptyEl.style.display = 'flex';
      emptyEl.textContent = UI.empty;
      document.getElementById('note').textContent = '';
      document.getElementById('gate').innerHTML = '';
      return;
    }
    renderGraph();
  }

  document.getElementById('viewbar').addEventListener('click', function(ev){
    var target = ev.target;
    if(!target || !target.closest){ return; }
    var btn = target.closest('button[data-view]');
    if(!btn){ return; }
    vscode.postMessage({type: 'switchView', view: btn.getAttribute('data-view')});
  });

  document.getElementById('tierbar').addEventListener('click', function(ev){
    var target = ev.target;
    if(!target || !target.closest){ return; }
    // 档位卡片内部还有多层 span，必须向上找按钮，否则点文字区域不生效
    var btn = target.closest('button[data-tier]');
    if(!btn){ return; }
    var tier = btn.getAttribute('data-tier');
    if(!tier || tier === activeTier){ return; }
    activeTier = tier;
    renderTierbar();
    refreshLabels();
  });

  document.getElementById('tabs').addEventListener('click', function(ev){
    var target = ev.target;
    if(!target || !target.closest){ return; }
    var btn = target.closest('button[data-comp]');
    if(!btn){ return; }
    var value = btn.getAttribute('data-comp');
    if(value == null){ return; }
    activeComponent = parseInt(value, 10) || 0;
    renderTabs();
    renderGraph();
  });

  document.getElementById('gate').addEventListener('click', function(ev){
    var target = ev.target;
    if(!target || target.id !== 'upgrade'){ return; }
    // 扩展侧有 flowUpgradePending 去重；这里不锁按钮，取消询问后仍可重试
    vscode.postMessage({type: 'upgrade'});
  });

  document.getElementById('graph').addEventListener('click', function(ev){
    var call = ev.target.closest ? ev.target.closest('.gcall') : null;
    if(call){
      ev.stopPropagation();
      vscode.postMessage({
        type: 'flowJumpCall',
        uri: flow && flow.fileUri,
        line: parseInt(call.getAttribute('data-call'), 10) || 1
      });
      return;
    }
    var card = ev.target.closest ? ev.target.closest('.gnode') : null;
    if(!card){ return; }
    vscode.postMessage({
      type: 'flowJump',
      uri: card.getAttribute('data-uri'),
      line: parseInt(card.getAttribute('data-line'), 10) || 1,
      endLine: parseInt(card.getAttribute('data-end'), 10) || 1
    });
  });

  document.getElementById('graph').addEventListener('keydown', function(ev){
    if(ev.key !== 'Enter' && ev.key !== ' '){ return; }
    var card = ev.target.closest ? ev.target.closest('.gnode') : null;
    if(!card){ return; }
    ev.preventDefault();
    card.click();
  });

  document.getElementById('show-external').addEventListener('change', function(ev){
    showExternal = !!ev.target.checked;
    render();
  });

  document.getElementById('show-unresolved').addEventListener('change', function(ev){
    showUnresolved = !!ev.target.checked;
    render();
  });

  window.addEventListener('message', function(ev){
    var msg = ev.data;
    if(!msg){ return; }
    if(msg.type === 'render'){
      flow = msg.flow;
      semantic = msg.semantic || null;
      semanticUsage = msg.usage || null;
      unresolvedText = msg.descriptions || {};
      components = buildComponents();
      activeComponent = 0;
      render();
    } else if(msg.type === 'ui'){
      UI = msg.ui;
      render();
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
`;
