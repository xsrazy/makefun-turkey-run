// The game's rules and state, with no drawing and no browser in it: the turkey, the farmer
// chasing from behind, the scrolling farm, the obstacles and pickups, the particles, the
// score, the distance to freedom and the lives. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import {
  CORN,
  FARMER,
  FEATHER,
  FIELD,
  KNIFE,
  LEVEL,
  LIVES,
  OBSTACLE,
  PARTICLE_POOL,
  PLAYER,
  POOL_SIZE,
  PUMPKIN,
  WORLD,
} from './config.js';

export const KIND_KNIFE = 0;
export const KIND_CORN = 1;
export const KIND_HAY = 2;
export const KIND_FENCE = 3;
export const KIND_OVEN = 4;
export const KIND_FEATHER = 5;
export const KIND_PUMPKIN = 6;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_OVER = 4;
export const EVENT_FEATHER = 8;
export const EVENT_PUMPKIN = 16;
export const EVENT_ESCAPED = 32;
export const EVENT_JUMP = 64;
export const EVENT_DASH = 128;

const GROUND_KINDS = new Set([KIND_HAY, KIND_FENCE, KIND_OVEN]);

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.startX,
    y: FIELD.groundY - PLAYER.height,
    vy: 0,
    width: PLAYER.width,
    height: PLAYER.height,
    onGround: true,
    invulnerable: 0,
    invincible: 0,
    dashTimer: 0,
    dashCooldown: 0,
    runPhase: 0,
    coyote: 0,
    jumpBuffer: 0,
  };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({
      active: false, kind: KIND_HAY, x: 0, y: 0, width: 0, height: 0,
      fallSpeed: 0, bobPhase: 0, landed: 0, passed: false, spin: 0,
    });
  }
  const particles = [];
  for (let index = 0; index < PARTICLE_POOL; index += 1) {
    particles.push({
      active: false, kind: 'dust', x: 0, y: 0, vx: 0, vy: 0,
      life: 0, maxLife: 1, size: 4, color: '#ffffff', gravity: 0,
    });
  }
  const clouds = [];
  for (let index = 0; index < 7; index += 1) {
    clouds.push({
      x: random() * FIELD.width,
      y: 40 + random() * 150,
      scale: 0.6 + random() * 0.9,
      speed: 6 + random() * 10,
    });
  }
  const state = {
    player,
    items,
    particles,
    clouds,
    score: 0,
    corn: 0,
    dodged: 0,
    lives: LIVES,
    level: 1,
    elapsed: 0,
    distancePx: 0,
    distanceM: 0,
    gap: FARMER.gapStart,
    over: false,
    overReason: '',
    escaped: false,
    obstacleTimer: 0,
    knifeTimer: 0,
    cornTimer: 0,
    featherTimer: 0,
    pumpkinTimer: 0,
    dustTimer: 0,
    leafTimer: 0,
    flameTimer: 0,
    shake: 0,
  };

  function reset() {
    player.x = PLAYER.startX;
    player.y = FIELD.groundY - player.height;
    player.vy = 0;
    player.onGround = true;
    player.invulnerable = 0;
    player.invincible = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.runPhase = 0;
    player.coyote = 0;
    player.jumpBuffer = 0;
    for (const item of items) item.active = false;
    for (const particle of particles) particle.active = false;
    state.score = 0;
    state.corn = 0;
    state.dodged = 0;
    state.lives = LIVES;
    state.level = 1;
    state.elapsed = 0;
    state.distancePx = 0;
    state.distanceM = 0;
    state.gap = FARMER.gapStart;
    state.over = false;
    state.overReason = '';
    state.escaped = false;
    state.obstacleTimer = OBSTACLE.interval;
    state.knifeTimer = KNIFE.interval;
    state.cornTimer = CORN.interval;
    state.featherTimer = FEATHER.interval;
    state.pumpkinTimer = PUMPKIN.interval;
    state.dustTimer = 0;
    state.leafTimer = 0;
    state.flameTimer = 0;
    state.shake = 0;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) {
      if (!items[index].active) return items[index];
    }
    return null;
  }

  function spawnParticle(kind, x, y, vx, vy, life, size, color, gravity) {
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (particle.active) continue;
      particle.active = true;
      particle.kind = kind;
      particle.x = x;
      particle.y = y;
      particle.vx = vx;
      particle.vy = vy;
      particle.life = life;
      particle.maxLife = life;
      particle.size = size;
      particle.color = color;
      particle.gravity = gravity;
      return;
    }
  }

  function burst(kind, x, y, count, speed, life, size, color, gravity) {
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const power = speed * (0.4 + random() * 0.8);
      spawnParticle(
        kind, x, y,
        Math.cos(angle) * power, Math.sin(angle) * power - speed * 0.3,
        life * (0.6 + random() * 0.7), size * (0.7 + random() * 0.6), color, gravity,
      );
    }
  }

  function worldSpeed() {
    const base = Math.min(
      WORLD.speedMax,
      WORLD.speedStart + WORLD.speedPerLevel * (state.level - 1),
    );
    return player.dashTimer > 0 ? base * PLAYER.dashBoost : base;
  }

  function spawnObstacle() {
    const item = freeItem();
    if (item === null) return;
    const roll = random();
    item.active = true;
    item.passed = false;
    item.landed = 0;
    item.bobPhase = random() * Math.PI * 2;
    if (roll < 0.42) {
      item.kind = KIND_HAY;
      item.width = 62 + random() * 22;
      item.height = 46;
    } else if (roll < 0.72) {
      item.kind = KIND_FENCE;
      item.width = 54 + random() * 18;
      item.height = 62;
    } else {
      item.kind = KIND_OVEN;
      item.width = 78 + random() * 14;
      item.height = 108;
    }
    item.x = FIELD.width + 40;
    item.y = FIELD.groundY - item.height;
  }

  function spawnKnife() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_KNIFE;
    item.width = KNIFE.width;
    item.height = KNIFE.height;
    item.x = random() * (FIELD.width - item.width);
    item.y = -item.height;
    item.fallSpeed = KNIFE.fallSpeed + KNIFE.fallSpeedPerLevel * (state.level - 1);
    item.spin = (random() - 0.5) * 1.6;
    item.landed = 0;
    item.passed = false;
  }

  function spawnCorn() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_CORN;
    item.width = CORN.size;
    item.height = CORN.size;
    item.x = FIELD.width + 30;
    // Low enough to grab with a hop or, for the lowest cobs, on the run: corn hanging
    // high in the sky only lures the turkey into the knives' path.
    item.y = FIELD.groundY - 70 - random() * 70;
    item.bobPhase = random() * Math.PI * 2;
  }

  function spawnFeather() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_FEATHER;
    item.width = 34;
    item.height = 34;
    item.x = FIELD.width + 30;
    item.y = FIELD.groundY - 190 - random() * 90;
    item.bobPhase = 0;
  }

  function spawnPumpkin() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_PUMPKIN;
    item.width = 40;
    item.height = 36;
    item.x = FIELD.width + 30;
    item.y = FIELD.groundY - item.height;
    item.bobPhase = random() * Math.PI * 2;
  }

  function obstacleInterval() {
    return Math.max(OBSTACLE.minInterval, OBSTACLE.interval * OBSTACLE.intervalScale ** (state.level - 1));
  }

  function knifeInterval() {
    return Math.max(KNIFE.minInterval, KNIFE.interval * KNIFE.intervalScale ** (state.level - 1));
  }

  function endRun(reason) {
    state.over = true;
    state.overReason = reason;
    state.shake = 0.35;
  }

  function hitPlayer(events) {
    if (player.invulnerable > 0 || player.invincible > 0) return events;
    state.lives -= 1;
    state.gap = Math.max(0, state.gap - FARMER.gapHit);
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 0.3;
    burst('feather', player.x + player.width / 2, player.y + 20, 14, 260, 0.8, 7, '#e8a33c', 500);
    burst('feather', player.x + player.width / 2, player.y + 20, 8, 200, 0.7, 5, '#b23a2e', 500);
    events |= EVENT_HIT;
    if (state.lives <= 0 || state.gap <= 0) {
      endRun('caught');
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `move` is -1, 0 or 1 (left, still, right); `jump` asks for a jump this
   * step; `dash` asks for a dash. With `harmless` set (the title screen's backdrop) things
   * scroll and fall but nothing touches the player and nothing scores.
   */
  function step(dt, move, jump, dash, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.elapsed / LEVEL.seconds));
    const speed = worldSpeed();

    // --- the turkey: steering, jumping with coyote time and a buffered press, dashing.
    player.x = Math.min(
      FIELD.width - player.width - 8,
      Math.max(8, player.x + move * PLAYER.speed * dt),
    );
    if (jump) player.jumpBuffer = 0.12;
    else if (player.jumpBuffer > 0) player.jumpBuffer -= dt;
    if (player.onGround) player.coyote = 0.1;
    else if (player.coyote > 0) player.coyote -= dt;
    if (player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = -PLAYER.jumpVelocity;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      if (!harmless) events |= EVENT_JUMP;
      burst('dust', player.x + player.width / 2, FIELD.groundY, 6, 90, 0.4, 5, '#d9b380', -60);
    }
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY - player.height) {
      player.y = FIELD.groundY - player.height;
      player.vy = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }
    if (player.onGround) player.runPhase += dt * (speed / 26);
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (dash && player.dashCooldown <= 0 && !harmless) {
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      state.gap = Math.min(FARMER.gapMax, state.gap + 26);
      events |= EVENT_DASH;
      burst('speed', player.x, player.y + 20, 8, 420, 0.3, 3, '#fff3d6', 0);
    }
    if (player.dashTimer > 0) player.dashTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.invincible > 0) player.invincible = Math.max(0, player.invincible - dt);

    // --- the run itself: distance, the farmer closing in or falling behind.
    if (!harmless) {
      state.distancePx += speed * dt;
      state.distanceM = state.distancePx / WORLD.pxPerMetre;
      state.score = Math.floor(state.distanceM) + state.corn * CORN.points + state.dodged * OBSTACLE.dodgePoints;
      if (state.gap < FARMER.gapMax) state.gap = Math.min(FARMER.gapMax, state.gap + FARMER.gapRegen * dt);
      if (state.distanceM >= WORLD.escapeMetres) {
        state.escaped = true;
        endRun('escaped');
        events |= EVENT_ESCAPED | EVENT_OVER;
        return events;
      }
    }

    // --- spawning.
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0) {
      spawnObstacle();
      state.obstacleTimer += obstacleInterval();
    }
    state.knifeTimer -= dt;
    if (state.knifeTimer <= 0) {
      spawnKnife();
      state.knifeTimer += knifeInterval();
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCorn();
      if (random() < 0.4) spawnCorn();
      state.cornTimer += CORN.interval + random() * CORN.intervalJitter;
    }
    state.featherTimer -= dt;
    if (state.featherTimer <= 0) {
      spawnFeather();
      state.featherTimer += FEATHER.interval;
    }
    state.pumpkinTimer -= dt;
    if (state.pumpkinTimer <= 0) {
      spawnPumpkin();
      state.pumpkinTimer += PUMPKIN.interval;
    }

    // --- ambient particles: running dust, drifting autumn leaves, oven flames.
    state.dustTimer -= dt;
    if (player.onGround && state.dustTimer <= 0) {
      spawnParticle('dust', player.x + 8, FIELD.groundY - 2, -40 - random() * 40, -30 - random() * 30, 0.45, 5, '#d9b380', -40);
      state.dustTimer += 0.14;
    }
    state.leafTimer -= dt;
    if (state.leafTimer <= 0) {
      spawnParticle(
        'leaf', FIELD.width + 20, 60 + random() * 320,
        -(60 + random() * 60), 30 + random() * 40,
        6, 6 + random() * 4, ['#c96f2e', '#e8a33c', '#b23a2e'][Math.floor(random() * 3)], 12,
      );
      state.leafTimer += 0.5 + random() * 0.7;
    }
    state.flameTimer -= dt;
    if (state.flameTimer <= 0) {
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (item.active && item.kind === KIND_OVEN) {
          spawnParticle(
            'flame', item.x + 8 + random() * (item.width - 16), item.y + 4,
            (random() - 0.5) * 30, -90 - random() * 60,
            0.35 + random() * 0.2, 5 + random() * 4, random() < 0.5 ? '#ff7a1a' : '#ffc93c', -160,
          );
        }
      }
      state.flameTimer += 0.09;
    }

    // --- clouds drift with the wind.
    for (let index = 0; index < clouds.length; index += 1) {
      const cloud = clouds[index];
      cloud.x -= cloud.speed * dt;
      if (cloud.x < -180) {
        cloud.x = FIELD.width + 120;
        cloud.y = 40 + random() * 150;
      }
    }

    // --- items: scroll, fall, bob, collide.
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.kind === KIND_KNIFE) {
        if (item.landed > 0) {
          item.landed -= dt;
          if (item.landed <= 0) item.active = false;
          continue;
        }
        item.y += item.fallSpeed * dt;
        item.x += item.spin * dt * 20;
        if (item.y + item.height >= FIELD.groundY) {
          item.y = FIELD.groundY - item.height;
          item.landed = KNIFE.stuckTime;
          spawnParticle('dust', item.x + item.width / 2, FIELD.groundY, 0, -20, 0.3, 4, '#d9b380', 0);
        }
      } else {
        item.x -= speed * dt;
        item.bobPhase += dt * 3;
        if (item.x + item.width < -40) {
          item.active = false;
          continue;
        }
        if (GROUND_KINDS.has(item.kind) && !item.passed && item.x + item.width < player.x) {
          item.passed = true;
          if (!harmless) state.dodged += 1;
        }
      }
      if (harmless || !overlaps(item, player)) continue;
      if (item.kind === KIND_CORN) {
        item.active = false;
        state.corn += 1;
        state.gap = Math.min(FARMER.gapMax, state.gap + FARMER.gapCorn);
        burst('spark', item.x + item.width / 2, item.y + item.height / 2, 8, 160, 0.5, 4, '#ffd94d', 120);
        events |= EVENT_CORN;
      } else if (item.kind === KIND_FEATHER) {
        item.active = false;
        player.invincible = FEATHER.invincibleSeconds;
        state.gap = Math.min(FARMER.gapMax, state.gap + FARMER.gapFeather);
        burst('spark', item.x + item.width / 2, item.y + item.height / 2, 16, 220, 0.7, 5, '#ffd94d', 60);
        events |= EVENT_FEATHER;
      } else if (item.kind === KIND_PUMPKIN) {
        item.active = false;
        if (state.lives < 5) state.lives += 1;
        burst('spark', item.x + item.width / 2, item.y + item.height / 2, 10, 180, 0.6, 5, '#e8862e', 120);
        events |= EVENT_PUMPKIN;
      } else if (player.invincible > 0) {
        // A golden-feathered turkey smashes straight through hazards.
        item.active = false;
        burst('feather', item.x + item.width / 2, item.y + item.height / 2, 6, 200, 0.6, 5, '#ffd94d', 300);
        if (GROUND_KINDS.has(item.kind)) state.dodged += 1;
      } else {
        item.active = false;
        events = hitPlayer(events);
        if (events & EVENT_OVER) break;
      }
    }

    // --- particles age and drift.
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.kind === 'leaf') particle.x -= speed * 0.25 * dt;
      if (particle.y > FIELD.groundY + 10) particle.active = false;
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    return events;
  }

  reset();
  return { state, reset, step, worldSpeed };
}
