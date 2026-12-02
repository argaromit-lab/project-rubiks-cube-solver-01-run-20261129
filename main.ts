import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
const FACE_NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const FACE_BASIS = [
  [[1, 0, 0], [0, 0, 1]], [[0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0]],
  [[1, 0, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]],
];
const CORNERS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];
const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const PHASE2_INDEX = new Int8Array(18).fill(-1);
for (let i = 0; i < PHASE2_MOVES.length; i++) PHASE2_INDEX[PHASE2_MOVES[i]] = i;
const PHASE1_DEPTH = 12;
const PER_CUBE_NODES = 700_000;

const key = (p, n) => `${p[0]},${p[1]},${p[2]}:${n[0]},${n[1]},${n[2]}`;
const normalOf = face => FACE_NORMALS[FACES.indexOf(face)];
const positionOf = name => [name.includes('R') ? 1 : name.includes('L') ? -1 : 0, name.includes('U') ? 1 : name.includes('D') ? -1 : 0, name.includes('F') ? 1 : name.includes('B') ? -1 : 0];
const stickerAt = new Map();
const stickerPosition = new Array(54);
for (let f = 0; f < 6; f++) {
  const n = FACE_NORMALS[f], [right, down] = FACE_BASIS[f];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const p = n.map((v, a) => v + (c - 1) * right[a] + (r - 1) * down[a]);
    const i = 9 * f + 3 * r + c;
    stickerAt.set(key(p, n), i);
    stickerPosition[i] = [p, n];
  }
}
const cornerSlots = CORNERS.map(name => {
  const p = positionOf(name);
  return [...name].map(face => stickerAt.get(key(p, normalOf(face))));
});
const edgeSlots = EDGES.map(name => {
  const p = positionOf(name);
  return [...name].map(face => stickerAt.get(key(p, normalOf(face))));
});

function decode(facelets) {
  const cp = new Uint8Array(8), co = new Uint8Array(8), ep = new Uint8Array(12), eo = new Uint8Array(12);
  for (let i = 0; i < 8; i++) {
    const slots = cornerSlots[i];
    let ori = 0;
    while (ori < 3 && facelets[slots[ori]] !== 'U' && facelets[slots[ori]] !== 'D') ori++;
    if (ori === 3) throw new Error('invalid corner orientation');
    const signature = facelets[slots[ori]] + facelets[slots[(ori + 1) % 3]] + facelets[slots[(ori + 2) % 3]];
    const piece = CORNERS.indexOf(signature);
    if (piece < 0) throw new Error('invalid corner colors');
    cp[i] = piece;
    co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const slots = edgeSlots[i], a = facelets[slots[0]], b = facelets[slots[1]];
    let piece = EDGES.indexOf(a + b), ori = 0;
    if (piece < 0) { piece = EDGES.indexOf(b + a); ori = 1; }
    if (piece < 0) throw new Error('invalid edge colors');
    ep[i] = piece;
    eo[i] = ori;
  }
  return { cp, co, ep, eo };
}

function rotateQuarter(v, axis) {
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cross = [axis[1] * v[2] - axis[2] * v[1], axis[2] * v[0] - axis[0] * v[2], axis[0] * v[1] - axis[1] * v[0]];
  return [axis[0] * dot - cross[0], axis[1] * dot - cross[1], axis[2] * dot - cross[2]];
}

function moveCube(face, power) {
  const axis = FACE_NORMALS[face], out = new Array(54);
  for (let src = 0; src < 54; src++) {
    let [p, n] = stickerPosition[src];
    const turns = p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2] === 1 ? power : 0;
    for (let t = 0; t < turns; t++) { p = rotateQuarter(p, axis); n = rotateQuarter(n, axis); }
    const dst = stickerAt.get(key(p, n));
    out[dst] = SOLVED[src];
  }
  return decode(out.join(''));
}

function makeAxisViews() {
  const views = Array.from({ length: 6 }, () => []), perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const perm of perms) for (let bits = 0; bits < 8; bits++) {
    const sign = [0, 1, 2].map(i => bits & (1 << i) ? -1 : 1);
    let inversions = 0;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (perm[i] > perm[j]) inversions++;
    if ((inversions & 1 ? -1 : 1) * sign[0] * sign[1] * sign[2] !== 1) continue;
    const view = {
      perm,
      sign,
      faceMap: new Int8Array(6),
      inverseFaceMap: new Int8Array(6),
      rotate(v) {
        const out = [0, 0, 0];
        for (let i = 0; i < 3; i++) out[perm[i]] = sign[i] * v[i];
        return out;
      },
    };
    for (let f = 0; f < 6; f++) {
      const n = view.rotate(FACE_NORMALS[f]);
      const nf = FACE_NORMALS.findIndex(x => x[0] === n[0] && x[1] === n[1] && x[2] === n[2]);
      view.faceMap[f] = nf;
      view.inverseFaceMap[nf] = f;
    }
    const top = view.faceMap[0];
    if (views[top].length < 4) views[top].push(view);
  }
  return views.flat();
}

const AXIS_VIEWS = makeAxisViews();

function rotateFacelets(facelets, view) {
  const out = new Array(54);
  for (let src = 0; src < 54; src++) {
    const [p, n] = stickerPosition[src];
    const dst = stickerAt.get(key(view.rotate(p), view.rotate(n)));
    const color = FACES.indexOf(facelets[src]);
    out[dst] = FACES[view.faceMap[color]];
  }
  return out.join('');
}

function mapSolution(solution, inverseFaceMap) {
  if (!solution) return '';
  return solution.split(' ').map(token => {
    const face = FACES.indexOf(token[0]);
    return FACES[inverseFaceMap[face]] + token.slice(1);
  }).join(' ');
}

function encode(cube) {
  const out = SOLVED.split('');
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[cornerSlots[i][(n + cube.co[i]) % 3]] = CORNERS[cube.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[edgeSlots[i][(n + cube.eo[i]) % 2]] = EDGES[cube.ep[i]][n];
  return out.join('');
}

function inverseFacelets(facelets) {
  const cube = decode(facelets);
  const cp = new Uint8Array(8), co = new Uint8Array(8), ep = new Uint8Array(12), eo = new Uint8Array(12);
  for (let i = 0; i < 8; i++) { cp[cube.cp[i]] = i; co[cube.cp[i]] = (3 - cube.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[cube.ep[i]] = i; eo[cube.ep[i]] = cube.eo[i]; }
  return encode({ cp, co, ep, eo });
}

function invertSolution(solution) {
  if (!solution) return '';
  return solution.split(' ').reverse().map(token => token.endsWith("'") ? token.slice(0, -1) : token.endsWith('2') ? token : token + "'").join(' ');
}

const MOVES = [];
for (let f = 0; f < 6; f++) for (let p = 1; p <= 3; p++) MOVES.push(moveCube(f, p));

function rankPermutation(a, n = a.length) {
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let less = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) less++;
    rank += less * FACT[n - 1 - i];
  }
  return rank;
}

function unrankPermutation(rank, n, out) {
  const pool = new Uint8Array(n);
  for (let i = 0; i < n; i++) pool[i] = i;
  let left = n;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i], digit = (rank / f) | 0;
    rank %= f;
    out[i] = pool[digit];
    for (let j = digit; j + 1 < left; j++) pool[j] = pool[j + 1];
    left--;
  }
}

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM = 40320, N_SLICE_PERM = 24;
const twistMove = new Uint16Array(N_TWIST * 18);
const flipMove = new Uint16Array(N_FLIP * 18);
const sliceMove = new Uint16Array(N_SLICE * 18);
const masks = [], maskIndex = new Int16Array(4096).fill(-1);
for (let mask = 0; mask < 4096; mask++) {
  let bits = 0;
  for (let x = mask; x; x &= x - 1) bits++;
  if (bits === 4) { maskIndex[mask] = masks.length; masks.push(mask); }
}
const solvedSlice = maskIndex[0b111100000000];

function twistValue(co) { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; }
function flipValue(eo) { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; }
function fillTwist(v, co) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; sum += co[i]; v = (v / 3) | 0; }
  co[7] = (3 - sum % 3) % 3;
}
function fillFlip(v, eo) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v & 1; sum += eo[i]; v >>>= 1; }
  eo[11] = sum & 1;
}

function buildPhase1Moves() {
  const co = new Uint8Array(8), nextCo = new Uint8Array(8), eo = new Uint8Array(12), nextEo = new Uint8Array(12);
  for (let v = 0; v < N_TWIST; v++) {
    fillTwist(v, co);
    for (let m = 0; m < 18; m++) {
      const move = MOVES[m];
      for (let to = 0; to < 8; to++) nextCo[to] = (co[move.cp[to]] + move.co[to]) % 3;
      twistMove[v * 18 + m] = twistValue(nextCo);
    }
  }
  for (let v = 0; v < N_FLIP; v++) {
    fillFlip(v, eo);
    for (let m = 0; m < 18; m++) {
      const move = MOVES[m];
      for (let to = 0; to < 12; to++) nextEo[to] = eo[move.ep[to]] ^ move.eo[to];
      flipMove[v * 18 + m] = flipValue(nextEo);
    }
  }
  for (let s = 0; s < N_SLICE; s++) for (let m = 0; m < 18; m++) {
    const mask = masks[s], ep = MOVES[m].ep;
    let next = 0;
    for (let to = 0; to < 12; to++) if (mask & (1 << ep[to])) next |= 1 << to;
    sliceMove[s * 18 + m] = maskIndex[next];
  }
}

function pairDistances(aCount, bCount, aMove, bMove, moveCount, goalA = 0, goalB = 0) {
  const size = aCount * bCount, distance = new Uint8Array(size).fill(255), queue = new Uint32Array(size);
  const root = goalA * bCount + goalB;
  distance[root] = 0;
  queue[0] = root;
  let head = 0, tail = 1;
  while (head < tail) {
    const state = queue[head++], a = (state / bCount) | 0, b = state - a * bCount, d = distance[state] + 1;
    for (let m = 0; m < moveCount; m++) {
      const na = aMove[a * moveCount + m], nb = bMove[b * moveCount + m], next = na * bCount + nb;
      if (distance[next] === 255) { distance[next] = d; queue[tail++] = next; }
    }
  }
  return distance;
}

function buildPhase2Moves() {
  const cpMove = new Uint16Array(N_PERM * 10), epMove = new Uint16Array(N_PERM * 10), spMove = new Uint8Array(N_SLICE_PERM * 10);
  const cp = new Uint8Array(8), nextCp = new Uint8Array(8), ep = new Uint8Array(8), nextEp = new Uint8Array(8), sp = new Uint8Array(4), nextSp = new Uint8Array(4);
  for (let v = 0; v < N_PERM; v++) {
    unrankPermutation(v, 8, cp);
    unrankPermutation(v, 8, ep);
    for (let j = 0; j < 10; j++) {
      const move = MOVES[PHASE2_MOVES[j]];
      for (let to = 0; to < 8; to++) { nextCp[to] = cp[move.cp[to]]; nextEp[to] = ep[move.ep[to]]; }
      cpMove[v * 10 + j] = rankPermutation(nextCp);
      epMove[v * 10 + j] = rankPermutation(nextEp);
    }
  }
  for (let v = 0; v < N_SLICE_PERM; v++) {
    unrankPermutation(v, 4, sp);
    for (let j = 0; j < 10; j++) {
      const move = MOVES[PHASE2_MOVES[j]];
      for (let to = 0; to < 4; to++) nextSp[to] = sp[move.ep[to + 8] - 8];
      spMove[v * 10 + j] = rankPermutation(nextSp);
    }
  }
  return { cpMove, epMove, spMove };
}

buildPhase1Moves();
const p1TwistSlice = pairDistances(N_TWIST, N_SLICE, twistMove, sliceMove, 18, 0, solvedSlice);
const p1FlipSlice = pairDistances(N_FLIP, N_SLICE, flipMove, sliceMove, 18, 0, solvedSlice);
const { cpMove, epMove, spMove } = buildPhase2Moves();
const p2CornerSlice = pairDistances(N_PERM, N_SLICE_PERM, cpMove, spMove, 10);
const p2EdgeSlice = pairDistances(N_PERM, N_SLICE_PERM, epMove, spMove, 10);

const phase1Next = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let f = 0; f < 6; f++) if (last === 6 || (f !== last && f !== last - 3)) for (let p = 0; p < 3; p++) out.push(f * 3 + p);
  return out;
});
const phase2Next = Array.from({ length: 7 }, (_, last) => PHASE2_MOVES.filter(m => {
  const f = (m / 3) | 0;
  return last === 6 || (f !== last && f !== last - 3);
}));

function solveCube(facelets, maxLength = 22) {
  const root = decode(facelets);
  const twist0 = twistValue(root.co), flip0 = flipValue(root.eo);
  let sliceMask = 0;
  for (let i = 0; i < 12; i++) if (root.ep[i] >= 8) sliceMask |= 1 << i;
  const slice0 = maskIndex[sliceMask];
  const h0 = Math.max(p1TwistSlice[twist0 * N_SLICE + slice0], p1FlipSlice[flip0 * N_SLICE + slice0]);
  const path = new Int8Array(32);
  let used = 0, stopped = false, answer = null;

  function allowed(last, move) {
    const f = (move / 3) | 0;
    return f !== last && f !== last - 3;
  }

  function phase2(cp, ep, sp, depth, remaining, last, d1) {
    if (++used > PER_CUBE_NODES) { stopped = true; return false; }
    const h = Math.max(p2CornerSlice[cp * 24 + sp], p2EdgeSlice[ep * 24 + sp]);
    if (h > remaining) return false;
    if (remaining === 0) {
      if (cp === 0 && ep === 0 && sp === 0) { answer = Array.from(path.subarray(0, d1 + depth)); return true; }
      return false;
    }
    for (const m of phase2Next[last]) {
      const j = PHASE2_INDEX[m];
      path[d1 + depth] = m;
      if (phase2(cpMove[cp * 10 + j], epMove[ep * 10 + j], spMove[sp * 10 + j], depth + 1, remaining - 1, (m / 3) | 0, d1)) return true;
      if (stopped) return false;
    }
    return false;
  }

  function atSubgroup(d1, maxP2) {
    let cp = root.cp.slice(), co = root.co.slice(), ep = root.ep.slice(), eo = root.eo.slice();
    for (let i = 0; i < d1; i++) {
      const move = MOVES[path[i]], ncp = new Uint8Array(8), nco = new Uint8Array(8), nep = new Uint8Array(12), neo = new Uint8Array(12);
      for (let to = 0; to < 8; to++) { ncp[to] = cp[move.cp[to]]; nco[to] = (co[move.cp[to]] + move.co[to]) % 3; }
      for (let to = 0; to < 12; to++) { nep[to] = ep[move.ep[to]]; neo[to] = eo[move.ep[to]] ^ move.eo[to]; }
      cp = ncp; co = nco; ep = nep; eo = neo;
    }
    for (let i = 0; i < 8; i++) if (co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (eo[i] !== 0) return false;
    for (let i = 0; i < 4; i++) if (ep[i + 8] < 8) return false;
    const c = rankPermutation(cp), e = rankPermutation(ep.subarray(0, 8));
    const s = rankPermutation(Uint8Array.from(ep.subarray(8, 12), x => x - 8), 4);
    const last = d1 ? (path[d1 - 1] / 3) | 0 : 6;
    const h = Math.max(p2CornerSlice[c * 24 + s], p2EdgeSlice[e * 24 + s]);
    for (let d2 = h; d2 <= maxP2; d2++) if (phase2(c, e, s, 0, d2, last, d1)) return true;
    return false;
  }

  function phase1(depth, remaining, twist, flip, slice, last, d1, maxP2) {
    if (++used > PER_CUBE_NODES) { stopped = true; return false; }
    const h = Math.max(p1TwistSlice[twist * N_SLICE + slice], p1FlipSlice[flip * N_SLICE + slice]);
    if (h > remaining) return false;
    if (remaining === 0) return h === 0 && atSubgroup(d1, maxP2);
    for (const m of phase1Next[last]) {
      path[depth] = m;
      if (phase1(depth + 1, remaining - 1, twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], (m / 3) | 0, d1, maxP2)) return true;
      if (stopped) return false;
    }
    return false;
  }

  for (let d1 = h0; d1 <= Math.min(PHASE1_DEPTH, maxLength) && !stopped && !answer; d1++) {
    phase1(0, d1, twist0, flip0, slice0, 6, d1, maxLength - d1);
  }
  if (!answer) return '';

  const first = answer;
  const bestLength = first.length;
  for (let total = h0; total < bestLength && !stopped && !answerImproved(); total++) {
    for (let d1 = h0; d1 <= Math.min(PHASE1_DEPTH, total); d1++) {
      const before = answer;
      phase1(0, d1, twist0, flip0, slice0, 6, d1, total - d1);
      if (answer.length < before.length) break;
      if (stopped) break;
    }
  }
  function answerImproved() { return answer.length < bestLength; }
  return answer.map(m => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3]).join(' ');
}

function solveViews(facelets) {
  if (!/^[URFDLB]{54}$/.test(facelets)) throw new Error('cube must contain exactly 54 valid facelets');
  let best = '', bestLength = 23;
  for (const view of AXIS_VIEWS) {
    const candidate = mapSolution(solveCube(rotateFacelets(facelets, view), bestLength - 1), view.inverseFaceMap);
    if (candidate && candidate.split(' ').length < bestLength) { best = candidate; bestLength = candidate.split(' ').length; }
  }
  const inverse = inverseFacelets(facelets);
  for (const view of AXIS_VIEWS) {
    const candidate = invertSolution(mapSolution(solveCube(rotateFacelets(inverse, view), bestLength - 1), view.inverseFaceMap));
    if (candidate && candidate.split(' ').length < bestLength) { best = candidate; bestLength = candidate.split(' ').length; }
  }
  return best;
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(inputDir).sort()) {
  const cube = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  const solution = solveViews(cube);
  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), solution + '\n');
}
