// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is drawn with canvas shapes: a farm at dusk in parallax layers, a
// running turkey with a fanning tail, the farmer chasing behind with his pitchfork, hay
// bales, fences, a glowing oven, falling carving knives, corn, feathers and pumpkins.

import { FARMER, FIELD, FONT, LIVES, PALETTE, PLAYER, WORLD } from './config.js';
import {
  KIND_CORN,
  KIND_FEATHER,
  KIND_FENCE,
  KIND_HAY,
  KIND_KNIFE,
  KIND_OVEN,
  KIND_PUMPKIN,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 800, top: 150, line: 34, bottom: 76 };
const HEART_SIZE = 22;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** Deterministic hash for ground decoration: the same index always gives the same tuft. */
function hash(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let skyGradient = null;
  const scoreLabel = cachedLabel('SCORE ');
  const cornLabel = cachedLabel('CORN x');
  const levelLabel = cachedLabel('LVL ');
  const finalLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = null;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold = true) {
    const key = `${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function ellipse(x, y, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function circle(x, y, radius, color) {
    ellipse(x, y, radius, radius, color);
  }

  function rect(x, y, width, height, color) {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  }

  function drawSky(state) {
    if (skyGradient === null) {
      skyGradient = context.createLinearGradient(0, 0, 0, FIELD.groundY);
      skyGradient.addColorStop(0, PALETTE.skyTop);
      skyGradient.addColorStop(0.55, PALETTE.skyMid);
      skyGradient.addColorStop(1, PALETTE.skyBot);
    }
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Low autumn sun with soft rays.
    const sunX = 1050;
    const sunY = 150;
    context.save();
    context.globalAlpha = 0.25;
    context.strokeStyle = PALETTE.sun;
    context.lineWidth = 5;
    for (let index = 0; index < 12; index += 1) {
      const angle = (index / 12) * Math.PI * 2 + state.elapsed * 0.02;
      context.beginPath();
      context.moveTo(sunX + Math.cos(angle) * 62, sunY + Math.sin(angle) * 62);
      context.lineTo(sunX + Math.cos(angle) * 92, sunY + Math.sin(angle) * 92);
      context.stroke();
    }
    context.restore();
    circle(sunX, sunY, 52, PALETTE.sun);
    circle(sunX, sunY, 40, '#fffbe0');
  }

  function drawClouds(state) {
    context.fillStyle = PALETTE.cloud;
    for (const cloud of state.clouds) {
      context.save();
      context.globalAlpha = 0.85;
      ellipse(cloud.x, cloud.y, 52 * cloud.scale, 18 * cloud.scale, PALETTE.cloud);
      ellipse(cloud.x - 34 * cloud.scale, cloud.y + 8 * cloud.scale, 34 * cloud.scale, 14 * cloud.scale, PALETTE.cloud);
      ellipse(cloud.x + 36 * cloud.scale, cloud.y + 9 * cloud.scale, 36 * cloud.scale, 13 * cloud.scale, PALETTE.cloud);
      context.restore();
    }
  }

  function drawHills(state) {
    const offset = (state.distancePx * 0.12) % 640;
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = -640; x <= FIELD.width + 640; x += 160) {
      context.quadraticCurveTo(x + 80, FIELD.groundY - 150 - 40 * Math.sin(x * 0.01), x + 160, FIELD.groundY - 60);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    void offset;
    // Nearer hill band.
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    const near = (state.distancePx * 0.25) % 480;
    for (let x = -480; x <= FIELD.width + 480; x += 120) {
      const px = x - near;
      context.quadraticCurveTo(px + 60, FIELD.groundY - 90 - 30 * Math.sin(x * 0.02 + 2), px + 120, FIELD.groundY - 30);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
  }

  function drawBarn(state) {
    // A red barn and a windmill drift by slowly on the far side of the field.
    const barnX = FIELD.width - ((state.distancePx * 0.3 + 300) % (FIELD.width + 700)) + 120;
    const baseY = FIELD.groundY - 24;
    context.fillStyle = PALETTE.barn;
    context.fillRect(barnX, baseY - 110, 150, 110);
    context.fillStyle = PALETTE.barnRoof;
    context.beginPath();
    context.moveTo(barnX - 10, baseY - 110);
    context.lineTo(barnX + 75, baseY - 158);
    context.lineTo(barnX + 160, baseY - 110);
    context.closePath();
    context.fill();
    context.fillStyle = '#fdeec8';
    context.fillRect(barnX + 55, baseY - 58, 40, 58);
    context.strokeStyle = PALETTE.barnRoof;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(barnX + 75, baseY - 58);
    context.lineTo(barnX + 75, baseY);
    context.moveTo(barnX + 55, baseY - 29);
    context.lineTo(barnX + 95, baseY - 29);
    context.stroke();
    // Windmill behind the barn.
    const millX = barnX + 230;
    context.strokeStyle = '#6b4423';
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(millX, baseY);
    context.lineTo(millX, baseY - 150);
    context.stroke();
    context.save();
    context.translate(millX, baseY - 150);
    context.rotate(state.elapsed * 0.7);
    context.lineWidth = 5;
    for (let index = 0; index < 4; index += 1) {
      context.rotate(Math.PI / 2);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, -52);
      context.stroke();
    }
    context.restore();
  }

  function drawFence(state) {
    const spacing = 86;
    const offset = state.distancePx * 0.55 % spacing;
    context.fillStyle = PALETTE.fenceDark;
    context.fillRect(0, FIELD.groundY - 52, FIELD.width, 7);
    context.fillRect(0, FIELD.groundY - 30, FIELD.width, 7);
    for (let x = -spacing; x < FIELD.width + spacing; x += spacing) {
      const px = x - offset;
      context.fillStyle = PALETTE.fence;
      context.beginPath();
      context.moveTo(px, FIELD.groundY - 66);
      context.lineTo(px + 7, FIELD.groundY - 74);
      context.lineTo(px + 14, FIELD.groundY - 66);
      context.lineTo(px + 14, FIELD.groundY - 6);
      context.lineTo(px, FIELD.groundY - 6);
      context.closePath();
      context.fill();
    }
  }

  function drawGround(state) {
    context.fillStyle = PALETTE.dirt;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.dirtDark;
    context.fillRect(0, FIELD.groundY, FIELD.width, 6);
    // Grass fringe on the top edge of the dirt.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, FIELD.groundY - 4, FIELD.width, 10);
    // Pebbles and grass tufts, placed by a hash of their world index so they scroll
    // smoothly with the distance and never need stored state.
    const spacing = 97;
    const first = Math.floor(state.distancePx / spacing) - 1;
    for (let index = first; index < first + 18; index += 1) {
      const worldX = index * spacing + hash(index) * 60;
      const x = worldX - state.distancePx;
      const tuftY = FIELD.groundY + 18 + hash(index + 50) * 70;
      if (hash(index + 9) < 0.45) {
        context.strokeStyle = PALETTE.grassDark;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x, tuftY);
        context.lineTo(x - 4, tuftY - 10);
        context.moveTo(x + 3, tuftY);
        context.lineTo(x + 4, tuftY - 12);
        context.moveTo(x + 6, tuftY);
        context.lineTo(x + 9, tuftY - 9);
        context.stroke();
      } else {
        ellipse(x, tuftY, 5 + hash(index + 3) * 4, 3, PALETTE.dirtDark);
      }
    }
  }

  function drawHay(item) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    context.fillStyle = '#d9a441';
    context.beginPath();
    context.ellipse(cx, cy, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#a67c2e';
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(cx, cy, item.width / 2 - 7, item.height / 2 - 7, 0, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.ellipse(cx, cy, item.width / 4, item.height / 4, 0, 0, Math.PI * 2);
    context.stroke();
    // Loose straw sticking out of the top.
    context.strokeStyle = '#f2c94c';
    context.lineWidth = 2;
    for (let index = 0; index < 5; index += 1) {
      const sx = item.x + 8 + index * (item.width - 16) / 4;
      context.beginPath();
      context.moveTo(sx, item.y + 4);
      context.lineTo(sx + (index % 2 === 0 ? -4 : 4), item.y - 8);
      context.stroke();
    }
  }

  function drawFenceObstacle(item) {
    context.fillStyle = PALETTE.fenceDark;
    context.fillRect(item.x, item.y + 12, item.width, 8);
    context.fillRect(item.x, item.y + 36, item.width, 8);
    context.fillStyle = PALETTE.fence;
    const pickets = 4;
    for (let index = 0; index < pickets; index += 1) {
      const px = item.x + 4 + index * ((item.width - 8) / pickets);
      const pw = (item.width - 8) / pickets - 5;
      context.beginPath();
      context.moveTo(px, item.y + 8);
      context.lineTo(px + pw / 2, item.y);
      context.lineTo(px + pw, item.y + 8);
      context.lineTo(px + pw, item.y + item.height);
      context.lineTo(px, item.y + item.height);
      context.closePath();
      context.fill();
    }
  }

  function drawOven(item) {
    // A black farmhouse oven with a glowing door: the tallest thing to jump.
    context.fillStyle = PALETTE.oven;
    context.fillRect(item.x, item.y, item.width, item.height);
    context.fillStyle = '#1a1715';
    context.fillRect(item.x + 6, item.y + 6, item.width - 12, 22);
    // Chimney with a pie cooling on top.
    context.fillRect(item.x + item.width - 26, item.y - 18, 18, 20);
    ellipse(item.x + item.width / 2 - 8, item.y - 2, 26, 7, '#c96f2e');
    ellipse(item.x + item.width / 2 - 8, item.y - 5, 20, 5, '#e8a33c');
    // Glowing door.
    const glow = 0.7 + 0.3 * Math.sin(item.bobPhase * 2);
    context.save();
    context.globalAlpha = glow;
    context.fillStyle = PALETTE.ovenGlow;
    context.fillRect(item.x + 14, item.y + 40, item.width - 28, item.height - 52);
    context.restore();
    context.fillStyle = '#7c2a20';
    context.fillRect(item.x + 14, item.y + 40, item.width - 28, 8);
    context.strokeStyle = '#1a1715';
    context.lineWidth = 3;
    context.strokeRect(item.x + 14, item.y + 40, item.width - 28, item.height - 52);
    // Little legs and a handle.
    context.fillStyle = PALETTE.oven;
    context.fillRect(item.x + 6, item.y + item.height - 4, 10, 6);
    context.fillRect(item.x + item.width - 16, item.y + item.height - 4, 10, 6);
    context.fillStyle = '#8b93a3';
    context.fillRect(item.x + item.width / 2 - 16, item.y + 30, 32, 5);
  }

  function drawKnife(item, state) {
    // A landing shadow warns where it will stick, so the fall is always fair.
    const heightAbove = Math.max(0, FIELD.groundY - (item.y + item.height));
    if (item.landed <= 0 && heightAbove > 0) {
      const alpha = Math.max(0.08, 0.4 - heightAbove / 1400);
      context.save();
      context.globalAlpha = alpha;
      ellipse(item.x + item.width / 2, FIELD.groundY + 4, item.width * 0.7, 6, '#5d3d22');
      context.restore();
    }
    context.save();
    context.translate(item.x + item.width / 2, item.y + item.height / 2);
    if (item.landed <= 0) context.rotate(item.spin * state.elapsed * 0.9);
    context.fillStyle = PALETTE.handle;
    context.fillRect(-5, -item.height / 2, 10, 22);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(-11, -item.height / 2 + 20);
    context.lineTo(11, -item.height / 2 + 20);
    context.lineTo(0, item.height / 2);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.knifeEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-11, -item.height / 2 + 20);
    context.lineTo(0, item.height / 2);
    context.stroke();
    context.restore();
  }

  function drawCorn(item, state) {
    const bob = Math.sin(item.bobPhase) * 4;
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + bob;
    context.save();
    context.globalAlpha = 0.9 + 0.1 * Math.sin(item.bobPhase * 2);
    context.fillStyle = PALETTE.husk;
    context.beginPath();
    context.moveTo(cx - 12, cy + 6);
    context.lineTo(cx - 20, cy + 16);
    context.lineTo(cx - 8, cy + 12);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(cx + 12, cy + 6);
    context.lineTo(cx + 20, cy + 16);
    context.lineTo(cx + 8, cy + 12);
    context.closePath();
    context.fill();
    ellipse(cx, cy, 11, 15, PALETTE.corn);
    context.fillStyle = '#e0a92e';
    for (let row = -1; row <= 1; row += 1) {
      for (let col = -1; col <= 1; col += 1) {
        circle(cx + col * 6, cy + row * 8, 2, '#e0a92e');
      }
    }
    context.restore();
    void state;
  }

  function drawFeatherPickup(item, state) {
    const bob = Math.sin(item.bobPhase) * 6;
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2 + bob;
    context.save();
    context.globalAlpha = 0.35 + 0.2 * Math.sin(state.elapsed * 5);
    circle(cx, cy, 26, PALETTE.feather);
    context.restore();
    context.save();
    context.translate(cx, cy);
    context.rotate(-0.6 + Math.sin(item.bobPhase) * 0.2);
    context.fillStyle = PALETTE.feather;
    context.beginPath();
    context.ellipse(0, 0, 7, 15, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#b8860b';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -14);
    context.lineTo(0, 16);
    context.stroke();
    context.restore();
  }

  function drawPumpkin(item) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    ellipse(cx, cy, item.width / 2, item.height / 2, PALETTE.pumpkin);
    context.strokeStyle = '#b85c14';
    context.lineWidth = 2;
    for (const offset of [-12, 0, 12]) {
      context.beginPath();
      context.ellipse(cx + offset * 0.4, cy, 7, item.height / 2 - 3, 0, -Math.PI / 2.4, Math.PI / 2.4);
      context.stroke();
    }
    context.fillStyle = '#5d8a3c';
    context.fillRect(cx - 2, cy - item.height / 2 - 6, 5, 9);
    // A friendly face: this one heals, it does not hurt.
    circle(cx - 8, cy - 4, 2.5, '#4a2c10');
    circle(cx + 8, cy - 4, 2.5, '#4a2c10');
    context.strokeStyle = '#4a2c10';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy + 2, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    context.stroke();
  }

  function drawItems(state) {
    for (const item of state.items) {
      if (!item.active) continue;
      if (item.kind === KIND_HAY) drawHay(item);
      else if (item.kind === KIND_FENCE) drawFenceObstacle(item);
      else if (item.kind === KIND_OVEN) drawOven(item);
      else if (item.kind === KIND_KNIFE) drawKnife(item, state);
      else if (item.kind === KIND_CORN) drawCorn(item, state);
      else if (item.kind === KIND_FEATHER) drawFeatherPickup(item, state);
      else if (item.kind === KIND_PUMPKIN) drawPumpkin(item);
    }
  }

  /** The farmer, running in from the left with his pitchfork, as close as the gap allows. */
  function drawFarmer(state) {
    const player = state.player;
    const x = player.x - state.gap - FARMER.width;
    const groundY = FIELD.groundY;
    const phase = state.elapsed * 11;
    const bob = Math.abs(Math.sin(phase)) * 4;
    const legSwing = Math.sin(phase) * 12;
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + 30, groundY - 48 - bob);
    context.lineTo(x + 30 + legSwing, groundY - 2);
    context.moveTo(x + 30, groundY - 48 - bob);
    context.lineTo(x + 30 - legSwing, groundY - 2);
    context.stroke();
    // Body: red shirt under blue overalls.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 14, groundY - 88 - bob, 34, 42);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x + 16, groundY - 70 - bob, 30, 26);
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 16, groundY - 88 - bob, 6, 20);
    context.fillRect(x + 42, groundY - 88 - bob, 6, 20);
    // Head and straw hat.
    circle(x + 31, groundY - 100 - bob, 13, PALETTE.farmerSkin);
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(x + 31, groundY - 106 - bob, 22, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x + 20, groundY - 122 - bob, 22, 16);
    // Angry eyes and a moustache.
    context.fillStyle = '#2b1d12';
    context.fillRect(x + 36, groundY - 104 - bob, 4, 3);
    context.beginPath();
    context.moveTo(x + 33, groundY - 107 - bob);
    context.lineTo(x + 41, groundY - 105 - bob);
    context.stroke();
    context.fillStyle = '#7a5230';
    context.fillRect(x + 36, groundY - 96 - bob, 12, 3);
    // Pitchfork raised in the back hand.
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 12, groundY - 84 - bob);
    context.lineTo(x - 2, groundY - 150 - bob);
    context.stroke();
    context.lineWidth = 2.5;
    for (const offset of [-6, 0, 6]) {
      context.beginPath();
      context.moveTo(x - 2 + offset, groundY - 150 - bob);
      context.lineTo(x - 2 + offset, groundY - 166 - bob);
      context.stroke();
    }
    // The other arm pumps as he runs.
    context.strokeStyle = PALETTE.farmerShirt;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(x + 46, groundY - 80 - bob);
    context.lineTo(x + 46 - legSwing * 0.7, groundY - 62 - bob);
    context.stroke();
  }

  /** The turkey: a fanning tail, a flapping wing, running legs and a worried face. */
  function drawTurkey(state) {
    const player = state.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const cx = player.x + player.width / 2;
    const base = player.y + player.height;
    const flap = player.onGround ? Math.sin(player.runPhase * 2.4) : 0.7;
    const legSwing = player.onGround ? Math.sin(player.runPhase * 2.4) * 10 : 0;

    if (player.invincible > 0) {
      context.save();
      context.globalAlpha = 0.3 + 0.15 * Math.sin(state.elapsed * 8);
      circle(cx, base - 28, 52, PALETTE.feather);
      context.restore();
    }
    // Tail fan, five feathers spread behind.
    for (let index = 0; index < 5; index += 1) {
      const angle = -Math.PI * (0.15 + index * 0.175);
      const length = 46 - Math.abs(index - 2) * 6;
      const tx = cx - 18 + Math.cos(angle) * length;
      const ty = base - 22 + Math.sin(angle) * length * 0.9;
      context.strokeStyle = PALETTE.tail[index];
      context.lineWidth = 9;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(cx - 16, base - 24);
      context.lineTo(tx, ty);
      context.stroke();
      circle(tx, ty, 5, PALETTE.tail[index]);
    }
    // Legs.
    context.strokeStyle = PALETTE.leg;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(cx - 8, base - 8);
    context.lineTo(cx - 8 + legSwing, base + 2);
    context.moveTo(cx + 8, base - 8);
    context.lineTo(cx + 8 - legSwing, base + 2);
    context.stroke();
    // Body.
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(cx, base - 24, 30, 24, -0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx - 4, base - 14, 22, 14, -0.12, 0, Math.PI * 2);
    context.fill();
    // Wing, flapping.
    context.save();
    context.translate(cx - 2, base - 26);
    context.rotate(-0.3 - flap * 0.5);
    context.fillStyle = '#a06a35';
    context.beginPath();
    context.ellipse(-6, 0, 18, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Neck and head at the front.
    context.fillStyle = PALETTE.head;
    context.fillRect(cx + 16, base - 52, 10, 26);
    circle(cx + 21, base - 54, 11, PALETTE.head);
    // Beak, eye and wattle.
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(cx + 30, base - 56);
    context.lineTo(cx + 42, base - 52);
    context.lineTo(cx + 30, base - 49);
    context.closePath();
    context.fill();
    circle(cx + 24, base - 58, 2.4, '#1c130c');
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(cx + 26, base - 44, 4, 7, 0.2, 0, Math.PI * 2);
    context.fill();
    // A dash leaves golden speed lines behind.
    if (player.dashTimer > 0) {
      context.strokeStyle = '#fff3d6';
      context.lineWidth = 3;
      for (let index = 0; index < 3; index += 1) {
        const ly = base - 44 + index * 16;
        context.beginPath();
        context.moveTo(cx - 44 - index * 8, ly);
        context.lineTo(cx - 84 - index * 8, ly);
        context.stroke();
      }
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      const alpha = Math.max(0, particle.life / particle.maxLife);
      context.save();
      context.globalAlpha = alpha;
      if (particle.kind === 'leaf') {
        context.translate(particle.x, particle.y);
        context.rotate(particle.life * 3);
        context.fillStyle = particle.color;
        context.fillRect(-particle.size / 2, -particle.size / 3, particle.size, particle.size * 0.66);
      } else if (particle.kind === 'flame') {
        circle(particle.x, particle.y, particle.size * alpha + 1, particle.color);
      } else if (particle.kind === 'feather') {
        context.translate(particle.x, particle.y);
        context.rotate(particle.life * 5);
        context.fillStyle = particle.color;
        context.beginPath();
        context.ellipse(0, 0, particle.size, particle.size / 2.4, 0, 0, Math.PI * 2);
        context.fill();
      } else {
        circle(particle.x, particle.y, particle.size * alpha + 0.5, particle.color);
      }
      context.restore();
    }
  }

  function drawHeart(x, y, size, filled) {
    context.fillStyle = filled ? PALETTE.heart : PALETTE.heartEmpty;
    context.beginPath();
    context.moveTo(x, y + size * 0.32);
    context.bezierCurveTo(x, y, x - size * 0.5, y - size * 0.1, x - size * 0.5, y + size * 0.16);
    context.bezierCurveTo(x - size * 0.5, y + size * 0.42, x, y + size * 0.6, x, y + size * 0.8);
    context.bezierCurveTo(x, y + size * 0.6, x + size * 0.5, y + size * 0.42, x + size * 0.5, y + size * 0.16);
    context.bezierCurveTo(x + size * 0.5, y - size * 0.1, x, y, x, y + size * 0.32);
    context.fill();
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    // Score and corn, top left, on a dark pill so the pale text stays readable when a
    // white cloud drifts behind it.
    const scoreText = scoreLabel(state.score);
    const cornText = cornLabel(state.corn);
    context.font = `bold 30px ${FONT}`;
    const scoreWidth = context.measureText(scoreText).width;
    context.font = `bold 20px ${FONT}`;
    const cornWidth = context.measureText(cornText).width;
    context.fillStyle = 'rgba(43, 29, 18, 0.55)';
    context.fillRect(14, 10, Math.max(scoreWidth, cornWidth) + 24, 72);
    text(scoreText, 24, 18, 30, PALETTE.text, 'left');
    text(cornText, 24, 54, 20, '#ffd94d', 'left');
    // Distance and the road to freedom, top centre: one line on a dark pill, so the
    // pale number stays readable when a white cloud drifts behind it.
    const metres = Math.floor(state.distanceM);
    const distanceText = `${metres} m to freedom`;
    context.font = `bold 26px ${FONT}`;
    const distanceWidth = context.measureText(distanceText).width;
    const pillX = FIELD.width / 2 - distanceWidth / 2 - 14;
    context.fillStyle = 'rgba(43, 29, 18, 0.55)';
    context.fillRect(pillX, 14, distanceWidth + 28, 36);
    text(distanceText, FIELD.width / 2, 19, 26, PALETTE.text, 'center');
    const progress = Math.min(1, state.distanceM / WORLD.escapeMetres);
    const barX = FIELD.width / 2 - 150;
    const barY = 56;
    context.fillStyle = 'rgba(43, 29, 18, 0.55)';
    context.fillRect(barX, barY, 300, 12);
    context.fillStyle = '#ffb347';
    context.fillRect(barX, barY, 300 * progress, 12);
    // A tiny barn marks the end of the road; the turkey marker runs along it.
    context.fillStyle = PALETTE.barn;
    context.fillRect(barX + 292, barY - 8, 16, 20);
    context.fillStyle = PALETTE.turkey;
    circle(barX + 6 + 288 * progress, barY + 6, 7, PALETTE.turkey);
    // Lives, level and dash, top right.
    const heartsWidth = LIVES * (HEART_SIZE + 8);
    let hx = FIELD.width - 24 - heartsWidth;
    for (let life = 0; life < 5; life += 1) {
      if (life >= Math.max(LIVES, state.lives)) break;
      drawHeart(hx + life * (HEART_SIZE + 8) + HEART_SIZE / 2, 20, HEART_SIZE, life < state.lives);
    }
    text(levelLabel(state.level), FIELD.width - 24, 54, 20, PALETTE.text, 'right');
    // Golden feather timer while invincible: below the dash line, so it never sits on it,
    // and on a dark pill, so the gold text stays readable against the bright sun.
    if (state.player.invincible > 0) {
      const fx = FIELD.width - 224;
      const featherText = 'GOLDEN FEATHER';
      context.font = `bold 16px ${FONT}`;
      const featherWidth = context.measureText(featherText).width;
      context.fillStyle = 'rgba(43, 29, 18, 0.55)';
      context.fillRect(fx - 8, 104, featherWidth + 16, 24);
      text(featherText, fx, 110, 16, PALETTE.feather, 'left');
      context.fillStyle = 'rgba(43, 29, 18, 0.55)';
      context.fillRect(fx, 130, 200, 8);
      context.fillStyle = PALETTE.feather;
      context.fillRect(fx, 130, 200 * (state.player.invincible / 4), 8);
    }
    // Dash readiness.
    const dashReady = state.player.dashCooldown <= 0;
    text(dashReady ? 'SHIFT: DASH READY' : 'SHIFT: DASH...', FIELD.width - 24, 84, 16, dashReady ? '#ffd94d' : PALETTE.muted, 'right');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.save();
    context.globalAlpha = 0.92;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.restore();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.corn, 'center');
  }

  const TITLE_LINES = [
    'Thanksgiving is coming. You are the main course.',
    'Outrun the farmer, leap the hay, the fences and the oven,',
    'dodge the falling carving knives, and grab the corn.',
    'Reach 1,200 m and you are free.',
    'Get caught and you are dinner.',
    'Move: A D or arrows, or steer with the mouse.',
    'Jump: Space, Up, or click. Dash: Shift.',
    'Pause: P. Mute: M.',
    '',
  ];

  /** Paint one frame: the farm, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, escaped) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: a deterministic wobble, so a staged screenshot is repeatable.
    const shake = state.shake > 0 ? Math.sin(state.elapsed * 47) * state.shake * 22 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake * view.scale, view.y);
    drawSky(state);
    drawClouds(state);
    drawHills(state);
    drawBarn(state);
    drawFence(state);
    drawGround(state);
    drawItems(state);
    drawFarmer(state);
    drawTurkey(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[TITLE_LINES.length - 1] = best > 0 ? bestLabel(best) : 'No turkey has escaped yet. Be the first.';
      drawPanel('TURKEY RUN', TITLE_LINES, 'Press Space or click to run for your life');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer waits. The oven stays hot.'], 'Press P to keep running');
    } else if (screen === SCREEN_OVER) {
      if (escaped) {
        drawPanel('YOU ESCAPED!', [
          'Past the fence, past the farm, and into the wild.',
          finalLabel(state.score),
          `Distance ${Math.floor(state.distanceM)} m  ·  Corn x${state.corn}  ·  Dodged ${state.dodged}`,
          bestLabel(best),
          'The farmer is still looking. Stay free, turkey.',
        ], 'Press Space or click to run again', '#7dd069');
      } else {
        drawPanel('CAUGHT FOR DINNER', [
          'The farmer got you. The oven was already warm.',
          finalLabel(state.score),
          `Distance ${Math.floor(state.distanceM)} m  ·  Corn x${state.corn}  ·  Dodged ${state.dodged}`,
          bestLabel(best),
        ], 'Press Space or click to try again', '#e5534b');
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** The playfield transform, so mouse input can map back to game coordinates. */
    view() {
      return { scale: view.scale, x: view.x };
    },
  };
}
