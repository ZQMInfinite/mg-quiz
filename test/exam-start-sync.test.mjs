import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const Coverage = require('../site/exam-coverage');
const History = require('../site/exam-history');
const Rules = require('../site/quiz-rules');
const { sanitize, mergeState } = require('../lib/state');
const source = fs.readFileSync(new URL('../site/sync.js', import.meta.url), 'utf8');
const bankContext = {window:{}};
vm.runInNewContext(fs.readFileSync(new URL('../site/data.js', import.meta.url), 'utf8'), bankContext);
const data = bankContext.window.QB;
const questions = data.q.concat(data.f);
const ids = data.f.map((_, i) => data.q.length + i);
const pools = [0,1,2].map(type => data.fc.map((_, chapter) => ids.filter(id => questions[id].s === type && questions[id].c === chapter)));
const target = questions.findIndex(q => q.sourceId === 'offline:330');
const paper = (examId, qid=target) => ({examId,exam:true,queue:[qid],ans:{[qid]:[0]},judged:{[qid]:1},
  started:100,updated:200,finished:true,finishedAt:200});

function harness({state=sanitize({}), cloud=sanitize({}), local=sanitize({}), online=true, loggedIn=true, respond}={}) {
  let current = state;
  const calls=[], timers=new Map(), events=[];
  let timerId=0;
  const button={disabled:false}, indicator={dataset:{}}, name={};
  const panel={hidden:true,querySelector:selector=>selector==='strong'?name:selector==='button'?button:indicator};
  const node=()=>({addEventListener(){},value:'',disabled:false});
  const form={...node(),elements:{username:node(),password:node()}};
  const dialog={...node(),open:false};
  const storage=new Map(loggedIn?[['mg_account',JSON.stringify({username:'test-user',token:'local-test-token'})]]:[]);
  const app={
    exportState:()=>current,
    importState:data=>{current=mergeState(current,data);events.push('import');},
    refreshExamProgress:data=>{
      current.examAttempts=Coverage.merge(current,local,data);
      current.examSessions=History.merge(current,local,data);
      events.push(data?'merged-cloud':'merged-local');
    },toast(){}
  };
  const context={
    window:{JG:app,addEventListener(){}},location:{protocol:'https:'},navigator:{onLine:online},
    document:{hidden:false,querySelector:()=>panel,getElementById:id=>id==='accountForm'?form:id==='accountDialog'?dialog:node(),addEventListener(){}},
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    AbortController,
    setTimeout:(callback,delay)=>{const id=++timerId;timers.set(id,{callback,delay});return id;},
    clearTimeout:id=>timers.delete(id),setInterval(){},
    fetch:async(url,options)=>{
      const call={url,method:options.method,body:options.body?JSON.parse(options.body):null};
      calls.push(call);events.push('request');
      if(respond)return respond(call,calls.length);
      return response({ok:true,data:mergeState(cloud,call.body.data)});
    }
  };
  vm.runInNewContext(source,context);
  return {app,calls,events,state:()=>current,runStartup:()=>[...timers.values()].find(timer=>timer.delay===0).callback()};
}
function response(body,status=200) {return {ok:status===200,status,headers:{get:()=> 'application/json'},json:async()=>body};}

test('new exams merge cloud coverage before drawing, reproducing the reported offline:330 stale-page case',async()=>{
  const old=sanitize({sess:{bank:'type:1',title:'单选专项',queue:[1],ans:{},started:500,opened:500}});
  const cloud=sanitize({sess:paper('exam:previous')});
  const h=harness({state:old,cloud});
  let stalePapersContainingTarget=0;
  for(let seed=1;seed<=100;seed++){
    let value=seed;const random=()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296);
    if(Rules.drawExam(pools,random,Coverage.counts(old.examAttempts)).includes(target))stalePapersContainingTarget++;
  }
  assert.ok(stalePapersContainingTarget>0,'an unsynchronized page can reproduce the repeated question');
  await h.app.beforeExam();
  assert.equal(h.calls.length,1);assert.equal(h.calls[0].method,'PUT');
  assert.equal(Coverage.counts(h.state().examAttempts)[target],1);
  assert.equal(h.state().sess.bank,'type:1','refreshing coverage must not replace the active practice or exam');
  assert.ok(h.events.indexOf('merged-cloud')>h.events.indexOf('request'));
  for(let seed=1;seed<=100;seed++){
    let value=seed;const random=()=>((value=(Math.imul(value,1664525)+1013904223)>>>0)/4294967296);
    assert.ok(!Rules.drawExam(pools,random,Coverage.counts(h.state().examAttempts)).includes(target));
  }
});

test('another tab coverage is merged into the upload and does not count the same paper twice',async()=>{
  const local=sanitize({sess:paper('exam:other-tab')});
  const cloud=sanitize({sess:paper('exam:other-tab')});
  const h=harness({local,cloud});
  await h.app.beforeExam();
  assert.equal(Coverage.counts(h.calls[0].body.data.examAttempts)[target],1);
  assert.equal(Coverage.counts(h.state().examAttempts)[target],1);
});

test('exam preparation waits for a startup synchronization already in flight',async()=>{
  const cloud=sanitize({sess:paper('exam:server')});
  let finishFirst;
  const h=harness({respond:(call,number)=>number===1?new Promise(resolve=>{finishFirst=resolve;}):response({ok:true,data:mergeState(cloud,call.body.data)})});
  const startup=h.runStartup();
  await Promise.resolve();
  assert.equal(h.calls.length,1);
  const prepare=h.app.beforeExam();
  await Promise.resolve();assert.equal(h.calls.length,1,'must not race a second request against startup');
  finishFirst(response({ok:true,data:cloud}));
  await startup;await prepare;
  assert.equal(h.calls.length,2);
  assert.equal(Coverage.counts(h.state().examAttempts)[target],1);
});

test('offline, rejected and failed preparations do not erase existing papers or answers',async()=>{
  const state=sanitize({sess:{...paper('exam:keep'),finished:false}});
  for(const options of [
    {online:false},
    {respond:()=>response({error:'expired'},401)},
    {respond:()=>response({error:'unavailable'},503)},
    {respond:()=>Promise.reject(new Error('network unavailable'))}
  ]){
    const h=harness({state:JSON.parse(JSON.stringify(state)),...options});
    await assert.rejects(h.app.beforeExam());
    assert.equal(h.state().sess.examId,'exam:keep');
    assert.deepEqual(h.state().sess.ans,state.sess.ans);
    assert.equal(h.state().sess.finished,false);
  }
  const guest=harness({loggedIn:false,online:false});
  await guest.app.beforeExam();assert.equal(guest.calls.length,0);
});
