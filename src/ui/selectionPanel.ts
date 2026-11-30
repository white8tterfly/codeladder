// 选中代码解释弹窗：独立的小型 Webview 面板。
// 显示「解释 / 定义位置 / 引用位置 / 确定事实 / 相关文件 / 选中代码」，点击位置可跳转。

import * as vscode from 'vscode';
import type { SelectionExplanation } from '../llm/client';
import type { CodeLocation, RelatedFile } from '../selection/selectionFacts';
import type { SelectionLabels } from '../i18n';

export type SelectionState = 'loading' | 'ready' | 'no-model' | 'failed';

export interface SelectionViewModel {
  labels: SelectionLabels;
  state: SelectionState;
  kindLabel: string;
  name: string;
  meta: string;
  badge: string;
  badgeClass: string;
  sourceNote: string;
  defSummary: string;
  refSummary: string;
  moreRefs: string;
  definitions: CodeLocation[];
  references: CodeLocation[];
  facts: string[];
  related: RelatedFile[];
  code: string;
  codeStart: number;
  codeRange: string;
  explanation?: SelectionExplanation;
  error?: string;
  usageText?: string;
  usageTip?: string;
}

export class SelectionPanel implements vscode.Disposable {
  public static readonly viewType = 'codeReadable.explainSelection';

  private panel: vscode.WebviewPanel | undefined;
  private ready = false;
  private pending: unknown[] = [];
  private handler: ((msg: any) => void) | undefined;

  public setMessageHandler(cb: (msg: any) => void): void {
    this.handler = cb;
  }

  /** 复用同一个面板；新选区只更新标题和内容 */
  public show(title: string): void {
    if (this.panel) {
      this.panel.title = title;
      this.panel.reveal(undefined, true);
      return;
    }
    const webviewPanel = vscode.window.createWebviewPanel(
      SelectionPanel.viewType,
      title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [],
      },
    );
    this.attach(webviewPanel);
  }

  public render(model: SelectionViewModel): void {
    this.post({ type: 'model', model });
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
    return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
<title>CodeLadder</title>
<style>${SELECTION_CSS}</style>
</head>
<body>
<header>
  <div class="head-main">
    <span class="kind" id="kind"></span>
    <div class="titles">
      <h1 id="name"></h1>
      <p class="meta" id="meta"></p>
    </div>
  </div>
  <span class="badge" id="badge"></span>
</header>
<main>
  <section class="card">
    <div class="card-head"><h2 id="explain-title"></h2></div>
    <div id="explain-body"></div>
  </section>
  <section class="card">
    <div class="card-head">
      <h2 id="def-title"></h2>
      <span class="source" id="source-note"></span>
      <span class="count" id="def-summary"></span>
    </div>
    <div id="defs"></div>
  </section>
  <section class="card">
    <div class="card-head"><h2 id="ref-title"></h2><span class="count" id="ref-summary"></span></div>
    <div id="refs"></div>
    <p class="more" id="more-refs" hidden></p>
  </section>
  <section class="card" id="facts-card" hidden>
    <div class="card-head"><h2 id="facts-title"></h2></div>
    <ul class="facts" id="facts"></ul>
  </section>
  <section class="card" id="related-card" hidden>
    <div class="card-head"><h2 id="related-title"></h2></div>
    <div class="chips" id="related"></div>
  </section>
  <section class="card">
    <div class="card-head"><h2 id="code-title"></h2><span class="count" id="code-range"></span></div>
    <pre class="code" id="code"></pre>
  </section>
</main>
<footer id="usage" hidden></footer>
<script>${SELECTION_JS}</script>
</body>
</html>`;
  }
}

const SELECTION_CSS = `
:root{
  --bg:#f4f7fa;--surface:#ffffff;--surface-2:#f7fafc;--surface-3:#e9eff6;
  --line:#e3e9f1;--line-strong:#cbd6e2;
  --ink:#101b2b;--ink-2:#3a4c62;--ink-3:#55677c;
  --brand:#0f766e;--focus:#0d9488;
  --ai:#9a5a06;--ai-bg:#fdf3e2;--ok:#147a42;
  --tok:#0f6b63;--tok-bg:#e8f7f4;
  --shadow-1:0 1px 2px rgba(16,38,58,.05);
  --mono:ui-monospace,'Cascadia Mono','Cascadia Code','SF Mono',Consolas,'Liberation Mono',monospace;
  --sans:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Noto Sans SC','Hiragino Sans GB','Microsoft YaHei UI','Microsoft YaHei',sans-serif;
  --reading:'霞鹜文楷 屏幕阅读版','LXGW WenKai Screen','霞鹜文楷','LXGW WenKai',var(--sans);
}
:root[data-theme="dark"]{
  --bg:#0a111c;--surface:#0f1826;--surface-2:#131f30;--surface-3:#1b2a3d;
  --line:#1e2c3f;--line-strong:#2f4258;
  --ink:#edf3fa;--ink-2:#b6c4d6;--ink-3:#96a8bc;
  --brand:#5eead4;--focus:#5eead4;
  --ai:#f0b95e;--ai-bg:rgba(245,158,11,.16);--ok:#5ed69a;
  --tok:#5eead4;--tok-bg:rgba(45,212,191,.10);
  --shadow-1:0 1px 2px rgba(0,0,0,.35);
}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:14px;line-height:1.65;-webkit-font-smoothing:antialiased}
*:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:8px}
header{flex:0 0 auto;display:flex;align-items:flex-start;gap:10px;padding:13px 16px 11px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,var(--surface),transparent)}
.head-main{display:flex;align-items:flex-start;gap:9px;min-width:0;flex:1 1 auto}
.kind{flex:0 0 auto;margin-top:2px;font:600 10.5px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--tok);background:var(--tok-bg);border:1px solid var(--line);border-radius:6px;padding:4px 7px;white-space:nowrap}
.titles{min-width:0}
h1{margin:0;font-size:14.5px;font-weight:700;line-height:1.4;overflow-wrap:anywhere}
.meta{margin:2px 0 0;font:11px var(--mono);color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.source{margin:3px 0 0;font-size:11px;color:var(--ink-3)}
.badge{flex:0 0 auto;font:700 10.5px/1 var(--sans);letter-spacing:.03em;border-radius:999px;padding:4px 8px;white-space:nowrap}
.badge.ai{color:var(--ai);background:var(--ai-bg)}
.badge.loading{color:var(--ink-3);background:var(--surface-3)}
.badge.no-model,.badge.failed{color:var(--ai);background:var(--ai-bg)}
main{flex:1 1 auto;min-height:0;overflow:auto;padding:12px 16px 18px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow-1);padding:11px 13px}
.card-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}
h2{margin:0;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
.count{margin-left:auto;font:600 10.5px var(--mono);color:var(--ink-3);white-space:nowrap}
.card-head .source{margin:0 0 0 auto;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
.card-head .source + .count{margin-left:8px}
.summary{margin:0 0 8px;font-family:var(--reading);font-size:15px;line-height:1.8;color:var(--ink)}
.points{margin:0;padding-left:17px;font-family:var(--reading);font-size:14px;line-height:1.8;color:var(--ink-2)}
.points li{margin:4px 0}
.points li::marker{color:var(--brand)}
.sub{margin-top:9px}
.sub h3{margin:0 0 3px;font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)}
.sub h3.warn{color:var(--ai)}
.sub p{margin:0;font-family:var(--reading);font-size:14px;line-height:1.8;color:var(--ink-2)}
.sub ul{margin:0;padding-left:16px;font-family:var(--reading);font-size:13.5px;line-height:1.75;color:var(--ink-2)}
.cautions li::marker{color:var(--ai)}
.none{margin:2px 0 4px;font-size:12.5px;color:var(--ink-3);line-height:1.7}
.loc,.ref{display:block;width:100%;text-align:left;background:transparent;border:1px solid transparent;border-radius:8px;padding:6px 7px;cursor:pointer;transition:background .12s ease,border-color .12s ease}
.loc:hover,.ref:hover{background:var(--surface-2);border-color:var(--line)}
.loc-file{display:flex;align-items:center;gap:6px;font:11.5px var(--mono);color:var(--ink-2)}
.loc-line{margin-left:auto;font:600 10.5px var(--mono);color:var(--tok);background:var(--tok-bg);border-radius:5px;padding:1px 5px}
.loc-preview,.ref code{display:block;margin-top:2px;font:11.5px/1.6 var(--mono);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.group + .group{margin-top:6px}
.group-head{display:flex;align-items:center;gap:6px;padding:2px 7px;font:11px var(--mono);color:var(--ink-3)}
.group-count{margin-left:auto;font-size:10.5px;color:var(--ink-3)}
.ref{display:flex;align-items:center;gap:7px}
.ref .ln{flex:0 0 auto;font:600 10.5px var(--mono);color:var(--tok);background:var(--tok-bg);border-radius:5px;padding:1px 5px}
.ref code{margin:0;min-width:0;flex:1 1 auto}
.more{margin:6px 7px 0;font-size:11px;color:var(--ink-3)}
.facts{margin:0;padding-left:16px;font-family:var(--reading);font-size:13px;line-height:1.75;color:var(--ink-2)}
.facts li::marker{color:var(--brand)}
.chips{display:flex;flex-wrap:wrap;gap:5px}
.chip{font:11px var(--mono);color:var(--ink-2);background:var(--surface-2);border:1px solid var(--line);border-radius:6px;padding:3px 7px;overflow-wrap:anywhere}
.chip b{color:var(--tok);font-weight:600}
.code{margin:0;font:12px/1.65 var(--mono);background:var(--surface-2);border:1px solid var(--line);border-radius:9px;padding:9px 11px;white-space:pre;overflow:auto;max-height:320px;color:var(--ink)}
.cln{display:inline-block;width:3.2em;color:var(--ink-3);user-select:none;text-align:right;padding-right:9px}
.loading{display:flex;align-items:center;gap:9px;color:var(--ink-2);font-size:13px;padding:4px 2px}
.dots{display:inline-flex;gap:3px}
.dots i{width:5px;height:5px;border-radius:50%;background:var(--brand);animation:pulse 1.1s ease-in-out infinite}
.dots i:nth-child(2){animation-delay:.16s}
.dots i:nth-child(3){animation-delay:.32s}
@keyframes pulse{0%,80%,100%{opacity:.2;transform:scale(.8)}40%{opacity:1;transform:none}}
.gate{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.gate-title{margin:0;font-size:13.5px;font-weight:700}
.gate-body{margin:0;font-family:var(--reading);font-size:13.5px;line-height:1.75;color:var(--ink-2)}
.err{margin:2px 0 0;max-width:100%;font:11px/1.6 var(--mono);color:var(--ai);background:var(--ai-bg);border-radius:6px;padding:4px 8px;white-space:pre-wrap;overflow-wrap:anywhere}
.gate-actions{display:flex;gap:7px;margin-top:4px}
.btn{font:600 12px/1 var(--sans);padding:7px 12px;border-radius:8px;border:1px solid var(--line-strong);background:var(--surface);color:var(--ink);cursor:pointer;transition:border-color .15s ease,transform .15s ease}
.btn:hover{border-color:var(--brand);transform:translateY(-1px)}
.btn.primary{background:var(--brand);border-color:var(--brand);color:#062320}
footer{flex:0 0 auto;padding:0 16px 12px;font:600 10.5px var(--mono);color:var(--ink-3);text-align:right}
footer[hidden]{display:none}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

const SELECTION_JS = `
(function(){
  var vscode = acquireVsCodeApi();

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

  function el(id){ return document.getElementById(id); }
  function esc(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function attr(s){
    return esc(s).replace(/"/g,'&quot;');
  }
  function fill(id, value){
    var node = el(id);
    if(node){ node.textContent = value || ''; }
  }

  function lineRange(line, endLine){
    return line === endLine ? ('L' + line) : ('L' + line + '-L' + endLine);
  }

  function locButton(loc){
    var range = lineRange(loc.line, loc.endLine);
    return '<button type="button" class="loc" data-uri="' + attr(loc.uri) + '" data-line="' + loc.line + '" data-end="' + loc.endLine + '">' +
      '<span class="loc-file">' + esc(loc.relPath) + '<span class="loc-line">' + range + '</span></span>' +
      (loc.preview ? '<code class="loc-preview">' + esc(loc.preview) + '</code>' : '') +
    '</button>';
  }

  function renderDefs(model){
    var box = el('defs');
    if(!model.definitions.length){
      box.innerHTML = '<p class="none">' + esc(model.labels.defEmpty) + '</p>';
      return;
    }
    var html = '';
    for(var i=0;i<model.definitions.length;i++){
      html += locButton(model.definitions[i]);
    }
    box.innerHTML = html;
  }

  function renderRefs(model){
    var box = el('refs');
    var more = el('more-refs');
    if(!model.references.length){
      box.innerHTML = '<p class="none">' + esc(model.labels.refEmpty) + '</p>';
      more.hidden = true;
      return;
    }
    var order = [];
    var groups = {};
    for(var i=0;i<model.references.length;i++){
      var r = model.references[i];
      if(!groups[r.relPath]){ groups[r.relPath] = []; order.push(r.relPath); }
      groups[r.relPath].push(r);
    }
    var html = '';
    for(var g=0; g<order.length; g++){
      var rel = order[g];
      var items = groups[rel];
      html += '<div class="group"><div class="group-head"><span>' + esc(rel) + '</span><span class="group-count">' + items.length + '</span></div>';
      for(var j=0;j<items.length;j++){
        var it = items[j];
        html += '<button type="button" class="ref" data-uri="' + attr(it.uri) + '" data-line="' + it.line + '" data-end="' + it.endLine + '">' +
          '<span class="ln">L' + it.line + '</span><code>' + esc(it.preview || ('L' + it.line)) + '</code></button>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    more.textContent = model.moreRefs || '';
    more.hidden = !model.moreRefs;
  }

  function renderExplain(model){
    var body = el('explain-body');
    var L = model.labels;
    if(model.state === 'loading'){
      body.innerHTML = '<div class="loading"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>' + esc(L.loadingBody) + '</span></div>';
      return;
    }
    if(model.state === 'no-model' || model.state === 'failed'){
      var title = model.state === 'no-model' ? L.noModelTitle : L.failedTitle;
      var msg = model.state === 'no-model' ? L.noModelBody : L.failedBody;
      var err = (model.state === 'failed' && model.error) ? '<pre class="err">' + esc(model.error) + '</pre>' : '';
      body.innerHTML = '<div class="gate"><p class="gate-title">' + esc(title) + '</p><p class="gate-body">' + esc(msg) + '</p>' + err +
        '<div class="gate-actions"><button type="button" class="btn primary" data-act="openSettings">' + esc(L.btnConfigure) + '</button>' +
        '<button type="button" class="btn" data-act="retry">' + esc(L.btnRetry) + '</button></div></div>';
      return;
    }
    var x = model.explanation;
    if(!x){
      body.innerHTML = '<p class="none">' + esc(L.loadingBody) + '</p>';
      return;
    }
    var html = '<p class="summary">' + esc(x.summary) + '</p>';
    if(x.points && x.points.length){
      html += '<ul class="points">';
      for(var i=0;i<x.points.length;i++){ html += '<li>' + esc(x.points[i]) + '</li>'; }
      html += '</ul>';
    }
    if(x.inputs && x.inputs.length){
      html += '<div class="sub"><h3>' + esc(L.labelInputs) + '</h3><ul>';
      for(var k=0;k<x.inputs.length;k++){ html += '<li>' + esc(x.inputs[k]) + '</li>'; }
      html += '</ul></div>';
    }
    if(x.output){ html += '<div class="sub"><h3>' + esc(L.labelOutput) + '</h3><p>' + esc(x.output) + '</p></div>'; }
    if(x.usage){ html += '<div class="sub"><h3>' + esc(L.labelUsage) + '</h3><p>' + esc(x.usage) + '</p></div>'; }
    if(x.cautions && x.cautions.length){
      html += '<div class="sub"><h3 class="warn">' + esc(L.labelCautions) + '</h3><ul class="cautions">';
      for(var m=0;m<x.cautions.length;m++){ html += '<li>' + esc(x.cautions[m]) + '</li>'; }
      html += '</ul></div>';
    }
    body.innerHTML = html;
  }

  function renderFacts(model){
    var card = el('facts-card');
    var list = el('facts');
    if(!model.facts.length){ card.hidden = true; return; }
    var html = '';
    for(var i=0;i<model.facts.length;i++){ html += '<li>' + esc(model.facts[i]) + '</li>'; }
    list.innerHTML = html;
    card.hidden = false;
  }

  function renderRelated(model){
    var card = el('related-card');
    var box = el('related');
    if(!model.related.length){ card.hidden = true; return; }
    var html = '';
    for(var i=0;i<model.related.length;i++){
      var r = model.related[i];
      var names = (r.names && r.names.length) ? ' <b>' + esc(r.names.join(', ')) + '</b>' : '';
      html += '<span class="chip">' + esc(r.relPath) + names + '</span>';
    }
    box.innerHTML = html;
    card.hidden = false;
  }

  function renderCode(model){
    var box = el('code');
    if(!model.code){ box.textContent = ''; return; }
    var lines = model.code.split('\\n');
    var last = model.codeStart + Math.max(0, lines.length - 1);
    var pad = String(last).length;
    var html = '';
    for(var i=0;i<lines.length;i++){
      var num = String(model.codeStart + i);
      while(num.length < pad){ num = ' ' + num; }
      html += '<span class="cln">' + esc(num) + '</span>' + esc(lines[i]) + '\\n';
    }
    box.innerHTML = html;
  }

  function renderUsage(model){
    var box = el('usage');
    if(!model.usageText){ box.hidden = true; box.textContent = ''; box.title = ''; return; }
    box.hidden = false;
    box.textContent = model.usageText;
    box.title = model.usageTip || '';
  }

  function render(model){
    var L = model.labels;
    document.documentElement.lang = L.locale;
    fill('kind', model.kindLabel);
    fill('name', model.name || L.unnamed);
    fill('meta', model.meta);
    fill('badge', model.badge);
    var badge = el('badge');
    if(badge){ badge.className = 'badge ' + model.badgeClass; }

    fill('explain-title', L.explainTitle);
    fill('def-title', L.defTitle);
    fill('ref-title', L.refTitle);
    fill('facts-title', L.factsTitle);
    fill('related-title', L.relatedTitle);
    fill('code-title', L.codeTitle);
    fill('source-note', model.sourceNote);
    fill('def-summary', model.defSummary);
    fill('ref-summary', model.refSummary);
    fill('code-range', model.codeRange);

    renderExplain(model);
    renderDefs(model);
    renderRefs(model);
    renderFacts(model);
    renderRelated(model);
    renderCode(model);
    renderUsage(model);
  }

  document.addEventListener('click', function(ev){
    var act = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if(act){
      vscode.postMessage({ type: act.getAttribute('data-act') });
      return;
    }
    var loc = ev.target.closest ? ev.target.closest('[data-uri]') : null;
    if(loc){
      vscode.postMessage({
        type: 'open',
        uri: loc.getAttribute('data-uri'),
        line: parseInt(loc.getAttribute('data-line'), 10) || 1,
        endLine: parseInt(loc.getAttribute('data-end'), 10) || 1
      });
    }
  });

  window.addEventListener('message', function(ev){
    var msg = ev.data;
    if(!msg) return;
    if(msg.type === 'model'){ render(msg.model); }
  });

  vscode.postMessage({ type: 'ready' });
})();
`;
