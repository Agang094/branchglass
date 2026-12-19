// Static, receipted examples. No server, model or live network is used.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IntlMessageFormat } from 'intl-messageformat';
import { audit } from './audit.mjs';

const file = name => new URL('./'+name,import.meta.url);
const read = name => readFileSync(file(name),'utf8');
const json = name => JSON.parse(read(name));
const outputs = json('outputs.json'), pin = json('pin.json');
const cards = Object.fromEntries(Object.keys(outputs).map(key => {
  const raw = read(key+'.receipt.json');
  const bundle = JSON.parse(raw), evidence = outputs[key];
  assert.equal(evidence.cite.bundleSha256,'sha256-'+createHash('sha256').update(raw).digest('hex'));
  assert.equal(evidence.cite.pack.stateRoot,pin.stateRoot);
  assert.equal(evidence.verify.receiptId,bundle.receipt.receiptId);
  assert.equal(bundle.receipt.query,'BG'+key);
  return [key,{text:read(key+'.md'),...evidence}];
}));

// Display example data is invented. Re-render at precisely the same input after repair.
const examples = json('cases.json').map(row=>{
  const result = audit(row.en,row.zh), repaired = row.fix ? audit(row.en,row.fix) : null;
  assert.equal(result.status,row.status);
  if (repaired) assert.equal(repaired.status,'MATCH');
  const input = result.findings[0]?.input ?? {};
  const args = {recipient:'Min',buyer:'Dan',host:'Jo',name:'Lin',pin:'3072',serial:'K41',
    driver:'Yan',bay:'12',code:'C09',n:2,link:chunks=>'【'+chunks.join('')+'】',...input};
  const render = (s,l)=>new IntlMessageFormat(s,l).format(args);
  const preview = result.total === null ? null : [render(row.en,'en'),render(row.zh,'zh-CN'),
    row.fix ? render(row.fix,'zh-CN') : null];
  console.log(row.id.padEnd(12),result.status.padEnd(6),result.rule,JSON.stringify(input));
  return {...row,result,repaired,preview};
});
const data = JSON.stringify({cards,examples,pin}).replaceAll('<','\\u003c');
const html = String.raw`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Branchglass | English → 简体中文</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f2ea;color:#182d29;font:16px/1.5 system-ui,'Microsoft YaHei',sans-serif}
header{display:flex;justify-content:space-between;align-items:center;padding:19px 5%;background:#14372f;color:#f5f4eb}
header b{font-size:22px;letter-spacing:-.6px}header span,.mono,code,.caps{font:13px/1.5 ui-monospace,Consolas,monospace}
header i{display:inline-block;width:14px;height:14px;background:#ccf588;transform:rotate(45deg);margin:0 14px 1px 0}
main{max-width:1240px;padding:32px 4%;margin:auto}h1{font:clamp(30px,4.4vw,54px)/1.1 Georgia,serif;letter-spacing:-1px;margin:0 0 12px}
.intro{margin:0 0 28px;color:#465b51}.desk{display:grid;grid-template-columns:255px minmax(0,1fr);gap:26px;align-items:start}
.caps{letter-spacing:1px;color:#4b6559;text-transform:uppercase;font-size:12px}
nav{display:flex;flex-direction:column;gap:5px}button{cursor:pointer;text-align:left;font:inherit;border:1px solid transparent;border-radius:7px;padding:10px 14px;color:inherit;background:transparent}
nav button{display:grid;grid-template-columns:27px 1fr;align-items:baseline;font-size:14px;font-weight:600}
nav button span{font:12px monospace;opacity:.8}button:hover{background:#e6e8de}button[aria-pressed="true"]{color:white;background:#1b5041}
article{background:#fffefa;border:1px solid #dadcd3;padding:25px 30px;border-radius:12px;min-width:0;overflow-wrap:anywhere}
h2{font-size:25px;line-height:1.2;letter-spacing:-.7px;margin:0 0 6px}.zh{font-size:14px;color:#4f685d}
.head,.verdict{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap}
#swap{font-size:14px;border:1px solid #9aaea4;padding:8px 13px;border-radius:30px}
.verdict{justify-content:flex-start;margin:22px 0 15px;border-top:1px solid #dce3db;padding-top:18px;font:13px monospace}
#badge{padding:5px 10px;border-radius:5px;font-weight:bold;color:#912f10;background:#ffe2d4}
#badge[data-state=MATCH]{background:#d8f6d5;color:#185432}#badge[data-state=REVIEW]{background:#ffecb6;color:#624810}
.output{display:grid;grid-template-columns:1fr 1fr;gap:9px}.box{background:#f0f2ed;border-radius:8px;padding:14px 16px}
.box strong{display:block;font-size:22px;line-height:1.3;margin:10px 0 5px}.box code{color:#395744}
#hint{color:#304c42;margin:14px 0}#diff{line-height:1.7}
pre{font:13px/1.55 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f3ee;padding:13px;border-radius:5px}
details{border-top:1px solid #dce3db;padding:11px 0}summary{font-size:14px;font-weight:600;cursor:pointer}
#rule{white-space:pre-wrap;font-size:14px;line-height:1.55}.note{font-size:13px;color:#52695d;margin:15px 0 0}
footer{font-size:12px;color:#53685f;margin:20px 0;overflow-wrap:anywhere}
@media(max-width:760px){.desk{grid-template-columns:minmax(0,1fr);gap:14px}aside{min-width:0}nav{flex-direction:row;overflow:auto}nav button{min-width:175px}article{padding:18px}.output{grid-template-columns:1fr}header span{font-size:11px}}
</style>
<header><b><i></i>Branchglass</b><span>EN → 简体中文 / ICU</span></header>
<main>
<h1>Read the branch a user sees.</h1>
<p class="intro">Try eight message pairs. Inspect the failing input, compare a repair and read the rule behind the result.</p>
<div class="desk"><aside><p class="caps">Test cases · 08</p><nav aria-label="Message pairs" id="nav"></nav></aside>
<article>
<div class="head"><div><h2 id="title"></h2><div id="zhTitle" class="zh" lang="zh-CN"></div></div><button id="swap"></button></div>
<div class="verdict" aria-live="polite"><span id="badge"></span><span id="counts"></span></div>
<div class="output"><div class="box"><div class="caps">English</div><strong id="en"></strong><code id="path1"></code></div>
<div class="box"><div class="caps" id="tgt">简体中文</div><strong id="zh" lang="zh-CN"></strong><code id="path2"></code></div></div>
<pre id="diff"></pre>
<p id="hint"></p>
<details open><summary>ICU source strings</summary><pre id="pair"></pre></details>
<details><summary id="summary">Rule &amp; evidence</summary><p id="rule"></p><pre id="receipt"></pre></details>
<p class="note">Offline snapshot. Brackets 【 】 show link boundaries. Receipts verify rule retrieval. Translation meaning still needs human review.</p>
</article></div>
<footer>KNOWLEDGE IMAGE &nbsp;·&nbsp; <span id="sha" class="mono"></span></footer>
</main>
<script>
const {cards,examples,pin} = ${data};
const el = id=>document.getElementById(id);
const put = (id,value)=>el(id).textContent=value;
let selected=0,fixed=false;
examples.forEach((row,i)=>{
  const btn=document.createElement('button');
  const num=document.createElement('span');
  num.textContent='0'+(i+1);
  btn.append(num,document.createTextNode(row.title));
  btn.onclick=()=>{selected=i;fixed=false;draw()};
  el('nav').append(btn);
});
el('swap').onclick=()=>{fixed=!fixed;draw()};
put('sha',pin.sha256);
function draw(){
  const row=examples[selected], r=fixed ? row.repaired : row.result;
  [...el('nav').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  put('title',row.title);put('zhTitle',row.zhTitle);
  el('swap').hidden=!row.fix;
  put('swap',fixed?'↶ Original':'Try the fix →');
  put('badge',r.status); el('badge').dataset.state=r.status;
  put('counts',r.total===null ? 'Stopped before rendering' : r.failing+' of '+r.total+' input classes differ');
  const w=r.findings[0], original=row.result.findings[0];
  put('en',row.preview?.[0]??r.left?.join(', ')??'Profile check');
  put('zh',row.preview?.[fixed?2:1]??r.right?.join(', ')??'Review required');
  put('tgt',fixed?'简体中文 · repaired':'简体中文');
  put('path1',w?.source.path.join(' / ')||'');put('path2',w?.target.path.join(' / ')||'');
  const args=original ? JSON.stringify(original.input) : '';
  put('diff', w ? 'Input   '+args+'\nMissing '+(w.missing.join(', ')||'—')+'\nExtra   '+(w.extra.join(', ')||'—') :
    r.reason??(args?'Same input   '+args+'\n':'')+'All active fields and tag paths match.');
  put('hint',fixed?'The revised Chinese message passes the structural check for every input class.':row.hint);
  put('pair','EN   '+row.en+'\n\nZH   '+(fixed?row.fix:row.zh));
  const c=cards[r.rule];
  put('summary','Read BG'+r.rule+' · bilingual rule and receipt');
  put('rule',c.text);put('receipt',JSON.stringify({receiptId:c.verify.receiptId,integrity:c.verify.integrity,decision:c.verify.decision,...c.cite},null,2));
}
draw();
</script>
</html>
`;
if (process.argv.includes('--check')) assert.equal(read('index.html').replaceAll('\r\n','\n'),html);
else writeFileSync(file('index.html'),html);
