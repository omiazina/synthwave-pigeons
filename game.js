const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const wrap = document.querySelector(".wrap");
const btnStart = document.getElementById("btn-start");
const btnPause = document.getElementById("btn-pause");
const btnHelp = document.getElementById("btn-help");
const btnFullscreen = document.getElementById("btn-fullscreen");
const btnRestart = document.getElementById("btn-restart");

const W = canvas.width;
const H = canvas.height;

const keys = { left: false, right: false };

const game = {
  state: "intro", // intro | play | boss | gameover | victory
  score: 0,
  combo: 0,
  time: 0,
  best: 0,
  progress: 0,
  pigeonMess: 0,
  pigeonsSpawned: 0,
  bossStarted: false,
  victorySongPlayed: false,
  paused: false,
  showHelp: false,
  fullscreenPrompt: false,
};

const isMobileLike = window.matchMedia("(pointer: coarse)").matches;

const oleg = {
  x: W / 2 - 20,
  y: H - 82,
  w: 40,
  h: 48,
  speed: 360,
  hp: 3,
  flash: 0,
};

const boss = {
  active: false,
  x: W / 2 - 80,
  y: 65,
  w: 160,
  h: 120,
  hp: 28,
  maxHp: 28,
  dir: 1,
  dropTimer: 0,
  tauntTimer: 0,
  tauntIndex: 0,
  tauntText: "",
  tauntFxTimer: 0,
};

const notes = [];
const pigeons = [];
const poops = [];
let noteTimer = 0;
let pigeonTimer = 0;
let bassTimer = 0;

const notePattern = [
  "000001111000",
  "000111111100",
  "001111111110",
  "001111111110",
  "001111111110",
  "000111111100",
  "000001111000",
  "000001100000",
  "000001100000",
  "000001100000",
  "000001100000",
  "000011110000",
];

const NOTE_PIXEL_DIM = 12;
const NOTE_RENDER_SCALE = isMobileLike ? 3.75 : 3.1;
const NOTE_SIZE = NOTE_PIXEL_DIM * NOTE_RENDER_SCALE;
const CRITIC_RENDER_SCALE = NOTE_RENDER_SCALE;
const CRITIC_WIDTH = 10 * CRITIC_RENDER_SCALE;
const CRITIC_HEIGHT = 12 * CRITIC_RENDER_SCALE;
const POOP_RENDER_SIZE = NOTE_RENDER_SCALE * (12 / 3);
const POOP_HIT_W = POOP_RENDER_SIZE * 3;
const POOP_HIT_H = POOP_RENDER_SIZE * 2;

const musicState = {
  ctx: null,
  master: null,
  ready: false,
  fartCooldown: 0,
};

const bossTaunts = [
  "Олег, пиши нормально!",
  "Олег, шансон не пропущу!",
  "Олег, це не хіт, це шум!",
  "Олег, біт кульгає, як голуб після рейву!",
  "Олег, я твій реліз у смітник!",
  "Олег, баса мало, пафосу забагато!",
  "Олег, це демка чи сигнал тривоги?",
  "Олег, твій дроп не дропає!",
];

function ensureAudio() {
  if (musicState.ready) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  musicState.ctx = new AC();
  musicState.master = musicState.ctx.createGain();
  musicState.master.gain.value = 0.62;
  musicState.master.connect(musicState.ctx.destination);
  musicState.ready = true;
}

function beep(freq, duration, type, volume, detune = 0) {
  if (!musicState.ready) return;
  const ac = musicState.ctx;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  gain.gain.value = 0.0001;
  osc.connect(gain);
  gain.connect(musicState.master);

  const now = ac.currentTime;
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playFart() {
  if (!musicState.ready) return;
  if (musicState.fartCooldown > 0) return;
  musicState.fartCooldown = 0.22;
  beep(120, 0.12, "sawtooth", 0.08, -380);
  beep(90, 0.16, "square", 0.07, -120);
}

function playVictorySong() {
  if (!musicState.ready || game.victorySongPlayed) return;
  game.victorySongPlayed = true;
  const lead = [392, 440, 523, 587, 659, 587, 523, 440];
  const bass = [98, 98, 110, 123, 123, 110, 98, 82];
  let t = 0;

  for (let bar = 0; bar < 8; bar++) {
    for (let step = 0; step < 8; step++) {
      const fLead = lead[(step + bar) % lead.length];
      const fBass = bass[(step + Math.floor(bar / 2)) % bass.length];
      const offset = t + step * 0.22;
      setTimeout(() => beep(fLead, 0.15, "square", 0.09), offset * 1000);
      setTimeout(() => beep(fLead / 2, 0.1, "triangle", 0.05), (offset + 0.11) * 1000);
      setTimeout(() => beep(fBass, 0.2, "sawtooth", 0.08), (offset + 0.01) * 1000);
      if (step % 2 === 1) {
        setTimeout(() => beep(180, 0.045, "square", 0.04), (offset + 0.16) * 1000);
      }
    }
    t += 1.76;
  }

  setTimeout(() => beep(698, 0.45, "sawtooth", 0.11), (t + 0.05) * 1000);
  setTimeout(() => beep(523, 0.55, "triangle", 0.09), (t + 0.35) * 1000);
  setTimeout(() => beep(392, 0.7, "square", 0.09), (t + 0.85) * 1000);
}

function drawPixelSprite(pattern, x, y, scale, color) {
  ctx.fillStyle = color;
  for (let py = 0; py < pattern.length; py++) {
    for (let px = 0; px < pattern[py].length; px++) {
      if (pattern[py][px] === "1") {
        ctx.fillRect(x + px * scale, y + py * scale, scale, scale);
      }
    }
  }
}

function drawBackground(t) {
  ctx.clearRect(0, 0, W, H);
  const beat = 0.5 + Math.sin(t * 2.8) * 0.5;
  const gridGlow = 0.2 + beat * 0.3;
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, "#080a12");
  grd.addColorStop(1, "#121523");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = `rgba(47,141,255,${0.18 + gridGlow * 0.18})`;
  ctx.lineWidth = 1;
  for (let x = -40; x < W + 40; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, H * 0.55);
    ctx.lineTo(W / 2 + (x - W / 2) * 2.8, H);
    ctx.stroke();
  }
  for (let y = H * 0.58; y < H; y += 24) {
    const depth = (y - H * 0.58) / (H * 0.42);
    ctx.strokeStyle = `rgba(255,49,89,${0.08 + depth * 0.2})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOleg() {
  const x = oleg.x;
  const y = oleg.y;
  ctx.fillStyle = oleg.flash > 0 ? "#ffd0d8" : "#f4d9c8";
  ctx.fillRect(x + 12, y + 4, 16, 16);
  // Bald head + cheeks + beard
  ctx.fillStyle = "#f1cfbc";
  ctx.fillRect(x + 13, y + 5, 14, 9);
  ctx.fillStyle = "#e7b6a3";
  ctx.fillRect(x + 12, y + 10, 2, 4);
  ctx.fillRect(x + 26, y + 10, 2, 4);
  ctx.fillStyle = "#4b2f24";
  ctx.fillRect(x + 14, y + 13, 12, 5);
  ctx.fillRect(x + 15, y + 18, 10, 2);
  ctx.fillStyle = "#131623";
  ctx.fillRect(x + 17, y + 12, 2, 1);
  ctx.fillRect(x + 21, y + 12, 2, 1);
  ctx.fillStyle = "#15182a";
  ctx.fillRect(x + 9, y + 20, 22, 20);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 9, y + 24, 22, 6);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 17, y + 20, 6, 20);
  ctx.fillStyle = "#0c0d12";
  ctx.fillRect(x + 10, y + 40, 8, 8);
  ctx.fillRect(x + 22, y + 40, 8, 8);

  ctx.fillStyle = "#20273f";
  ctx.fillRect(x + 8, y + 5, 3, 10);
  ctx.fillRect(x + 29, y + 5, 3, 10);
  ctx.fillRect(x + 11, y + 2, 18, 3);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 16, y + 10, 2, 2);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 22, y + 10, 2, 2);

  ctx.fillStyle = "#2a2f46";
  ctx.fillRect(x + 6, y + 28, 28, 6);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 8, y + 29, 3, 2);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 13, y + 29, 3, 2);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 18, y + 29, 3, 2);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 23, y + 29, 3, 2);
}

function drawPigeonInSuit(x, y, scale) {
  ctx.fillStyle = "#f4f7ff";
  ctx.fillRect(x + 2 * scale, y + 1 * scale, 6 * scale, 4 * scale);
  ctx.fillStyle = "#d8dde9";
  ctx.fillRect(x + 1 * scale, y + 3 * scale, 8 * scale, 4 * scale);
  ctx.fillStyle = "#0f1220";
  ctx.fillRect(x + 2 * scale, y + 6 * scale, 6 * scale, 4 * scale);
  ctx.fillStyle = "#242b44";
  ctx.fillRect(x + 1 * scale, y + 7 * scale, 8 * scale, 4 * scale);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 4 * scale, y + 7 * scale, 2 * scale, 3 * scale);
  ctx.fillStyle = "#ffb23f";
  ctx.fillRect(x + 8 * scale, y + 4 * scale, 2 * scale, 1 * scale);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 6 * scale, y + 2 * scale, 1 * scale, 1 * scale);
  ctx.fillStyle = "#11131c";
  ctx.fillRect(x + 2 * scale, y + 10 * scale, 2 * scale, 2 * scale);
  ctx.fillRect(x + 6 * scale, y + 10 * scale, 2 * scale, 2 * scale);
}

function drawBossPigeon() {
  const x = boss.x;
  const y = boss.y;
  const s = 4;
  ctx.fillStyle = "#f4f7ff";
  ctx.fillRect(x + 8 * s, y + 2 * s, 24 * s, 12 * s);
  ctx.fillStyle = "#dde2ef";
  ctx.fillRect(x + 6 * s, y + 10 * s, 28 * s, 11 * s);
  ctx.fillStyle = "#121626";
  ctx.fillRect(x + 8 * s, y + 20 * s, 24 * s, 10 * s);
  ctx.fillStyle = "#27324a";
  ctx.fillRect(x + 6 * s, y + 22 * s, 28 * s, 11 * s);
  ctx.fillStyle = "#ff3159";
  ctx.fillRect(x + 17 * s, y + 21 * s, 6 * s, 9 * s);
  ctx.fillStyle = "#ffb23f";
  ctx.fillRect(x + 31 * s, y + 12 * s, 5 * s, 3 * s);
  ctx.fillStyle = "#2f8dff";
  ctx.fillRect(x + 22 * s, y + 7 * s, 2 * s, 2 * s);
  ctx.fillStyle = "#11131c";
  ctx.fillRect(x + 10 * s, y + 33 * s, 5 * s, 4 * s);
  ctx.fillRect(x + 25 * s, y + 33 * s, 5 * s, 4 * s);
}

function drawPoop(x, y, size) {
  ctx.fillStyle = "#8d5935";
  ctx.fillRect(x, y, size, size);
  ctx.fillRect(x + size, y - size, size, size);
  ctx.fillRect(x + size * 2, y, size, size);
  ctx.fillStyle = "#5e3b20";
  ctx.fillRect(x + size, y + size, size, size);
}

function drawProgressBar() {
  const x = 330;
  const y = 52;
  const w = 590;
  const h = 24;
  ctx.fillStyle = "rgba(10,13,22,0.8)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(47,141,255,0.55)";
  ctx.strokeRect(x, y, w, h);

  const filled = Math.max(0, Math.min(w, (game.progress / 100) * w));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, "#2f8dff");
  grad.addColorStop(1, "#ff3159");
  ctx.fillStyle = grad;
  ctx.fillRect(x + 1, y + 1, Math.max(0, filled - 2), h - 2);

  const poopCount = Math.min(12, Math.floor(game.pigeonMess / 2));
  for (let i = 0; i < poopCount; i++) {
    const px = x + 10 + i * 44;
    drawPoop(px, y + h + 8, 4);
  }
}

function drawHUD() {
  ctx.fillStyle = "rgba(10,13,22,0.7)";
  ctx.fillRect(14, 14, 295, 120);
  ctx.strokeStyle = "rgba(47,141,255,0.45)";
  ctx.strokeRect(14, 14, 295, 120);

  ctx.fillStyle = "#e9eeff";
  ctx.font = "700 20px Segoe UI";
  ctx.fillText(`Score: ${game.score}`, 28, 40);
  ctx.font = "600 16px Segoe UI";
  ctx.fillStyle = "#ff89a0";
  ctx.fillText(`Combo x${Math.max(game.combo, 1)}`, 28, 62);
  ctx.fillStyle = "#9abfff";
  ctx.fillText(`HP: ${oleg.hp}`, 28, 84);
  ctx.fillStyle = "#f2ba7e";
  ctx.fillText(`Фаза: ${game.state.toUpperCase()}`, 28, 106);
  ctx.fillStyle = "#f4d9c8";
  ctx.fillRect(237, 36, 50, 50);
  ctx.fillStyle = "#4b2f24";
  ctx.fillRect(245, 57, 34, 20);
  ctx.fillStyle = "#e7b6a3";
  ctx.fillRect(242, 46, 44, 16);
  ctx.fillStyle = "#131623";
  ctx.fillRect(253, 52, 4, 2);
  ctx.fillRect(268, 52, 4, 2);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.strokeRect(232, 34, 60, 60);

  ctx.font = "700 14px Segoe UI";
  ctx.fillStyle = "rgba(233,238,255,0.95)";
  ctx.fillText("Прогрес треку + каки всраки:", 330, 45);
  drawProgressBar();
  ctx.font = "600 13px Segoe UI";
  ctx.fillStyle = "rgba(233,238,255,0.88)";
  ctx.fillText("Чим більше голубів, тим більше какашок і брудних нот.", 330, 102);
}

function drawNote(note) {
  const shadow = note.kind === "good" ? "rgba(47,141,255,0.35)" : "rgba(255,49,89,0.35)";
  drawPixelSprite(notePattern, note.x + 2, note.y + 2, NOTE_RENDER_SCALE, shadow);
  drawPixelSprite(notePattern, note.x, note.y, NOTE_RENDER_SCALE, note.kind === "good" ? "#7ab3ff" : "#ff6b86");
}

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function compositionProgress() {
  const scorePart = game.score * 0.72;
  const messPenalty = game.pigeonMess * 2.2;
  return Math.max(0, Math.min(100, scorePart - messPenalty));
}

function isDirtyMoment() {
  return game.progress > 12 && game.pigeonMess > 0 && Math.random() < Math.min(0.65, game.pigeonMess * 0.06);
}

function spawnNote(kind = "good") {
  const hitboxBonus = isMobileLike ? 8 : 4;
  notes.push({
    x: Math.random() * (W - NOTE_SIZE),
    y: -NOTE_SIZE - 2,
    w: NOTE_SIZE + hitboxBonus,
    h: NOTE_SIZE + hitboxBonus,
    speed: 150 + Math.random() * 90,
    kind,
  });
}

function spawnPigeon() {
  const hitboxBonus = isMobileLike ? 5 : 3;
  pigeons.push({
    x: Math.random() * (W - CRITIC_WIDTH),
    y: -CRITIC_HEIGHT - 4,
    w: CRITIC_WIDTH + hitboxBonus,
    h: CRITIC_HEIGHT + hitboxBonus,
    speed: 125 + Math.random() * 90 + game.time * 3,
    wobble: Math.random() * Math.PI * 2,
  });
  game.pigeonsSpawned += 1;
  game.pigeonMess += 0.25;
}

function spawnBossPoop() {
  poops.push({
    x: boss.x + boss.w / 2 - POOP_HIT_W / 2,
    y: boss.y + boss.h - 10,
    w: POOP_HIT_W,
    h: POOP_HIT_H,
    speed: 260,
  });
}

function startBoss() {
  game.state = "boss";
  boss.active = true;
  game.bossStarted = true;
  boss.tauntTimer = 0.2;
  boss.tauntIndex = 0;
  boss.tauntText = bossTaunts[0];
  boss.tauntFxTimer = 2.2;
  notes.length = 0;
  pigeons.length = 0;
  poops.length = 0;
  noteTimer = 0.2;
  pigeonTimer = 999;
  beep(160, 0.3, "sawtooth", 0.08);
  beep(120, 0.35, "square", 0.08);
}

function drawGameOver() {
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#f5f7ff";
  ctx.font = "700 48px Segoe UI";
  ctx.fillText("Трек зламався", W / 2 - 160, H / 2 - 24);
  ctx.font = "600 22px Segoe UI";
  ctx.fillStyle = "#ff89a0";
  ctx.fillText(`Фінальний Score: ${game.score}`, W / 2 - 130, H / 2 + 12);
  ctx.fillStyle = "#9abfff";
  ctx.fillText(`Best: ${game.best}`, W / 2 - 130, H / 2 + 44);
  ctx.fillStyle = "#f2ba7e";
  ctx.fillText("каки всраки", W / 2 - 58, H / 2 + 74);
  ctx.fillStyle = "#e9eeff";
  ctx.fillText("Натисни R, щоб дропнути новий сет", W / 2 - 178, H / 2 + 104);
}

function drawVictory() {
  ctx.fillStyle = "rgba(0,0,0,0.56)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#e9eeff";
  ctx.font = "700 45px Segoe UI";
  ctx.fillText("Перемога! Трек готовий.", W / 2 - 220, H / 2 - 20);
  ctx.font = "600 24px Segoe UI";
  ctx.fillStyle = "#7eb8ff";
  ctx.fillText("Олег розніс міні-боса і випустив хіт.", W / 2 - 210, H / 2 + 18);
  ctx.fillStyle = "#ff89a0";
  ctx.fillText("каки всраки (radio edit)", W / 2 - 150, H / 2 + 54);
  ctx.fillStyle = "#e9eeff";
  ctx.font = "600 20px Segoe UI";
  ctx.fillText("Натисни R для нової сесії", W / 2 - 134, H / 2 + 96);
}

function loseGame() {
  game.state = "gameover";
  game.best = Math.max(game.best, game.score);
  beep(100, 0.45, "sawtooth", 0.1, -300);
}

function winGame() {
  game.state = "victory";
  playVictorySong();
}

function resetGame() {
  game.state = "intro";
  game.score = 0;
  game.combo = 0;
  game.time = 0;
  game.progress = 0;
  game.pigeonMess = 0;
  game.pigeonsSpawned = 0;
  game.bossStarted = false;
  game.victorySongPlayed = false;
  game.paused = false;
  game.showHelp = false;
  oleg.hp = 3;
  oleg.x = W / 2 - oleg.w / 2;
  notes.length = 0;
  pigeons.length = 0;
  poops.length = 0;
  noteTimer = 0;
  pigeonTimer = 0;
  bassTimer = 0;
  boss.active = false;
  boss.hp = boss.maxHp;
  boss.x = W / 2 - boss.w / 2;
  boss.y = 65;
  boss.tauntTimer = 0;
  boss.tauntIndex = 0;
  boss.tauntText = "";
  boss.tauntFxTimer = 0;
}

function updateCommon(dt) {
  game.time += dt;
  oleg.flash = Math.max(0, oleg.flash - dt);
  musicState.fartCooldown = Math.max(0, musicState.fartCooldown - dt);
  boss.tauntFxTimer = Math.max(0, boss.tauntFxTimer - dt);
  if (keys.left) oleg.x -= oleg.speed * dt;
  if (keys.right) oleg.x += oleg.speed * dt;
  oleg.x = Math.max(0, Math.min(W - oleg.w, oleg.x));
  game.progress = compositionProgress();

  bassTimer -= dt;
  if (bassTimer <= 0 && (game.state === "play" || game.state === "boss")) {
    const freq = game.state === "boss" ? 72 : 84;
    beep(freq, 0.16, "triangle", 0.05);
    bassTimer = game.state === "boss" ? 0.32 : 0.42;
  }
}

function updatePlay(dt) {
  noteTimer -= dt;
  pigeonTimer -= dt;
  if (noteTimer <= 0) {
    spawnNote(Math.random() < 0.2 ? "dirty" : "good");
    noteTimer = Math.max(0.21, 0.6 - game.time * 0.009);
  }
  if (pigeonTimer <= 0) {
    spawnPigeon();
    pigeonTimer = Math.max(0.42, 1.28 - game.time * 0.01);
  }

  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    n.y += n.speed * dt;
    if (aabb(oleg, n)) {
      notes.splice(i, 1);
      game.combo += 1;
      if (n.kind === "good") {
        game.score += 8 + Math.min(20, game.combo);
        beep(410 + (game.combo % 6) * 32, 0.11, "square", 0.07);
      } else {
        game.score += 4;
        game.pigeonMess += 0.9;
        beep(220, 0.09, "sawtooth", 0.06);
      }
      if (isDirtyMoment()) playFart();
      continue;
    }
    if (n.y > H + 30) {
      notes.splice(i, 1);
      game.combo = 0;
    }
  }

  for (let i = pigeons.length - 1; i >= 0; i--) {
    const p = pigeons[i];
    p.y += p.speed * dt;
    p.x += Math.sin(game.time * 3 + p.wobble) * 1.2;
    if (aabb(oleg, p)) {
      pigeons.splice(i, 1);
      game.combo = 0;
      oleg.hp -= 1;
      oleg.flash = 0.18;
      game.pigeonMess += 1.3;
      beep(96, 0.2, "sawtooth", 0.08, -180);
      if (oleg.hp <= 0) {
        loseGame();
      }
      continue;
    }
    if (p.y > H + 40) pigeons.splice(i, 1);
  }

  if (game.progress >= 100 && !game.bossStarted) {
    startBoss();
  }
}

function updateBoss(dt) {
  boss.x += boss.dir * (130 + (boss.maxHp - boss.hp) * 2) * dt;
  if (boss.x < 20 || boss.x + boss.w > W - 20) boss.dir *= -1;
  boss.dropTimer -= dt;
  if (boss.dropTimer <= 0) {
    spawnBossPoop();
    boss.dropTimer = Math.max(0.2, 0.68 - (boss.maxHp - boss.hp) * 0.015);
  }
  boss.tauntTimer -= dt;
  if (boss.tauntTimer <= 0) {
    boss.tauntTimer = 1.8;
    boss.tauntIndex = (boss.tauntIndex + 1) % bossTaunts.length;
    boss.tauntText = bossTaunts[boss.tauntIndex];
    boss.tauntFxTimer = 1.6;
    beep(170, 0.08, "square", 0.08);
  }

  noteTimer -= dt;
  if (noteTimer <= 0) {
    spawnNote(Math.random() < 0.33 ? "dirty" : "good");
    noteTimer = 0.26;
  }

  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    n.y += n.speed * dt;
    if (aabb(oleg, n)) {
      notes.splice(i, 1);
      if (n.kind === "good") {
        boss.hp -= 1;
        game.score += 12;
        beep(460, 0.1, "square", 0.075);
      } else {
        game.pigeonMess += 0.6;
        if (isDirtyMoment()) playFart();
      }
      if (boss.hp <= 0) {
        boss.active = false;
        winGame();
      }
      continue;
    }
    if (n.y > H + 30) notes.splice(i, 1);
  }

  for (let i = poops.length - 1; i >= 0; i--) {
    const p = poops[i];
    p.y += p.speed * dt;
    if (aabb(oleg, p)) {
      poops.splice(i, 1);
      game.combo = 0;
      game.pigeonMess += 1.7;
      oleg.hp -= 1;
      oleg.flash = 0.22;
      playFart();
      if (oleg.hp <= 0) loseGame();
      continue;
    }
    if (p.y > H + 30) poops.splice(i, 1);
  }
}

function update(dt) {
  if (game.state === "intro" || game.state === "gameover" || game.state === "victory") return;
  if (game.paused || game.showHelp) return;
  updateCommon(dt);
  if (game.state === "play") updatePlay(dt);
  if (game.state === "boss") updateBoss(dt);
}

function drawBossTauntBackdrop() {
  if (!boss.active || !boss.tauntText) return;
  const alpha = 0.2 + Math.min(0.3, boss.tauntFxTimer * 0.18);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = "700 46px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff9bb0";
  ctx.fillText(boss.tauntText, W / 2, H * 0.66);
  ctx.restore();
  ctx.textAlign = "start";
}

function drawHelpPopup() {
  ctx.fillStyle = "rgba(0,0,0,0.72)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#eaf0ff";
  ctx.font = "700 36px Segoe UI";
  ctx.fillText("Правила та керування", 300, 120);
  ctx.font = "600 20px Segoe UI";
  ctx.fillStyle = "#a8c9ff";
  ctx.fillText("- Рух: A/D або стрілки", 210, 180);
  ctx.fillText("- Лови ноти, уникай голубів і каках", 210, 215);
  ctx.fillText("- Заповни прогрес треку до 100%, тоді з'явиться бос", 210, 250);
  ctx.fillText("- У боса збивай HP, ловлячи хороші ноти", 210, 285);
  ctx.fillStyle = "#ffb3c3";
  ctx.fillText("- Чим більше какашок, тим брудніше звучить музика", 210, 320);
  ctx.fillStyle = "#f2ba7e";
  ctx.fillText("H: закрити довідку | P/Esc: пауза | R: рестарт", 215, 380);
}

function drawPauseOverlay() {
  ctx.fillStyle = "rgba(0,0,0,0.56)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#eaf0ff";
  ctx.font = "700 48px Segoe UI";
  ctx.fillText("ПАУЗА", W / 2 - 96, H / 2 - 10);
  ctx.font = "600 22px Segoe UI";
  ctx.fillStyle = "#ff9bb0";
  ctx.fillText("P або Esc - продовжити", W / 2 - 135, H / 2 + 34);
}

function drawFullscreenPrompt() {
  ctx.fillStyle = "rgba(0,0,0,0.74)";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#eaf0ff";
  ctx.font = "700 36px Segoe UI";
  ctx.fillText("Повний екран не відкрився", W / 2 - 250, H / 2 - 54);
  ctx.font = "600 22px Segoe UI";
  ctx.fillStyle = "#9cc5ff";
  ctx.fillText("Натисни кнопку FS внизу екрана", W / 2 - 175, H / 2 - 12);
  ctx.fillStyle = "#ffb3c3";
  ctx.fillText("або через меню браузера: На весь екран", W / 2 - 220, H / 2 + 24);
  ctx.fillStyle = "#f2ba7e";
  ctx.fillText("Гра на паузі до ввімкнення fullscreen", W / 2 - 205, H / 2 + 66);
}

function render() {
  drawBackground(game.time);
  drawBossTauntBackdrop();

  for (const n of notes) drawNote(n);
  for (const p of pigeons) drawPigeonInSuit(p.x, p.y, CRITIC_RENDER_SCALE);
  for (const p of poops) drawPoop(p.x, p.y, POOP_RENDER_SIZE);
  if (boss.active) {
    drawBossPigeon();
    ctx.fillStyle = "rgba(10,13,22,0.75)";
    ctx.fillRect(330, 110, 590, 18);
    ctx.strokeStyle = "rgba(255,49,89,0.7)";
    ctx.strokeRect(330, 110, 590, 18);
    ctx.fillStyle = "#ff3159";
    ctx.fillRect(331, 111, ((boss.hp / boss.maxHp) * 588), 16);
    ctx.fillStyle = "#ffd7df";
    ctx.font = "700 12px Segoe UI";
    ctx.fillText("МІНІ-БОС: ГОЛУБ-ДИРЕКТОР ЛЕЙБЛУ", 336, 124);
    ctx.fillStyle = "rgba(12,16,30,0.86)";
    ctx.fillRect(boss.x - 20, boss.y + boss.h + 8, 330, 30);
    ctx.strokeStyle = "rgba(255,49,89,0.65)";
    ctx.strokeRect(boss.x - 20, boss.y + boss.h + 8, 330, 30);
    ctx.fillStyle = "#ffd7df";
    ctx.font = "700 14px Segoe UI";
    ctx.fillText(boss.tauntText || bossTaunts[0], boss.x - 10, boss.y + boss.h + 28);
  }

  drawOleg();
  drawHUD();

  if (game.state === "gameover") drawGameOver();
  if (game.state === "victory") drawVictory();
  if (game.state === "intro") {
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#eaf0ff";
    ctx.font = "700 44px Segoe UI";
    ctx.fillText("Каки всраки: Синтвейв Голубів", 190, 185);
    ctx.font = "600 22px Segoe UI";
    ctx.fillStyle = "#9cc5ff";
    ctx.fillText("Історія: продюсер Олег зібрався записати темний бенгер.", 160, 235);
    ctx.fillStyle = "#ff9bb0";
    ctx.fillText("Але голуби-критики в костюмах хочуть зіпсувати реліз.", 165, 270);
    ctx.fillStyle = "#f2ba7e";
    ctx.fillText("Натисни Enter або Space, щоб почати сет.", 250, 320);
    ctx.fillStyle = "#d9e7ff";
    ctx.font = "600 18px Segoe UI";
    ctx.fillText("H - правила, P/Esc - пауза вже в бою", 300, 352);
  }
  if (game.showHelp) drawHelpPopup();
  if (game.paused) drawPauseOverlay();
  if (game.fullscreenPrompt) drawFullscreenPrompt();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") keys.left = true;
  if (k === "d" || e.key === "ArrowRight") keys.right = true;
  if (k === "h") game.showHelp = !game.showHelp;
  if ((k === "p" || e.key === "Escape") && (game.state === "play" || game.state === "boss")) {
    game.paused = !game.paused;
  }
  if ((e.key === "Enter" || e.key === " ") && game.state === "intro") game.state = "play";
  if (k === "r" && (game.state === "gameover" || game.state === "victory")) resetGame();
});

window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || e.key === "ArrowLeft") keys.left = false;
  if (k === "d" || e.key === "ArrowRight") keys.right = false;
});

function bindHoldButton(button, onDown, onUp) {
  if (!button) return;
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    ensureAudio();
    onDown();
  });
  button.addEventListener("pointerup", (e) => {
    e.preventDefault();
    onUp();
  });
  button.addEventListener("pointercancel", onUp);
  button.addEventListener("lostpointercapture", onUp);
}

function fitCanvasToViewport() {
  if (!wrap) return;
  const aspect = W / H;
  const isFullscreen = document.fullscreenElement === wrap;
  const wrapStyle = window.getComputedStyle(wrap);
  const padX = parseFloat(wrapStyle.paddingLeft) + parseFloat(wrapStyle.paddingRight);
  const padY = parseFloat(wrapStyle.paddingTop) + parseFloat(wrapStyle.paddingBottom);
  const title = wrap.querySelector("h1");
  const subtitle = wrap.querySelector(".subtitle");
  const controls = wrap.querySelector(".controls");
  const mobileControls = wrap.querySelector(".mobile-controls");
  const reservedY = isFullscreen
    ? 8
    : padY +
      (title ? title.offsetHeight : 0) +
      (subtitle ? subtitle.offsetHeight : 0) +
      (controls ? controls.offsetHeight : 0) +
      (mobileControls ? mobileControls.offsetHeight : 0) +
      42;

  const maxByWidth = Math.max(260, (isFullscreen ? window.innerWidth : wrap.clientWidth) - padX);
  const maxByHeight = Math.max(180, window.innerHeight - reservedY);
  const fitWidth = Math.min(maxByWidth, maxByHeight * aspect);
  canvas.style.width = `${fitWidth}px`;
  canvas.style.height = `${fitWidth / aspect}px`;
}

function requestFullscreenCompat(el) {
  if (!el) return null;
  if (el.requestFullscreen) return el.requestFullscreen();
  if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
  if (el.msRequestFullscreen) return el.msRequestFullscreen();
  return null;
}

function showFullscreenPromptPause() {
  if (!isMobileLike) return;
  if (game.state !== "play" && game.state !== "boss") return;
  game.fullscreenPrompt = true;
  game.paused = true;
  clearCanvasTouchMove();
}

function clearFullscreenPromptPause() {
  if (!game.fullscreenPrompt) return;
  game.fullscreenPrompt = false;
  game.paused = false;
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      const firstTry = requestFullscreenCompat(wrap);
      if (!firstTry) requestFullscreenCompat(document.documentElement);
      if (firstTry && typeof firstTry.then === "function") await firstTry;
    } else if (document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Silent fail for unsupported browsers.
  }
}

function ensureFullscreenOnMobileStart() {
  if (!isMobileLike) return;
  if (document.fullscreenElement) return;
  const res = requestFullscreenCompat(wrap) || requestFullscreenCompat(document.documentElement);
  if (!res) {
    showFullscreenPromptPause();
    return;
  }
  if (typeof res.then === "function") {
    res
      .then(() => {
        if (!document.fullscreenElement) showFullscreenPromptPause();
      })
      .catch(() => {
        showFullscreenPromptPause();
      });
    return;
  }
  setTimeout(() => {
    if (!document.fullscreenElement) showFullscreenPromptPause();
  }, 350);
}

function startGameFromUserAction() {
  ensureAudio();
  if (game.state === "intro") {
    game.state = "play";
    // Trigger fullscreen synchronously inside user gesture on touch devices.
    ensureFullscreenOnMobileStart();
    fitCanvasToViewport();
  }
}

if (btnStart) {
  btnStart.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    startGameFromUserAction();
  });
}

if (btnPause) {
  btnPause.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    ensureAudio();
    if (game.state === "play" || game.state === "boss") game.paused = !game.paused;
  });
}

if (btnHelp) {
  btnHelp.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    ensureAudio();
    game.showHelp = !game.showHelp;
  });
}

if (btnFullscreen) {
  btnFullscreen.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    toggleFullscreen();
  });
}

if (btnRestart) {
  btnRestart.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    ensureAudio();
    if (game.state === "gameover" || game.state === "victory") resetGame();
  });
}

canvas.addEventListener("touchmove", (e) => {
  e.preventDefault();
}, { passive: false });

let canvasPointerId = null;
function setDirectionByCanvasPointer(clientX) {
  const rect = canvas.getBoundingClientRect();
  const localX = clientX - rect.left;
  const olegCenterX = ((oleg.x + oleg.w / 2) / W) * rect.width;
  const delta = localX - olegCenterX;
  const deadZone = Math.max(10, rect.width * 0.02);
  if (Math.abs(delta) <= deadZone) {
    keys.left = false;
    keys.right = false;
    return;
  }
  keys.left = delta < 0;
  keys.right = delta > 0;
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  e.preventDefault();
  startGameFromUserAction();
  canvasPointerId = e.pointerId;
  setDirectionByCanvasPointer(e.clientX);
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch" || canvasPointerId !== e.pointerId) return;
  e.preventDefault();
  setDirectionByCanvasPointer(e.clientX);
});

function clearCanvasTouchMove() {
  canvasPointerId = null;
  keys.left = false;
  keys.right = false;
}

canvas.addEventListener("pointerup", (e) => {
  if (canvasPointerId !== e.pointerId) return;
  e.preventDefault();
  clearCanvasTouchMove();
});

canvas.addEventListener("pointercancel", clearCanvasTouchMove);

window.addEventListener("resize", fitCanvasToViewport);
document.addEventListener("fullscreenchange", fitCanvasToViewport);
document.addEventListener("fullscreenchange", () => {
  fitCanvasToViewport();
  if (document.fullscreenElement) clearFullscreenPromptPause();
});

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "f") {
    e.preventDefault();
    toggleFullscreen();
  }
});

resetGame();
fitCanvasToViewport();
requestAnimationFrame(loop);
