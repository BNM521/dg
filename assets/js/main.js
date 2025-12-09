const canvas = document.getElementById('cakeCanvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const numEl = document.getElementById('num');
const denEl = document.getElementById('den');
const takenNumEl = document.getElementById('takenNum');
const takenDenEl = document.getElementById('takenDen');
const hintEl = document.getElementById('hint');

let running = false;
let paused = false;

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

class Slice {
  constructor(index, total) {
    this.index = index;
    this.total = total;
    this.baseColor = `hsl(${Math.round(360 * index / total)}, 70%, 62%)`;
    this.topColor = `hsl(${Math.round(360 * index / total)}, 80%, 75%)`;
    this.start = (2 * Math.PI / total) * index;
    this.end = (2 * Math.PI / total) * (index + 1);
    this.offset = 0;
    this.removed = false;
    this.targetStart = this.start;
    this.targetEnd = this.end;
    this.shiftX = 0;
    this.shiftY = 0;
  }
}

class CakeRenderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.slices = [];
    this.total = 5;
    this.radius = 160;
    this.height = 90;
    this.gap = 0;
    this.centerX = canvas.width / 2;
    this.centerY = canvas.height / 2 + 30;
    this.shadowOffset = 18;
    this.topSquash = 0.86;
    this.state = 'idle';
    this.removeIndex = 0;
    this.animTime = 0;
    this.animDuration = 1200;
    this.lastTs = 0;
    this.takenCount = 0;
    this.takenAnimFrom = 0;
    this.takenAnimTo = 0;
    this.takenAnimT = 0;
    this.sideX = this.centerX + this.radius * 2.2;
    this.sideY = this.centerY;
    this.sideR = this.radius;
    this.sideTopSquash = this.topSquash;
    this.collected = [];
    this.rightGap = 0.03;
    this.initSlices();
  }

  initSlices() {
    this.slices = [];
    for (let i = 0; i < this.total; i++) this.slices.push(new Slice(i, this.total));
    this.gap = 0;
    this.removeIndex = 0;
    this.animTime = 0;
    this.state = 'idle';
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const vw = canvas.clientWidth;
    const vh = canvas.clientHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const min = Math.min(vw * 0.5, vh);
    this.radius = clamp(min * 0.28, 100, 220);
    this.height = clamp(min * 0.18, 70, 120);
    this.centerX = vw / 2 - this.radius * 1.6;
    this.centerY = vh / 2 + this.height * 0.2;
    this.shadowOffset = this.height * 0.2;
    this.sideX = vw / 2 + this.radius * 1.6;
    this.sideY = this.centerY;
    this.sideR = this.radius;
    this.sideTopSquash = this.topSquash;
  }

  drawShadow() {
    const g = this.ctx.createRadialGradient(this.centerX, this.centerY + this.height, 10, this.centerX, this.centerY + this.height, this.radius * 1.2);
    g.addColorStop(0, 'rgba(0,0,0,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.ellipse(this.centerX, this.centerY + this.shadowOffset + this.height, this.radius * 1.1, this.radius * this.topSquash * 0.9, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drawPlateMain() {
    const gx = this.ctx.createRadialGradient(this.centerX, this.centerY + this.height + this.shadowOffset, this.radius * 0.2, this.centerX, this.centerY + this.height + this.shadowOffset, this.radius * 1.3);
    gx.addColorStop(0, '#ffffff');
    gx.addColorStop(0.6, '#f1f5f9');
    gx.addColorStop(1, 'rgba(255,255,255,0.0)');
    this.ctx.fillStyle = gx;
    this.ctx.beginPath();
    this.ctx.ellipse(this.centerX, this.centerY + this.height + this.shadowOffset * 0.6, this.radius * 1.25, this.radius * this.topSquash * 1.05, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drawSide() {
    const g = this.ctx.createLinearGradient(this.centerX, this.centerY, this.centerX, this.centerY + this.height);
    g.addColorStop(0, '#f8d7c5');
    g.addColorStop(0.4, '#d9b69e');
    g.addColorStop(0.7, '#c28f74');
    g.addColorStop(1, '#a36c54');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.ellipse(this.centerX, this.centerY, this.radius, this.radius * this.topSquash, 0, 0, Math.PI);
    this.ctx.lineTo(this.centerX - this.radius, this.centerY + this.height);
    this.ctx.ellipse(this.centerX, this.centerY + this.height, this.radius, this.radius * this.topSquash, 0, Math.PI, 0);
    this.ctx.closePath();
    this.ctx.fill();
  }

  drawFrostingRim() {
    this.ctx.strokeStyle = '#ffe3da';
    this.ctx.lineWidth = 6;
    this.ctx.beginPath();
    this.ctx.ellipse(this.centerX, this.centerY, this.radius * 0.98, this.radius * this.topSquash * 0.98, 0, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  drawSliceTop(slice, gap) {
    const s = slice.start + gap;
    const e = slice.end - gap;
    const cx = this.centerX;
    const cy = this.centerY;
    const R = this.radius;
    const ry = this.radius * this.topSquash;
    const ox = Math.cos((s + e) / 2) * slice.offset + slice.shiftX;
    const oy = Math.sin((s + e) / 2) * slice.offset * this.topSquash + slice.shiftY;
    const grad = this.ctx.createRadialGradient(cx + ox, cy + oy, R * 0.05, cx + ox, cy + oy, R);
    grad.addColorStop(0, slice.topColor);
    grad.addColorStop(1, slice.baseColor);
    this.ctx.fillStyle = grad;
    this.ctx.beginPath();
    this.ctx.ellipse(cx + ox, cy + oy, R, ry, 0, s, e);
    this.ctx.lineTo(cx + ox, cy + oy);
    this.ctx.closePath();
    this.ctx.fill();
  }

  drawSliceSide(slice, gap) {
    const s = slice.start + gap;
    const e = slice.end - gap;
    const cx = this.centerX;
    const cy = this.centerY;
    const R = this.radius;
    const ry = this.radius * this.topSquash;
    const ox = Math.cos((s + e) / 2) * slice.offset + slice.shiftX;
    const oy = Math.sin((s + e) / 2) * slice.offset * this.topSquash + slice.shiftY;
    const gx = this.ctx.createLinearGradient(cx + ox, cy, cx + ox, cy + this.height);
    gx.addColorStop(0, 'rgba(255,255,255,0.25)');
    gx.addColorStop(1, 'rgba(0,0,0,0.25)');
    this.ctx.fillStyle = gx;
    this.ctx.beginPath();
    this.ctx.ellipse(cx + ox, cy + this.height, R, ry, 0, s, e);
    this.ctx.lineTo(cx + ox, cy + oy);
    this.ctx.ellipse(cx + ox, cy + oy, R, ry, 0, e, s, true);
    this.ctx.closePath();
    this.ctx.fill();
  }

  drawCherries() {
    for (const sl of this.slices) {
      if (sl.removed) continue;
      const mid = (sl.start + sl.end) / 2;
      const x = this.centerX + Math.cos(mid) * this.radius * 0.55 + sl.shiftX;
      const y = this.centerY + Math.sin(mid) * this.radius * this.topSquash * 0.55 + sl.shiftY;
      this.ctx.fillStyle = '#d81b60';
      this.ctx.beginPath();
      this.ctx.ellipse(x, y, 8, 6, 0, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = '#82c91e';
      this.ctx.beginPath();
      this.ctx.ellipse(x - 4, y - 8, 3, 2, 0, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  drawSidePlate() {
    const g = this.ctx.createRadialGradient(this.sideX, this.sideY + this.height * 0.5, this.sideR * 0.2, this.sideX, this.sideY + this.height * 0.5, this.sideR * 1.3);
    g.addColorStop(0, 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.0)');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.ellipse(this.sideX, this.sideY + this.height * 0.5, this.sideR * 1.15, this.sideR * this.sideTopSquash * 0.95, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  drawTakenCake(fillCount) {
    if (fillCount <= 0) return;
    const size = (2 * Math.PI / this.total) * fillCount;
    const s = 0;
    const e = size;
    const cx = this.sideX;
    const cy = this.sideY;
    const R = this.sideR;
    const ry = R * this.sideTopSquash;
    const gradTop = this.ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    gradTop.addColorStop(0, '#ffe9e1');
    gradTop.addColorStop(1, '#ff9f85');
    const gradSide = this.ctx.createLinearGradient(cx, cy, cx, cy + this.height);
    gradSide.addColorStop(0, 'rgba(255,255,255,0.25)');
    gradSide.addColorStop(1, 'rgba(0,0,0,0.25)');
    this.ctx.fillStyle = gradSide;
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy + this.height * 0.4, R, ry, 0, s, e);
    this.ctx.lineTo(cx, cy);
    this.ctx.ellipse(cx, cy, R, ry, 0, e, s, true);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.fillStyle = gradTop;
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy, R, ry, 0, s, e);
    this.ctx.lineTo(cx, cy);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.strokeStyle = '#ffe3da';
    this.ctx.lineWidth = 4;
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy, R * 0.98, ry * 0.98, 0, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  updateAngles(t) {
    for (const sl of this.slices) {
      sl.start = lerp(sl.start, sl.targetStart, t);
      sl.end = lerp(sl.end, sl.targetEnd, t);
    }
  }

  render() {
    this.ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    this.drawSidePlate();
    this.drawRightBase();
    this.drawPlateMain();
    this.drawShadow();
    this.drawSide();
    for (const sl of this.slices) {
      if (sl.removed) continue;
      this.drawSliceSide(sl, this.gap);
    }
    for (const sl of this.slices) {
      if (sl.removed) continue;
      this.drawSliceTop(sl, this.gap);
    }
    this.drawFrostingRim();
    this.drawCherries();
    this.drawSprinkles();
    if (this.state === 'taking') this.drawMovingLabel();
    for (let i = 0; i < this.collected.length; i++) {
      const entry = this.collected[i];
      this.drawCollectedSlice(entry);
    }
  }

  step(dt) {
    if (this.state === 'cutting') {
      this.animTime += dt;
      const t = clamp(this.animTime / this.animDuration, 0, 1);
      this.gap = lerp(0, 0.03, t);
      hintEl.textContent = '切割中：均分为五等份';
      if (t >= 1) this.nextState('taking');
    } else if (this.state === 'taking') {
      this.animTime += dt;
      const sl = this.slices[this.removeIndex];
      const t = clamp(this.animTime / this.animDuration, 0, 1);
      sl.offset = 0;
      sl.shiftX = lerp(0, this.sideX - this.centerX, t);
      sl.shiftY = lerp(0, this.sideY - this.centerY, t);
      hintEl.textContent = '取走中：移动 1/5 的蛋糕';
      if (t >= 1) {
        const slot = this.collected.length;
        const size = (2 * Math.PI) / this.total;
        const ps = slot * size;
        const pe = ps + size;
        this.collected.push({ slice: sl, ps, pe });
        sl.removed = true;
        numEl.textContent = String(this.remaining());
        hintEl.textContent = `已取走 1/5，剩余 ${this.remaining()}/5`;
        this.takenCount += 1;
        takenNumEl.textContent = String(this.takenCount);
        takenDenEl.textContent = String(this.total);
        this.nextState('taking');
        this.removeIndex = this.nextAvailableIndex();
        if (this.remaining() === 0) {
          this.state = 'done';
          hintEl.textContent = `完成：全部分走 ${this.takenCount}/${this.total}`;
        }
      }
    }
  }

  remaining() {
    return this.slices.filter(s => !s.removed).length;
  }

  nextAvailableIndex() {
    for (let i = 0; i < this.slices.length; i++) if (!this.slices[i].removed) return i;
    return 0;
  }

  nextState(st) {
    this.state = st;
    this.animTime = 0;
    if (st === 'cutting') this.gap = 0;
  }

  drawRightBase() {
    const g = this.ctx.createLinearGradient(this.sideX, this.sideY, this.sideX, this.sideY + this.height);
    g.addColorStop(0, '#f8d7c5');
    g.addColorStop(0.4, '#d9b69e');
    g.addColorStop(0.7, '#c28f74');
    g.addColorStop(1, '#a36c54');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.ellipse(this.sideX, this.sideY, this.sideR, this.sideR * this.sideTopSquash, 0, 0, Math.PI);
    this.ctx.lineTo(this.sideX - this.sideR, this.sideY + this.height);
    this.ctx.ellipse(this.sideX, this.sideY + this.height, this.sideR, this.sideR * this.sideTopSquash, 0, Math.PI, 0);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.strokeStyle = '#ffe3da';
    this.ctx.lineWidth = 6;
    this.ctx.beginPath();
    this.ctx.ellipse(this.sideX, this.sideY, this.sideR * 0.98, this.sideR * this.sideTopSquash * 0.98, 0, 0, Math.PI * 2);
    this.ctx.stroke();
  }

  drawCollectedSlice(entry) {
    const sl = entry.slice;
    const s = entry.ps + this.rightGap;
    const e = entry.pe - this.rightGap;
    const cx = this.sideX;
    const cy = this.sideY;
    const R = this.sideR;
    const ry = this.sideR * this.sideTopSquash;
    const grad = this.ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R);
    grad.addColorStop(0, sl.topColor);
    grad.addColorStop(1, sl.baseColor);
    const gx = this.ctx.createLinearGradient(cx, cy, cx, cy + this.height);
    gx.addColorStop(0, 'rgba(255,255,255,0.25)');
    gx.addColorStop(1, 'rgba(0,0,0,0.25)');
    this.ctx.fillStyle = gx;
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy + this.height, R, ry, 0, s, e);
    this.ctx.lineTo(cx, cy);
    this.ctx.ellipse(cx, cy, R, ry, 0, e, s, true);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.fillStyle = grad;
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy, R, ry, 0, s, e);
    this.ctx.lineTo(cx, cy);
    this.ctx.closePath();
    this.ctx.fill();
    const mid = (entry.ps + entry.pe) / 2;
    const x = cx + Math.cos(mid) * R * 0.55;
    const y = cy + Math.sin(mid) * R * this.sideTopSquash * 0.55;
    this.ctx.fillStyle = '#d81b60';
    this.ctx.beginPath();
    this.ctx.ellipse(x, y, 8, 6, 0, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = '#82c91e';
    this.ctx.beginPath();
    this.ctx.ellipse(x - 4, y - 8, 3, 2, 0, 0, Math.PI * 2);
    this.ctx.fill();
    const colors = ['#ffd5e5','#fff2a8','#d1f7c4','#bfe0ff','#e4c8ff'];
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5;
      const ang = s + (e - s) * t;
      const sx = cx + Math.cos(ang) * R * 0.6;
      const sy = cy + Math.sin(ang) * R * this.sideTopSquash * 0.6;
      this.ctx.save();
      this.ctx.translate(sx, sy);
      this.ctx.rotate(ang);
      this.ctx.fillStyle = colors[k % colors.length];
      this.ctx.fillRect(-3, -1.5, 6, 3);
      this.ctx.restore();
    }
  }

  drawSprinkles() {
    const colors = ['#ffd5e5','#fff2a8','#d1f7c4','#bfe0ff','#e4c8ff'];
    for (const sl of this.slices) {
      if (sl.removed) continue;
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const ang = sl.start + (sl.end - sl.start) * t;
        const x = this.centerX + Math.cos(ang) * this.radius * 0.6 + sl.shiftX;
        const y = this.centerY + Math.sin(ang) * this.radius * this.topSquash * 0.6 + sl.shiftY;
        this.ctx.save();
        this.ctx.translate(x, y);
        this.ctx.rotate(ang);
        this.ctx.fillStyle = colors[k % colors.length];
        this.ctx.fillRect(-3, -1.5, 6, 3);
        this.ctx.restore();
      }
    }
  }

  drawMovingLabel() {
    const sl = this.slices[this.removeIndex];
    if (!sl || sl.removed || this.state !== 'taking') return;
    const s = sl.start + this.gap;
    const e = sl.end - this.gap;
    const mid = (s + e) / 2;
    const x = this.centerX + Math.cos(mid) * this.radius * 0.85 + sl.shiftX;
    const y = this.centerY + Math.sin(mid) * this.radius * this.topSquash * 0.85 + sl.shiftY;
    const text = '1/5';
    this.ctx.save();
    this.ctx.font = '700 18px system-ui';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    const w = this.ctx.measureText(text).width + 14;
    const h = 28;
    const rx = 10;
    this.ctx.translate(x, y - 26);
    this.ctx.beginPath();
    this.ctx.moveTo(-w/2 + rx, -h/2);
    this.ctx.lineTo(w/2 - rx, -h/2);
    this.ctx.quadraticCurveTo(w/2, -h/2, w/2, -h/2 + rx);
    this.ctx.lineTo(w/2, h/2 - rx);
    this.ctx.quadraticCurveTo(w/2, h/2, w/2 - rx, h/2);
    this.ctx.lineTo(-w/2 + rx, h/2);
    this.ctx.quadraticCurveTo(-w/2, h/2, -w/2, h/2 - rx);
    this.ctx.lineTo(-w/2, -h/2 + rx);
    this.ctx.quadraticCurveTo(-w/2, -h/2, -w/2 + rx, -h/2);
    this.ctx.closePath();
    this.ctx.fillStyle = 'rgba(255,158,179,0.95)';
    this.ctx.fill();
    this.ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();
    this.ctx.fillStyle = '#5b2338';
    this.ctx.fillText(text, 0, 0);
    this.ctx.restore();
  }

}

const renderer = new CakeRenderer(ctx);

function fitCanvas() {
  const stage = document.querySelector('.stage');
  const rect = stage.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  renderer.resize();
}

function loop(ts) {
  if (!running) return;
  if (!paused) {
    const dt = renderer.lastTs ? ts - renderer.lastTs : 16;
    renderer.step(dt);
    renderer.render();
  }
  renderer.lastTs = ts;
  requestAnimationFrame(loop);
}

startBtn.addEventListener('click', () => {
  if (!running) {
    running = true;
    paused = false;
    renderer.state = 'cutting';
    hintEl.textContent = '开始：准备切割蛋糕为五等份';
    requestAnimationFrame(loop);
  } else if (paused) {
    paused = false;
    hintEl.textContent = '继续：恢复动画';
  }
});

pauseBtn.addEventListener('click', () => {
  paused = !paused;
  hintEl.textContent = paused ? '暂停中：动画已暂停' : '继续：动画恢复';
});

resetBtn.addEventListener('click', () => {
  running = false;
  paused = false;
  renderer.initSlices();
  renderer.takenCount = 0;
  renderer.takenAnimFrom = 0;
  renderer.takenAnimTo = 0;
  renderer.takenAnimT = 0;
  renderer.collected = [];
  numEl.textContent = '5';
  denEl.textContent = '5';
  takenNumEl.textContent = '0';
  takenDenEl.textContent = '5';
  hintEl.textContent = '重置完成：完整的蛋糕，状态 5/5';
  fitCanvas();
  renderer.render();
});

window.addEventListener('resize', () => {
  fitCanvas();
  renderer.render();
});

fitCanvas();
renderer.render();
