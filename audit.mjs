// Branchglass 1.0 — strict output contract for en -> zh-CN with integer counts.
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const inputLimit = 8192;
const caseLimit = 4096;
const namePattern = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const named = s => namePattern.test(s) && !Object.hasOwn(Object.prototype,s);
class Outside extends Error {}
function requireProfile(test,message) {
  if (!test) throw new Outside(message);
}

// Each selector contributes one partition to the cross-product.
// An input read twice is one variable, even inside a nested arm.
function inventory(nodes) {
  const controls = new Map();
  function scan(ns,depth) {
    requireProfile(depth <= 24, 'Nesting exceeds 24 levels');
    for (const node of ns) {
      if ([TYPE.literal, TYPE.pound].includes(node.type)) continue;
      requireProfile(named(node.value), 'Use simple, nonreserved ASCII identifiers');
      if (node.type === TYPE.tag) {
        scan(node.children,depth+1);
      } else if (node.type === TYPE.argument) {
        continue;
      } else if (node.type === TYPE.number) {
        requireProfile(!node.style,'Styled numbers require review');
      } else if ([TYPE.plural,TYPE.select].includes(node.type)) {
        const isCount = node.type === TYPE.plural;
        if (isCount) requireProfile(node.pluralType === 'cardinal' && node.offset === 0,
          'Only zero-offset cardinal plurals are supported');
        const kind = isCount ? 'count' : 'select';
        const entry = controls.get(node.value) ?? {kind,keys:new Set()};
        requireProfile(entry.kind === kind, 'One selector cannot mix count and string types');
        controls.set(node.value,entry);
        requireProfile(Object.hasOwn(node.options,'other'),'Missing fallback');
        for (const [arm, option] of Object.entries(node.options)) {
          if (isCount) {
            if (arm.startsWith('=')) {
              const n = Number(arm.slice(1));
              requireProfile(Number.isSafeInteger(n) && n >= 0 && '='+n === arm,
                'Exact count keys need canonical nonnegative safe integers');
              entry.keys.add(n);
            } else requireProfile(['zero','one','two','few','many','other'].includes(arm),
              'Unknown plural category');
          } else if (arm !== 'other') {
            requireProfile(named(arm),'Unsupported string option');
            entry.keys.add(arm);
          }
          scan(option.value,depth+1);
        }
      } else throw new Outside('Date, time or other unsupported formatter');
    }
  }
  scan(nodes,0);
  return controls;
}

function cases(left,right) {
  let count = 1;
  const dims = [];
  for (const name of [...left.keys()].sort()) {
    const a = left.get(name), b = right.get(name);
    const values = new Set([...a.keys,...b.keys]);
    let options;
    if (a.kind === 'count') {
      // English singles out 1. Every other non-exact count behaves alike.
      values.add(1);
      let rest = 0;
      while (values.has(rest)) rest++;
      options = [...values,rest].sort((x,y)=>x-y);
    } else {
      let rest = '_else';
      while (values.has(rest)) rest += '_';
      options = [...values].sort().concat(rest);
    }
    count *= options.length;
    requireProfile(count <= caseLimit,'More than '+caseLimit+' input classes');
    dims.push({name,options});
  }
  return {dims,count};
}

function trace(nodes,lang,input) {
  const path = [], plain = [], scoped = [];
  let preview = '';
  function visit(ns,ancestors,quantity) {
    for (const node of ns) {
      const key = node.value;
      if (node.type === TYPE.literal) preview += key;
      else if (node.type === TYPE.tag) {
        const nest = [...ancestors,key];
        scoped.push('tag:'+nest.join('/'));
        preview += '<'+key+'>';
        visit(node.children,nest,quantity);
        preview += '</'+key+'>';
      } else if (node.type === TYPE.select || node.type === TYPE.plural) {
        const n = input[key];
        const plural = node.type === TYPE.plural;
        const chosen = !plural ? n : Object.hasOwn(node.options,'='+n) ? '='+n :
            lang === 'en' && n === 1 ? 'one' : 'other';
        const arm = Object.hasOwn(node.options,chosen) ? chosen : 'other';
        path.push(key+'→'+arm);
        visit(node.options[arm].value,ancestors,plural ? key : quantity);
      } else {
        const arg = node.type === TYPE.pound ? quantity : key;
        const token = (node.type === TYPE.argument ? 'arg:' : 'num:')+arg;
        preview += '⟦'+token+'⟧';
        plain.push(token);
        scoped.push([...ancestors,token].join('/'));
      }
    }
  }
  visit(nodes,[],null);
  return {path,plain:plain.sort(),scoped:scoped.sort(),preview};
}

function difference(a,b) {
  const counts = new Map();
  for (const x of b) counts.set(x,1+(counts.get(x)??0));
  return a.filter(x => {
    if (!counts.get(x)) return true;
    counts.set(x,counts.get(x)-1);
    return false;
  });
}

export function audit(en,zh) {
  const empty = {checked:0,total:null,findings:[]};
  let lang = 'en';
  try {
    const parseSide = s => {
      requireProfile(typeof s === 'string' && s.length > 0 && s.length <= inputLimit,
        'Expected a non-empty message up to '+inputLimit+' UTF-16 code units');
      return parse(s, {requiresOtherClause:true, captureLocation:true});
    };
    const src = parseSide(en);
    const a = inventory(src);
    lang = 'zh-CN';
    const dst = parseSide(zh);
    const b = inventory(dst);
    const signature = m => [...m].map(([k,v])=>k+':'+v.kind).sort();
    const left = signature(a), right = signature(b);
    if (left.join('|') !== right.join('|')) {
      return {...empty,status:'BLOCK',rule:'selector',reason:'Control inputs differ',left,right};
    }
    lang = 'pair';
    const {dims,count} = cases(a,b);
    const witnesses = new Map();
    let failing = 0;
    function walk(i,input) {
      if (i < dims.length) {
        const {name,options} = dims[i];
        for (const value of options) walk(i+1,{...input,[name]:value});
        return;
      }
      const source = trace(src,'en',input), target = trace(dst,'zh-CN',input);
      const field = source.plain.join('|') === target.plain.join('|') ? 'scoped' : 'plain';
      if (source[field].join('|') === target[field].join('|')) return;
      failing++;
      const rule = field === 'plain' ? 'slots' : 'scope';
      if (!witnesses.has(rule)) witnesses.set(rule,{
        rule,input,source,target,
        missing:difference(source[field],target[field]),
        extra:difference(target[field],source[field]),
      });
    }
    walk(0,{});
    const findings = [...witnesses.values()];
    return {status:failing ? 'BLOCK':'MATCH',rule:findings[0]?.rule ?? 'partition',
      checked:count,total:count,failing,domains:dims,findings};
  } catch (err) {
    if (err instanceof Outside || err instanceof RangeError) {
      return {...empty,status:'REVIEW',rule:lang==='pair'?'partition':'selector',lang,reason:err.message};
    }
    if (err instanceof SyntaxError) {
      return {...empty,status:'BLOCK',rule:'selector',lang,reason:err.message,at:err.location?.start};
    }
    throw err;
  }
}

// A successful CLI check alone cannot tell two valid rule receipts apart.
// Bind the expected query, returned object, image and citation to this finding.
export function bindRule(key,bundle,cite,pin) {
  assert.equal(bundle.receipt.query,'BG'+key);
  assert.equal(bundle.receipt.hitCount,1);
  assert.equal(bundle.receipt.queryResult.hits[0].objectId,bundle.receipt.returned[0].objectId);
  assert.equal(cite.pack.stateRoot,pin.stateRoot);
  assert.equal(cite.pack.byteSha256,pin.sha256);
  return {rule:key,query:bundle.receipt.query,receiptId:bundle.receipt.receiptId,
    source:key+'.md',objectId:bundle.receipt.returned[0].objectId,cite};
}

function replay(key) {
  const local = name => fileURLToPath(new URL('./'+name,import.meta.url));
  const json = name => JSON.parse(readFileSync(local(name),'utf8'));
  const name = key+'.receipt.json';
  const raw = execFileSync(process.execPath,[local('node_modules/@knolo/cli/bin/knolo.mjs'),
    'receipt','cite',local(name),'--pack',local('skills.v5')],{encoding:'utf8',timeout:30000});
  const cite = JSON.parse(raw);
  assert.deepEqual(cite,json('outputs.json')[key].cite);
  return bindRule(key,json(name),cite,json('pin.json'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
  const raw = readFileSync(process.argv[2] ?? 0,'utf8');
  const {en,zh} = JSON.parse(raw);
  const result = audit(en,zh);
  const used = new Set([result.rule,...result.findings.map(w=>w.rule)]);
  if (result.checked) used.add('partition');
  result.ruleReceipts = [...used].map(replay);
  console.log(JSON.stringify(result,null,2));
  process.exitCode = {MATCH:0,BLOCK:1,REVIEW:2}[result.status];
  } catch {
    console.error('No result. Check input JSON and run npm run verify to check local rule evidence.');
    process.exitCode = 3;
  }
}
