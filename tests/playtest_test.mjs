import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';

function run(status,...args) {
  const cli=process.argv[2];
  const p=spawnSync(cli || process.execPath,[cli?'playtest':'tests/playtest.mjs',...args,'--json'],
    {encoding:'utf8',timeout:10000});
  assert.equal(p.status,status,p.stderr+p.stdout);
  return JSON.parse(p.stdout);
}

assert.deepEqual(run(0,'--list').scenarios,['checkpoint','win']);
const suite=run(0);
assert.equal(suite.passed,true);
assert.deepEqual(suite.results.map(r=>r.name),['checkpoint','win']);
for(const r of suite.results) {
  assert.deepEqual(r.actual,r.expected);
  assert.deepEqual(run(0,r.name).results,[r]);
}
assert(run(2,'unknown').error);
assert(run(2,'--scene').error);

const tmp=mkdtempSync('.carol-playtest-');
try {
  const path=tmp+'/test.json';
  const level=JSON.parse(readFileSync('web/scene.json','utf8'));
  level.entities=level.entities.filter(e=>e.id!=='shard1');
  writeFileSync(path,JSON.stringify(level));
  const fail=run(1,'checkpoint','--scene',path);
  assert.equal(fail.passed,false);
  assert.equal(fail.results[0].expected.score,4);
  assert.equal(fail.results[0].actual.score,3);
  assert(fail.results[0].player.x>0);
  writeFileSync(path,'{}');
  assert(run(2,'--scene',path).error);
} finally {
  rmSync(tmp,{recursive:true,force:true});
}
console.log('Carol playtest: scenarios, repeatability, scene override and failures passed.');
