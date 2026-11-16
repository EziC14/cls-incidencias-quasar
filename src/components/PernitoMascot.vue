<template>
  <div class="pernito" :class="{ 'pernito--compact': mascot.hidden, 'pernito--shake': shaking }">
    <canvas
      ref="canvas"
      class="pernito-canvas"
      :width="W * SCALE"
      :height="H * SCALE"
      title="Pernito"
      @click="mascot.greet()"
    />
    <div v-if="!mascot.hidden" class="pernito-text">
      <span>{{ typed }}</span><span class="pernito-cursor" />
    </div>
    <button
      class="pernito-toggle"
      type="button"
      :aria-label="mascot.hidden ? 'Mostrar mensajes de Pernito' : 'Ocultar mensajes de Pernito'"
      @click="mascot.toggleHidden()"
    >
      <q-icon :name="mascot.hidden ? 'mdi-chevron-left' : 'mdi-chevron-right'" size="16px" />
    </button>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMascotStore } from 'stores/mascot'

const mascot = useMascotStore()
const canvas = ref(null)
const typed = ref('')
const shaking = ref(false)

const W = 26
const H = 14
const SCALE = 3

const COLORS = {
  S: '#a7b2bd', s: '#6b7785', t: '#c8d1da', H: '#FEC800', h: '#C99A00', K: '#0b2440',
  G: '#3d4650', q: '#8a96a3', L: '#e3f1ff', b: '#1f5fa8', l: '#9fb0c0', V: '#2f9e55',
  R: '#E24B4A', D: '#9C6B3C', v: '#c9d1d9', d: '#85B7EB'
}

const SPIN = [
  { hw: 5, e: [[3, 4], [8, 9]] }, { hw: 4, e: [[5, 6], [9]] }, { hw: 3, e: [[8]] },
  { hw: 4, back: true }, { hw: 5, back: true }, { hw: 4, back: true },
  { hw: 3, e: [[3]] }, { hw: 4, e: [[2], [5, 6]] }
]

// Dibuja un cuadro de la escena (Pernito + escritorio + laptop) en una grilla de W x H.
function scene(o) {
  const g = Array.from({ length: H }, () => Array(W).fill(null))
  const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c }
  const jy = o.jump ? -1 : 0
  const P = (x, y, c) => set(x, y + jy, c)

  for (let x = 13; x < W; x++) set(x, 9, 'D')
  for (let y = 10; y < H; y++) { set(14, y, 'D'); set(24, y, 'D') }
  for (let x = 15; x <= 22; x++) { set(x, 2, 'G'); set(x, 7, 'G') }
  for (let y = 2; y <= 7; y++) { set(15, y, 'G'); set(22, y, 'G') }
  for (let y = 3; y <= 6; y++) for (let x = 16; x <= 21; x++) set(x, y, 'L')
  for (let x = 14; x <= 23; x++) set(x, 8, 'q')

  const sc = o.screen || {}
  if (sc.type === 'lines') {
    let n = sc.n
    for (let r = 0; r < 4 && n > 0; r++) {
      const len = Math.min(n, r % 2 ? 4 : 6)
      for (let i = 0; i < len; i++) set(16 + i, 3 + r, r % 2 ? 'l' : 'b')
      n -= len
    }
  }
  if (sc.type === 'check') {
    for (let r = 0; r < 4; r++) {
      set(16, 3 + r, r < sc.k ? 'V' : 'l')
      for (let x = 18; x <= 21; x++) set(x, 3 + r, 'l')
    }
  }
  if (sc.type === 'load') {
    [[18, 3], [19, 3], [20, 4], [20, 5], [19, 6], [18, 6], [17, 5], [17, 4]].forEach(([x, y], i) =>
      set(x, y, i === sc.p % 8 ? 'b' : i === (sc.p + 7) % 8 ? 'l' : 'L'))
  }
  if (sc.type === 'ok') [[17, 5], [18, 6], [19, 5], [20, 4], [21, 3]].forEach(([x, y]) => set(x, y, 'V'))
  if (sc.type === 'err') [[17, 3], [20, 3], [18, 4], [19, 4], [18, 5], [19, 5], [17, 6], [20, 6]].forEach(([x, y]) => set(x, y, 'R'))

  for (let y = 8; y <= 11; y++) for (let x = 4; x <= 7; x++) P(x, y, (y + (o.ph || 0)) % 2 ? 's' : 'S')
  P(5, 12, 'S'); P(6, 12, 'S')

  if (o.spin !== undefined) {
    const fr = SPIN[o.spin % 8], L = 6 - fr.hw, R = 5 + fr.hw
    for (let x = L + 1; x <= R - 1; x++) P(x, 1, fr.back ? 's' : 'S')
    for (let y = 2; y <= 5; y++) {
      for (let x = L; x <= R; x++) {
        let c = fr.back ? 's' : 'S'
        if (!fr.back && fr.hw < 5 && (x === L || x === R)) c = 's'
        if (fr.back && x === L + 1) c = 'S'
        if (!fr.back && x === L + 1 && fr.hw === 5) c = 't'
        P(x, y, c)
      }
    }
    for (let x = L + 1; x <= R - 1; x++) P(x, 6, 's')
    for (let x = 2; x <= 9; x++) P(x, 7, (x + o.spin) % 4 === 0 ? 'h' : 'H')
    ;(fr.e || []).forEach(cols => cols.forEach(x => { P(x, 3, 'K'); P(x, 4, 'K') }))
    const side = o.spin % 2
    P(side ? 0 : 11, 3, 'v'); P(side ? 11 : 0, 5, 'v'); P(side ? 0 : 11, 6, 'v')
  } else {
    for (let x = 2; x <= 9; x++) P(x, 1, 'S')
    for (let y = 2; y <= 5; y++) for (let x = 1; x <= 10; x++) P(x, y, 'S')
    for (let x = 2; x <= 9; x++) { P(x, 6, 's'); P(x, 7, 'H') }

    const eye = o.eyes || 'n'
    ;[2, 7].forEach(ex => {
      if (eye === 'n') { P(ex + 1, 3, 'K'); P(ex + 2, 3, 'K'); P(ex + 1, 4, 'K'); P(ex + 2, 4, 'K') }
      if (eye === 'r') { P(ex + 2, 3, 'K'); P(ex + 3, 3, 'K'); P(ex + 2, 4, 'K'); P(ex + 3, 4, 'K') }
      if (eye === 'c') { P(ex + 1, 4, 'K'); P(ex + 2, 4, 'K') }
      if (eye === 'h') { P(ex, 4, 'K'); P(ex + 1, 3, 'K'); P(ex + 2, 4, 'K') }
      if (eye === 'x') { P(ex, 3, 'K'); P(ex + 2, 3, 'K'); P(ex + 1, 4, 'K'); P(ex, 5, 'K'); P(ex + 2, 5, 'K') }
    })

    const m = o.mouth || 'n'
    if (m === 'n') { P(5, 5, 's'); P(6, 5, 's') }
    if (m === 'smile') { P(4, 5, 'K'); P(5, 6, 'K'); P(6, 6, 'K'); P(7, 5, 'K') }
    if (m === 'frown') { P(4, 6, 'K'); P(5, 5, 'K'); P(6, 5, 'K'); P(7, 6, 'K') }

    const ar = o.armR || 'down', al = o.armL || 'down'
    if (ar === 'typeA') { P(11, 5, 'S'); P(12, 6, 'S'); P(13, 7, 'S') }
    if (ar === 'typeB') { P(11, 5, 'S'); P(12, 5, 'S'); P(13, 6, 'S') }
    if (ar === 'mouse') { P(11, 5, 'S'); P(12, 6, 'S'); P(13, 7, 'S'); P(13, 8, 's') }
    if (ar === 'mug') {
      P(11, 5, 'S'); P(12, 5, 'S')
      for (let y = 4; y <= 6; y++) { P(13, y, 'H'); P(14, y, 'H') }
      P(15, 5, 'H')
      const st = o.steam % 2
      P(13 + st, 3, 'v'); P(14 - st, 2, 'v')
    }
    if (ar === 'up') { P(11, 4, 'S'); P(12, 3, 'S'); P(12, 2, 'S') }
    if (ar === 'down') { P(11, 5, 'S'); P(11, 6, 'S') }
    if (al === 'down') { P(0, 5, 'S'); P(0, 6, 'S') }
    if (al === 'up') { P(0, 4, 'S'); P(0, 3, 'S'); P(0, 2, 'S') }
    if (al === 'wave') { P(0, 4, 'S'); P(0, 3, 'S'); P(1, 2, 'S') }
    if (al === 'head') { P(0, 3, 'S'); P(0, 2, 'S'); P(1, 1, 'S') }
  }
  if (o.sweat !== undefined) set(0, 1 + o.sweat % 3, 'd')
  return g
}

// Tareas que Pernito alterna mientras no pasa nada.
const ACTS = [
  { n: 28, f: f => ({ eyes: 'r', armR: f % 2 ? 'typeA' : 'typeB', screen: { type: 'lines', n: Math.floor(f / 1.2) % 21 } }) },
  { n: 22, f: f => ({ eyes: 'r', armR: 'mouse', screen: { type: 'check', k: Math.floor(f / 4) % 5 } }) },
  { n: 16, f: f => ({ eyes: f % 8 < 5 ? 'h' : 'c', mouth: 'smile', armR: 'mug', steam: f, screen: { type: 'lines', n: 16 } }) }
]
const MOODS = {
  think: { speed: 110, f: f => ({ spin: f, ph: Math.floor(f / 2), jump: Math.floor(f / 8) % 2 === 1 && f % 8 < 2, screen: { type: 'load', p: Math.floor(f / 1.5) } }) },
  ok: { speed: 220, f: f => ({ eyes: 'h', mouth: 'smile', jump: f % 2, armR: 'up', armL: 'up', screen: { type: 'ok' } }) },
  err: { speed: 330, f: f => ({ eyes: 'x', mouth: 'frown', armL: 'head', sweat: f, screen: { type: 'err' } }) },
  hola: { speed: 260, f: f => ({ eyes: 'h', mouth: 'smile', armL: f % 2 ? 'wave' : 'up', armR: 'down', screen: { type: 'lines', n: 16 } }) }
}

let frame = 0, act = 0, loop = null, typeTimer = null, tipTimer = null

function currentFrame() {
  if (mascot.mood === 'work') {
    const a = ACTS[act % ACTS.length]
    const o = a.f(frame)
    if (frame % 14 === 9 && o.eyes === 'r') o.eyes = 'c'
    return o
  }
  return (MOODS[mascot.mood] || MOODS.hola).f(frame)
}

function paint() {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, W * SCALE, H * SCALE)
  scene(currentFrame()).forEach((row, y) => row.forEach((c, x) => {
    if (!c) return
    ctx.fillStyle = COLORS[c]
    ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE)
  }))
}

function start() {
  clearInterval(loop)
  const speed = mascot.mood === 'work' ? 250 : (MOODS[mascot.mood]?.speed || 250)
  loop = setInterval(() => {
    if (document.hidden) return
    frame++
    if (mascot.mood === 'work' && frame >= ACTS[act % ACTS.length].n) { act++; frame = 0 }
    paint()
  }, speed)
}

function typeMessage(text) {
  clearInterval(typeTimer)
  typed.value = ''
  let i = 0
  typeTimer = setInterval(() => {
    typed.value = text.slice(0, ++i)
    if (i >= text.length) clearInterval(typeTimer)
  }, 30)
}

watch(() => mascot.seq, () => {
  frame = 0
  paint()
  start()
  typeMessage(mascot.message)
  if (mascot.mood === 'err') {
    shaking.value = false
    requestAnimationFrame(() => { shaking.value = true })
  }
})

onMounted(() => {
  mascot.wire()
  mascot.greet()
  paint()
  start()
  tipTimer = setInterval(() => mascot.nextTip(), 25000)
})

onBeforeUnmount(() => {
  clearInterval(loop)
  clearInterval(typeTimer)
  clearInterval(tipTimer)
})
</script>

<style scoped>
.pernito {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 1500;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(460px, calc(100vw - 92px));
  padding: 6px 6px 6px 10px;
  background: #003968;
  border-radius: 10px;
  box-shadow: 0 6px 18px rgba(0, 32, 64, 0.28);
  user-select: none;
}
.pernito--compact { gap: 4px; }
.pernito-canvas {
  flex: 0 0 auto;
  width: 78px;
  height: 42px;
  image-rendering: pixelated;
  cursor: pointer;
}
.pernito-text {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #fff;
  font-family: Consolas, 'Cascadia Mono', monospace;
  font-size: 12.5px;
}
.pernito-cursor {
  display: inline-block;
  width: 7px;
  height: 13px;
  margin-left: 2px;
  vertical-align: -2px;
  background: #FEC800;
  animation: pernito-blink 1s steps(1) infinite;
}
.pernito-toggle {
  display: grid;
  place-items: center;
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  padding: 0;
  color: rgba(255, 255, 255, 0.7);
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.pernito-toggle:hover { color: #fff; background: rgba(255, 255, 255, 0.12); }
.pernito--shake { animation: pernito-shake 0.1s linear 8; }
@keyframes pernito-blink { 50% { opacity: 0; } }
@keyframes pernito-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-3px); }
  75% { transform: translateX(3px); }
}
@media (max-width: 599px) {
  .pernito { right: 8px; bottom: 8px; }
  .pernito-text { font-size: 11.5px; }
}
</style>
