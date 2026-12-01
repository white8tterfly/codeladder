// 调用流程图面板（独立 Webview）：按调用栈展开的树形流程图。
// 节点点击 → 扩展打开定义位置并定位阶梯解释；调用行徽标 → 跳到调用行。

import * as vscode from 'vscode';
import type { CallFlow } from '../flow/callFlow';
import type { FlowText } from '../i18n';

export class FlowPanel implements vscode.Disposable {
  public static readonly viewType = 'codeReadable.flow';

  private panel: vscode.WebviewPanel | undefined;
  private handler: ((msg: any) => void) | undefined;
  private ui: FlowText;
  private ready = false;
  private pending: unknown[] = [];

  constructor(ui: FlowText) {
    this.ui = ui;
  }

  public setMessageHandler(cb: (msg: any) => void): void {
    this.handler = cb;
  }

  public setUi(ui: FlowText): void {
    this.ui = ui;
    if (this.panel) {
      this.panel.title = ui.windowTitle;
      this.post({ type: 'ui', ui });
    }
  }

  public show(): void {
    if (this.panel) {
      this.panel.title = this.ui.windowTitle;
      this.panel.reveal(vscode.ViewColumn.Beside);
      return;
    }
    this.attach(vscode.window.createWebviewPanel(
      FlowPanel.viewType,
      this.ui.windowTitle,
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [],
      },
    ));
  }

  public render(flow: CallFlow, ui?: FlowText): void {
    if (ui) {
      this.setUi(ui);
    }
    this.show();
    this.post({ type: 'render', flow });
  }

  public dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
    this.ready = false;
    this.pending = [];
  }

  private attach(webviewPanel: vscode.WebviewPanel): void {
    this.panel = webviewPanel;
    this.ready = false;
    this.pending = [];
    webviewPanel.webview.html = this.getHtml();
    webviewPanel.webview.onDidReceiveMessage((msg) => {
      if (msg && msg.type === 'ready') {
        this.ready = true;
        const queued = this.pending;
        this.pending = [];
        queued.forEach((m) => void webviewPanel.webview.postMessage(m));
        return;
      }
      this.handler?.(msg);
    });
    webviewPanel.onDidDispose(() => {
      if (this.panel === webviewPanel) {
        this.panel = undefined;
        this.ready = false;
        this.pending = [];
      }
    }, null, []);
  }

  private post(msg: unknown): void {
    if (!this.panel) {
      return;
    }
    if (!this.ready) {
      this.pending.push(msg);
      return;
    }
    void this.panel.webview.postMessage(msg);
  }

  private getHtml(): string {
    const js = FLOW_JS.replace('__UI__', JSON.stringify(this.ui));
    return `<!DOCTYPE html>
<html lang="${this.ui.locale}" data-theme="light">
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
      <p class="sub" id="sub">${this.ui.sub}</p>
    </div>
  </div>
  <span class="file" id="file"></span>
</header>
<div class="toolbar">
  <div class="stats" id="stats"></div>
  <label class="toggle"><input type="checkbox" id="show-ext" checked><span id="show-ext-label"></span></label>
</div>
<div class="hint" id="hint">${this.ui.hint}</div>
<main><div class="flow" id="flow"></div></main>
<script>${js}</script>
</body>
</html>`;
  }
}

const FLOW_CSS = `
:root{
  --bg:#f4f7fa;--surface:#ffffff;--surface-2:#f7fafc;--surface-3:#e9eff6;
  --line:#e3e9f1;--line-strong:#cbd6e2;
  --ink:#101b2b;--ink-2:#3a4c62;--ink-3:#55677c;
  --brand:#0f766e;--focus:#0d9488;
  --ok:#147a42;--ok-bg:#e6f6ec;--ai:#9a5a06;--ai-bg:#fdf3e2;
  --shadow-1:0 1px 2px rgba(16,38,58,.05);
  --shadow-2:0 10px 26px -14px rgba(16,38,58,.35);
  --tier:#0d9488;--tier-soft:#e8f7f4;--tier-ink:#0f6b63;--tier-line:#b9e6de;
  --mono:ui-monospace,'Cascadia Mono','Cascadia Code','SF Mono',Consolas,'Liberation Mono',monospace;
  --sans:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Noto Sans SC','Hiragino Sans GB','Microsoft YaHei UI','Microsoft YaHei',sans-serif;
}
:root[data-theme="dark"]{
  --bg:#0a111c;--surface:#0f1826;--surface-2:#131f30;--surface-3:#1b2a3d;
  --line:#1e2c3f;--line-strong:#2f4258;
  --ink:#edf3fa;--ink-2:#b6c4d6;--ink-3:#96a8bc;
  --brand:#5eead4;--focus:#5eead4;
  --ok:#5ed69a;--ok-bg:rgba(52,211,153,.14);--ai:#f0b95e;--ai-bg:rgba(245,158,11,.16);
  --shadow-1:0 1px 2px rgba(0,0,0,.35);
  --shadow-2:0 16px 34px -20px rgba(0,0,0,.9);
  --tier:#2dd4bf;--tier-soft:rgba(45,212,191,.10);--tier-ink:#5eead4;--tier-line:rgba(45,212,191,.35);
}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:14px;line-height:1.65;-webkit-font-smoothing:antialiased}
body::before{content:'';position:fixed;inset:0;pointer-events:none;z-index:0;
  background:
    radial-gradient(900px 260px at 18% -140px,rgba(13,148,136,.10),transparent 70%),
    linear-gradient(var(--line) 1px,transparent 1px) 0 0/100% 44px,
    linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/44px 100%;
  opacity:.42;mask-image:linear-gradient(180deg,rgba(0,0,0,.5),transparent 300px)}
*:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:8px}

header{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:13px 18px 11px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--surface),transparent)}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.mark{width:26px;height:26px;flex:0 0 auto;color:var(--brand)}
.brand-text{display:flex;flex-direction:column;min-width:0}
.brand h1{margin:0;font-size:15px;font-weight:700;line-height:1.35}
.brand .sub{margin:2px 0 0;font-size:11.5px;line-height:1.45;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.file{margin-left:auto;flex:0 0 auto;max-width:48%;font:11.5px var(--mono);color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:3px 9px}

.toolbar{position:relative;z-index:1;flex:0 0 auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 18px 0}
.stats{display:flex;flex-wrap:wrap;gap:6px}
.stat{font:600 10.5px/1 var(--mono);color:var(--tier-ink);background:var(--tier-soft);border:1px solid var(--tier-line);border-radius:999px;padding:4px 9px;white-space:nowrap}
.toggle{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--ink-2);cursor:pointer;user-select:none;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:4px 10px 4px 8px}
.toggle input{accent-color:var(--tier);margin:0}
.hint{position:relative;z-index:1;flex:0 0 auto;padding:8px 18px 10px;font-size:11.5px;line-height:1.6;color:var(--ink-3)}

main{position:relative;z-index:1;flex:1 1 auto;overflow:auto;min-height:0;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent}
.flow{max-width:980px;margin:0 auto;padding:0 18px 30px;display:flex;flex-direction:column;gap:16px}

.sec{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow-1);padding:13px 14px 15px}
.sec > h2{margin:0 0 11px;display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
.sec > h2::before{content:'';width:3px;height:12px;border-radius:2px;background:var(--tier)}
.sec.orphan > h2::before{background:var(--ai)}
.count{margin-left:auto;font:600 10.5px var(--mono);letter-spacing:0;text-transform:none;color:var(--ink-3)}
.none{margin:0;padding:2px 2px 4px;font-size:12.5px;line-height:1.7;color:var(--ink-3)}

.flow-tree{display:flex;flex-direction:column;gap:9px}
.flow-node{position:relative;min-width:0}
.flow-children{position:relative;display:flex;flex-direction:column;gap:9px;margin:9px 0 0 13px;padding-left:15px;border-left:1px dashed var(--line-strong)}
.flow-children > .flow-node::before{content:'';position:absolute;left:-15px;top:19px;width:13px;height:1px;background:var(--line-strong)}

.flow-card{position:relative;display:flex;align-items:center;flex-wrap:wrap;gap:7px;padding:9px 11px;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;cursor:pointer;transition:transform .15s ease,border-color .15s ease,box-shadow .15s ease,background .15s ease}
.flow-card:hover{transform:translateY(-1px);border-color:var(--tier);background:var(--surface);box-shadow:var(--shadow-2)}
.flow-card.is-external{border-style:dashed;background:transparent}
.flow-card.is-external:hover{border-color:var(--ai)}
.kind{flex:0 0 auto;font:700 10px/1 var(--sans);letter-spacing:.03em;border-radius:999px;padding:3px 7px;white-space:nowrap;color:var(--tier-ink);background:var(--tier-soft);border:1px solid var(--tier-line)}
.kind.module{color:var(--tier-ink);background:var(--tier-soft)}
.kind.function{color:var(--ok);background:var(--ok-bg);border-color:transparent}
.kind.external{color:var(--ai);background:var(--ai-bg);border-color:transparent}
.kind.unresolved{color:var(--ink-3);background:var(--surface-3);border-color:transparent}
.flow-name{min-width:0;font:700 13.5px var(--mono);letter-spacing:0;color:var(--ink);overflow-wrap:anywhere}
.flow-meta{font:11px var(--mono);color:var(--ink-3);white-space:nowrap}
.flow-call{flex:0 0 auto;margin-left:auto;font:600 10.5px/1 var(--mono);color:var(--tier-ink);background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:3px 7px;cursor:pointer;transition:border-color .12s ease,background .12s ease}
.flow-call:hover{border-color:var(--tier);background:var(--tier-soft)}
.flag{flex:0 0 auto;font:600 10px/1 var(--sans);border-radius:999px;padding:3px 7px;white-space:nowrap}
.flag.cycle{color:var(--ai);background:var(--ai-bg)}
.flag.trunc{color:var(--ink-3);background:var(--surface-3)}
.flow-note{flex:0 0 100%;margin:0;font-size:11px;line-height:1.6;color:var(--ink-3)}

.empty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:54px 22px;text-align:center;color:var(--ink-3);font-size:13.5px;line-height:1.7;background:var(--surface);border:1px dashed var(--line-strong);border-radius:14px}
@media (max-width:620px){
  header{padding:11px 14px 9px}
  .brand .sub{display:none}
  .file{max-width:42%}
  .toolbar{padding:9px 14px 0}
  .hint{padding:7px 14px 9px}
  .flow{padding:0 14px 24px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

const FLOW_JS = `
(function(){
  var vscode = acquireVsCodeApi();
  var UI = __UI__;
  var flow = null;
  var showExternal = true;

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
    return !showExternal && (node.kind === 'external' || node.kind === 'unresolved');
  }

  function nodeHtml(node){
    if(isHidden(node)){ return ''; }
    var kind = node.kind === 'module' ? UI.kindEntry
      : node.kind === 'external' ? UI.kindExternal
      : node.kind === 'unresolved' ? UI.kindUnresolved
      : UI.kindFunction;
    var name = node.kind === 'module' ? UI.kindModule : (node.display || node.name);
    var meta = '';
    if(node.kind !== 'module'){
      var filePrefix = (node.file && flow && node.file !== flow.file) ? (node.file + ' · ') : '';
      meta = '<span class="flow-meta">' + esc(filePrefix + lineLabel(node.line, node.endLine)) + '</span>';
    }
    var call = node.callLine
      ? '<button type="button" class="flow-call" data-call="' + node.callLine + '">' + esc(UI.callAt) + ' L' + node.callLine + '</button>'
      : '';
    var flags = '';
    if(node.cycle){ flags += '<span class="flag cycle">' + esc(UI.cycle) + '</span>'; }
    if(node.truncated){ flags += '<span class="flag trunc">' + esc(UI.truncated) + '</span>'; }
    var unit = (node.unitIndex == null) ? -1 : node.unitIndex;
    var card = '<div class="flow-card' + (node.kind === 'external' || node.kind === 'unresolved' ? ' is-external' : '') + '"' +
      ' role="button" tabindex="0" data-uri="' + attr(node.uri || '') + '"' +
      ' data-line="' + node.line + '" data-end="' + node.endLine + '" data-unit="' + unit + '">' +
      '<span class="kind ' + node.kind + '">' + esc(kind) + '</span>' +
      '<span class="flow-name">' + esc(name) + '</span>' + meta + call + flags +
      '</div>';

    var inner = '';
    var kids = node.children || [];
    for(var i=0;i<kids.length;i++){
      var child = kids[i];
      if(isHidden(child)){ continue; }
      inner += '<div class="flow-node">' + nodeHtml(child) + '</div>';
    }
    var children = inner ? '<div class="flow-children">' + inner + '</div>' : '';
    return card + children;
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

  function renderSection(title, nodes, emptyText, orphan){
    var html = '<section class="sec' + (orphan ? ' orphan' : '') + '"><h2>' + esc(title) +
      '<span class="count">' + nodes.length + '</span></h2>';
    if(!nodes.length){
      html += '<p class="none">' + esc(emptyText) + '</p>';
    } else {
      html += '<div class="flow-tree">';
      for(var i=0;i<nodes.length;i++){
        html += '<div class="flow-node">' + nodeHtml(nodes[i]) + '</div>';
      }
      html += '</div>';
    }
    return html + '</section>';
  }

  function render(){
    if(!flow){ return; }
    var file = document.getElementById('file');
    if(file){ file.textContent = flow.file || ''; }
    var label = document.getElementById('show-ext-label');
    if(label){ label.textContent = UI.showExternal; }
    var check = document.getElementById('show-ext');
    if(check){ check.checked = showExternal; }
    var hint = document.getElementById('hint');
    if(hint){ hint.textContent = UI.hint; }
    var sub = document.getElementById('sub');
    if(sub){ sub.textContent = UI.sub; }
    document.documentElement.lang = UI.locale || 'zh-CN';

    renderStats();
    var box = document.getElementById('flow');
    var stats = flow.stats || {};
    if(!stats.functions && !stats.calls){
      box.innerHTML = '<div class="empty">' + esc(UI.empty) + '</div>';
      return;
    }
    var html = renderSection(UI.entryTitle, flow.roots || [], UI.entryEmpty, false);
    html += renderSection(UI.orphanTitle, flow.orphans || [], UI.orphanEmpty, true);
    if(flow.truncated){
      html += '<p class="flow-note">' + esc(tpl(UI.truncatedNote, 400)) + '</p>';
    }
    box.innerHTML = html;
  }

  document.getElementById('flow').addEventListener('click', function(ev){
    var call = ev.target.closest ? ev.target.closest('.flow-call') : null;
    if(call){
      ev.stopPropagation();
      vscode.postMessage({
        type: 'jumpCall',
        uri: flow && flow.fileUri,
        line: parseInt(call.getAttribute('data-call'), 10) || 1
      });
      return;
    }
    var card = ev.target.closest ? ev.target.closest('.flow-card') : null;
    if(!card){ return; }
    var unit = parseInt(card.getAttribute('data-unit'), 10);
    vscode.postMessage({
      type: 'jump',
      uri: card.getAttribute('data-uri'),
      line: parseInt(card.getAttribute('data-line'), 10) || 1,
      endLine: parseInt(card.getAttribute('data-end'), 10) || 1,
      unitIndex: isNaN(unit) ? -1 : unit
    });
  });

  document.getElementById('flow').addEventListener('keydown', function(ev){
    if(ev.key !== 'Enter' && ev.key !== ' ') return;
    var card = ev.target.closest ? ev.target.closest('.flow-card') : null;
    if(!card) return;
    ev.preventDefault();
    card.click();
  });

  document.getElementById('show-ext').addEventListener('change', function(ev){
    showExternal = !!ev.target.checked;
    render();
  });

  window.addEventListener('message', function(ev){
    var msg = ev.data;
    if(!msg) return;
    if(msg.type === 'render'){
      flow = msg.flow;
      render();
    } else if(msg.type === 'ui'){
      UI = msg.ui;
      render();
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
`;
