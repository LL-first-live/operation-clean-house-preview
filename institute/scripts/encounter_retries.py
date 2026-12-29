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
  click('#start')
  for t in [.81,3.83,6.44,8.46,10.02,11.33,13.83,17.411,18.92,21.5,23.49,25.813,28.83,31.312,33.592,35.45]:
    wait('g.film.time>='+str(t));shot('movie'+str(int(t*10)))
  wait('g.state==="play"')
  print("film done")
  E("g.inside=true;g.enterGallery();g.relay.solved=true;g.found.add('night');g.savedB1=3;g.hp=2;g.yaw=3.14;g.pos.z=2.6")
  wait("g.haunt.ear>1.86");shot('porter20');wait("g.state==='down'",timeout=38000)
  click('#again');frames();assert E("g.floor===2&&g.hp===2&&g.haunt.listening==='listen'")
  print("B1 restart")
  E("g.arrive();g.before=[];g.savedAmmo=3;g.silent=true;g.ao.wake(g.pos,true);g.pos.set(5.544,0,-5.87);g.flash=false;g.yaw=1.27;g.pitch=.108")
  wait('g.haunt.time>1');shot('pupa20')
  wait("g.state==='down'",timeout=31000);click('#again');frames();assert E("g.haunt.status==='perched'&&g.hp===2&&g.floor===1")
  print('B3 restart')
  E("g.silent=true;g.ao.wake(g.pos,true);g.pos.set(.1,0,-6.64);g.haunt.status='gone';g.hasVial=true;g.ao.pos.set(.16,0,-3.05);g.yaw=3.14;g.pitch=.12")
  wait('g.haunt.open>.95');shot('crown20')
  wait("g.hp===1",timeout=16500)
  press('c');p.wait_for_timeout(5200);assert E('g.hp===1')
  press('f');p.wait_for_timeout(460);press('f');wait('g.haunt.response>0');print('Bishop slash and response')
  walk("e","g.state==='finish'")
  wait("g.state==='end'",timeout=51000);click('#home');click('#direct');wait("g.state==='intro'");wait("g.film.time>1");press('Space');frames(6)
  assert E("g.state==='play'&&g.hp===2&&g.ammo===3&&g.floor===0&&!g.hasVial&&!g.haunt.armed")
  print("Replay ok")
  print('errors',len(issues));assert not issues
 except Exception as e:
  print('failure',str(e)[:185])
  try:
   print(E("window.g?[g.state,g.pos,g.action?.type,g.active?.id,g.ao.pos,g.ao.awake,g.door,g.ringTime]:window.__UNWAKING__?.status()"))
   shot('failure')
  except:pass
  raise
 finally:b.close()
