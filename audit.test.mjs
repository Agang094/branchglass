import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IntlMessageFormat} from 'intl-messageformat';
import {audit,bindRule} from './audit.mjs';

const cases = JSON.parse(readFileSync(new URL('./cases.json',import.meta.url)));
test('a valid receipt for the wrong rule is rejected',()=>{
  const read = f => JSON.parse(readFileSync(new URL('./'+f,import.meta.url)));
  const receipt = read('slots.receipt.json');
  const cite = read('outputs.json').slots.cite;
  const pin = read('pin.json');
  assert.equal(bindRule('slots',receipt,cite,pin).query,'BGslots');
  assert.throws(()=>bindRule('scope',receipt,cite,pin));
});
for (const row of cases) {
  test('gold / '+row.id,()=>{
    const result = audit(row.en,row.zh);
    for (const field of ['status','rule','total','failing']) assert.equal(result[field],row[field]);
    if (row.input) assert.deepEqual(result.findings[0].input,row.input);
    if (row.fix) assert.equal(audit(row.en,row.fix).status,'MATCH');
  });
}

test('the first witness really prints the wrong person in a separate formatter',()=>{
  const {en,zh,fix} = cases[0];
  const input = {buyer:'DAN',recipient:'MIN',...audit(en,zh).findings[0].input};
  assert.equal(new IntlMessageFormat(en,'en').format(input),'Send to MIN');
  assert.equal(new IntlMessageFormat(zh,'zh-CN').format(input),'寄给DAN');
  assert.equal(new IntlMessageFormat(fix,'zh-CN').format(input),'寄给MIN');
});

test('a second use of a control must agree with the first',()=>{
  const en='{mode, select, a {{mode, select, a {{x}} other {{impossible}}}} other {{y}}}';
  const zh='{mode, select, a {{x}} other {{y}}}';
  const r=audit(en,zh);
  assert.equal(r.status,'MATCH');
  assert.equal(r.checked,2);
});

test('the other witness never collides with an explicit fallback lookalike',()=>{
  const en = '{x, select, _else {{name}} other {{name}}}';
  const zh = '{x, select, _else {{name}} other {{wrong}}}';
  assert.deepEqual(audit(en,zh).findings[0].input,{x:'_else_'});
});

test('explicit arms on the translation side and nested scope paths count',()=>{
  const a = audit('{n,plural,other {#}}','{n,plural,=88 {{count}} other {#}}');
  assert.deepEqual(a.findings[0].input,{n:88});
  assert.equal(a.failing,1);
  assert.equal(audit('<b><a>{n}</a></b>','<a><b>{n}</b></a>').rule,'scope');
  assert.equal(audit('<b>lost?</b>','文字').rule,'scope');
  assert.equal(audit('{file}{file}','{file}').findings[0].missing.length,1);
  assert.equal(audit('{file}','{file, number}').status,'BLOCK');
});

test('two different failure classes produce two witnesses',()=>{
  const result = audit('{x,select,a {{n}} other {<i>{n}</i>}}','{x,select,a {{m}} other {{n}}}');
  assert.deepEqual(result.findings.map(x=>x.rule),['slots','scope']);
  assert.equal(result.failing,2);
});

test('a select inside a plural may turn a pound into literal text',()=>{
  const en = '{n,plural,one {{g,select,f {<b>#</b> her file} other {<b>#</b> their file}}} other {<b>#</b> files}}';
  const zh = '{n,plural,other {<b>{n}</b> 个文件}}';
  const render = (s,lang,n) => new IntlMessageFormat(s,lang).format({n,g:'f',b:parts=>parts.join('')});
  assert.equal(audit(en,zh).rule,'selector');
  assert.equal(render(en,'en',1),'# her file');
  assert.equal(render(zh,'zh-CN',1),'1 个文件');
  // Preserve the selector and make the numeric display explicit inside it.
  const source = en.replaceAll('<b>#</b>', '<b>{n,number}</b>');
  const target = '{n,plural,=1 {{g,select,f {她的 <b>{n,number}</b> 个文件} other {他们的 <b>{n,number}</b> 个文件}}} other {<b>#</b> 个文件}}';
  assert.equal(audit(en,target).rule,'slots');
  assert.equal(audit(source,target).status,'MATCH');
  assert.equal(render(source,'en',1),'1 her file');
  assert.equal(render(target,'zh-CN',1),'她的 1 个文件');
});

test('a target-only zero arm may lose both a count and its tag',()=>{
  const en = '{n,plural,other {<a><b>#</b> items</a>}}';
  const zh = '{n,plural,=0 {<a>没有项目</a>} other {<a><b>#</b> 项</a>}}';
  const result = audit(en,zh);
  assert.equal(result.status,'BLOCK');
  assert.equal(result.failing,1);
  assert.deepEqual(result.findings[0].input,{n:0});
  assert.deepEqual(result.findings[0].missing,['num:n']);
  const input = {n:0, a:parts=>parts.join(''), b:parts=>parts.join('')};
  assert.equal(new IntlMessageFormat(en,'en').format(input),'0 items');
  assert.equal(new IntlMessageFormat(zh,'zh-CN').format(input),'没有项目');
  assert.equal(audit(en,zh.replace('没有项目','<b>#</b> 项')).status,'MATCH');
});

test('invalid or out-of-profile messages never pass',()=>{
  assert.equal(audit('ok','{n,plural,one {foo}}').status,'BLOCK');
  assert.equal(audit('ok','{n,plural,one {foo}}').lang,'zh-CN');
  for (const bad of ['{n,plural,=01 {a} other {b}}','{n,number,percent}',
    '{when,date,short}','{n,selectordinal,one {x} other {y}}',
    '{n,select,x {a} other {b}}{n,plural,other {#}}','{constructor}','x'.repeat(8200)]) {
    assert.equal(audit(bad,bad).status,'REVIEW',bad.slice(0,100));
  }
  const huge = Array.from({length:13},(_,i)=>'{a'+i+',select,x {X} other {Y}}').join('');
  const r = audit(huge,huge);
  assert.equal(r.status,'REVIEW');
  assert.equal(r.checked,0);
  assert.equal(r.rule,'partition');
});

test('generated differential check against actual localized rendering',()=>{
  // Each template prints exactly one identifier. Equality of the rendered sentinels
  // is an independent oracle for the slot contract on these generated pairs.
  const template = (mask,k) => '{n,plural, ='+k+' {'+((mask&1)?'{x}':'{y}')+
    '} one {'+((mask&2)?'{x}':'{y}')+'} other {'+((mask&4)?'{x}':'{y}')+'}}';
  for (const k of [0,1,3,97]) for (let left=0;left<8;left++) for (let right=0;right<8;right++) {
    const en = template(left,k), zh = template(right,k);
    const a = new IntlMessageFormat(en,'en'), b = new IntlMessageFormat(zh,'zh-CN');
    const differs = n => a.format({n,x:'X',y:'Y'}) !== b.format({n,x:'X',y:'Y'});
    let different = false;
    for (let n=0;n<110;n++) if (differs(n)) different=true;
    const r = audit(en,zh);
    assert.equal(r.status,different ? 'BLOCK':'MATCH', JSON.stringify({en,zh}));
    if (different) assert.ok(differs(r.findings[0].input.n));
  }
});
