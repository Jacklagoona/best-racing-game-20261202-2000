const WIDTH = 1440;
const HEIGHT = 900;
const STEP = 1 / 60;
const MAX_LAPS = 5;
const ROAD_WIDTH = 142;
const HALF_ROAD = ROAD_WIDTH / 2;
const METERS_PER_UNIT = 0.48;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const COLORS = {
  ink: '#07131c',
  panel: '#101f2a',
  panelLight: '#172c37',
  mint: '#85f4d0',
  aqua: '#57d5e8',
  coral: '#ff795f',
  gold: '#ffd17a',
  white: '#f1f5ed',
  muted: '#9babb0',
  road: '#252e32',
};
const RACERS = [
  { name: 'YOU', color: '#80f2d2', number: '08', base: 0 },
  { name: 'NOVA', color: '#ff795f', number: '21', base: 213 },
  { name: 'KITE', color: '#ffd17a', number: '04', base: 204 },
  { name: 'MICA', color: '#89b8ff', number: '17', base: 220 },
];
const params = new URLSearchParams(location.search);
const parsedSeed = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isSafeInteger(parsedSeed) ? parsedSeed >>> 0 : (Date.now() >>> 0);

function randomSource(initial) {
  let value = initial || 0x9e3779b9;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}

const random = randomSource(seed);
const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.querySelector('#status');
const view = { scale: 1, x: 0, y: 0, dpr: 1 };
const held = new Set();
const pointer = { down: false, steer: 0, throttle: false, brake: false, id: null };
const keys = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
};

const segments = [
  [[710, 170], [850, 102], [1017, 107], [1100, 183]],
  [[1100, 183], [1160, 188], [1218, 253], [1205, 335]],
  [[1205, 335], [1229, 416], [1225, 478], [1171, 508]],
  [[1171, 508], [1127, 572], [1083, 601], [1036, 587]],
  [[1036, 587], [977, 574], [946, 525], [899, 535]],
  [[899, 535], [855, 543], [842, 553], [808, 565]],
  [[808, 565], [776, 590], [756, 620], [727, 650]],
  [[727, 650], [692, 694], [649, 739], [594, 730]],
  [[594, 730], [507, 776], [404, 783], [344, 725]],
  [[344, 725], [251, 684], [167, 665], [184, 580]],
  [[184, 580], [136, 500], [149, 418], [203, 359]],
  [[203, 359], [259, 277], [264, 192], [338, 191]],
  [[338, 191], [455, 178], [543, 112], [710, 170]],
];

function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    y: u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  };
}

function createTrack() {
  const samples = [];
  let distance = 0;
  for (let segment = 0; segment < segments.length; segment += 1) {
    const points = segments[segment];
    for (let step = segment === 0 ? 0 : 1; step <= 44; step += 1) {
      const point = cubic(points[0], points[1], points[2], points[3], step / 44);
      if (samples.length > 0) {
        const previous = samples[samples.length - 1];
        distance += Math.hypot(point.x - previous.x, point.y - previous.y);
      }
      samples.push({ ...point, distance });
    }
  }
  const path = new Path2D();
  path.moveTo(samples[0].x, samples[0].y);
  for (let index = 1; index < samples.length; index += 1) path.lineTo(samples[index].x, samples[index].y);
  path.closePath();

  function pointAt(progress, lane = 0) {
    const target = (((progress % 1) + 1) % 1) * distance;
    let low = 0;
    let high = samples.length - 1;
    while (low < high - 1) {
      const middle = (low + high) >> 1;
      if (samples[middle].distance <= target) low = middle;
      else high = middle;
    }
    const a = samples[low];
    const b = samples[Math.min(low + 1, samples.length - 1)];
    const span = b.distance - a.distance || 1;
    const mix = Math.max(0, Math.min(1, (target - a.distance) / span));
    const tangentX = (b.x - a.x) / span;
    const tangentY = (b.y - a.y) / span;
    const x = a.x + (b.x - a.x) * mix;
    const y = a.y + (b.y - a.y) * mix;
    return {
      x: x - tangentY * lane,
      y: y + tangentX * lane,
      tangentX,
      tangentY,
      angle: Math.atan2(tangentY, tangentX) + Math.PI / 2,
    };
  }
  return { samples, path, length: distance, pointAt };
}

const track = createTrack();

function nearestTrackDistance(x, y) {
  let closest = Infinity;
  for (let index = 0; index < track.samples.length; index += 5) {
    const sample = track.samples[index];
    closest = Math.min(closest, Math.hypot(x - sample.x, y - sample.y));
  }
  return closest;
}

const foliage = [];
for (let index = 0; index < 205; index += 1) {
  const x = 25 + random() * 1390;
  const y = 110 + random() * 710;
  if (nearestTrackDistance(x, y) > 101 && !(x > 1270 && y > 115 && y < 800)) {
    foliage.push({ x, y, size: 5 + random() * 8, tint: random() });
  }
}
const skylineLights = Array.from({ length: 95 }, () => ({
  x: random() * WIDTH,
  y: 22 + random() * 80,
  size: 1 + random() * 2,
  alpha: 0.12 + random() * 0.38,
}));

function makeCar(index) {
  const racer = RACERS[index];
  return {
    name: racer.name,
    color: racer.color,
    number: racer.number,
    progress: 0,
    speed: 0,
    lane: 0,
    boost: index === 0 ? 100 : 0,
    cooldown: 0,
    collision: 0,
    finished: false,
  };
}

const state = {
  phase: 'menu',
  player: makeCar(0),
  rivals: [makeCar(1), makeCar(2), makeCar(3)],
  countdown: 3,
  raceClock: 0,
  visualTime: 0,
  bestLap: Infinity,
  lastLapAt: 0,
  lapTimes: [],
  lapFlash: 0,
  banner: '',
  bannerTime: 0,
  particles: [],
  shake: 0,
  placement: 1,
  resultTime: 0,
  boosting: false,
  offRoad: false,
};

function resetRace() {
  state.player = makeCar(0);
  state.player.progress = 0;
  state.rivals = [makeCar(1), makeCar(2), makeCar(3)];
  state.rivals[0].progress = 0.115;
  state.rivals[1].progress = 0.245;
  state.rivals[2].progress = 0.355;
  state.raceClock = 0;
  state.countdown = 3;
  state.bestLap = Infinity;
  state.lastLapAt = 0;
  state.lapTimes = [];
  state.lapFlash = 0;
  state.banner = '';
  state.bannerTime = 0;
  state.particles = [];
  state.shake = 0;
  state.placement = 1;
  state.resultTime = 0;
  state.boosting = false;
  state.offRoad = false;
}

function announce(message) {
  status.textContent = message;
}

function startRace() {
  resetRace();
  state.phase = 'countdown';
  held.clear();
  announce('Race starting. Get ready.');
}

function setPhase(phase) {
  state.phase = phase;
  document.body.dataset.phase = phase;
  if (phase === 'paused') announce('Race paused. Press P or Enter to resume.');
}

function finishRace() {
  state.player.progress = MAX_LAPS;
  state.player.finished = true;
  state.resultTime = state.raceClock;
  state.placement = 1 + state.rivals.filter((rival) => rival.finished).length;
  setPhase('finished');
  emitConfetti();
  announce(`Finish. You placed ${state.placement}. Race time ${formatTime(state.resultTime)}.`);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${remainder.toFixed(3).padStart(6, '0')}`;
}

function emitConfetti() {
  for (let index = 0; index < 72; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 80 + random() * 280;
    state.particles.push({
      x: WIDTH * 0.5 + (random() - 0.5) * 550,
      y: 118 + random() * 55,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 130,
      life: 1.2 + random() * 1.8,
      maxLife: 1.2 + random() * 1.8,
      color: [COLORS.mint, COLORS.coral, COLORS.gold, COLORS.aqua][index % 4],
      size: 3 + random() * 5,
    });
  }
}

function emitSparks(point, color, count = 8) {
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 30 + random() * 145;
    const life = 0.25 + random() * 0.38;
    state.particles.push({
      x: point.x,
      y: point.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life,
      maxLife: life,
      color,
      size: 1.5 + random() * 3,
    });
  }
}

function updateRivals(dt) {
  for (let index = 0; index < state.rivals.length; index += 1) {
    const rival = state.rivals[index];
    if (rival.finished) continue;
    const pace = RACERS[index + 1].base + Math.sin(state.raceClock * 0.31 + index * 2.4) * 7;
    rival.speed += (pace - rival.speed) * Math.min(1, dt * 1.5);
    rival.lane += (Math.sin(state.raceClock * 0.42 + index * 3) * 22 - rival.lane) * dt * 0.35;
    rival.progress += (rival.speed / 3.6 / (track.length * METERS_PER_UNIT)) * dt;
    if (rival.progress >= MAX_LAPS) {
      rival.progress = MAX_LAPS;
      rival.finished = true;
    }
  }
}

function updatePlayer(dt) {
  const player = state.player;
  const left = keys.left.some((key) => held.has(key));
  const right = keys.right.some((key) => held.has(key));
  const keyboardSteer = (right ? 1 : 0) - (left ? 1 : 0);
  const steer = keyboardSteer || pointer.steer;
  const throttle = keys.throttle.some((key) => held.has(key)) || pointer.throttle;
  const brake = keys.brake.some((key) => held.has(key)) || pointer.brake;
  const boosting = held.has('Space') && player.boost > 0;
  state.boosting = boosting;

  player.lane = Math.max(-59, Math.min(59, player.lane + steer * 68 * dt));
  if (throttle) player.speed += 58 * dt;
  else player.speed -= 7 * dt;
  if (brake) player.speed -= 118 * dt;
  if (boosting) {
    player.speed += 51 * dt;
    player.boost = Math.max(0, player.boost - 29 * dt);
  } else {
    player.boost = Math.min(100, player.boost + 5.2 * dt);
  }
  state.offRoad = Math.abs(player.lane) > HALF_ROAD - 16;
  if (state.offRoad) player.speed -= 86 * dt;
  player.speed = Math.max(0, Math.min(boosting ? 292 : 250, player.speed));

  const oldProgress = player.progress;
  player.progress += (player.speed / 3.6 / (track.length * METERS_PER_UNIT)) * dt;
  const crossedLap = Math.floor(player.progress + 1e-8) - Math.floor(oldProgress + 1e-8);
  if (crossedLap > 0) {
    const lapTime = state.raceClock - state.lastLapAt;
    state.lapTimes.push(lapTime);
    state.bestLap = Math.min(state.bestLap, lapTime);
    state.lastLapAt = state.raceClock;
    state.lapFlash = 2.5;
    state.banner = player.progress >= MAX_LAPS ? 'CHECKERED FLAG' : `LAP ${Math.min(MAX_LAPS, Math.floor(player.progress) + 1)}`;
    state.bannerTime = 2.2;
    if (player.progress >= MAX_LAPS) finishRace();
  }

  player.collision = Math.max(0, player.collision - dt);
  if (player.collision === 0) {
    for (const rival of state.rivals) {
      const gap = Math.abs(((rival.progress - player.progress + 0.5) % 1 + 1) % 1 - 0.5);
      if (!rival.finished && gap < 0.012 && Math.abs(rival.lane - player.lane) < 22) {
        player.speed = Math.max(35, player.speed - 18);
        player.lane += player.lane < rival.lane ? -7 : 7;
        player.collision = 0.85;
        state.shake = 0.16;
        emitSparks(track.pointAt(player.progress, player.lane), COLORS.gold, 12);
        break;
      }
    }
  }
  if (state.offRoad && Math.abs(steer) > 0 && random() < 0.35) {
    emitSparks(track.pointAt(player.progress, player.lane), COLORS.gold, 2);
  }
}

function update(dt) {
  state.visualTime += dt;
  state.lapFlash = Math.max(0, state.lapFlash - dt);
  state.bannerTime = Math.max(0, state.bannerTime - dt);
  state.shake = Math.max(0, state.shake - dt);
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.countdown = 0;
      state.phase = 'racing';
      announce('Go! Five laps. W or Up to accelerate, A and D to steer.');
    }
  } else if (state.phase === 'racing') {
    state.raceClock += dt;
    updateRivals(dt);
    updatePlayer(dt);
  }
  for (let index = state.particles.length - 1; index >= 0; index -= 1) {
    const particle = state.particles[index];
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 190 * dt;
    if (particle.life <= 0) state.particles.splice(index, 1);
  }
}

function roundedRect(x, y, width, height, radius, fill, stroke = null) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function label(value, x, y, size, color = COLORS.white, align = 'left', weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function drawBackdrop() {
  const sky = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  sky.addColorStop(0, '#0b2028');
  sky.addColorStop(0.52, '#10252a');
  sky.addColorStop(1, '#07151f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = ctx.createRadialGradient(690, 445, 60, 690, 445, 780);
  glow.addColorStop(0, 'rgba(63, 117, 90, .28)');
  glow.addColorStop(1, 'rgba(7, 19, 28, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const light of skylineLights) {
    ctx.globalAlpha = light.alpha * (0.82 + Math.sin(state.visualTime * 1.2 + light.x) * 0.18);
    ctx.fillStyle = '#f2c583';
    ctx.fillRect(light.x, light.y, light.size, light.size);
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(1320, 112);
  ctx.bezierCurveTo(1390, 185, 1326, 260, 1385, 344);
  ctx.bezierCurveTo(1430, 425, 1358, 520, 1400, 605);
  ctx.lineTo(1440, 660);
  ctx.lineTo(1440, 900);
  ctx.lineTo(1330, 900);
  ctx.bezierCurveTo(1388, 803, 1309, 734, 1361, 634);
  ctx.bezierCurveTo(1404, 540, 1316, 467, 1368, 363);
  ctx.bezierCurveTo(1407, 284, 1304, 210, 1320, 112);
  ctx.closePath();
  const water = ctx.createLinearGradient(1300, 100, WIDTH, 790);
  water.addColorStop(0, '#123949');
  water.addColorStop(0.48, '#0b2d3e');
  water.addColorStop(1, '#071d2c');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = 'rgba(95, 209, 218, .24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let index = 0; index < 15; index += 1) {
    const y = 160 + index * 43 + Math.sin(state.visualTime * 0.35 + index) * 5;
    ctx.beginPath();
    ctx.moveTo(1350 + (index % 3) * 13, y);
    ctx.quadraticCurveTo(1392, y - 5, 1432, y + 2);
    ctx.strokeStyle = `rgba(111, 213, 221, ${0.08 + (index % 4) * 0.025})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  for (const tree of foliage) {
    ctx.fillStyle = 'rgba(4, 14, 19, .45)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 3, tree.y + 5, tree.size * 1.05, tree.size * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tree.tint > 0.55 ? '#1b443d' : '#173a34';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(113, 204, 139, .2)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.size * 0.24, tree.y - tree.size * 0.25, tree.size * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  label('HARBOR DISTRICT', 1328, 56, 12, 'rgba(160, 221, 219, .55)', 'left', 700);
  label('PACIFIC / SECTOR 08', 1332, 77, 9, 'rgba(160, 221, 219, .35)', 'left', 600);
}

function drawTrack() {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#526060';
  ctx.lineWidth = ROAD_WIDTH + 22;
  ctx.stroke(track.path);
  ctx.strokeStyle = '#bdc3b4';
  ctx.lineWidth = ROAD_WIDTH + 12;
  ctx.stroke(track.path);
  ctx.strokeStyle = '#c95b4b';
  ctx.lineWidth = ROAD_WIDTH + 5;
  ctx.stroke(track.path);
  ctx.strokeStyle = COLORS.road;
  ctx.lineWidth = ROAD_WIDTH - 2;
  ctx.stroke(track.path);
  ctx.strokeStyle = '#303a3d';
  ctx.lineWidth = ROAD_WIDTH - 19;
  ctx.stroke(track.path);

  ctx.setLineDash([14, 21]);
  ctx.lineDashOffset = -state.visualTime * 16;
  ctx.strokeStyle = 'rgba(210, 220, 202, .21)';
  ctx.lineWidth = 2;
  ctx.stroke(track.path);
  ctx.setLineDash([]);

  const curbStep = 5;
  for (let index = 0; index < track.samples.length; index += curbStep) {
    const sample = track.samples[index];
    const next = track.samples[(index + 1) % track.samples.length];
    const angle = Math.atan2(next.y - sample.y, next.x - sample.x);
    const tangentLength = Math.hypot(next.x - sample.x, next.y - sample.y) || 1;
    const normalX = -(next.y - sample.y) / tangentLength;
    const normalY = (next.x - sample.x) / tangentLength;
    for (const side of [-1, 1]) {
      const curbX = sample.x + normalX * side * (HALF_ROAD - 2);
      const curbY = sample.y + normalY * side * (HALF_ROAD - 2);
      ctx.save();
      ctx.translate(curbX, curbY);
      ctx.rotate(angle);
      ctx.fillStyle = (Math.floor(index / curbStep) % 2 === 0) ? '#f0e8d1' : '#db5e4d';
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }

  ctx.strokeStyle = 'rgba(225, 238, 222, .24)';
  ctx.lineWidth = 1.5;
  ctx.stroke(track.path);
  ctx.restore();
}

function drawStartLine() {
  const point = track.pointAt(0);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(point.angle - Math.PI / 2);
  const square = 15;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 9; column += 1) {
      ctx.fillStyle = (row + column) % 2 === 0 ? '#f3f0de' : '#1c2528';
      ctx.fillRect(-square + row * square, -HALF_ROAD + column * (HALF_ROAD * 2 / 9), square, HALF_ROAD * 2 / 9 + 1);
    }
  }
  ctx.restore();

  for (let side = -1; side <= 1; side += 2) {
    const post = track.pointAt(0, side * (HALF_ROAD + 15));
    ctx.fillStyle = '#ed795b';
    ctx.beginPath();
    ctx.arc(post.x, post.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 121, 95, .18)';
    ctx.beginPath();
    ctx.arc(post.x, post.y, 13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(car, isPlayer = false) {
  const point = track.pointAt(car.progress, car.lane);
  const pulse = isPlayer ? 1 + Math.sin(state.visualTime * 8) * 0.06 : 1;
  ctx.save();
  ctx.translate(point.x, point.y + 7);
  ctx.rotate(point.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, .45)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 17, 33, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(point.angle);
  ctx.scale(pulse, pulse);
  if (isPlayer || state.boosting) {
    ctx.shadowColor = isPlayer ? 'rgba(106, 255, 214, .58)' : 'transparent';
    ctx.shadowBlur = isPlayer ? 20 : 0;
  }
  if (isPlayer && state.boosting) {
    const flame = ctx.createLinearGradient(0, 25, 0, 61);
    flame.addColorStop(0, 'rgba(102, 247, 215, .72)');
    flame.addColorStop(1, 'rgba(102, 247, 215, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-8, 25);
    ctx.lineTo(0, 60 + Math.sin(state.visualTime * 38) * 7);
    ctx.lineTo(8, 25);
    ctx.fill();
  }
  ctx.fillStyle = '#090f13';
  for (const x of [-14, 8]) {
    ctx.fillRect(x, -21, 7, 15);
    ctx.fillRect(x, 12, 7, 15);
  }
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(-10, -31);
  ctx.quadraticCurveTo(-13, -29, -13, -21);
  ctx.lineTo(-15, 17);
  ctx.quadraticCurveTo(-14, 29, -8, 31);
  ctx.lineTo(8, 31);
  ctx.quadraticCurveTo(14, 29, 15, 17);
  ctx.lineTo(13, -21);
  ctx.quadraticCurveTo(13, -29, 10, -31);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(8, 27, 35, .9)';
  ctx.beginPath();
  ctx.moveTo(-8, -20);
  ctx.quadraticCurveTo(0, -23, 8, -20);
  ctx.lineTo(7, -5);
  ctx.lineTo(-7, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(12, 23, 29, .72)';
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.lineTo(7, 4);
  ctx.lineTo(8, 14);
  ctx.lineTo(-8, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, .8)';
  ctx.fillRect(-10, -28, 5, 2);
  ctx.fillRect(5, -28, 5, 2);
  ctx.fillStyle = '#ff655b';
  ctx.fillRect(-10, 26, 5, 2.5);
  ctx.fillRect(5, 26, 5, 2.5);
  ctx.fillStyle = 'rgba(5, 20, 25, .6)';
  ctx.fillRect(-2, -2, 4, 14);
  ctx.restore();
}

function drawParticles() {
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.save();
    ctx.translate(particle.x, particle.y);
    ctx.rotate((1 - particle.life / particle.maxLife) * 6);
    ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 1.8);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawLogo() {
  roundedRect(28, 24, 304, 78, 16, 'rgba(8, 21, 29, .84)', 'rgba(187, 238, 215, .17)');
  ctx.fillStyle = COLORS.mint;
  ctx.beginPath();
  ctx.moveTo(51, 46);
  ctx.lineTo(66, 42);
  ctx.lineTo(57, 57);
  ctx.lineTo(72, 55);
  ctx.lineTo(48, 80);
  ctx.lineTo(54, 62);
  ctx.lineTo(43, 64);
  ctx.closePath();
  ctx.fill();
  label('AFTERGLOW', 83, 58, 21, COLORS.white, 'left', 800);
  label('NIGHT SPRINT  /  HARBOR GP', 84, 80, 10, COLORS.muted, 'left', 700);
  ctx.fillStyle = COLORS.coral;
  ctx.beginPath();
  ctx.arc(309, 42, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawLapHud() {
  roundedRect(522, 23, 396, 83, 17, 'rgba(8, 21, 29, .84)', 'rgba(187, 238, 215, .17)');
  const lap = Math.min(MAX_LAPS, Math.floor(state.player.progress + 1e-8) + 1);
  label('LAP', 553, 54, 11, COLORS.muted, 'left', 800);
  label(String(lap).padStart(2, '0'), 552, 86, 34, COLORS.white, 'left', 800);
  label(`/ 0${MAX_LAPS}`, 596, 85, 17, COLORS.muted, 'left', 700);
  ctx.fillStyle = 'rgba(133, 244, 208, .15)';
  ctx.fillRect(650, 41, 1, 48);
  label('RACE TIME', 673, 51, 10, COLORS.muted, 'left', 700);
  label(formatTime(state.raceClock), 673, 75, 17, COLORS.white, 'left', 700);
  label(`BEST  ${formatTime(state.bestLap)}`, 673, 94, 10, COLORS.mint, 'left', 600);

  roundedRect(1191, 23, 220, 83, 17, 'rgba(8, 21, 29, .84)', 'rgba(187, 238, 215, .17)');
  label(Math.round(state.player.speed).toString().padStart(3, '0'), 1215, 70, 38, COLORS.white, 'left', 800);
  label('KM/H', 1317, 69, 10, COLORS.muted, 'left', 800);
  label('BOOST', 1215, 91, 9, COLORS.muted, 'left', 700);
  roundedRect(1262, 82, 124, 9, 5, 'rgba(255,255,255,.1)');
  roundedRect(1262, 82, 124 * state.player.boost / 100, 9, 5, state.boosting ? COLORS.gold : COLORS.mint);
  if (state.offRoad) {
    label('GRAVEL!', 1383, 92, 9, COLORS.coral, 'right', 800);
  }
}

function drawRaceOrder() {
  const standings = [state.player, ...state.rivals].sort((a, b) => b.progress - a.progress);
  const playerPlace = standings.indexOf(state.player) + 1;
  roundedRect(27, 706, 244, 157, 16, 'rgba(8, 21, 29, .84)', 'rgba(187, 238, 215, .16)');
  label('RUNNING ORDER', 46, 733, 10, COLORS.muted, 'left', 800);
  for (let index = 0; index < standings.length; index += 1) {
    const racer = standings[index];
    const y = 759 + index * 24;
    if (racer === state.player) roundedRect(39, y - 16, 218, 21, 7, 'rgba(133,244,208,.12)');
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(52, y - 4, 4, 0, Math.PI * 2);
    ctx.fill();
    label(String(index + 1).padStart(2, '0'), 69, y, 11, racer === state.player ? COLORS.mint : COLORS.muted, 'left', 800);
    label(racer.name, 98, y, 11, COLORS.white, 'left', racer === state.player ? 800 : 600);
    const completed = Math.min(MAX_LAPS, Math.floor(racer.progress + 1e-8));
    label(`L${Math.min(MAX_LAPS, completed + 1)}`, 237, y, 10, COLORS.muted, 'right', 700);
  }
  if (playerPlace === 1) {
    label('LEADING', 247, 733, 9, COLORS.mint, 'right', 800);
  }
}

function drawMap() {
  const x = 1087;
  const y = 711;
  const width = 324;
  const height = 153;
  roundedRect(x, y, width, height, 16, 'rgba(8, 21, 29, .84)', 'rgba(187, 238, 215, .16)');
  label('CIRCUIT MAP', x + 17, y + 24, 10, COLORS.muted, 'left', 800);
  const bounds = { minX: 108, maxX: 1280, minY: 94, maxY: 800 };
  const mapX = (px) => x + 23 + (px - bounds.minX) / (bounds.maxX - bounds.minX) * (width - 47);
  const mapY = (py) => y + 39 + (py - bounds.minY) / (bounds.maxY - bounds.minY) * (height - 56);
  ctx.beginPath();
  for (let index = 0; index < track.samples.length; index += 1) {
    const sample = track.samples[index];
    if (index === 0) ctx.moveTo(mapX(sample.x), mapY(sample.y));
    else ctx.lineTo(mapX(sample.x), mapY(sample.y));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(210, 220, 202, .3)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#5c7270';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const racer of [state.player, ...state.rivals]) {
    const point = track.pointAt(racer.progress, racer.lane);
    ctx.fillStyle = racer.color;
    ctx.shadowColor = racer.color;
    ctx.shadowBlur = racer === state.player ? 9 : 3;
    ctx.beginPath();
    ctx.arc(mapX(point.x), mapY(point.y), racer === state.player ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function drawTouchButton(x, y, width, title, subtitle, active, icon) {
  roundedRect(x, y, width, 59, 13, active ? 'rgba(133, 244, 208, .22)' : 'rgba(8, 21, 29, .82)',
    active ? 'rgba(133,244,208,.55)' : 'rgba(187, 238, 215, .18)');
  label(icon, x + width / 2, y + 26, 18, active ? COLORS.mint : COLORS.white, 'center', 800);
  label(title, x + width / 2, y + 44, 8, COLORS.muted, 'center', 800);
  if (subtitle) label(subtitle, x + width / 2, y + 55, 7, COLORS.muted, 'center', 600);
}

function drawControls() {
  label('CLICK + DRAG TO STEER', 483, 785, 9, COLORS.muted, 'center', 700);
  drawTouchButton(421, 798, 77, 'STEER', '', pointer.down && pointer.steer < 0, '‹');
  drawTouchButton(506, 798, 77, 'STEER', '', pointer.down && pointer.steer > 0, '›');
  drawTouchButton(954, 798, 86, 'BRAKE', 'S / ↓', pointer.brake || keys.brake.some((key) => held.has(key)), '−');
  drawTouchButton(1048, 798, 92, 'THROTTLE', 'W / ↑', pointer.throttle || keys.throttle.some((key) => held.has(key)), '+');
  label('A / ←', 427, 879, 9, COLORS.muted, 'left', 700);
  label('D / →', 580, 879, 9, COLORS.muted, 'right', 700);
  label('SPACE  BOOST', 1041, 879, 9, state.boosting ? COLORS.gold : COLORS.muted, 'center', 700);
}

function drawMenu() {
  roundedRect(386, 273, 668, 385, 25, 'rgba(8, 20, 28, .93)', 'rgba(187, 238, 215, .24)');
  ctx.fillStyle = COLORS.mint;
  roundedRect(412, 300, 6, 333, 3, COLORS.mint);
  label('HARBOR GRAND PRIX  /  5-LAP NIGHT SPRINT', 449, 328, 11, COLORS.mint, 'left', 800);
  label('AFTERGLOW', 447, 390, 52, COLORS.white, 'left', 850);
  label('The city is yours after dark.', 450, 422, 18, '#b8c9c4', 'left', 500);
  label('Thread the lights. Find your line. Take the flag.', 450, 449, 13, COLORS.muted, 'left', 500);

  const hovered = false;
  roundedRect(449, 480, 252, 58, 14, hovered ? '#a4ffdf' : COLORS.mint);
  label('START YOUR ENGINE', 575, 505, 13, '#06201f', 'center', 850);
  label('ENTER  /  CLICK TO START', 575, 525, 9, '#1b5148', 'center', 800);
  label('W / ↑  ACCELERATE', 450, 573, 10, COLORS.white, 'left', 700);
  label('A  D / ←  →  STEER', 450, 594, 10, COLORS.white, 'left', 700);
  label('S / ↓  BRAKE', 450, 615, 10, COLORS.white, 'left', 700);
  label('SPACE  BOOST', 596, 615, 10, COLORS.gold, 'left', 700);

  roundedRect(769, 334, 245, 274, 18, 'rgba(255,255,255,.035)', 'rgba(187,238,215,.12)');
  label('TONIGHT\'S FORMAT', 795, 372, 10, COLORS.muted, 'left', 800);
  label('01', 795, 421, 29, COLORS.mint, 'left', 800);
  label('5 laps • standing start', 840, 419, 12, COLORS.white, 'left', 600);
  ctx.fillStyle = 'rgba(187,238,215,.1)';
  ctx.fillRect(795, 444, 190, 1);
  label('02', 795, 479, 29, COLORS.coral, 'left', 800);
  label('3 rivals • no resets', 840, 477, 12, COLORS.white, 'left', 600);
  ctx.fillRect(795, 502, 190, 1);
  label('03', 795, 537, 29, COLORS.gold, 'left', 800);
  label('Boost recharges on track', 840, 535, 11, COLORS.white, 'left', 600);
  label('HARBOUR LOOP  /  1.84 KM', 795, 576, 10, COLORS.muted, 'left', 700);
  label('A ORIGINAL ARCADE CIRCUIT', 795, 593, 9, 'rgba(133,244,208,.65)', 'left', 700);
}

function drawPause() {
  roundedRect(449, 326, 542, 248, 23, 'rgba(8,20,28,.94)', 'rgba(187,238,215,.25)');
  label('PIT LANE', 720, 389, 12, COLORS.mint, 'center', 800);
  label('PAUSED', 720, 443, 43, COLORS.white, 'center', 850);
  label('Your place is held. The lights are still yours.', 720, 478, 14, COLORS.muted, 'center', 500);
  roundedRect(582, 506, 276, 43, 12, 'rgba(133,244,208,.16)', 'rgba(133,244,208,.4)');
  label('PRESS P OR ENTER TO RESUME', 720, 533, 10, COLORS.mint, 'center', 800);
}

function drawFinish() {
  roundedRect(407, 262, 626, 405, 24, 'rgba(8,20,28,.94)', 'rgba(187,238,215,.28)');
  label('HARBOR GRAND PRIX  /  CHEQUERED FLAG', 720, 311, 11, COLORS.mint, 'center', 800);
  label('RACE COMPLETE', 720, 365, 35, COLORS.white, 'center', 850);
  const result = ['P1', 'P2', 'P3', 'P4'][Math.min(3, Math.max(0, state.placement - 1))];
  label(result, 577, 465, 82, state.placement === 1 ? COLORS.gold : COLORS.mint, 'center', 850);
  label(state.placement === 1 ? 'NIGHT SPRINT WINNER' : `FINISHED ${state.placement}${state.placement === 2 ? 'ND' : state.placement === 3 ? 'RD' : 'TH'}`, 577, 493, 10, COLORS.muted, 'center', 800);

  roundedRect(678, 393, 292, 130, 17, 'rgba(255,255,255,.04)', 'rgba(187,238,215,.12)');
  label('TOTAL TIME', 704, 426, 10, COLORS.muted, 'left', 800);
  label(formatTime(state.resultTime), 704, 461, 24, COLORS.white, 'left', 800);
  label('BEST LAP', 704, 490, 10, COLORS.muted, 'left', 800);
  label(formatTime(state.bestLap), 704, 513, 15, COLORS.mint, 'left', 700);

  roundedRect(555, 554, 330, 53, 14, COLORS.mint);
  label('RACE AGAIN', 720, 578, 13, '#06201f', 'center', 850);
  label('ENTER  /  CLICK TO RUN IT BACK', 720, 597, 9, '#1b5148', 'center', 800);
  label('EVERY FINISH IS A NEW START.', 720, 638, 10, COLORS.muted, 'center', 700);
}

function drawCountdown() {
  const value = Math.max(1, Math.ceil(state.countdown));
  const text = state.countdown <= 0.04 ? 'GO!' : String(value);
  roundedRect(649, 173, 142, 128, 28, 'rgba(8,20,28,.78)', 'rgba(133,244,208,.5)');
  label(text, 720, 255, text === 'GO!' ? 48 : 67, COLORS.mint, 'center', 850);
  label('LIGHTS OUT', 720, 278, 9, COLORS.white, 'center', 800);
}

function updateDocumentState() {
  document.body.dataset.phase = state.phase;
  document.body.dataset.lap = String(Math.min(MAX_LAPS, Math.floor(state.player.progress + 1e-8) + 1));
  document.body.dataset.speed = String(Math.round(state.player.speed));
}

function render() {
  const pixelWidth = canvas.width;
  const pixelHeight = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, pixelWidth, pixelHeight);
  ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.x, view.dpr * view.y);
  if (state.shake > 0 && state.phase === 'racing') {
    ctx.translate((random() - 0.5) * state.shake * 15, (random() - 0.5) * state.shake * 12);
  }
  drawBackdrop();
  drawTrack();
  drawStartLine();
  for (const rival of state.rivals) drawCar(rival);
  drawCar(state.player, true);
  drawParticles();
  drawLogo();

  if (state.phase === 'racing' || state.phase === 'countdown' || state.phase === 'paused') {
    drawLapHud();
    drawRaceOrder();
    drawMap();
    drawControls();
  }
  if (state.phase === 'menu') drawMenu();
  else if (state.phase === 'countdown') drawCountdown();
  else if (state.phase === 'paused') drawPause();
  else if (state.phase === 'finished') {
    drawLapHud();
    drawMap();
    drawFinish();
  } else if (state.bannerTime > 0 && state.banner) {
    const alpha = Math.min(1, state.bannerTime * 2);
    ctx.globalAlpha = alpha;
    roundedRect(595, 143, 250, 47, 13, 'rgba(8,20,28,.86)', 'rgba(133,244,208,.3)');
    label(state.banner, 720, 173, 15, COLORS.mint, 'center', 850);
    ctx.globalAlpha = 1;
  }
  updateDocumentState();
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  view.dpr = dpr;
  view.scale = Math.min(width / WIDTH, height / HEIGHT);
  view.x = (width - WIDTH * view.scale) / 2;
  view.y = (height - HEIGHT * view.scale) / 2;
}

function pointerPoint(event) {
  return {
    x: (event.clientX - view.x) / view.scale,
    y: (event.clientY - view.y) / view.scale,
  };
}

function applyPointer(event) {
  if (!pointer.down || pointer.id !== event.pointerId) return;
  const point = pointerPoint(event);
  if (point.y > 785 && point.x >= 410 && point.x <= 590) {
    pointer.steer = point.x < 505 ? -1 : 1;
    pointer.throttle = false;
    pointer.brake = false;
  } else if (point.y > 785 && point.x >= 940 && point.x <= 1145) {
    pointer.steer = 0;
    pointer.brake = point.x < 1045;
    pointer.throttle = point.x >= 1045;
  } else {
    const car = track.pointAt(state.player.progress, state.player.lane);
    pointer.steer = point.x < car.x - 12 ? -1 : point.x > car.x + 12 ? 1 : 0;
    pointer.throttle = false;
    pointer.brake = false;
  }
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  canvas.focus({ preventScroll: true });
  if (state.phase === 'menu' || state.phase === 'finished') {
    startRace();
    return;
  }
  if (state.phase === 'paused') {
    setPhase('racing');
    return;
  }
  pointer.down = true;
  pointer.id = event.pointerId;
  applyPointer(event);
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', applyPointer);
function releasePointer(event) {
  if (pointer.id !== event.pointerId) return;
  pointer.down = false;
  pointer.steer = 0;
  pointer.throttle = false;
  pointer.brake = false;
  pointer.id = null;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  if ((event.code === 'Enter' || event.code === 'Space') && (state.phase === 'menu' || state.phase === 'finished')) {
    startRace();
    return;
  }
  if ((event.code === 'KeyP' || event.code === 'Escape' || event.code === 'Enter') && state.phase === 'paused') {
    setPhase('racing');
    return;
  }
  if ((event.code === 'KeyP' || event.code === 'Escape') && (state.phase === 'racing' || state.phase === 'countdown')) {
    setPhase('paused');
    held.clear();
    return;
  }
  if (event.code === 'KeyR') {
    startRace();
    return;
  }
  held.add(event.code);
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', () => held.clear());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'racing') setPhase('paused');
});
window.addEventListener('resize', resize);

function stageScreenshot(name) {
  resetRace();
  state.visualTime = 12.4;
  if (name === 'play') {
    state.phase = 'racing';
    state.raceClock = 48.672;
    state.player.progress = 1.66;
    state.player.speed = 224;
    state.player.lane = 7;
    state.player.boost = 62;
    state.rivals[0].progress = 1.71;
    state.rivals[0].lane = -20;
    state.rivals[1].progress = 1.55;
    state.rivals[1].lane = 25;
    state.rivals[2].progress = 1.43;
    state.rivals[2].lane = -31;
    state.bestLap = 28.914;
    state.lastLapAt = 29.758;
    state.lapTimes = [29.758];
    state.boosting = true;
  } else if (name === 'finish' || name === 'end') {
    state.phase = 'finished';
    state.raceClock = 119.482;
    state.resultTime = 119.482;
    state.player.progress = MAX_LAPS;
    state.player.speed = 218;
    state.player.boost = 37;
    state.player.finished = true;
    state.rivals[0].progress = 4.96;
    state.rivals[1].progress = 4.74;
    state.rivals[2].progress = 4.62;
    state.bestLap = 28.702;
    state.lapTimes = [30.105, 29.622, 29.104, 28.702, 29.482];
    state.placement = 1;
    emitConfetti();
  } else {
    state.phase = 'menu';
  }
}

resize();
const shot = params.get('shot');
if (shot === 'start' || shot === 'play' || shot === 'finish' || shot === 'end') {
  stageScreenshot(shot);
  render();
  requestAnimationFrame(() => {
    render();
    window.__shotReady = true;
  });
} else {
  announce('Afterglow Circuit. Press Enter or click to start the race.');
  let previous = performance.now();
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min(0.25, (now - previous) / 1000);
    previous = now;
    accumulator += delta;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
    }
    render();
  }
  requestAnimationFrame(frame);
}
