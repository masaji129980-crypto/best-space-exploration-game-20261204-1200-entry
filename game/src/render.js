// Everything the player sees: the starfield, the planets and the station, the survey
// ship with its thrust flame, the scan and survey rings, the HUD (fuel, hull, time,
// credits, surveyed count), the ship's log, the minimap, the nav line to the target,
// and the title, pause and end screens. All art is drawn in code — no images.

import { ANOMALY_LABEL, STATION, VIEW, WORLD } from './config.js';
import { formatClock, surveyedTotal } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;
const FONT = '13px ui-monospace, Menlo, Consolas, monospace';
const FONT_BIG = 'bold 15px ui-monospace, Menlo, Consolas, monospace';
const FONT_TITLE = 'bold 44px ui-monospace, Menlo, Consolas, monospace';
const FONT_SUB = 'bold 18px ui-monospace, Menlo, Consolas, monospace';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The camera follows the ship and stays inside the chart. */
function cameraFor(state) {
  return {
    x: clamp(state.ship.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(state.ship.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function drawBackground(state, camera, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const nebula of state.nebulae) {
      const nx = nebula.x - camera.x;
      const ny = nebula.y - camera.y;
      if (nx < -nebula.radius || nx > VIEW.width + nebula.radius || ny < -nebula.radius || ny > VIEW.height + nebula.radius) continue;
      const gradient = ctx.createRadialGradient(nx, ny, 0, nx, ny, nebula.radius);
      gradient.addColorStop(0, nebula.colour);
      gradient.addColorStop(1, 'rgba(5,7,15,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = gradient;
      ctx.fillRect(nx - nebula.radius, ny - nebula.radius, nebula.radius * 2, nebula.radius * 2);
      ctx.globalAlpha = 1;
    }
    for (const star of state.stars) {
      const parallax = 0.35 + star.layer * 0.3;
      const sx = ((star.x - camera.x * parallax) % WORLD.width + WORLD.width) % WORLD.width;
      const sy = ((star.y - camera.y * parallax) % WORLD.height + WORLD.height) % WORLD.height;
      if (sx > VIEW.width || sy > VIEW.height) continue;
      const twinkle = 0.6 + 0.4 * Math.sin(time * 2 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.layer === 2 ? '#cfe4ff' : '#8fa8cc';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(state, planet, camera, time) {
    const x = planet.x - camera.x;
    const y = planet.y - camera.y;
    const r = planet.radius;
    if (x < -r - 40 || x > VIEW.width + r + 40 || y < -r - 40 || y > VIEW.height + r + 40) return;
    // Atmosphere glow, then the lit sphere with a dark limb.
    const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.35);
    glow.addColorStop(0, planet.colour + '44');
    glow.addColorStop(1, planet.colour + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
    const sphere = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    sphere.addColorStop(0, planet.colour);
    sphere.addColorStop(0.75, planet.colour);
    sphere.addColorStop(1, planet.dark);
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    // Surface markings, fixed by the planet's own seed: craters on the rocky worlds,
    // bands on the gassy ones. Hollow is a rubble field, not a sphere.
    if (planet.id === 'hollow') {
      ctx.fillStyle = planet.dark;
      for (let i = 0; i < 9; i += 1) {
        const angle = (i / 9) * TAU + planet.x * 0.01;
        const px = x + Math.cos(angle) * r * 0.55;
        const py = y + Math.sin(angle) * r * 0.55;
        ctx.beginPath();
        ctx.arc(px, py, 4 + (i % 3) * 2, 0, TAU);
        ctx.fill();
      }
    } else if (planet.id === 'brine' || planet.id === 'frost') {
      ctx.strokeStyle = planet.dark;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.ellipse(x, y - r * 0.4 + i * r * 0.4, r * 0.92, r * 0.2, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = planet.dark;
      ctx.globalAlpha = 0.55;
      const craters = [[-0.3, -0.2, 0.16], [0.25, 0.15, 0.2], [0.05, -0.45, 0.1], [-0.45, 0.35, 0.12]];
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath();
        ctx.arc(x + cx * r, y + cy * r, cr * r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (planet.id === 'verdant') {
      ctx.strokeStyle = '#c9e7a8';
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.35, r * 0.28, -0.35, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Surveyed worlds wear a gold ring; the target world wears a white one.
    if (planet.surveyed) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r + 8, 0, TAU);
      ctx.stroke();
    }
    if (state.targetId === planet.id) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(x, y, r + 14, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Name and status, always legible.
    ctx.font = FONT_BIG;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(planet.name.toUpperCase(), x, y + r + 22);
    ctx.font = FONT;
    ctx.fillStyle = planet.surveyed ? '#ffd76a' : planet.scanned ? '#9fd8ff' : '#9aa7bd';
    const status = planet.surveyed
      ? `✓ SURVEYED — ${planet.resource} +${planet.value} cr`
      : planet.scanned
        ? `${planet.resource} — ${planet.value} cr`
        : '??? — hold E to scan';
    ctx.fillText(status, x, y + r + 40);
  }

  function drawStation(state, camera, time) {
    const x = STATION.x - camera.x;
    const y = STATION.y - camera.y;
    const r = STATION.radius;
    if (x < -r - 120 || x > VIEW.width + r + 120 || y < -r - 120 || y > VIEW.height + r + 120) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#dfeeff';
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(x + Math.cos(time * 3) * (r + 6), y + Math.sin(time * 3) * (r + 6), 3, 0, TAU);
    ctx.fill();
    ctx.font = FONT_BIG;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HAVEN STATION', x, y + r + 22);
    ctx.font = FONT;
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(state.docked ? 'DOCKED — refuelling…' : 'dock slow & close to refuel', x, y + r + 40);
  }

  function drawCaches(state, camera, time) {
    for (const cache of state.caches) {
      if (cache.taken) continue;
      const x = cache.x - camera.x;
      const y = cache.y - camera.y;
      if (x < -30 || x > VIEW.width + 30 || y < -30 || y > VIEW.height + 30) continue;
      const bob = Math.sin(time * 2 + cache.x) * 3;
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.strokeStyle = '#7de3a8';
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -9, 18, 18);
      ctx.fillStyle = '#7de3a8';
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('+', 0, 5);
      ctx.restore();
      ctx.font = FONT;
      ctx.fillStyle = '#7de3a8';
      ctx.textAlign = 'center';
      ctx.fillText('SUPPLY +20 FUEL', x, y + bob + 26);
    }
  }

  function drawAsteroids(state, camera) {
    ctx.fillStyle = '#8a7f72';
    ctx.strokeStyle = '#5d5348';
    ctx.lineWidth = 2;
    for (const rock of state.asteroids) {
      const x = rock.x - camera.x;
      const y = rock.y - camera.y;
      if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) continue;
      ctx.beginPath();
      for (let i = 0; i < rock.points.length; i += 1) {
        const angle = rock.rotation + (i / rock.points.length) * TAU;
        const px = x + Math.cos(angle) * rock.radius * rock.points[i];
        const py = y + Math.sin(angle) * rock.radius * rock.points[i];
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawShip(state, camera, input, time) {
    const ship = state.ship;
    const x = ship.x - camera.x;
    const y = ship.y - camera.y;
    // Nav line to the target, with the distance.
    if (state.targetId) {
      const target = state.planets.find((p) => p.id === state.targetId)
        || (state.targetId === 'station' ? STATION : null);
      if (target) {
        const tx = target.x - camera.x;
        const ty = target.y - camera.y;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        const midX = (x + tx) / 2;
        const midY = (y + ty) / 2;
        const dist = Math.round(Math.hypot(target.x - ship.x, target.y - ship.y));
        ctx.font = FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${dist} km`, midX, midY - 8);
      }
    }
    // Thrust particles are world particles; the flame is drawn here. The ship is
    // drawn a little larger than its collision radius so it reads at a glance.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    ctx.scale(1.3, 1.3);
    if (input.thrust && state.fuel > 0) {
      const flicker = 16 + Math.sin(time * 40) * 5;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-14, 5);
      ctx.lineTo(-14 - flicker, 0);
      ctx.lineTo(-14, -5);
      ctx.closePath();
      ctx.fill();
    }
    // The Kestrel: a survey hull with a dish, in white and orange.
    ctx.fillStyle = state.invulnerable > 0 && Math.floor(time * 10) % 2 === 0 ? '#ff8a7a' : '#eef3fa';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff7a2e';
    ctx.fillRect(-12, -3, 8, 6);
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, -8, 5, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#1b2a44';
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Scan ring and survey progress ring around the world being worked.
    const active = state.scan || state.survey;
    if (active) {
      const planet = active.planet;
      const px = planet.x - camera.x;
      const py = planet.y - camera.y;
      const isScan = Boolean(state.scan);
      ctx.strokeStyle = isScan ? '#9fd8ff' : '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, planet.radius + 24, -Math.PI / 2, -Math.PI / 2 + TAU * active.progress);
      ctx.stroke();
      ctx.font = FONT_BIG;
      ctx.textAlign = 'center';
      ctx.fillStyle = isScan ? '#9fd8ff' : '#ffd76a';
      ctx.fillText(
        isScan ? `SCANNING… ${Math.round(active.progress * 100)}%` : `SURVEYING… ${Math.round(active.progress * 100)}%`,
        px, py - planet.radius - 30,
      );
    }
    for (const p of state.particles) {
      const px = p.x - camera.x;
      const py = p.y - camera.y;
      if (px < 0 || px > VIEW.width || py < 0 || py > VIEW.height) continue;
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, width, height, fraction, colour, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 2, y + 2, (width - 4) * clamp(fraction, 0, 1), height - 4);
    ctx.font = FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + width + 8, y + height - 4);
  }

  function drawHud(state, screen) {
    ctx.fillStyle = 'rgba(4,8,18,0.78)';
    ctx.fillRect(0, 0, VIEW.width, 52);
    ctx.font = FONT_BIG;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText('KESTREL SURVEY', 14, 22);
    ctx.font = FONT;
    ctx.fillStyle = '#9aa7bd';
    ctx.fillText('chart the Veridia system', 14, 40);
    bar(250, 12, 150, 14, state.fuel / 100, state.fuel < 25 ? '#ff5c5c' : '#7de3a8', `FUEL ${Math.round(state.fuel)}`);
    bar(250, 32, 150, 14, state.hull / 100, state.hull < 30 ? '#ff5c5c' : '#9fd8ff', `HULL ${Math.round(state.hull)}`);
    ctx.font = FONT_BIG;
    ctx.fillStyle = state.timeLeft < 30 ? '#ff5c5c' : '#ffffff';
    ctx.fillText(`TIME ${formatClock(state.timeLeft)}`, 560, 22);
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`◈ ${state.credits} cr`, 560, 42);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`SURVEYED ${surveyedTotal(state)}/6`, 760, 22);
    ctx.font = FONT;
    ctx.fillStyle = '#9aa7bd';
    ctx.fillText(state.won ? 'SURVEY COMPLETE' : `goal: survey all 6 worlds — ${6 - surveyedTotal(state)} to go`, 760, 42);
    if (state.docked) {
      ctx.font = FONT_BIG;
      ctx.fillStyle = '#7de3a8';
      ctx.fillText('DOCKED — refuelling', 1000, 22);
    }
    // Ship's log, right side.
    const logX = VIEW.width - 312;
    const logY = 64;
    const logHeight = 184;
    ctx.fillStyle = 'rgba(4,8,18,0.72)';
    ctx.fillRect(logX, logY, 300, logHeight);
    ctx.strokeStyle = 'rgba(159,216,255,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(logX, logY, 300, logHeight);
    ctx.font = FONT_BIG;
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText("SHIP'S LOG", logX + 10, logY + 20);
    ctx.font = FONT;
    const entries = state.log.slice(-6);
    entries.forEach((entry, i) => {
      ctx.fillStyle = i === entries.length - 1 ? '#ffffff' : '#b9c4d6';
      const wrapped = wrapLog(entry, 280);
      wrapped.forEach((line, j) => {
        ctx.fillText(line, logX + 10, logY + 38 + (i * 2 + j) * 12);
      });
    });
    // Controls, bottom centre.
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c7d2e4';
    ctx.fillText('W/↑ thrust   A/D or ←/→ steer   S/↓ brake   hold E scan & survey   click a world to target it   P pause', VIEW.width / 2, VIEW.height - 12);
    if (screen === SCREEN_PLAY) drawMinimap(state);
    drawTargetInfo(state);
  }

  // Wrap a log entry to lines that really fit the panel, measured in pixels, so
  // no line ever runs past the panel's edge whatever font the browser picks.
  function wrapLog(entry, maxWidth) {
    const words = `${entry.time}  ${entry.text}`.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const trial = line === '' ? word : `${line} ${word}`;
      if (ctx.measureText(trial).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
    }
    if (line !== '') lines.push(line);
    return lines.slice(0, 2);
  }

  function drawMinimap(state) {
    const mapW = 190;
    const mapH = 132;
    const mapX = 14;
    const mapY = VIEW.height - mapH - 30;
    ctx.fillStyle = 'rgba(4,8,18,0.72)';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    ctx.strokeStyle = 'rgba(159,216,255,0.4)';
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('SYSTEM CHART', mapX + 6, mapY + 13);
    const sx = mapW / WORLD.width;
    const sy = mapH / WORLD.height;
    for (const planet of state.planets) {
      ctx.fillStyle = planet.surveyed ? '#ffd76a' : planet.colour;
      ctx.beginPath();
      ctx.arc(mapX + planet.x * sx, mapY + planet.y * sy, planet.surveyed ? 4 : 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX + STATION.x * sx - 3, mapY + STATION.y * sy - 3, 6, 6);
    for (const cache of state.caches) {
      if (cache.taken) continue;
      ctx.fillStyle = '#7de3a8';
      ctx.fillRect(mapX + cache.x * sx - 2, mapY + cache.y * sy - 2, 4, 4);
    }
    ctx.fillStyle = '#ffffff';
    const shipX = mapX + state.ship.x * sx;
    const shipY = mapY + state.ship.y * sy;
    ctx.beginPath();
    ctx.moveTo(shipX + 6 * Math.cos(state.ship.angle), shipY + 6 * Math.sin(state.ship.angle));
    ctx.lineTo(shipX - 4 * Math.cos(state.ship.angle + 0.5), shipY - 4 * Math.sin(state.ship.angle + 0.5));
    ctx.lineTo(shipX - 4 * Math.cos(state.ship.angle - 0.5), shipY - 4 * Math.sin(state.ship.angle - 0.5));
    ctx.closePath();
    ctx.fill();
    // The camera's view on the chart.
    const camera = cameraFor(state);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(mapX + camera.x * sx, mapY + camera.y * sy, VIEW.width * sx, VIEW.height * sy);
  }

  function drawTargetInfo(state) {
    if (!state.targetId) return;
    const target = state.planets.find((p) => p.id === state.targetId)
      || (state.targetId === 'station' ? { ...STATION, resource: 'Refuel & repairs', value: 0, blurb: 'home base' } : null);
    if (!target) return;
    const boxX = VIEW.width - 312;
    const boxY = 260;
    ctx.fillStyle = 'rgba(4,8,18,0.78)';
    ctx.fillRect(boxX, boxY, 300, 96);
    ctx.strokeStyle = 'rgba(255,215,106,0.5)';
    ctx.strokeRect(boxX, boxY, 300, 96);
    ctx.font = FONT_BIG;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`TARGET: ${target.name.toUpperCase()}`, boxX + 10, boxY + 20);
    ctx.font = FONT;
    ctx.fillStyle = '#ffffff';
    const distance = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
    ctx.fillText(`${target.blurb} — ${distance} km away`, boxX + 10, boxY + 40);
    if (target.id === 'station') {
      ctx.fillText('Dock slow & close to refuel.', boxX + 10, boxY + 60);
    } else if (target.surveyed) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillText('✓ Surveyed — nothing left here.', boxX + 10, boxY + 60);
    } else if (target.scanned) {
      ctx.fillText(`${target.resource} — ${target.value} cr`, boxX + 10, boxY + 60);
      ctx.fillStyle = '#9fd8ff';
      ctx.fillText(ANOMALY_LABEL[target.anomaly], boxX + 10, boxY + 80);
    } else {
      ctx.fillText('Unscanned — fly close, hold E.', boxX + 10, boxY + 60);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4,8,18,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = FONT_TITLE;
    ctx.fillText('KESTREL SURVEY', VIEW.width / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_SUB;
    ctx.fillText('Chart the Veridia system before the window closes', VIEW.width / 2, 248);
    ctx.font = FONT_BIG;
    ctx.fillStyle = '#c7d2e4';
    ctx.fillText('Pilot the survey ship Kestrel to all six worlds.', VIEW.width / 2, 300);
    ctx.fillText('Scan each world to reveal its resource, then survey it slow and close.', VIEW.width / 2, 324);
    ctx.fillText('Mind your fuel — Haven Station refuels you — and the clock: 5:00 for the whole survey.', VIEW.width / 2, 348);
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('W/↑ thrust · A/D steer · S/↓ brake · hold E scan & survey · click a world to target it', VIEW.width / 2, 396);
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd76a';
    ctx.font = FONT_SUB;
    ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', VIEW.width / 2, 452);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.font = FONT;
      ctx.fillStyle = '#9aa7bd';
      ctx.fillText(`Best survey score: ${best}`, VIEW.width / 2, 486);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,8,18,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_TITLE;
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.font = FONT_SUB;
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('Press P or Space to keep flying', VIEW.width / 2, 372);
  }

  function drawEnd(state, best, won) {
    ctx.fillStyle = 'rgba(4,8,18,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd76a' : '#ff8a7a';
    ctx.font = FONT_TITLE;
    ctx.fillText(won ? 'SURVEY COMPLETE' : 'MISSION OVER', VIEW.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_SUB;
    const reason = won
      ? 'All six worlds of Veridia charted. The Kestrel comes home a legend.'
      : state.overReason === 'time'
        ? 'The survey window closed with worlds still uncharted.'
        : state.overReason === 'fuel'
          ? 'Out of fuel — the Kestrel drifts in the dark.'
          : 'Hull integrity lost — the Kestrel breaks apart.';
    ctx.fillText(reason, VIEW.width / 2, 296);
    ctx.font = FONT_BIG;
    ctx.fillStyle = '#c7d2e4';
    ctx.fillText(`Credits ${state.credits}   •   Surveyed ${surveyedTotal(state)}/6   •   Time left ${formatClock(state.timeLeft)}   •   Hull ${Math.round(state.hull)}`, VIEW.width / 2, 344);
    if (won) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(`SCORE ${state.score}`, VIEW.width / 2, 382);
    }
    ctx.fillStyle = '#9aa7bd';
    ctx.font = FONT;
    ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 414);
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd76a';
    ctx.font = FONT_SUB;
    ctx.fillText('PRESS SPACE OR CLICK TO FLY AGAIN', VIEW.width / 2, 462);
    ctx.globalAlpha = 1;
  }

  /** Paint one frame. `input` is the steering the ship shows (for the flame). */
  function draw(state, screen, best, input, time) {
    const camera = cameraFor(state);
    drawBackground(state, camera, time);
    drawStation(state, camera, time);
    for (const planet of state.planets) drawPlanet(state, planet, camera, time);
    drawCaches(state, camera, time);
    drawAsteroids(state, camera);
    drawShip(state, camera, input, time);
    drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_WIN) drawEnd(state, best, true);
    else if (screen === SCREEN_OVER) drawEnd(state, best, false);
  }

  return { draw, cameraFor };
}
