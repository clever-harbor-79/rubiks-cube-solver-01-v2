// Rubik's Cube solver — Kociemba two-phase algorithm, implemented from scratch.
// No dependencies. Node's built-in modules only.
// Search budgets are counted in nodes (never wall-clock), so runs are deterministic.

const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------------
// Cubie-level cube definition (Kociemba conventions).
// Corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
// Edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR, 9 FL, 10 BL, 11 BR
// Faces:   0 U, 1 R, 2 F, 3 D, 4 L, 5 B ; move index = face*3 + (power-1), power in 1..3
// ---------------------------------------------------------------------------

const MOVE_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7], // U
  [4, 1, 2, 0, 7, 5, 6, 3], // R
  [1, 5, 2, 3, 0, 4, 6, 7], // F
  [0, 1, 2, 3, 5, 6, 7, 4], // D
  [0, 2, 6, 3, 4, 1, 5, 7], // L
  [0, 1, 3, 7, 4, 5, 2, 6], // B
];
const MOVE_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const MOVE_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], // U
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], // R
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], // F
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], // D
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], // L
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], // B
];
const MOVE_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// 18 moves as cubie permutations (quarter turn applied `power` times).
const M18_CP = [], M18_CO = [], M18_EP = [], M18_EO = [];
for (let f = 0; f < 6; f++) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7], co = [0, 0, 0, 0, 0, 0, 0, 0];
  let ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo = new Array(12).fill(0);
  for (let p = 0; p < 3; p++) {
    const ncp = new Array(8), nco = new Array(8), nep = new Array(12), neo = new Array(12);
    for (let i = 0; i < 8; i++) { ncp[i] = cp[MOVE_CP[f][i]]; nco[i] = (co[MOVE_CP[f][i]] + MOVE_CO[f][i]) % 3; }
    for (let i = 0; i < 12; i++) { nep[i] = ep[MOVE_EP[f][i]]; neo[i] = (eo[MOVE_EP[f][i]] + MOVE_EO[f][i]) % 2; }
    cp = ncp; co = nco; ep = nep; eo = neo;
    M18_CP.push(cp); M18_CO.push(co); M18_EP.push(ep); M18_EO.push(eo);
  }
}
const FACE_OF_MOVE = m => (m / 3) | 0;
const AXIS_OF_FACE = [0, 1, 2, 0, 1, 2]; // U/D=0, R/L=1, F/B=2
// Inverse of move m: same face, power 1<->3, 2<->2.
const INV_MOVE_TABLE = [];
for (let m = 0; m < 18; m++) { const f = FACE_OF_MOVE(m), p = m % 3; INV_MOVE_TABLE.push(f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1)); }

// G1 (phase-2) moves: U,U2,U', D,D2,D', R2, F2, L2, B2
const G1_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
const G1_INDEX = new Array(18).fill(-1);
G1_MOVES.forEach((m, i) => { G1_INDEX[m] = i; });

// ---------------------------------------------------------------------------
// Facelet <-> cubie (Kociemba facelet order: U1..U9,R1..R9,F1..F9,D1..D9,L1..L9,B1..B9)
// ---------------------------------------------------------------------------
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];
const EDGE_COLOR = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'], ['D', 'R'], ['D', 'F'],
  ['D', 'L'], ['D', 'B'], ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];
const FACE_LETTER = ['U', 'R', 'F', 'D', 'L', 'B'];
const FACE_OF_INDEX = i => FACE_LETTER[(i / 9) | 0];

function faceletToCubie(s) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    // Orientation = slot where this position's U/D-coloured sticker sits.
    let ori = 0;
    for (let j = 0; j < 3; j++) {
      const col = s[CORNER_FACELET[i][j]];
      if (col === 'U' || col === 'D') { ori = j; break; }
    }
    const c1 = s[CORNER_FACELET[i][ori]];
    const c2 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const c3 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    for (let c = 0; c < 8; c++) {
      if (CORNER_COLOR[c][0] === c1 && CORNER_COLOR[c][1] === c2 && CORNER_COLOR[c][2] === c3) { cp[i] = c; break; }
    }
    co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let found = -1, ori = 0;
    for (let c = 0; c < 12; c++) {
      if (EDGE_COLOR[c][0] === a && EDGE_COLOR[c][1] === b) { found = c; ori = 0; break; }
      if (EDGE_COLOR[c][0] === b && EDGE_COLOR[c][1] === a) { found = c; ori = 1; break; }
    }
    ep[i] = found; eo[i] = ori;
  }
  return { cp, co, ep, eo };
}

function cubieToFacelet(cube) {
  const out = new Array(54);
  for (let f = 0; f < 6; f++) out[f * 9 + 4] = FACE_LETTER[f]; // centers never move
  for (let i = 0; i < 8; i++) {
    const c = cube.cp[i], o = cube.co[i];
    for (let j = 0; j < 3; j++) out[CORNER_FACELET[i][(j + o) % 3]] = CORNER_COLOR[c][j];
  }
  for (let i = 0; i < 12; i++) {
    const c = cube.ep[i], o = cube.eo[i];
    out[EDGE_FACELET[i][o]] = EDGE_COLOR[c][0];
    out[EDGE_FACELET[i][1 - o]] = EDGE_COLOR[c][1];
  }
  return out.join('');
}

function applyMove(cube, m) {
  const { cp, co, ep, eo } = cube;
  const ncp = new Array(8), nco = new Array(8), nep = new Array(12), neo = new Array(12);
  const mcp = M18_CP[m], mco = M18_CO[m], mep = M18_EP[m], meo = M18_EO[m];
  for (let i = 0; i < 8; i++) { ncp[i] = cp[mcp[i]]; nco[i] = (co[mcp[i]] + mco[i]) % 3; }
  for (let i = 0; i < 12; i++) { nep[i] = ep[mep[i]]; neo[i] = (eo[mep[i]] + meo[i]) % 2; }
  cube.cp = ncp; cube.co = nco; cube.ep = nep; cube.eo = neo;
}

function cloneCube(c) { return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; }

// Allocation-free move application (uses caller-provided scratch), for search.
function applyMut(cube, m, T) {
  const { cp, co, ep, eo } = cube;
  const mcp = M18_CP[m], mco = M18_CO[m], mep = M18_EP[m], meo = M18_EO[m];
  for (let i = 0; i < 8; i++) { T.cp[i] = cp[mcp[i]]; T.co[i] = (co[mcp[i]] + mco[i]) % 3; }
  for (let i = 0; i < 12; i++) { T.ep[i] = ep[mep[i]]; T.eo[i] = (eo[mep[i]] + meo[i]) % 2; }
  for (let i = 0; i < 8; i++) { cp[i] = T.cp[i]; co[i] = T.co[i]; }
  for (let i = 0; i < 12; i++) { ep[i] = T.ep[i]; eo[i] = T.eo[i]; }
}

function invertCube(c) {
  const cpI = new Array(8), epI = new Array(12);
  for (let i = 0; i < 8; i++) cpI[c.cp[i]] = i;
  for (let i = 0; i < 12; i++) epI[c.ep[i]] = i;
  const out = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
  for (let i = 0; i < 8; i++) { out.cp[i] = cpI[i]; out.co[i] = (3 - c.co[cpI[i]]) % 3; }
  for (let i = 0; i < 12; i++) { out.ep[i] = epI[i]; out.eo[i] = c.eo[epI[i]]; }
  return out;
}

// ---------------------------------------------------------------------------
// Coordinates
// ---------------------------------------------------------------------------
function nCk(n, k) {
  if (k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1);
  return r;
}
function twistEncode(co) { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; }
function twistDecode(v) {
  const co = new Array(8); let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; v = (v - co[i]) / 3; s += co[i]; }
  co[7] = (3 - (s % 3)) % 3; return co;
}
function flipEncode(eo) { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; }
function flipDecode(v) {
  const eo = new Array(12); let s = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v % 2; v = (v - eo[i]) / 2; s += eo[i]; }
  eo[11] = (2 - (s % 2)) % 2; return eo;
}
function sliceEncode(ep) {
  const p = [];
  for (let j = 0; j < 12; j++) if (ep[j] >= 8) p.push(j);
  return nCk(p[3], 4) + nCk(p[2], 3) + nCk(p[1], 2) + nCk(p[0], 1);
}
function sliceDecode(v) {
  const pos = new Array(4);
  for (let k = 3; k >= 0; k--) {
    let p = k;
    while (nCk(p + 1, k + 1) <= v) p++;
    pos[k] = p; v -= nCk(p, k + 1);
  }
  const ep = new Array(12); let si = 0, ni = 0;
  const isPos = new Set(pos);
  for (let j = 0; j < 12; j++) ep[j] = isPos.has(j) ? 8 + (si++) : (ni++);
  return ep;
}
function permEncode8(p) { // p: permutation of 0..7 -> 0..40319 (Lehmer)
  let v = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (p[j] < p[i]) c++;
    v = v * (8 - i) + c;
  }
  return v;
}
function permDecode8(v) {
  const leh = new Array(8);
  for (let i = 7; i >= 0; i--) { leh[i] = v % (8 - i); v = (v - leh[i]) / (8 - i); }
  const avail = [0, 1, 2, 3, 4, 5, 6, 7], p = new Array(8);
  for (let i = 0; i < 8; i++) { p[i] = avail[leh[i]]; avail.splice(leh[i], 1); }
  return p;
}
// NB: with this combination ranking, the solved cube's slice coordinate is 494,
// not 0. All phase-1 targets and BFS roots must use SLICE_HOME.
const SLICE_HOME = 494;
function slicePermEncode(ep) { // ep[8..11] hold values 8..11 in some order -> 0..23
  const p = [ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8];
  let v = 0;
  for (let i = 0; i < 4; i++) {
    let c = 0;
    for (let j = i + 1; j < 4; j++) if (p[j] < p[i]) c++;
    v = v * (4 - i) + c;
  }
  return v;
}
function slicePermDecode(v) {
  const leh = new Array(4);
  for (let i = 3; i >= 0; i--) { leh[i] = v % (4 - i); v = (v - leh[i]) / (4 - i); }
  const avail = [0, 1, 2, 3], ep = [0, 1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0];
  for (let i = 0; i < 4; i++) { ep[8 + i] = 8 + avail[leh[i]]; avail.splice(leh[i], 1); }
  return ep;
}

// ---------------------------------------------------------------------------
// Move tables for coordinates + pruning tables (generated at startup)
// ---------------------------------------------------------------------------
const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM = 40320, N_SLICEPERM = 24;
let twistMove, flipMove, sliceMove, cpermMove, epermMove, slicePermMove;
let pruneTS, pruneFS, pruneCP, pruneEP;
let tablesReady = false;

function buildTables() {
  if (tablesReady) return;
  twistMove = new Uint16Array(N_TWIST * 18);
  for (let t = 0; t < N_TWIST; t++) {
    const co = twistDecode(t);
    for (let m = 0; m < 18; m++) {
      const mcp = M18_CP[m], mco = M18_CO[m], nco = new Array(8);
      for (let i = 0; i < 8; i++) nco[i] = (co[mcp[i]] + mco[i]) % 3;
      twistMove[t * 18 + m] = twistEncode(nco);
    }
  }
  flipMove = new Uint16Array(N_FLIP * 18);
  for (let t = 0; t < N_FLIP; t++) {
    const eo = flipDecode(t);
    for (let m = 0; m < 18; m++) {
      const mep = M18_EP[m], meo = M18_EO[m], neo = new Array(12);
      for (let i = 0; i < 12; i++) neo[i] = (eo[mep[i]] + meo[i]) % 2;
      flipMove[t * 18 + m] = flipEncode(neo);
    }
  }
  sliceMove = new Uint16Array(N_SLICE * 18);
  for (let t = 0; t < N_SLICE; t++) {
    const ep = sliceDecode(t);
    for (let m = 0; m < 18; m++) {
      const mep = M18_EP[m], nep = new Array(12);
      for (let i = 0; i < 12; i++) nep[i] = ep[mep[i]];
      sliceMove[t * 18 + m] = sliceEncode(nep);
    }
  }
  cpermMove = new Uint16Array(N_PERM * 10);
  for (let t = 0; t < N_PERM; t++) {
    const cp = permDecode8(t);
    for (let gi = 0; gi < 10; gi++) {
      const mcp = M18_CP[G1_MOVES[gi]], ncp = new Array(8);
      for (let i = 0; i < 8; i++) ncp[i] = cp[mcp[i]];
      cpermMove[t * 10 + gi] = permEncode8(ncp);
    }
  }
  epermMove = new Uint16Array(N_PERM * 10);
  for (let t = 0; t < N_PERM; t++) {
    const p8 = permDecode8(t);
    const ep = p8.concat([8, 9, 10, 11]);
    for (let gi = 0; gi < 10; gi++) {
      const mep = M18_EP[G1_MOVES[gi]], nep = new Array(12);
      for (let i = 0; i < 12; i++) nep[i] = ep[mep[i]];
      epermMove[t * 10 + gi] = permEncode8(nep.slice(0, 8));
    }
  }
  slicePermMove = new Uint8Array(N_SLICEPERM * 10);
  for (let t = 0; t < N_SLICEPERM; t++) {
    const ep = slicePermDecode(t);
    for (let gi = 0; gi < 10; gi++) {
      const mep = M18_EP[G1_MOVES[gi]], nep = new Array(12);
      for (let i = 0; i < 12; i++) nep[i] = ep[mep[i]];
      slicePermMove[t * 10 + gi] = slicePermEncode(nep);
    }
  }
  // Pruning tables via BFS.
  function bfs(size, start, expand) {
    const dist = new Uint8Array(size).fill(0xff);
    dist[start] = 0;
    const queue = new Int32Array(size);
    let qh = 0, qt = 0;
    queue[qt++] = start;
    while (qh < qt) {
      const cur = queue[qh++];
      const d = dist[cur] + 1;
      expand(cur, (nxt) => { if (dist[nxt] === 0xff) { dist[nxt] = d; queue[qt++] = nxt; } });
    }
    return dist;
  }
  pruneTS = bfs(N_TWIST * N_SLICE, SLICE_HOME, (cur, emit) => {
    const tw = (cur / N_SLICE) | 0, sl = cur % N_SLICE;
    for (let m = 0; m < 18; m++) emit(twistMove[tw * 18 + m] * N_SLICE + sliceMove[sl * 18 + m]);
  });
  pruneFS = bfs(N_FLIP * N_SLICE, SLICE_HOME, (cur, emit) => {
    const fl = (cur / N_SLICE) | 0, sl = cur % N_SLICE;
    for (let m = 0; m < 18; m++) emit(flipMove[fl * 18 + m] * N_SLICE + sliceMove[sl * 18 + m]);
  });
  pruneCP = bfs(N_PERM * N_SLICEPERM, 0, (cur, emit) => {
    const cp = (cur / N_SLICEPERM) | 0, sp = cur % N_SLICEPERM;
    for (let gi = 0; gi < 10; gi++) emit(cpermMove[cp * 10 + gi] * N_SLICEPERM + slicePermMove[sp * 10 + gi]);
  });
  pruneEP = bfs(N_PERM * N_SLICEPERM, 0, (cur, emit) => {
    const ep = (cur / N_SLICEPERM) | 0, sp = cur % N_SLICEPERM;
    for (let gi = 0; gi < 10; gi++) emit(epermMove[ep * 10 + gi] * N_SLICEPERM + slicePermMove[sp * 10 + gi]);
  });
  tablesReady = true;
}

// ---------------------------------------------------------------------------
// Two-phase search. Budgets are node counts: fully deterministic.
// ---------------------------------------------------------------------------
const MOVE_NAME = [];
for (let f = 0; f < 6; f++) for (let p = 0; p < 3; p++) MOVE_NAME.push(FACE_LETTER[f] + (p === 0 ? '' : p === 1 ? '2' : "'"));

function mergeSeq(p1, p2) {
  // Concatenate, merging a same-face seam (e.g. ...R + R2... -> ...R').
  const out = p1.slice();
  let start = 0;
  if (out.length && p2.length) {
    const a = out[out.length - 1], b = p2[0];
    if (FACE_OF_MOVE(a) === FACE_OF_MOVE(b)) {
      const tot = (((a % 3) + 1) + ((b % 3) + 1)) % 4;
      out.pop();
      if (tot !== 0) out.push(FACE_OF_MOVE(a) * 3 + (tot - 1));
      start = 1;
    }
  }
  for (let i = start; i < p2.length; i++) out.push(p2[i]);
  return out;
}

class Solver {
  // ctx (shared across variants) holds the incumbent: { best, bestLen }.
  constructor(cube, nodeBudget, ctx) {
    this.cube = cube;
    this.budget = nodeBudget;
    this.nodes = 0;
    this.ctx = ctx;
    this.p1path = [];
    this.stopAtFirst = false;
    this.callCap = Infinity; // per-phase-2-call node sub-budget
    this.hardStop = nodeBudget;
    // working cubie state along the phase-1 path
    this.w = cloneCube(cube);
    this.scratch = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
  }
  // Phase 2 IDA* from the current working cubie (which is in G1).
  phase2(limit) {
    const w = this.w;
    const cp0 = permEncode8(w.cp);
    const ep0 = permEncode8(w.ep.slice(0, 8));
    const sp0 = slicePermEncode(w.ep);
    const lb = Math.max(pruneCP[cp0 * 24 + sp0], pruneEP[ep0 * 24 + sp0]);
    if (lb > limit) return false;
    this.hardStop = Math.min(this.budget, this.nodes + this.callCap);
    const path = [];
    const self = this;
    let found = false;
    function dfs(cp, ep, sp, depth, lastFace) {
      if (found || self.nodes > self.hardStop) return;
      if (depth === 0) { if (cp === 0 && ep === 0 && sp === 0) found = true; return; }
      self.nodes++;
      const h = Math.max(pruneCP[cp * 24 + sp], pruneEP[ep * 24 + sp]);
      if (h > depth) return;
      for (let gi = 0; gi < 10; gi++) {
        const m = G1_MOVES[gi], f = FACE_OF_MOVE(m);
        if (f === lastFace) continue;
        path.push(m);
        dfs(cpermMove[cp * 10 + gi], epermMove[ep * 10 + gi], slicePermMove[sp * 10 + gi], depth - 1, f);
        if (found) return;
        path.pop();
        if (self.nodes > self.hardStop) return;
      }
    }
    for (let d = lb; d <= limit; d++) {
      path.length = 0;
      dfs(cp0, ep0, sp0, d, -1);
      if (found) {
        const merged = mergeSeq(this.p1path, path.slice());
        if (merged.length < this.ctx.bestLen) { this.ctx.bestLen = merged.length; this.ctx.best = merged; }
        return true;
      }
      if (this.nodes > this.hardStop) return false;
    }
    return false;
  }
  // Enumerate phase-1 solutions of exact depth d1 (IDA*), completing each with phase 2.
  // Phase-2 length limit for an endpoint at depth d1 is limitBase - d1.
  phase1Depth(d1, limitBase) {
    const cube = this.cube;
    const tw0 = twistEncode(cube.co), fl0 = flipEncode(cube.eo), sl0 = sliceEncode(cube.ep);
    const self = this;
    const w = this.w;
    function dfs(tw, fl, sl, depth, lastFace) {
      if (self.nodes > self.budget) return;
      if (self.stopAtFirst && self.ctx.best) return;
      if (depth === 0) {
        if (tw === 0 && fl === 0 && sl === SLICE_HOME) {
          const lim = limitBase - self.p1path.length;
          if (lim >= 0) self.phase2(lim);
        }
        return;
      }
      self.nodes++;
      const h = Math.max(pruneTS[tw * N_SLICE + sl], pruneFS[fl * N_SLICE + sl]);
      if (h > depth) return;
      for (let m = 0; m < 18; m++) {
        const f = FACE_OF_MOVE(m);
        if (f === lastFace) continue;
        if (lastFace >= 0 && AXIS_OF_FACE[f] === AXIS_OF_FACE[lastFace] && f < lastFace) continue;
        applyMut(w, m, self.scratch);
        self.p1path.push(m);
        dfs(twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m], depth - 1, f);
        self.p1path.pop();
        applyMut(w, INV_MOVE_TABLE[m], self.scratch);
        if (self.nodes > self.budget) return;
        if (self.stopAtFirst && self.ctx.best) return;
      }
    }
    dfs(tw0, fl0, sl0, d1, -1);
  }
  lb1() {
    const cube = this.cube;
    return Math.max(
      pruneTS[twistEncode(cube.co) * N_SLICE + sliceEncode(cube.ep)],
      pruneFS[flipEncode(cube.eo) * N_SLICE + sliceEncode(cube.ep)]);
  }
  // Main sweep: phase-1 depths up to 11; the phase-2 limit base is the
  // incumbent-1 once one exists, else firstCap (a "good enough" total).
  // Sweeps repeat while the incumbent keeps improving and budget remains.
  solve(firstCap) {
    const start = this.lb1();
    for (let sweep = 0; sweep < 4; sweep++) {
      const before = this.ctx.bestLen;
      const maxD1 = sweep === 0 ? 11 : 12;
      for (let d1 = start; d1 <= maxD1; d1++) {
        const base = this.ctx.bestLen === Infinity ? firstCap : this.ctx.bestLen - 1;
        this.phase1Depth(d1, base);
        if (this.nodes > this.budget) return;
      }
      if (this.ctx.bestLen === before) break; // no improvement this sweep
      if (this.nodes > this.budget) return;
    }
  }
  // Last-resort pass: stop at the first complete solution, generous limits.
  solveFallback() {
    this.stopAtFirst = true;
    this.callCap = Infinity;
    const start = this.lb1();
    for (let d1 = start; d1 <= 14 && !this.ctx.best; d1++) {
      this.phase1Depth(d1, 26);
      if (this.nodes > this.budget) break;
    }
    this.stopAtFirst = false;
  }
}

function solveCube(facelets, budgetPerVariant, pool) {
  buildTables();
  const cube = faceletToCubie(facelets);
  const ctx = { best: null, bestLen: Infinity };
  const take = (s) => { if (pool) pool.left -= s.nodes; };
  const effBudget = () => pool ? Math.max(0, Math.min(budgetPerVariant, pool.left)) : budgetPerVariant;
  const polish = (c, cx) => {
    // After a fallback produced the first solution, sweep once more to shorten it.
    if (effBudget() <= 0) return;
    const sp = new Solver(c, effBudget(), cx);
    sp.callCap = 2000000;
    sp.solve(20);
    take(sp);
  };
  const runVariant = (c) => {
    const s = new Solver(c, effBudget(), ctx);
    s.callCap = 2000000;
    s.solve(20);
    take(s);
    if (!ctx.best && effBudget() > 0) {
      const sf = new Solver(c, effBudget(), ctx);
      sf.solveFallback();
      take(sf);
      if (ctx.best) polish(c, ctx);
    }
    return s;
  };
  // Variant 1: the cube as given (solutions recorded directly).
  runVariant(cube);
  // Variant 2: the inverse cube; its solutions must be inverted back, so it
  // runs under its own ctx and is converted before merging.
  if (ctx.bestLen > 16 && effBudget() > 0) {
    const inv = invertCube(cube);
    const ctx2 = { best: null, bestLen: Infinity };
    const s2 = new Solver(inv, effBudget(), ctx2);
    s2.callCap = 2000000;
    s2.solve(20);
    take(s2);
    if (!ctx2.best && effBudget() > 0) {
      const sf2 = new Solver(inv, effBudget(), ctx2);
      sf2.solveFallback();
      take(sf2);
      if (ctx2.best) polish(inv, ctx2);
    }
    if (ctx2.best) {
      const back = ctx2.best.slice().reverse().map(m => INV_MOVE_TABLE[m]);
      if (back.length < ctx.bestLen) { ctx.best = back; ctx.bestLen = back.length; }
    }
  }
  return ctx.best;
}

// ---------------------------------------------------------------------------
// Entry point: /input/<id>/cube.txt -> /output/<id>/solution.txt
// Optional argv overrides for local testing: node main.ts [inputDir] [outputDir] [budget]
// ---------------------------------------------------------------------------
function main() {
  const inDir = process.argv[2] || '/input';
  const outDir = process.argv[3] || '/output';
  const budget = process.argv[4] ? parseInt(process.argv[4], 10) : 5000000;
  buildTables();
  let ids = [];
  try { ids = fs.readdirSync(inDir).sort(); } catch (e) { ids = []; }
  if (!ids.length) for (let i = 1; i <= 10; i++) ids.push('i' + String(i).padStart(3, '0'));
  // One shared node pool for the whole set: unused budget rolls to later cubes.
  const pool = { left: budget * 2 * Math.max(ids.length, 1) };
  for (const id of ids) {
    const cubeFile = path.join(inDir, id, 'cube.txt');
    let facelets;
    try { facelets = fs.readFileSync(cubeFile, 'utf8').trim(); } catch (e) { continue; }
    const sol = solveCube(facelets, budget, pool);
    const outPath = path.join(outDir, id);
    fs.mkdirSync(outPath, { recursive: true });
    const text = sol ? sol.map(m => MOVE_NAME[m]).join(' ') + '\n' : '';
    fs.writeFileSync(path.join(outPath, 'solution.txt'), text, 'utf8');
  }
}

if (require.main === module) main();

module.exports = {
  faceletToCubie, cubieToFacelet, applyMove, cloneCube, invertCube,
  solveCube, buildTables, MOVE_NAME, INV_MOVE_TABLE, Solver,
  twistEncode, flipEncode, sliceEncode, permEncode8, slicePermEncode,
  tables: () => ({ twistMove, flipMove, sliceMove, cpermMove, epermMove, slicePermMove, pruneTS, pruneFS, pruneCP, pruneEP }),
};
