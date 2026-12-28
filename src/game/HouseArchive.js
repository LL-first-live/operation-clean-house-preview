// Optional, order-independent investigation. Codes and outcomes live for one deployment.
export class HouseArchive {
  constructor() { this.reset(); }
  reset() {
    this.hour = ['00','01','02'][Math.floor(Math.random()*3)];
    this.minute = ['13','17','26','41'][Math.floor(Math.random()*4)];
    this.phone = this.ledger = this.open = false;
    this.choice = null;
    this.wrong = false;
    this.input = null;
  }
  get ready() { return this.phone && this.ledger; }
  get journal() {
    if (this.open) return '暗盒原件 · 12 名“收款人”是证人。米勒隐去了他们的住址。三楼终端可选择是否恢复原件。';
    if (!this.phone && !this.ledger) return '';
    return [
      this.phone ? '手机 · 送药时间 '+this.hour+' 时。米勒说，盒锁用的是交接时间。' : '厨房 · 找到送药人的手机。',
      this.ledger ? '账本 · 送药签收，整点过 '+this.minute+' 分。签名是莎拉。' : '酒窖 · 西侧木箱上的账本有签收记录。',
      '二楼书房 · 查看台灯旁的暗盒。',
    ].join('\n');
  }
  enter(key) {
    if (!this.ready || this.open || this.input===null) return;
    if (key==='Backspace') { this.input = this.input.slice(0,-1); return; }
    if (!/^(Digit|Numpad)[0-9]$/.test(key)) return;
    this.wrong = false;
    this.input += key.slice(-1);
    if (this.input.length<4) return;
    this.open = this.input===this.hour+this.minute;
    this.wrong = !this.open;
    this.input = this.open ? null : '';
    return this.open;
  }
  get aftermath() {
    if (this.choice==='protect') return '凌晨四点，十二户人家同时搬离。交给警方的账本里，住址一栏仍是空白。签收人署名“007”。';
    if (this.choice==='original') return '原件送达后，内务处逮捕了泄密的联络官。四点零七分，莎拉打来电话：“那十二户人家的地址，谁还看过？”';
    return '';
  }
}
