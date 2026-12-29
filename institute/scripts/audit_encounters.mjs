import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Encounters} from '../src/encounters.js';
import {galleryPlan} from '../src/echo.js';
import {rect,lower} from '../src/layout.js';
const noop=()=>{};
function makeRig(){
 const h=Object.create(Encounters.prototype);
 const body=()=>({root:{position:new Vector3(),rotation:{x:0,y:0,z:0},scale:{setScalar:noop}},pose:noop});
 Object.assign(h,{watch:body(),wing:body(),ribs:noop});h.reset();
 const game={state:'play',elapsed:0,pos:new Vector3(0,0,2.5),hp:2,ao:{pos:new Vector3(0,0,0),stun:0},
  fx:{knock:noop,thud:noop,sound:noop,click:noop},hint:noop,say:noop,hit(){this.hp--},
  map:{coll:galleryPlan.map(r=>rect(...r)),walls:[],latch:{color:{setHex:noop}}},
  relay:{struck:true},cam:{position:new Vector3(),getWorldDirection(f){return f.subVectors(h.wing.root.position,this.position).normalize()}}};
 return [h,game]
}
for(const rate of [20,60,144]){
 const tick=(n,g,fn)=>{for(let i=0;i<n*rate;i++){g.elapsed+=1/rate;fn(g,1/rate)}};
 const [h,g]=makeRig();h.haunt(g);
 g.crouch=true;tick(6,g,h.gallery.bind(h));assert.equal(g.hp,2);assert.equal(h.listening,'listen');
 g.pos.set(-2,0,6.3);tick(.3,g,h.gallery.bind(h));assert.equal(h.listening,'clear');
 h.reset();g.pos.set(0,0,2.44);g.crouch=false;h.haunt(g);tick(5.3,g,h.gallery.bind(h));assert(g.hp<2);
 const [m,b]=makeRig();b.map.coll=lower.map(r=>rect(...r));b.pos.set(6.42,0,-5.32);b.cam.position.copy(b.pos).setY(1.6);
 b.silent=true;b.flash=true;tick(1.32,b,m.ambush.bind(m));assert.equal(m.status,'fold');assert.equal(b.hp,2);
 m.reset();b.flash=false;tick(4.29,b,m.ambush.bind(m));assert.equal(b.hp,1);
 b.hasVial=true;b.ao.pos.set(3.8,0,-5.91);b.crouch=true;
 tick(3.48,b,m.finale.bind(m));assert.equal(b.hp,1);assert.equal(m.distress,1);
 m.tap(b);m.tap(b);assert.equal(m.knocks,1);assert.equal(m.response,0);
 tick(.44,b,m.finale.bind(m));m.tap(b);assert(m.response>0);
 m.reset();assert(!m.armed&&!m.response&&!m.knocks&&m.status==='perched');
 console.log('Gallery, dive, sweep, double knock, reset / '+rate+' Hz / 0 failures')
}
