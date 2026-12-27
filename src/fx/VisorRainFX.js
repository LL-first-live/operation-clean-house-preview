// Real-time Refractive Visor Raindrops & Combat Splatter Overlay!
// Renders translucent water beads catching warm/cool light & sliding down the edges of your helmet visor,
// plus explosive soot/mud splatters that slowly wash off in the rain.
export class VisorRainFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.drops = [];
    this.splatters = [];
    this.intensity = 1.0;
    this.rainAlpha = 1.0;
    this._cleared = false;

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._onResize();

    for (let i = 0; i < 42; i++) {
      this.drops.push(this._makeDrop(true));
    }
  }

  _onResize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    // Half-res canvas for silky-smooth 120FPS zero-overhead rendering
    this.canvas.width = Math.max(320, Math.floor(this.w * 0.6));
    this.canvas.height = Math.max(180, Math.floor(this.h * 0.6));
  }

  _makeDrop(randomY = false) {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    // Bias drops toward peripheral 65% of visor so center aim stays razor clear!
    let x = Math.random() * cw;
    let y = randomY ? Math.random() * ch : Math.random() * ch * 0.45;
    const dx = (x - cw * 0.5) / (cw * 0.5);
    const dy = (y - ch * 0.5) / (ch * 0.5);
    if (dx * dx + dy * dy < 0.24) {
      x = Math.random() > 0.5 ? Math.random() * cw * 0.26 : cw - Math.random() * cw * 0.26;
    }

    return {
      x,
      y,
      r: 2.0 + Math.random() * 4.4,
      vy: 6 + Math.random() * 24,
      vx: (Math.random() - 0.5) * 3,
      life: 2.2 + Math.random() * 4.0,
      age: randomY ? Math.random() * 3.0 : 0,
      trail: [],
      warmTint: Math.random() > 0.55,
    };
  }

  addCombatSplatter(isBlood = false, count = 7) {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.58 + Math.random() * 0.42;
      const x = cw * 0.5 + Math.cos(ang) * cw * 0.48 * dist;
      const y = ch * 0.5 + Math.sin(ang) * ch * 0.48 * dist;
      this.splatters.push({
        x,
        y,
        r: 4 + Math.random() * 14,
        isBlood,
        age: 0,
        maxAge: isBlood ? 2.4 : 3.2,
      });
    }
    if (this.splatters.length > 36) this.splatters.splice(0, this.splatters.length - 36);
  }

  update(dt, nvgActive = false, muzzleFlash = false, isOutdoors = true) {
    // Rapidly evaporate visor raindrops when stepping indoors under the townhouse roof!
    const targetAlpha = isOutdoors ? 1.0 : 0.0;
    this.rainAlpha += (targetAlpha - this.rainAlpha) * Math.min(1, dt * (isOutdoors ? 2.5 : 9.0));
    if (!isOutdoors && this.rainAlpha < 0.02) this.rainAlpha = 0;

    // Zero-overhead idle indoors when dry & clean (0% 2D canvas CPU work!)
    if (!isOutdoors && this.rainAlpha <= 0.02 && this.splatters.length === 0) {
      if (!this._cleared) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this._cleared = true;
      }
      return;
    }
    this._cleared = false;

    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // 1. Update & draw refractive sliding raindrops (only visible outdoors / while drying!)
    if (this.rainAlpha > 0.02) {
      for (let i = 0; i < this.drops.length; i++) {
        const d = this.drops[i];
        d.age += dt;
        const slip = Math.sin(d.age * 4.5 + i) > 0.15 ? 1.0 : 0.18;
        d.y += d.vy * slip * dt * (d.r * 0.35);
        d.x += d.vx * dt;

        if (d.age > d.life || d.y > ch + 14) {
          if (isOutdoors) this.drops[i] = this._makeDrop(false);
          continue;
        }

        const alpha = Math.sin(Math.min(1, d.age / d.life) * Math.PI) * 0.44 * this.rainAlpha;
        if (alpha < 0.015) continue;

        ctx.strokeStyle = nvgActive
          ? `rgba(110, 255, 165, ${alpha * 0.25})`
          : `rgba(180, 215, 245, ${alpha * 0.22})`;
        ctx.lineWidth = d.r * 0.65;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * 0.25, d.y - d.r * 3.2);
        ctx.stroke();

        const grad = ctx.createRadialGradient(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.1, d.x, d.y, d.r);
        const specCol = nvgActive
          ? `rgba(165, 255, 195, ${alpha * 0.9})`
          : muzzleFlash
          ? `rgba(255, 220, 145, ${alpha * 1.15})`
          : d.warmTint
          ? `rgba(255, 200, 130, ${alpha * 0.72})`
          : `rgba(155, 225, 255, ${alpha * 0.75})`;
        grad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha * 0.55})`);
        grad.addColorStop(0.55, `rgba(20, 35, 52, ${alpha * 0.22})`);
        grad.addColorStop(0.92, specCol);
        grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * 0.85, d.r * 1.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Update & draw fading mud/soot/blood edge splatters washing away in rain
    for (let i = this.splatters.length - 1; i >= 0; i--) {
      const s = this.splatters[i];
      s.age += dt;
      s.y += dt * 4.5;
      if (s.age >= s.maxAge) {
        this.splatters.splice(i, 1);
        continue;
      }
      const a = (1 - s.age / s.maxAge) * (s.isBlood ? 0.45 : 0.34);
      const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r);
      if (s.isBlood) {
        g.addColorStop(0, `rgba(145, 12, 18, ${a})`);
        g.addColorStop(1, 'rgba(100, 6, 10, 0)');
      } else {
        g.addColorStop(0, `rgba(18, 22, 28, ${a})`);
        g.addColorStop(1, 'rgba(18, 22, 28, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
