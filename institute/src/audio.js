// Real-time, non-musical sound effects. No speech synthesiser or external requests.
export class Soundscape{
 constructor(){this.volume=.65;this.indoor=false}
 init(){
  if(this.ctx){this.ctx.resume();return}
  const c=this.ctx=new AudioContext(),gain=this.master=c.createGain();gain.gain.value=this.volume;
  const limiter=c.createDynamicsCompressor();gain.connect(limiter);limiter.connect(c.destination);
  // Two short, low-passed reflections. No sound files or input devices.
  this.room=c.createGain();this.room.gain.value=0;
  for(const [delay,level,hz] of [[.053,.154,1650],[.103,.083,930]]){
    const line=c.createDelay(.21),filter=c.createBiquadFilter(),send=c.createGain();
    line.delayTime.value=delay;send.gain.value=level;filter.type='lowpass';filter.frequency.value=hz;
    gain.connect(line).connect(filter).connect(send).connect(this.room);
  }
  this.room.connect(limiter);
  this.air=c.createBuffer(1,Math.floor(c.sampleRate*3.1),c.sampleRate);
  let a=this.air.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  const n=c.createBufferSource();n.buffer=this.air;n.loop=true;this.wind=c.createBiquadFilter();this.wind.type='lowpass';this.wind.frequency.value=420;
  this.windGain=c.createGain();this.windGain.gain.value=.24;n.connect(this.wind).connect(this.windGain).connect(gain);n.start();
  this.drone=c.createOscillator();this.drone.frequency.value=48;
  this.hum=c.createGain();this.hum.gain.value=.019;this.drone.connect(this.hum).connect(gain);this.drone.start();
 }
 knock(p,delay=0,v=1,muffled=false){
  const k=muffled?.75:1;
  this.sound(186*k,64,.282,.34*v,delay,'sine',p);
  this.sound(1299*k,130,.179,.47*v,delay,'lowpass',p);
  this.sound(711*k,662*k,.285,.024*v,delay+.012,'triangle',p);
  for(const [d,g] of [[.044,.073],[.085,.043],[.128,.016]])this.sound(812*k,103,.131,g*v,delay+d,'bandpass',p)
 }
 setVolume(v){this.volume=v;if(this.ctx)this.master.gain.setTargetAtTime(v,this.ctx.currentTime,.035)}
 pause(){if(this.ctx?.state==='running')this.ctx.suspend()}
 at(src){
  if(!src||!this.pos)return this.master;
  const c=this.ctx, pan=c.createPanner();
  pan.panningModel='HRTF';pan.distanceModel='inverse';pan.refDistance=1.9;pan.rolloffFactor=.83;
  pan.positionX.value=src.x;pan.positionY.value=src.y||1;pan.positionZ.value=src.z;pan.connect(this.master);return pan
 }
 update(camera,inside,B3,vent=0){
  if(!this.ctx)return;
  const p=this.pos=camera.position,L=this.ctx.listener,k=this.ctx.currentTime;
  const f=camera.matrixWorld.elements;
  if(L.positionX){
    L.positionX.value=p.x;L.positionY.value=p.y;L.positionZ.value=p.z;
    L.forwardX.value=-f[8];L.forwardY.value=-f[9];L.forwardZ.value=-f[10]
  }
  this.room.gain.setTargetAtTime(!inside?.03:B3===2?1.16:B3?.74:.289,k,.159);
  this.wind.frequency.setTargetAtTime((inside?145+vent*596:568)+Math.sin(k*.53)*52,k,.52);
  this.windGain.gain.setTargetAtTime(inside?.075+vent*.198:.21,k,.62);
  this.hum.gain.setTargetAtTime(B3?.058:inside?.032:.005,k,.3);
 }
 sound(freq,end,duration,amp,delay=0,type='sine',src=null){
  if(!this.ctx)return;
  const c=this.ctx,t=c.currentTime+delay,envelope=c.createGain();let n;
  if(['lowpass','highpass','bandpass'].includes(type)){
    n=c.createBufferSource();n.buffer=this.air;n.loop=true;
    const f=c.createBiquadFilter();f.type=type;f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(end,t+duration);f.Q.value=.9;
    n.connect(f).connect(envelope);n.start(t,Math.random()*1.2)
  }else{
    n=c.createOscillator();n.type=type;n.frequency.setValueAtTime(freq,t);n.frequency.exponentialRampToValueAtTime(end,t+duration);
    n.connect(envelope);n.start(t)
  }
  envelope.gain.setValueAtTime(.00001,t);envelope.gain.exponentialRampToValueAtTime(Math.max(.00002,amp),t+.008);
  envelope.gain.exponentialRampToValueAtTime(.00001,t+duration);
  envelope.connect(this.at(src));n.stop(t+duration+.03);n.onended=()=>{n.disconnect();envelope.disconnect()}
 }
 thud(v,p){this.sound(116,34,.48,v,0,'sine',p);this.sound(690,72,.39,v*.66,0,'lowpass',p);this.sound(1900,350,.21,v*.21,.042,'bandpass',p)}
 boot(snow,soft,floor){
  if(floor===2){
    this.sound(170,52,.25,soft?.037:.132);this.sound(816,148,.18,soft?.075:.22,.02,'lowpass');return
  }
  if(floor===1)this.sound(990,183,.28,soft?.039:.101,.047,'bandpass');
  this.sound(snow?1580:365,140,.32,soft?.08:.23,0,'lowpass');
  this.sound(snow?3030:1750,480,.27,soft?.016:.06,.036,'bandpass')
 }
 click(v=.17){this.sound(1860,604,.092,v,0,'bandpass');this.sound(653,351,.112,v*.33,.048,'triangle')}
 door(slam=false,p){
  if(slam){this.thud(.84,p);this.sound(1220,90,.76,.82,0,'lowpass',p);
   for(let i=0;i<4;i++)this.sound(523+i*215,411+i*226,.97,.091/(1+i),.036*i,'triangle',p);
   this.sound(462,59,1.5,.3,.1,'lowpass',p)
  }else{
   this.click(.33);
   for(let i=0;i<13;i++)this.sound(430-i*13,260-i*9,.224,.045,.07*i,'triangle',p);
   this.sound(1010,88,1.7,.23,.03,'bandpass',p)
  }
 }
 shot(){
  this.sound(6200,710,.21,.79,0,'lowpass');this.sound(219,36,.42,.85);
  this.sound(961,126,1.4,.46,.037,'lowpass');
  this.sound(1838,420,.13,.36,.093,'bandpass');
  this.sound(4432,4045,.231,.028,.397,'sine')
 }
 buzz(p){for(const j of [0,.37]){this.sound(132,117,.329,.24,j,'sawtooth',p);this.sound(210,91,.301,.14,j,'bandpass',p)}}
 summer(){
  for(let i=0;i<38;i++)this.sound(5400+i%3*220,4890,.24,.038,.091*i,'bandpass')
 }
}
