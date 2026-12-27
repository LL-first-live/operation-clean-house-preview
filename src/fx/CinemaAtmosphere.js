// Subtle Real-Time London Rain & Lightning Wash for Opening CG & Live 3D Lobby
// Clean misty diagonal rain streaks only (zero out-of-place fiery arcade embers!)
export class CinemaAtmosphere {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rain = [];
    this.flashAlpha = 0;

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._onResize();

    for (let i = 0; i < 115; i++) {
      this.rain.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        len: 14 + Math.random() * 28,
        speed: 620 + Math.random() * 440,
        alpha: 0.038 + Math.random() * 0.072,
      });
    }
  }

  _onResize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
  }

  triggerFlash(strength = 0.55) {
    this.flashAlpha = Math.max(this.flashAlpha, strength);
  }

  update(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    for (let i = 0; i < this.rain.length; i++) {
      const r = this.rain[i];
      r.x += r.speed * 0.14 * dt;
      r.y += r.speed * dt;
      if (r.y > this.h + 40) {
        r.y = -40;
        r.x = Math.random() * (this.w + 200) - 100;
      }
      ctx.strokeStyle = `rgba(182, 212, 240, ${r.alpha})`;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x + r.len * 0.14, r.y + r.len);
      ctx.stroke();
    }

    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(195, 224, 250, ${this.flashAlpha})`;
      ctx.fillRect(0, 0, this.w, this.h);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    }
  }
}
