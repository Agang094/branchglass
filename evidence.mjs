// Build in an empty home. Only the four published cards can enter the image.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, rmSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const mode = process.argv[2];
assert.ok(['verify','rebuild'].includes(mode), 'Expected verify or rebuild');
const scratch = mkdtempSync(join(root,'.branchglass-'));
const published = root;
const out = mode === 'rebuild' ? join(scratch,'fresh') : published;
const image = join(out,'skills.v5');
const cards = ['selector','partition','slots','scope'];
const env = {HOME:scratch, USERPROFILE:scratch, TMP:scratch, TEMP:scratch, TMPDIR:scratch};
for (const k of ['PATH','SystemRoot','ComSpec','LANG']) if (process.env[k]) env[k] = process.env[k];
const bin = name => join(root,'node_modules','@knolo',name,'bin',name === 'cli' ? 'knolo.mjs' : 'knolo-'+name+'.mjs');
const read = path => JSON.parse(readFileSync(path,'utf8'));
const save = (path,obj) => writeFileSync(path,JSON.stringify(obj,null,2)+'\n', {flag:'wx'});
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const source = key => join(root,key+'.md');
const run = (name,...args) => execFileSync(process.execPath, [bin(name),...args],
  {cwd:scratch,env,timeout:30000,encoding:'utf8',stdio:'pipe'});
const cli = (...args) => run('cli',...args);

async function session(config, pin) {
  const child = spawn(process.execPath,[bin('mcp'),'--config',config],{env,cwd:scratch,stdio:'pipe'});
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  let id = 0, log = '';
  child.stderr.on('data',chunk => { log += chunk; });
  const timer = setTimeout(() => child.kill(),45000);
  const send = payload => child.stdin.write(JSON.stringify({jsonrpc:'2.0',...payload})+'\n');
  async function call(method,params) {
    send({id:++id,method,params});
    for (;;) {
      const line = await lines.next();
      assert.ok(!line.done, 'Unexpected MCP exit. '+log);
      const m = JSON.parse(line.value);
      if (m.id !== id) continue;
      assert.ok(!m.error && !m.result.isError,JSON.stringify(m));
      return m.result;
    }
  }
  const tool = async (name,args) => (await call('tools/call',{name,arguments:args})).structuredContent;
  try {
    const init = await call('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'branchglass',version:'1.0.0'},capabilities:{}});
    assert.equal(init.serverInfo.name,'knolo');
    send({method:'notifications/initialized'});
    const status = await tool('knolo_status',{});
    assert.equal(status.mounts.length,1);
    assert.equal(status.mounts[0].stateRoot,pin.stateRoot);
    const verified = (await tool('knolo_verify',{imageId:'skills'})).results[0];
    assert.equal(verified.valid,true);
    assert.equal(verified.stateRoot,pin.stateRoot);
    for (const key of cards) {
      const query = 'BG'+key;
      const answer = await tool('knolo_search',{imageIds:['skills'],query});
      const hit = answer.hits[0];
      assert.ok(hit && hit.excerpt.includes(query), 'Wrong top result for '+query);
      assert.equal(hit.stateRoot,pin.stateRoot);
      const loaded = await tool('knolo_get',{imageId:'skills',objectId:hit.objectId,stateRoot:hit.stateRoot});
      assert.equal(loaded.content.split('\n')[0],'source: skills/'+key+'/SKILL.md');
      assert.equal(loaded.content.split('\n').slice(3).join('\n').trim(),readFileSync(source(key),'utf8').trim());
      const receiptId = answer.receipts[0].receiptId;
      assert.match(receiptId,/^qr_[0-9a-f]+$/);
      cli('receipt','export',receiptId,'--config',config,'--out',join(out,key+'.receipt.json'),'--redact');
      console.log('MCP top hit + exact source match:', query, receiptId);
    }
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child,'close');
      child.stdin.end();
      child.kill();
      await exited;
    }
  }
}

async function build() {
  if (mode === 'rebuild') mkdirSync(out);
  const skills = join(scratch,'skills'), empty = join(scratch,'empty');
  const config = join(scratch,'box.config.json');
  mkdirSync(empty);
  for (const key of cards) {
    mkdirSync(join(skills,key),{recursive:true});
    copyFileSync(source(key),join(skills,key,'SKILL.md'));
  }
  run('box','init','--config',config,'--skills',skills,'--managed-skills',empty,'--agent','branchglass');
  const cfg = read(config);
  assert.equal(resolve(cfg.output),resolve(scratch,'.knolo','box'));
  for (const scope of ['memory','transcripts','files']) assert.deepEqual(cfg.scopes[scope].roots,[]);
  run('box','build','--config',config);
  const exported = JSON.parse(run('box','export','--config',config,'--out',out,'--license','Apache-2.0'));
  assert.equal(exported.ok,true);
  assert.deepEqual(exported.images.map(i=>i.scope),['skills']);
  unlinkSync(join(out,'export-report.json')); // contains an absolute path
  const {sha256,stateRoot} = exported.images[0];
  const pin = {sha256,stateRoot,sources:Object.fromEntries(cards.map(k=>[k,digest(source(k))]))};
  assert.equal(digest(image),sha256);
  save(join(out,'pin.json'),pin);
  const policy = join(out,'policy.json');
  copyFileSync(join(cfg.output,'policy.json'),policy);
  const mount = join(scratch,'mount.json');
  const audit = join(scratch,'audit');
  mkdirSync(audit);
  cli('mount','add','sha256:'+sha256,'--path',image,'--policy',policy,'--config',mount,
      '--id','skills','--agent','branchglass','--audit-dir',audit);
  await session(mount,pin);
}

function verify() {
  const pin = read(join(out,'pin.json'));
  assert.equal(digest(image),pin.sha256);
  if (mode === 'rebuild') assert.deepEqual(pin,read(join(published,'pin.json')),'Image reproducibility');
  const outputs = {};
  for (const key of cards) {
    assert.equal(digest(source(key)),pin.sources[key]);
    const receipt = join(out,key+'.receipt.json');
    const bundle = read(receipt);
    assert.equal(bundle.redacted.caller,true);
    const check = JSON.parse(cli('receipt','verify',receipt,'--pack',image));
    const cite = JSON.parse(cli('receipt','cite',receipt,'--pack',image));
    assert.equal(check.ok,true);
    assert.equal(check.decision,'allow');
    assert.equal(check.integrity,'record-and-replay');
    assert.equal(check.stateRoot,pin.stateRoot);
    assert.equal(check.byteSha256,pin.sha256);
    assert.equal(cite.bundleSha256,'sha256-'+digest(receipt));
    assert.equal(cite.pack.stateRoot,pin.stateRoot);
    assert.equal(bundle.receipt.query,'BG'+key);
    assert.equal(bundle.receipt.hitCount,1);
    assert.equal(bundle.receipt.queryResult.hits[0].objectId,bundle.receipt.returned[0].objectId);
    assert.deepEqual(bundle.policy,read(join(out,'policy.json')));
    outputs[key] = {verify:check, cite};
    console.log(key,check.integrity,check.decision,cite.bundleSha256.slice(0,20));
  }
  if (mode === 'verify') assert.deepEqual(outputs,read(join(out,'outputs.json')));
  else save(join(out,'outputs.json'),outputs);
  const copy = readFileSync(image);
  copy[copy.length-1] ^= 1;
  const broken = join(scratch,'altered.v5');
  writeFileSync(broken,copy);
  for (const action of ['verify','cite']) {
    assert.throws(()=>cli('receipt',action,join(out,'slots.receipt.json'),'--pack',broken),
      err => err.status > 0 && /sha256|digest|integrity|pin|mismatch|verif/i.test(err.stderr+err.stdout));
  }
  console.log('Both verify and cite rejected a one-byte change. Image SHA-256',pin.sha256);
}

try {
  if (mode !== 'verify') await build();
  verify();
} catch (err) {
  console.error(err.stderr || err.message);
  throw err;
} finally {
  rmSync(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:150});
}
