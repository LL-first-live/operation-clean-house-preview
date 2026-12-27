import { MathUtils, Vector3 } from 'three';

// A single clock owns both the physical lever and the viewmodel. No async callbacks
// can carry an unfinished action over to the next deployment.
export class InteractionController {
  constructor(arena, onContact) {
    this.arena = arena;
    this.onContact = onContact;
    this.action = null;
    this.point = new Vector3();
    this.normal = new Vector3();
    this.direction = new Vector3();
  }

  canReach(box, eye, forward) {
    if (this.arena.powerCut || !box?.grip) return false;
    box.grip.getWorldPosition(this.point);
    box.handle.parent.getWorldDirection(this.normal);
    // Swinging the handle down must not itself move a stationary player
    // out of interaction range. Test reach against its resting location.
    this.direction.subVectors(box.rest, eye);
    const distance = this.direction.length();
    return distance > .19 && distance <= .86 &&
      this.direction.dot(this.normal) < -.15 &&
      this.direction.normalize().dot(forward) > .83 &&
      this.arena._hasInteractLOS(eye, this.point);
  }

  start(box, eye, forward) {
    if (this.action || !this.canReach(box, eye, forward)) return false;
    this.action = { box, time: 0, reach: 0, grasp: 0, lower: 0, committed: false,
      target: this.point.clone(), phase: 'reach' };
    return true;
  }

  release() {
    const a = this.action;
    if (!a || a.committed || a.phase === 'cancel') return;
    if (a.reach < .08) return this.cancel();
    // Let go first, then spring the lever back and recover the support grip.
    a.abort = { reach:a.reach, grasp:a.grasp, lower:a.lower,
      travel:MathUtils.smoothstep(a.time,.39,.54), duration:.07+.15*a.reach };
    a.time = 0;
    a.phase = 'cancel';
  }

  cancel() {
    const a = this.action;
    if (!a) return;
    if (!a.committed && !this.arena.powerCut) this.arena.setBreakerTravel(a.box, 0);
    this.action = null;
  }

  update(dt, eye, forward) {
    const a = this.action;
    if (!a) return;
    if (!a.committed && !this.canReach(a.box, eye, forward)) return this.cancel();
    const t = a.time += dt;
    const ease = (from, to) => MathUtils.smoothstep(t, from, to);
    if (a.phase === 'cancel') {
      const {reach, grasp, lower, travel, duration} = a.abort;
      a.reach = reach * (1 - ease(0,duration));
      a.lower = lower * (1 - ease(0,duration));
      a.grasp = grasp * (1 - ease(0,.07));
      this.arena.setBreakerTravel(a.box,travel * (1 - ease(0,.10)));
      a.box.grip.getWorldPosition(a.target);
      if (t >= duration) this.cancel();
      return;
    }
    a.lower = ease(0, .26) * (1 - ease(.61, .93));
    a.reach = ease(.04, .34) * (1 - ease(.62, .90));
    a.grasp = ease(.29, .39) * (1 - ease(.56, .68));
    a.phase = t < .34 ? 'reach' : t < .39 ? 'grip' : t < .54 ? 'pull' : 'release';
    if (!a.committed) {
      this.arena.setBreakerTravel(a.box, ease(.39, .54));
      a.box.grip.getWorldPosition(a.target);
      if (t >= .54) {
        a.committed = true;
        this.onContact(a);
      }
    } else if (this.direction.subVectors(a.target, eye).length() > .95 ||
               this.direction.normalize().dot(forward) < .68) {
      this.cancel();
    }
    if (t >= .93) this.action = null;
  }
}
