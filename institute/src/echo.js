// Responses are physical switches. The three strikes can also be read without sound.
export const galleryPlan=[
 [0,8.24,13,.32],[-6.2,4.2,.25,8.2],[6.2,4.2,.25,8.2],[0,.16,12.4,.18],
 [0,.82,7.84,1.13],[-5.51,1.45,1,1.97],[5.41,1.45,1,2.14],
 [-5.69,6.01,.66,3.16],[5.8,6.7,.5,2.15]
];
export const stations=[[-2.66,1.37],[0,1.37],[2.66,1.37]];
export const orders=[[1,0,2],[0,2,1],[2,0,1],[1,2,0]];
export const names=['LEFT','CENTRE','RIGHT'];
export class Relay{
 reset(i=Math.floor(Math.random()*orders.length)){
  this.order=orders[i];this.called=false;this.cursor=0;this.clock=0;this.last=-1;this.fault=0;this.solved=false;this.drop=0;this.struck=false;this.repeats=0;
 }
 get hint(){return this.order.map((v,i)=>i<this.cursor?'✓':names[v]).join('   ·   ')}
 strike(n){
  if(this.solved)return;
  if(this.order[this.cursor]===n){this.cursor++;this.solved=this.cursor===3;return true}
  this.cursor=n===this.order[0]?1:0;this.clock=0;this.last=-1;this.fault=.65;this.repeats++;return false
 }
}
