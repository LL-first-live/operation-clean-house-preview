// Two remote operators. Nothing here can spawn a character, change a door,
// query enemy positions or fire a weapon. Cinematic captions share one channel.
const sources = import.meta.glob('../assets/radio/*.ogg', {
  eager: true, query: '?inline', import: 'default',
});
const command = '普莱斯 · 指挥频道';
const intel = '加兹 · 情报频道';
const lines = {
  deploy: [command, '007，只有你一个人进去。我们会保持联络。'],
  blackout: [command, '电源已断。切换夜视。'],
  sarah: [command, '那是房东莎拉。她是平民。'],
  upstairs: [command, '一楼安全。走西侧楼梯。'],
  miller: [command, '米勒还在里面。带他回家。'],
  draw: [command, '看他的手！他在摸枪！'],
  files: [command, '文件收到了。撤离。'],
  mains: [intel, '总闸在正门左侧的墙上。'],
  cellar: [intel, '确认你已进入地窖。他们没发现你。'],
  breach: [intel, '楼上的人听到正门的动静了。'],
  phone: [intel, '查一下厨房。米勒留下了一部手机。'],
  wire: [intel, '工坊门上有绊雷。慢一点。'],
  timer: [intel, '倒计时启动了。找到装置。'],
  safe: [intel, '信号正常。装置已解除。'],
};

export class RadioNet {
  constructor(hud, audio) {
    this.hud = hud;
    this.audio = audio;
    this.buffers = new Map();
    this.sequence = 0;
    this.reset();
  }

  stop() {
    this.sequence++;
    if (this.source) {
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
  }

  reset() {
    this.stop();
    this.cooldown = this.busy = 0;
    this.hud.radioTimer = 0;
    this.hud.elRadioComms.classList.add('hidden');
  }

  update(dt) {
    this.cooldown = Math.max(0,this.cooldown-dt);
    this.busy = Math.max(0,this.busy-dt);
  }

  caption(caller, text, kind, worldPos) {
    this.stop();
    this.busy = 1.6;
    this.hud.showRadioComms(caller,text,3.6);
    if (kind && this.audio.voiceEnabled) this.audio.playMicCipher(kind,worldPos);
  }

  async play(key, priority = false) {
    if (!priority && this.busy > 0) return;
    this.stop();
    const serial = this.sequence;
    const [caller,text] = lines[key];
    this.hud.showRadioComms(caller,text,3.8);
    this.busy = 3.5;
    const {ctx} = this.audio;
    if (!this.audio.voiceEnabled || !ctx) return;
    this.audio.playMicCipher('CONFIRM');
    try {
      if (!this.buffers.has(key)) {
        const encoded = sources['../assets/radio/'+key+'.ogg'];
        const bytes = Uint8Array.from(atob(encoded.split(',')[1]),c=>c.charCodeAt(0));
        this.buffers.set(key,ctx.decodeAudioData(bytes.buffer));
      }
      const buffer = await this.buffers.get(key);
      if (serial !== this.sequence || !this.audio.voiceEnabled) return;
      this.busy = buffer.duration + .15;
      this.hud.radioTimer = Math.max(3,this.busy+.25);
      const voice = ctx.createBufferSource();
      const level = ctx.createGain();
      level.gain.value = .88;
      voice.buffer = buffer;
      voice.connect(level).connect(this.audio.compressor);
      voice.onended = () => {
        voice.disconnect();
        level.disconnect();
        if (this.source === voice) this.source = null;
      };
      this.source = voice;
      voice.start(ctx.currentTime+.054);
    } catch {
      this.buffers.delete(key);
      // A browser without Opus decoding still receives captions and mic clicks.
    }
  }

  request(g) {
    if (this.cooldown || g.hostageStandoffTimer > 0 || g.intelDecryptTimer > 0) return;
    this.cooldown = 4;
    const {position:p} = g.player;
    if (p.y < -1.2) {
      this.caption(intel,'酒窖西侧，木箱上有本账。往西侧楼梯走就是厨房。','MOVE');
    } else if (p.y > 5.5) {
      if (!g.hostageRescued && !g.hostageLost) this.play('miller',true);
      else this.caption(command,'确认天台安全后，回指挥室的终端。','CONFIRM');
    } else if (p.y > 2.2) {
      if (g.iedCountdownTimer > 0) this.play('timer',true);
      else if (g.clue1Found && !g.tripwiresDisarmed && !g.safehouse.iedBomb.disarmed && !g.iedExploded)
        this.play('wire',true);
      else if (g.safehouse.iedBomb.disarmed) this.play('safe',true);
      else this.caption(intel,'书房在南侧。查完电台工坊，从东楼梯上楼。','MOVE');
    } else if (p.z > 4.1 && !g.safehouse.powerCut && !g.frontEntryBreached) {
      this.play('mains',true);
    } else if (!g.clue1Found) this.play('phone',true);
    else if (g.enemyManager.getFloorAliveCount(1)===0) this.play('upstairs',true);
    else this.play('wire',true);
  }
}
