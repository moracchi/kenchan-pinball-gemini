// High-precision 12-substep 2.5D Pinball Physics Engine for けんちゃんピンボール
// Handles tapered flippers, bumpers, slingshots, numberblocks, rollovers,
// elevated 3D highway ramp splines, outlane kickbacks, center save post & multiball!

import {
  TABLE,
  FLIPPERS,
  SLINGSHOTS,
  BUMPERS,
  NUMBERBLOCKS,
  SOBU_LANES,
  PENCIL_ROLLOVERS,
  HIGHWAY_RAMP,
  KICKBACKS,
  SAVE_POST,
  ONE_WAY_GATE,
  MOVING_MINECART,
  PENCIL_SPINNER,
  buildOuterWalls,
} from './layout.js';

const GRAVITY = 27.5;
const SUBSTEPS = 12;
const MAX_SPEED = 58;
const FLIPPER_UP_SPEED = 24.5;
const FLIPPER_DOWN_SPEED = 14.5;

function closestPointOnSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return { x: x1, z: z1, t: 0 };
  let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + dx * t, z: z1 + dz * t, t };
}

export class PinballPhysics {
  constructor(highwayCurve, callbacks) {
    this.highwayCurve = highwayCurve;
    this.cb = callbacks;
    this.walls = buildOuterWalls();

    this.balls = [];
    this.nextBallId = 1;

    this.flipperInput = { left: false, right: false };
    this.flipperState = {};
    FLIPPERS.forEach((f) => {
      this.flipperState[f.id] = {
        angle: f.restAngle,
        omega: 0,
      };
    });

    this.plungerPull = 0;
    this.savePostUp = true;
    this.kickbackReady = { kb_left: true, kb_right: true };
    this.kickbackCooldown = { kb_left: 0, kb_right: 0 };
    this.minecartPhase = 0;
    this.minecartX = MOVING_MINECART.centerX;
    this.minecartHitCooldown = 0;
  }

  resetTableState() {
    this.balls = [];
    this.plungerPull = 0;
    this.savePostUp = true;
    this.kickbackReady = { kb_left: true, kb_right: true };
    this.kickbackCooldown = { kb_left: 0, kb_right: 0 };
    this.minecartPhase = 0;
    this.minecartX = MOVING_MINECART.centerX;
    this.minecartHitCooldown = 0;
    FLIPPERS.forEach((f) => {
      this.flipperState[f.id].angle = f.restAngle;
      this.flipperState[f.id].omega = 0;
    });
  }

  captureBallInCornSoup(ball, duration = 0.52) {
    if (!ball || ball.onRamp || ball.inPlunger) return;
    ball.soupCaptureTimer = duration;
    ball.soupCaptureAngle = Math.atan2(ball.z - (-3.7), ball.x - 2.45);
  }

  spawnBallInPlunger() {
    const ball = {
      id: this.nextBallId++,
      x: TABLE.plungerCenterX,
      y: TABLE.ballRadius,
      z: TABLE.plungerRestZ,
      vx: 0,
      vz: 0,
      inPlunger: true,
      inPlay: false,
      onRamp: false,
      rampT: 0,
      rampCooldown: 0,
      soupCaptureTimer: 0,
      soupCaptureAngle: 0,
      rolloverCooldown: {},
      stuckTimer: 0,
      lastX: TABLE.plungerCenterX,
      lastZ: TABLE.plungerRestZ,
    };
    this.balls.push(ball);
    return ball;
  }

  // Spawn an extra multiball straight from the top Sobu Line express station!
  spawnMultiballFromTop() {
    const ball = {
      id: this.nextBallId++,
      x: -1.1 + (Math.random() - 0.5) * 4.0,
      y: TABLE.ballRadius,
      z: -16.8,
      vx: (Math.random() - 0.5) * 14,
      vz: 11 + Math.random() * 6,
      inPlunger: false,
      inPlay: true,
      onRamp: false,
      rampT: 0,
      rampCooldown: 0.6,
      soupCaptureTimer: 0,
      soupCaptureAngle: 0,
      rolloverCooldown: {},
      stuckTimer: 0,
      lastX: -1.1,
      lastZ: -16.8,
    };
    this.balls.push(ball);
    return ball;
  }

  hasBallInPlunger() {
    return this.balls.some((b) => b.inPlunger);
  }

  launchPlungerBall(power = 0.85) {
    let launched = false;
    const p = Math.max(0.25, Math.min(1, power));
    this.balls.forEach((b) => {
      if (b.inPlunger) {
        b.inPlunger = false;
        // Guaranteed strong launch up and around the top arch with natural variance
        b.vz = -(52.5 + p * 12.5 + (Math.random() - 0.5) * 2.5);
        b.vx = (Math.random() - 0.5) * 0.6;
        b.z = TABLE.plungerRestZ - 0.25;
        launched = true;
      }
    });
    this.plungerPull = 0;
    return launched;
  }

  nudge(dirX = 0) {
    this.balls.forEach((b) => {
      if (!b.inPlunger && !b.onRamp) {
        b.vx += dirX * 5.5 + (Math.random() - 0.5) * 2.0;
        b.vz -= 4.2;
      }
    });
  }

  setFlipper(side, pressed) {
    const prev = this.flipperInput[side];
    this.flipperInput[side] = pressed;
    return pressed && !prev;
  }

  getStateForRender() {
    return {
      flipperAngles: {
        left: this.flipperState.left.angle,
        right: this.flipperState.right.angle,
      },
      plungerPull: this.plungerPull,
      savePostUp: this.savePostUp,
      minecartX: this.minecartX,
    };
  }

  step(dt) {
    const clampedDt = Math.min(dt, 1 / 30);
    const subDt = clampedDt / SUBSTEPS;

    // Patrol the moving Minecraft Gold Minecart smoothly across center open zone
    this.minecartPhase += clampedDt * MOVING_MINECART.speed;
    this.minecartX = MOVING_MINECART.centerX + Math.sin(this.minecartPhase) * MOVING_MINECART.amplitude;
    if (this.minecartHitCooldown > 0) this.minecartHitCooldown -= clampedDt;

    // Auto-recharge kickbacks generously after 12 seconds!
    ['kb_left', 'kb_right'].forEach((id) => {
      if (!this.kickbackReady[id]) {
        this.kickbackCooldown[id] -= clampedDt;
        if (this.kickbackCooldown[id] <= 0) {
          this.kickbackReady[id] = true;
          this.cb.onKickbackReady?.(id);
        }
      }
    });

    for (let s = 0; s < SUBSTEPS; s++) {
      this._stepFlippers(subDt);
      this._stepBalls(subDt);
      this._stepBallToBall();
    }

    // Check drained balls & anti-stuck safety
    const drained = [];
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.rampCooldown > 0) b.rampCooldown -= clampedDt;

      // Update rollover cooldowns
      for (const key in b.rolloverCooldown) {
        b.rolloverCooldown[key] -= clampedDt;
        if (b.rolloverCooldown[key] <= 0) delete b.rolloverCooldown[key];
      }

      if (!b.inPlunger && !b.onRamp) {
        const moved = Math.hypot(b.x - b.lastX, b.z - b.lastZ);
        if (moved < 0.08) {
          b.stuckTimer += clampedDt;
          if (b.stuckTimer > 3.2) {
            // Friendly anti-stuck rescue pop!
            b.vx += (Math.random() - 0.5) * 14;
            b.vz -= 12;
            b.stuckTimer = 0;
          }
        } else {
          b.stuckTimer = 0;
          b.lastX = b.x;
          b.lastZ = b.z;
        }
      }

      if (!b.inPlunger && !b.onRamp && b.z > TABLE.drainZ) {
        drained.push(b);
        this.balls.splice(i, 1);
      }
    }

    drained.forEach((b) => this.cb.onBallDrained?.(b));
  }

  _stepFlippers(dt) {
    FLIPPERS.forEach((f) => {
      const st = this.flipperState[f.id];
      const active = this.flipperInput[f.side];
      const target = active ? f.activeAngle : f.restAngle;
      const diff = target - st.angle;
      const maxRate = active ? FLIPPER_UP_SPEED : FLIPPER_DOWN_SPEED;
      const maxStep = maxRate * dt;

      if (Math.abs(diff) <= maxStep) {
        st.omega = diff / dt;
        st.angle = target;
      } else {
        const sign = Math.sign(diff);
        st.omega = sign * maxRate;
        st.angle += sign * maxStep;
      }
    });
  }

  _stepBalls(dt) {
    const r = TABLE.ballRadius;

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];

      // 1. Waiting in plunger lane
      if (b.inPlunger) {
        b.x = TABLE.plungerCenterX;
        b.y = r;
        b.z = TABLE.plungerRestZ + this.plungerPull * 1.9;
        b.vx = 0;
        b.vz = 0;
        continue;
      }

      // 2. Riding the elevated 3D Highway Expressway Ramp!
      if (b.onRamp) {
        b.rampT += dt * 0.78; // exhilarating ~1.28s expressway loop!
        if (b.rampT >= 1) {
          b.onRamp = false;
          b.rampT = 0;
          b.rampCooldown = 1.6;
          const endPt = this.highwayCurve.getPoint(1);
          b.x = endPt.x;
          b.y = r;
          b.z = endPt.z;
          b.vx = 0.2;
          b.vz = 9.5; // smoothly glides down left inlane onto left flipper!
          this.cb.onHighwayComplete?.(b);
        } else {
          const p = this.highwayCurve.getPoint(b.rampT);
          const tan = this.highwayCurve.getTangent(b.rampT);
          b.x = p.x;
          b.y = p.y + r * 0.85;
          b.z = p.z;
          b.vx = tan.x * 36;
          b.vz = tan.z * 36;
        }
        continue;
      }

      // 2.5 Swirling inside the Hot Corn Soup Mug before super cannon launch!
      if (b.soupCaptureTimer > 0) {
        b.soupCaptureTimer -= dt;
        b.soupCaptureAngle += dt * 16;
        const mugX = 2.45;
        const mugZ = -3.7;
        const orbitR = 1.05 * Math.max(0.25, b.soupCaptureTimer / 0.52);
        b.x = mugX + Math.cos(b.soupCaptureAngle) * orbitR;
        b.z = mugZ + Math.sin(b.soupCaptureAngle) * orbitR;
        b.y = 2.2 + (1 - Math.max(0, b.soupCaptureTimer / 0.52)) * 0.9;
        b.vx = 0;
        b.vz = 0;
        if (b.soupCaptureTimer <= 0) {
          // Blast out cleanly toward upper-left Minecraft / Sobu zone!
          b.x = mugX - 2.25;
          b.z = mugZ - 1.35;
          b.y = r;
          b.vx = -22 - Math.random() * 8;
          b.vz = -28 - Math.random() * 8;
          this.cb.onCornSoupLaunch?.(b);
        }
        continue;
      }

      // 3. Normal Playfield Motion
      b.y = r;
      b.vz += GRAVITY * dt;

      // Subtle air/table rolling drag
      const drag = 1 - 0.04 * dt;
      b.vx *= drag;
      b.vz *= drag;

      // Clamp speed (allow slightly faster right out of plunger)
      const cap = b.inPlay ? MAX_SPEED : 66;
      const spd = Math.hypot(b.vx, b.vz);
      if (spd > cap) {
        b.vx = (b.vx / spd) * cap;
        b.vz = (b.vz / spd) * cap;
      }

      b.x += b.vx * dt;
      b.z += b.vz * dt;

      // Mark as inPlay once ball crosses into main playfield left of divider
      if (!b.inPlay && b.x < TABLE.rightPlayWall - r - 0.2) {
        b.inPlay = true;
      }

      // If ball dropped back down into plunger lane without making it around top arch
      if (!b.inPlay && b.x > TABLE.rightPlayWall && b.z > TABLE.plungerRestZ - 0.1 && b.vz >= 0) {
        b.inPlunger = true;
        b.x = TABLE.plungerCenterX;
        b.z = TABLE.plungerRestZ;
        b.vx = 0;
        b.vz = 0;
        continue;
      }

      // One-way gate preventing ball from flying back into plunger lane
      if (b.inPlay && b.z >= ONE_WAY_GATE.zMin && b.z <= ONE_WAY_GATE.zMax) {
        if (b.x + r > ONE_WAY_GATE.x) {
          b.x = ONE_WAY_GATE.x - r;
          if (b.vx > 0) b.vx = -b.vx * 0.7;
        }
      }

      // Collide with static walls & pencil rails
      for (let w = 0; w < this.walls.length; w++) {
        const seg = this.walls[w];
        const hit = this._collideSegment(b, seg.x1, seg.z1, seg.x2, seg.z2, 0.08, seg.kind === 'arch' ? 0.65 : 0.72);
        if (hit && seg.kind === 'pencilRail' && hit.impact > 6) {
          this.cb.onPencilRailHit?.(seg.colorIndex, b.x, b.z);
        }
      }

      // Collide with Slingshots
      for (let sl = 0; sl < SLINGSHOTS.length; sl++) {
        const s = SLINGSHOTS[sl];
        // Active kicker edge v0 -> v1
        const hitKicker = this._collideSegment(b, s.v0.x, s.v0.z, s.v1.x, s.v1.z, 0.14, 0.9, 23.5);
        if (hitKicker && hitKicker.impact > 2.5) {
          this.cb.onSlingshotHit?.(s, b.x, b.z);
        }
        // Passive sides v1->v2 and v2->v0
        this._collideSegment(b, s.v1.x, s.v1.z, s.v2.x, s.v2.z, 0.12, 0.7);
        this._collideSegment(b, s.v2.x, s.v2.z, s.v0.x, s.v0.z, 0.12, 0.7);
      }

      // Collide with Pop Bumpers (Minecraft & Corn Soup)
      for (let k = 0; k < BUMPERS.length; k++) {
        const bp = BUMPERS[k];
        if (this._collideCircleBumper(b, bp.x, bp.z, bp.radius, bp.bounce)) {
          this.cb.onBumperHit?.(bp, b);
        }
      }

      // Collide with Moving Minecraft Gold Minecart!
      if (this._collideCircleBumper(b, this.minecartX, MOVING_MINECART.z, MOVING_MINECART.radius, MOVING_MINECART.bounce)) {
        if (this.minecartHitCooldown <= 0) {
          this.minecartHitCooldown = 0.22;
          this.cb.onMinecartHit?.(this.minecartX, MOVING_MINECART.z, b);
        }
      }

      // Collide with Numberblocks 1..5 Targets
      for (let n = 0; n < NUMBERBLOCKS.length; n++) {
        const nb = NUMBERBLOCKS[n];
        if (this._collideCircleBumper(b, nb.x, nb.z, nb.radius, 18.5)) {
          this.cb.onNumberblockHit?.(nb, b);
        }
      }

      // Collide with Center Pop-up Save Post (when active!)
      if (this.savePostUp) {
        if (this._collideCircleBumper(b, SAVE_POST.x, SAVE_POST.z, SAVE_POST.radius, 21.0)) {
          this.cb.onSavePostHit?.(b);
        }
      }

      // Collide with Tapered Flippers
      for (let fl = 0; fl < FLIPPERS.length; fl++) {
        this._collideFlipper(b, FLIPPERS[fl]);
      }

      // Trigger Check: Highway ETC Ramp Entrance!
      if (
        b.inPlay &&
        b.rampCooldown <= 0 &&
        b.vz < -HIGHWAY_RAMP.minUpwardSpeed &&
        Math.abs(b.x - HIGHWAY_RAMP.entryX) < HIGHWAY_RAMP.entryHalfW &&
        Math.abs(b.z - HIGHWAY_RAMP.entryZ) < HIGHWAY_RAMP.entryHalfZ
      ) {
        b.onRamp = true;
        b.rampT = 0.02;
        this.cb.onHighwayEnter?.(b);
        continue;
      }

      // Trigger Check: Sobu Line Top Station Rollover Lanes
      for (let k = 0; k < SOBU_LANES.length; k++) {
        const lane = SOBU_LANES[k];
        if (!b.rolloverCooldown[lane.id] && Math.hypot(b.x - lane.x, b.z - lane.z) < lane.radius) {
          b.rolloverCooldown[lane.id] = 0.65;
          this.cb.onSobuLaneHit?.(lane, b);
        }
      }

      // Trigger Check: Rainbow Colored Pencil Rollover Stars
      for (let k = 0; k < PENCIL_ROLLOVERS.length; k++) {
        const pr = PENCIL_ROLLOVERS[k];
        if (!b.rolloverCooldown[pr.id] && Math.hypot(b.x - pr.x, b.z - pr.z) < pr.radius) {
          b.rolloverCooldown[pr.id] = 0.8;
          this.cb.onPencilRolloverHit?.(pr, b);
        }
      }

      // Trigger Check: Rainbow Colored-Pencil Spinner (passes through smoothly & spins fast!)
      if (!b.rolloverCooldown[PENCIL_SPINNER.id] && Math.hypot(b.x - PENCIL_SPINNER.x, b.z - PENCIL_SPINNER.z) < PENCIL_SPINNER.radius) {
        b.rolloverCooldown[PENCIL_SPINNER.id] = 0.5;
        const speed = Math.hypot(b.vx, b.vz);
        this.cb.onSpinnerPass?.(speed, b);
      }

      // Trigger Check: Outlane Auto-Kickbacks (friendly safety launch!)
      for (let k = 0; k < KICKBACKS.length; k++) {
        const kb = KICKBACKS[k];
        if (this.kickbackReady[kb.id] && Math.hypot(b.x - kb.x, b.z - kb.z) < kb.radius) {
          this.kickbackReady[kb.id] = false;
          this.kickbackCooldown[kb.id] = 11.0; // generously recharges in 11s
          b.vz = -39 - Math.random() * 5;
          b.vx = kb.side === 'left' ? 5.5 : -5.5;
          this.cb.onKickbackTriggered?.(kb, b);
        }
      }
    }
  }

  _collideSegment(b, x1, z1, x2, z2, segRadius, restitution, kickerSpeed = 0) {
    const cp = closestPointOnSegment(b.x, b.z, x1, z1, x2, z2);
    const dx = b.x - cp.x;
    const dz = b.z - cp.z;
    const dist = Math.hypot(dx, dz);
    const minDist = TABLE.ballRadius + segRadius;

    if (dist < minDist && dist > 1e-6) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = cp.x + nx * minDist;
      b.z = cp.z + nz * minDist;

      const vn = b.vx * nx + b.vz * nz;
      if (vn < 0) {
        const impact = -vn;
        if (kickerSpeed > 0 && impact > 2.0) {
          b.vx += nx * (impact + kickerSpeed);
          b.vz += nz * (impact + kickerSpeed);
        } else {
          const bounce = (1 + restitution) * impact;
          b.vx += nx * bounce;
          b.vz += nz * bounce;
        }
        return { impact };
      }
    }
    return null;
  }

  _collideCircleBumper(b, cx, cz, radius, kickSpeed) {
    const dx = b.x - cx;
    const dz = b.z - cz;
    const dist = Math.hypot(dx, dz);
    const minDist = TABLE.ballRadius + radius;

    if (dist < minDist && dist > 1e-6) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = cx + nx * (minDist + 0.02);
      b.z = cz + nz * (minDist + 0.02);

      const vn = b.vx * nx + b.vz * nz;
      const outSpeed = Math.max(kickSpeed, -vn * 0.9 + 8);
      // Preserve tangential velocity while kicking outward briskly
      const tx = -nz;
      const tz = nx;
      const vt = b.vx * tx + b.vz * tz;
      b.vx = nx * outSpeed + tx * vt * 0.85;
      b.vz = nz * outSpeed + tz * vt * 0.85;
      return true;
    }
    return false;
  }

  _collideFlipper(b, f) {
    const st = this.flipperState[f.id];
    const cosA = Math.cos(st.angle);
    const sinA = Math.sin(st.angle);
    const tipX = f.pivotX + f.length * cosA;
    const tipZ = f.pivotZ + f.length * sinA;

    const cp = closestPointOnSegment(b.x, b.z, f.pivotX, f.pivotZ, tipX, tipZ);
    const localRadius = f.baseRadius + (f.tipRadius - f.baseRadius) * cp.t;
    const dx = b.x - cp.x;
    const dz = b.z - cp.z;
    const dist = Math.hypot(dx, dz);
    const minDist = TABLE.ballRadius + localRadius;

    if (dist < minDist && dist > 1e-6) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = cp.x + nx * (minDist + 0.01);
      b.z = cp.z + nz * (minDist + 0.01);

      // Rotational surface velocity at contact point: v = omega x r
      const rx = cp.x - f.pivotX;
      const rz = cp.z - f.pivotZ;
      const surfVx = -rz * st.omega;
      const surfVz = rx * st.omega;

      const relVx = b.vx - surfVx;
      const relVz = b.vz - surfVz;
      const relVn = relVx * nx + relVz * nz;

      if (relVn < 0) {
        const isSwingingUp = (f.side === 'left' && st.omega < -1) || (f.side === 'right' && st.omega > 1);
        const restitution = isSwingingUp ? 0.88 : 0.45;
        const j = -(1 + restitution) * relVn;
        b.vx += nx * j;
        b.vz += nz * j;

        // Extra crisp upward arcade punch when swinging up so shots feel SUPER satisfying!
        if (isSwingingUp) {
          const tipFactor = 0.55 + cp.t * 0.7;
          b.vx += surfVx * 0.24;
          b.vz += surfVz * 0.28 - 4.2 * tipFactor;
        }
      }
    }
  }

  _stepBallToBall() {
    const minDist = TABLE.ballRadius * 2;
    for (let i = 0; i < this.balls.length; i++) {
      const a = this.balls[i];
      if (a.inPlunger || a.onRamp) continue;
      for (let j = i + 1; j < this.balls.length; j++) {
        const b = this.balls[j];
        if (b.inPlunger || b.onRamp) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 1e-6) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            const jImp = -0.9 * vn;
            a.vx -= nx * jImp;
            a.vz -= nz * jImp;
            b.vx += nx * jImp;
            b.vz += nz * jImp;
          }
        }
      }
    }
  }
}
