from pathlib import Path
from playwright.sync_api import sync_playwright
def isolate_mouse(p):
    # The headless run must never call the OS/browser pointer lock, even under a user gesture.
    p.add_init_script('''(()=>{
      let active=null;
      const change=()=>queueMicrotask(()=>document.dispatchEvent(new Event("pointerlockchange")));
      Object.defineProperty(document,"pointerLockElement",{get:()=>active,configurable:false});
      Object.defineProperty(Element.prototype,"requestPointerLock",{value:function localOnlyLock(){active=this;change();return Promise.resolve()},writable:false,configurable:false});
      Object.defineProperty(document,"exitPointerLock",{value:function localOnlyUnlock(){if(active){active=null;change()}},configurable:false});
      window.addEventListener("blur",()=>document.exitPointerLock());
    })()''')
def confirm_mouse(p):
    if not p.evaluate("Element.prototype.requestPointerLock.name==='localOnlyLock' && document.exitPointerLock.name==='localOnlyUnlock'"):
        raise RuntimeError("Pointer isolation check failed. No input sent.")
import os,json,sys
w=Path(__file__).resolve().parent.parent
dest=w/'qa-output';dest.mkdir(exist_ok=True)
prod=w/'dist/index.html'
game=dest/'probe.html'
s=prod.read_text(encoding='utf8');assert s.count('window.__UNWAKING__=')==1
game.write_text(s.replace('window.__UNWAKING__=','window.g=this;window.__UNWAKING__='),encoding='utf8')
issues=[]
with sync_playwright() as pw:
 options=dict(headless=True,args=['--enable-gpu','--disable-crash-reporter','--no-first-run'])
 if os.getenv('CHROME_BIN'): options['executable_path']=os.environ['CHROME_BIN']
 else: options['channel']='chrome'
 b=pw.chromium.launch(**options)
 try:
  p=b.new_page(viewport={'width':1280,'height':720},offline=True)
  isolate_mouse(p)
  def err(m):
   m=str(m)
   print('ERROR',m[:260],flush=True);issues.append(m)
  p.on('pageerror',err)
  p.on('console',lambda m:err(m.text) if m.type=='error' or 'WebGL: INVALID' in m.text else None)
  p.on('request',lambda a:err(a.url) if a.url.startswith('http') else None)
  p.set_default_timeout(24000)
  p.goto(game.as_uri(),timeout=75000);confirm_mouse(p)
  E=p.evaluate;K=p.keyboard;press=K.press;wait=p.wait_for_function;click=p.click
  def frames(n=4):E('async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)}',n)
  def shot(n):
   p.screenshot(path=dest/(n+'.png'))
  def vis(q):return p.locator(q).inner_text()
  def state():return E('__UNWAKING__.status()')
  def walk(k,until=None,ms=6000):
   K.down(k)
   try:
    if until: wait(until,timeout=ms)
    else:p.wait_for_timeout(ms)
   finally:K.up(k)
  wait("window.__UNWAKING__||document.getElementById('error').textContent",timeout=45000)
  frames(10);shot('menu')
  assert not issues
  click('#start');wait("g.state==='intro'");wait("g.film.time>2.91");shot('tin')
  press('Space');frames(8);assert E('g.state==="play"&&!g.film.phase&&!g.film.son.body.visible&&g.ammo===3')
  shot('step')
  walk('w',"document.querySelector('#prompt').textContent.includes('handle')")
  press('f');wait("g.action?.t>.72");shot('knock');wait('g.knocked&&!g.action')
  press('e')
  wait("document.querySelector('#objective').textContent.includes('Step inside')")
  shot('open')
  walk('w',"__UNWAKING__.status().inside")
  frames(18);print('inside',state(),flush=True);shot('foyer')
  wait("!g.action")
  wait("!!g.lens.rig.model")
  def face(x,z,y=1.64):
   E("""([x,z,y])=>{
    let p=g.pos,ang=Math.atan2(p.x-x,p.z-z)-g.yaw,pt=Math.atan2(y-g.height,Math.hypot(p.x-x,p.z-z))-g.pitch;
    window.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.round(-Math.atan2(Math.sin(ang),Math.cos(ang))/.0021),movementY:Math.round(-pt/.0021)}))
   }""",[x,z,y])
   frames(2)
  def goto(x,z,run=False):
   face(x,z)
   if run:K.down('Shift')
   try:
    walk('w',f"Math.hypot(g.pos.x-({x}),g.pos.z-({z}))<.23 || g.state!=='play'",8200)
   finally:K.up('Shift')
  def use(label,key='e'):
   pt=E("id=>g.map.items.find(i=>i.id===id).p.toArray()",label)
   face(pt[0],pt[2],pt[1])
   print('Use',label,E("[g.active?.id,g.pos.toArray()]"),flush=True)
   assert E("g.active?.id") ==label
   press(key);frames(2)
  # No state writes, invulnerability or position changes. All control uses page input.
  goto(.67,8.94)
  use('entry')
  wait('!g.action')
  use('entry');wait('!g.action')
  use('entry','f');wait('!g.action')
  assert E("g.handleTries===2 && g.door==='locked'")
  goto(2.2,7.57)
  use('photo');wait("g.state==='read'");frames(8);shot('photo')
  press('f');frames(4);press('e');frames(5)
  goto(3.63,7.18)
  use('southPane');wait('!g.action');shot('air');assert E('g.discovered')
  use('southPane');wait('!g.action');assert E('g.map.windows.every(w=>!w.open&&!w.amount)')
  goto(.25,7.7)
  goto(-2.84,5.034)
  goto(-5.33,5.082)
  goto(-7.37,3.26)
  use('key');wait("g.state==='read'");frames(10);shot('lunch');press("e");frames(4)
  goto(-5.33,5.068)
  goto(-2.84,5.04);goto(.02,2.49)
  use('lift');wait("g.floor===2");frames(12);shot('gallery')
  goto(-3.94,5.1)
  use('night');wait("g.state==='read'");frames(12);shot('night');press('f');p.wait_for_timeout(750);shot('nightReverse');press('e');frames(3)
  use('porter');wait("g.state==='read'");frames(10);shot('pass');press('e');frames()
  order=E('g.relay.order')
  print('order',order)
  for j,n in enumerate([(order[0]+1)%3]+order):
   goto((n-1)*2.66,2.51)
   use('relay'+str(n))
   wait('!g.action')
   if j==0:
    assert E("g.relay.repeats===1")
    shot('switch')
  assert E('g.relay.solved')
  wait('g.relay.struck');shot('fallen')
  face(0,6,1.8);press('c');wait('g.haunt.ear>1.3');shot('porter')
  side=E('Math.sign(g.haunt.watch.root.position.x)')
  goto(-2.85*side,2.48);goto(-2.85*side,6.03)
  wait("g.haunt.listening==='clear'");press('c');frames()
  goto(.55,6.44);use('descent');wait("g.floor===1");frames(8);shot('cold')
  print('walked to B3',state())
  def call(muted=True):
   goto(-1.96,7.89);face(-2.17,6.75,1.09)
   wait("g.ringTime>0")
   press('m' if muted else 'e');wait('g.silent!==null');frames(4)
  call(False);frames(7);shot('phone')
  assert E("g.state==='read'");old=E("g.ao.pos.toArray()")
  p.wait_for_timeout(670)
  assert old==E('g.ao.pos.toArray()')
  press('e');frames()
  wait("g.state==='down'",timeout=50000)
  print('caught',state());shot('caught')
  click('#again');frames()
  assert E("g.hp===2&&!g.ao.awake&&!g.hasVial&&!g.decoy")
  goto(-2.78,7.99)
  use('moth');wait("g.state==='read'");frames(8);shot('ward');press('e');frames()
  call(True)
  press('r');press('q');frames(2);press('q');frames(2);assert E('!g.decoy&&g.delay===6');press('r');press('q');frames(2)
  assert E('g.silent&&!!g.decoy')
  goto(-.6,7.82,True)
  goto(-.13,5.27,True)
  goto(6.6,4.82,True)
  goto(6.68,-5.73,True)
  wait("g.haunt.status==='hunt'")
  a=E('g.haunt.wing.root.position.toArray()');face(a[0],a[2],a[1]);shot('wings')
  wait("['fold','gone'].includes(g.haunt.status)");print('beam stopped the dive')
  goto(.084,-6.91,True)
  use('sample');wait("g.state==='read'")
  print('escaped',state());frames(8);shot('journal');click('#bookbar button:has-text("Gate")');frames(9);shot('gate')
  press('e');frames(4)
  shot('holding');wait("g.ao.pos.distanceTo(g.pos)<3.23",timeout=54000)
  a=E("g.ao.pos.toArray()");face(a[0],a[2],1.38)
  wait('g.haunt.armed&&g.haunt.open>.85');shot('crown');press('c');health=E('g.hp');wait('g.haunt.distress===1');assert health==E('g.hp')
  press('c');frames(8);press('f');p.wait_for_timeout(435);press('f')
  wait("g.active?.id==='return'");shot('meeting')
  K.down('e');wait('g.offering>0');K.up('e');frames(2)
  assert E("g.offering===0&&!g.ending")
  walk("e","g.state==='finish'")
  wait('g.finalClock>3.7')
  shot('handover');wait('g.finalClock>8');shot('close17');print('perf',E('__UNWAKING__.perf()'))
  assert state()['ammo']==3
  wait('g.finalClock>20.26');shot('winter');wait('g.finalClock>22.27');shot('latch')
  wait("g.state==='end'",timeout=52000);shot('silentEnd');assert E('g.closedSoft&&g.silent&&g.found.size===8')
  click('#again');frames(4);assert E('g.floor===0&&!g.inside&&!g.decoy&&g.ammo===3&&!g.found.size&&!g.relay.solved');print('SUCCESS both calls, 8 effects, 3 encounters, death/restore, review freeze, 3/3 rounds left',state())
  print('errors',len(issues));assert not issues
 except Exception as e:
  print('failure',str(e)[:185])
  try:
   print(E("window.g?[g.state,g.pos,g.action?.type,g.active?.id,g.ao.pos,g.ao.awake,g.door,g.ringTime]:window.__UNWAKING__?.status()"))
   shot('failure')
  except:pass
  raise
 finally:b.close()
