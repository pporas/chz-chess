/**
 * 체스 효과음. 음원 파일 없이 Web Audio로 짧게 합성한다 (저작권 걱정 없음, 추가 다운로드 없음).
 * 모든 소리는 부드러운 저역 필터 → 짧은 잔향 → 컴프레서를 거쳐 날카로운 고음과 튀는 음량을 줄인다.
 * 브라우저 정책상 사용자가 화면을 한 번 누른 뒤부터 소리가 난다.
 */
export type SoundKind = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'start' | 'win' | 'lose' | 'draw' | 'lowTime';

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let enabled = true;

/** 작은 방 느낌의 잔향용 임펄스 응답 (감쇠하는 잡음) */
function roomImpulse(ac: AudioContext, seconds = 0.6): AudioBuffer {
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(2, length, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
  }
  return buffer;
}

/** 공용 출력: 입력 → 저역 필터 → (원음 + 약한 잔향) → 컴프레서 → 스피커 */
function createOutput(ac: AudioContext): AudioNode {
  const input = ac.createGain();
  input.gain.value = 0.8;

  const soften = ac.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 5200;
  soften.Q.value = 0.5;

  const reverb = ac.createConvolver();
  reverb.buffer = roomImpulse(ac);
  const wet = ac.createGain();
  wet.gain.value = 0.14;

  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;

  input.connect(soften);
  soften.connect(comp);
  soften.connect(reverb).connect(wet).connect(comp);
  comp.connect(ac.destination);
  return input;
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    out = createOutput(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// 첫 입력 때 오디오를 깨워 둔다 (이후 자동으로 나는 소리도 재생되도록)
if (typeof window !== 'undefined') {
  const unlock = () => {
    audio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

/** 매번 똑같이 들리지 않도록 음높이·세기를 살짝 흔든다 */
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** 감쇠 엔벨로프: 짧게 부드럽게 올라갔다가 지수적으로 사라진다 */
function envelope(ac: AudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

/**
 * 나무 말을 판에 내려놓는 "톡" 소리.
 * 낮은 몸통 울림 + 나무 공명(중역) + 아주 짧은 접촉 잡음을 섞는다.
 * bright를 올리면 공명·접촉음이 단단해져 말끼리 부딪히는 "탁" 소리가 된다.
 */
function knock(ac: AudioContext, dest: AudioNode, at: number, gain = 0.5, pitch = 1, bright = 1) {
  const p = pitch * vary(0.04);
  const v = gain * vary(0.08);

  // 몸통: 살짝 아래로 미끄러지는 낮은 사인
  const body = ac.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(190 * p, at);
  body.frequency.exponentialRampToValueAtTime(120 * p, at + 0.09);
  const bodyEnv = envelope(ac, at, v * 0.9, 0.003, 0.13);
  body.connect(bodyEnv).connect(dest);
  body.start(at);
  body.stop(at + 0.16);

  // 나무 공명: 빠르게 사라지는 중역 삼각파
  const wood = ac.createOscillator();
  wood.type = 'triangle';
  wood.frequency.setValueAtTime(620 * p, at);
  wood.frequency.exponentialRampToValueAtTime(540 * p, at + 0.05);
  const woodEnv = envelope(ac, at, v * 0.35 * bright, 0.002, 0.06);
  wood.connect(woodEnv).connect(dest);
  wood.start(at);
  wood.stop(at + 0.09);

  // 접촉: 저역 통과시킨 짧은 잡음 (딸깍거리지 않게 고음은 걸러 낸다)
  const length = Math.floor(ac.sampleRate * 0.03);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const tap = ac.createBiquadFilter();
  tap.type = 'lowpass';
  tap.frequency.value = 2400 * p * bright;
  tap.Q.value = 0.7;
  const noiseEnv = envelope(ac, at, v * 0.5 * bright, 0.002, 0.03);
  noise.connect(tap).connect(noiseEnv).connect(dest);
  noise.start(at);
}

/** 부드러운 종소리: 사인 기음 + 빨리 사라지는 옥타브 배음 */
function chime(ac: AudioContext, dest: AudioNode, at: number, freq: number, duration: number, gain = 0.12) {
  const partials: [number, number, number][] = [
    [1, 1, 1],
    [2, 0.25, 0.45],
    [3, 0.08, 0.25],
  ];
  for (const [mult, level, length] of partials) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    const env = envelope(ac, at, gain * level, 0.02, duration * length);
    osc.connect(env).connect(dest);
    osc.start(at);
    osc.stop(at + 0.03 + duration * length);
  }
}

export function playSound(kind: SoundKind) {
  if (!enabled) return;
  const ac = audio();
  if (!ac || !out || ac.state !== 'running') return;
  const dest = out;
  const t = ac.currentTime + 0.01;

  switch (kind) {
    case 'move':
      knock(ac, dest, t, 0.5);
      break;
    case 'capture':
      // 한 번에 묵직하고 단단한 "탁": 일반 수보다 낮은 몸통 + 밝은 접촉음
      knock(ac, dest, t, 0.6, 0.82, 1.7);
      break;
    case 'castle':
      knock(ac, dest, t, 0.48);
      knock(ac, dest, t + 0.14, 0.42, 1.08);
      break;
    case 'check':
      knock(ac, dest, t, 0.5);
      chime(ac, dest, t + 0.05, 659, 0.5, 0.07);
      chime(ac, dest, t + 0.15, 880, 0.6, 0.06);
      break;
    case 'promote':
      knock(ac, dest, t, 0.5);
      chime(ac, dest, t + 0.06, 784, 0.45, 0.07);
      chime(ac, dest, t + 0.16, 1047, 0.7, 0.06);
      break;
    case 'start':
      chime(ac, dest, t, 523, 0.6, 0.1);
      chime(ac, dest, t + 0.14, 784, 0.9, 0.09);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => chime(ac, dest, t + i * 0.12, f, i === 3 ? 1.4 : 0.8, 0.1));
      break;
    case 'lose':
      [440, 349, 294].forEach((f, i) => chime(ac, dest, t + i * 0.2, f, i === 2 ? 1.4 : 0.8, 0.1));
      break;
    case 'draw':
      chime(ac, dest, t, 587, 0.7, 0.09);
      chime(ac, dest, t + 0.22, 587, 1.0, 0.08);
      break;
    case 'lowTime':
      // 재촉하지만 거슬리지 않는 짧은 두 번의 똑딱
      chime(ac, dest, t, 988, 0.18, 0.11);
      chime(ac, dest, t + 0.16, 988, 0.22, 0.1);
      break;
  }
}

/** chess.js 수 정보(SAN, flags)로 효과음 종류를 고른다 */
export function soundForMove(move: { san: string; flags: string }): SoundKind {
  if (move.san.includes('+') || move.san.includes('#')) return 'check';
  if (move.flags.includes('p')) return 'promote';
  if (move.flags.includes('k') || move.flags.includes('q')) return 'castle';
  if (move.flags.includes('c') || move.flags.includes('e')) return 'capture';
  return 'move';
}
