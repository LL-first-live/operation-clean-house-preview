// SPDX-License-Identifier: LicenseRef-MITNC-1.0
// Copyright (c) 2026 LL-first-live
import assert from 'node:assert/strict';
import {beginEvidence, advanceEvidence, evidenceFacts, appendEquipmentEvent, drainEquipmentEvents, COMMIT_AT} from './witness.mjs';
let count=0;
for(const [kind,keys] of [['staff',['saved','lost']],['ward',['cover','expose']]]){
 for(const key of keys)for(const schedule of [[1/120],[1/60],[1/30],[1/20],[.016,.033,.1,.25]]) {
  for(const test of ['complete','cancel','danger-before','danger-after','pause']){
   const event=beginEvidence(kind,key);let commits=0,finishes=0,i=0;
   while(!event.ended){
    const t=event.t,dt=schedule[i++%schedule.length];
    let cancel=test==='cancel'&&t>.4, danger=test==='danger-before'&&t>.4||test==='danger-after'&&event.committed;
    if(test==='pause'&&i===3){
      const snap=JSON.stringify(event);for(let j=0;j<100;j++)advanceEvidence(event,0);assert.equal(JSON.stringify(event),snap)
    }
    const e=advanceEvidence(event,dt,{cancel,danger});if(e.commit){commits++;assert.ok(event.t>=COMMIT_AT)}if(e.finish)finishes++;
    assert.ok(i<2000);
   }
   assert.equal(commits,['cancel','danger-before'].includes(test)?0:1);assert.equal(finishes,1);
   assert.deepEqual(advanceEvidence(event,1,{danger:true}),{commit:false,finish:false});
   if(test==='danger-after')assert.ok(event.interrupted);
   if(['cancel','danger-before'].includes(test))assert.equal(event.cancelled,true);
   count++;
  }
 }
}
console.log('witness state timelines:',count,'cases; one commitment, pause, cancellation, danger, repeat');
const queue=[];let last=-Infinity;
for(const [event,t,near,want] of [['flashlight',.2,true,true],['nvg',.22,true,false],['nvg',.47,true,true],['flashlight',.7,false,false],['flashlight',1.12,true,true]]){
 const ok=appendEquipmentEvent(queue,event,t,near,last);assert.equal(ok,want);if(ok)last=t;
}
assert.equal(drainEquipmentEvents(queue,2.19).length,0);
assert.deepEqual(drainEquipmentEvents(queue,2.21).map(x=>x.event),['flashlight']);
assert.deepEqual(drainEquipmentEvents(queue,2.48).map(x=>x.event),['nvg']);
assert.deepEqual(drainEquipmentEvents(queue,3.13).map(x=>x.event),['flashlight']);
assert.equal(queue.length,0);
console.log('equipment: 5 input cases, 3 valid echoes; 2s active clock, repeat/outside rejected');

// Walking through a door and being seen doing it are two different events.
const booth=beginEvidence('staff','lost');
advanceEvidence(booth,COMMIT_AT);
booth.doorOpened=true;
booth.departed=true;
const before=evidenceFacts(booth);
assert.equal(before.departureSeen,false);
booth.departureSeen=true;
assert.equal(before.departureSeen,false);
assert.equal(evidenceFacts(booth).departureSeen,true);
console.log('witnessed and unwitnessed outcomes: passed');
