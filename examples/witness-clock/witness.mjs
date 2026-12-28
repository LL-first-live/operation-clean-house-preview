// SPDX-License-Identifier: LicenseRef-MITNC-1.0
// Copyright (c) 2026 LL-first-live
// Pure event contracts. No wall clock, browser storage or render dependencies.
// A choice is a proposal; world commit and personally witnessed facts are distinct.
export const COMMIT_AT = .9;
export const SCENE_END = Object.freeze({staff:5.6,ward:7.8});
export function beginEvidence(kind,key) {
  if(!['staff','ward'].includes(kind) ||
    !(kind==='staff'?['saved','lost']:['cover','expose']).includes(key)) throw new Error('Invalid witness choice');
  return {kind,key,t:0,committed:false,ended:false,cancelled:false,interrupted:false,
    doorOpened:false,departureSeen:false,departed:false,transfer:false,transferSeen:false,
    recordSettled:false};
}
export function advanceEvidence(s,dt,{cancel=false,danger=false}={}) {
  if(s.ended)return {commit:false,finish:false};
  if(!Number.isFinite(dt)||dt<0)throw new Error('Invalid active time');
  if(!s.committed&&(cancel||danger)){
    s.cancelled=true;s.ended=true;return {commit:false,finish:true};
  }
  if(s.committed&&danger&&!s.recordSettled)s.interrupted=true;
  s.t+=dt;
  const commit=!s.committed&&s.t>=COMMIT_AT;
  if(commit)s.committed=true;
  const finish=s.t>=SCENE_END[s.kind];
  if(finish)s.ended=true;
  return {commit,finish};
}
export function evidenceFacts(s) {
  return {committed:s.committed,interrupted:s.interrupted,doorOpened:s.doorOpened,
    departed:s.departed,departureSeen:s.departureSeen,transfer:s.transfer,
    transferSeen:s.transferSeen,recordSettled:s.recordSettled};
}
export function appendEquipmentEvent(queue, event, activeTime, scope, lastEventTime) {
  if(!['flashlight','nvg'].includes(event)||!scope||!Number.isFinite(activeTime))return false;
  if(activeTime-lastEventTime<.09)return false;
  queue.push({due:activeTime+2,event});
  return true;
}
export function drainEquipmentEvents(queue,activeTime) {
  const result=[];
  while(queue.length&&queue[0].due<=activeTime)result.push(queue.shift());
  return result;
}
