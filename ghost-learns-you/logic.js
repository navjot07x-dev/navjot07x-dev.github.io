/* Ghost Learns You — pure game logic: seeded RNG, maze generation, A*,
   and the behaviour-learning model. No DOM here, so Node tests can import it.
   The "learning" is honest behaviour tracking + prediction, not ML/neural nets. */
(function (global) {
  'use strict';

  // ---------- Seeded RNG (mulberry32) ----------
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function makeRng(seed) {
    let a = (typeof seed === 'string' ? hashSeed(seed) : seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DIRS = [
    { name: 'up', dx: 0, dy: -1 },
    { name: 'right', dx: 1, dy: 0 },
    { name: 'down', dx: 0, dy: 1 },
    { name: 'left', dx: -1, dy: 0 },
  ];
  const DIR_BY_NAME = {};
  DIRS.forEach((d, i) => { d.index = i; DIR_BY_NAME[d.name] = d; });

  // ---------- Maze generation (recursive backtracker + a few loops) ----------
  // Cells carry walls: [up, right, down, left] booleans.
  function generateMaze(cols, rows, rng, loopChance) {
    const cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        cells.push({ x, y, walls: [true, true, true, true], visited: false });
      }
    }
    const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
    const stack = [at(0, 0)];
    at(0, 0).visited = true;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const options = [];
      DIRS.forEach((d) => {
        const n = at(cur.x + d.dx, cur.y + d.dy);
        if (n && !n.visited) options.push({ d, n });
      });
      if (!options.length) { stack.pop(); continue; }
      const { d, n } = options[Math.floor(rng() * options.length)];
      cur.walls[d.index] = false;
      n.walls[(d.index + 2) % 4] = false;
      n.visited = true;
      stack.push(n);
    }
    // Knock down a few extra walls so there are loops/shortcuts to learn.
    const loops = loopChance == null ? 0.08 : loopChance;
    cells.forEach((c) => {
      [1, 2].forEach((di) => { // right, down only (avoid double work)
        const d = DIRS[di];
        const n = at(c.x + d.dx, c.y + d.dy);
        if (n && c.walls[di] && rng() < loops) {
          c.walls[di] = false;
          n.walls[(di + 2) % 4] = false;
        }
      });
    });
    cells.forEach((c) => { delete c.visited; });
    return { cols, rows, cells };
  }

  function cellAt(maze, x, y) {
    if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
    return maze.cells[y * maze.cols + x];
  }
  function neighbors(maze, x, y) {
    const c = cellAt(maze, x, y);
    if (!c) return [];
    const out = [];
    DIRS.forEach((d) => {
      if (!c.walls[d.index]) {
        const n = cellAt(maze, x + d.dx, y + d.dy);
        if (n) out.push({ x: n.x, y: n.y, dir: d });
      }
    });
    return out;
  }
  function canMove(maze, x, y, dirName) {
    const c = cellAt(maze, x, y);
    if (!c) return false;
    return !c.walls[DIR_BY_NAME[dirName].index];
  }

  // ---------- A* (Manhattan heuristic, optimal on this grid) ----------
  function aStar(maze, start, goal) {
    const key = (x, y) => y * maze.cols + x;
    const open = [{ x: start.x, y: start.y, g: 0, f: 0, parent: null }];
    const best = new Map();
    best.set(key(start.x, start.y), open[0]);
    const closed = new Set();
    const h = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);
    open[0].f = h(start.x, start.y);
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0];
      const ck = key(cur.x, cur.y);
      if (closed.has(ck)) continue;
      closed.add(ck);
      if (cur.x === goal.x && cur.y === goal.y) {
        const path = [];
        let n = cur;
        while (n) { path.push({ x: n.x, y: n.y }); n = n.parent; }
        return path.reverse();
      }
      neighbors(maze, cur.x, cur.y).forEach((nb) => {
        const g = cur.g + 1;
        const k = key(nb.x, nb.y);
        const prev = best.get(k);
        if (prev && prev.g <= g) return;
        const node = { x: nb.x, y: nb.y, g, f: g + h(nb.x, nb.y), parent: cur };
        best.set(k, node);
        open.push(node);
      });
    }
    return null; // unreachable
  }

  // BFS distances from a cell (for placing keys/exit far away).
  function distances(maze, start) {
    const dist = new Array(maze.cols * maze.rows).fill(Infinity);
    const q = [{ x: start.x, y: start.y }];
    dist[start.y * maze.cols + start.x] = 0;
    while (q.length) {
      const cur = q.shift();
      const d = dist[cur.y * maze.cols + cur.x];
      neighbors(maze, cur.x, cur.y).forEach((nb) => {
        const k = nb.y * maze.cols + nb.x;
        if (dist[k] === Infinity) { dist[k] = d + 1; q.push(nb); }
      });
    }
    return dist;
  }

  // ---------- Behaviour learning model ----------
  // Tracks: turn choices at intersections, direction usage, and a coarse
  // 4x4 "where do you like to go" map (normalised, so it survives maze size
  // changes and can persist in localStorage). Prediction simulates the
  // player forward, weighting each possible turn by what they've done before.
  function turnKind(fromDir, toDir) {
    if (!fromDir) return 'straight';
    const diff = (DIR_BY_NAME[toDir].index - DIR_BY_NAME[fromDir].index + 4) % 4;
    return ['straight', 'right', 'back', 'left'][diff];
  }

  function createLearner(saved) {
    const model = {
      turns: { straight: 1, left: 1, right: 1, back: 1 }, // Laplace smoothing
      dirs: { up: 1, right: 1, down: 1, left: 1 },
      zones: new Array(16).fill(1), // 4x4 normalised visit map
      observations: 0,
    };
    if (saved && typeof saved === 'object') {
      try {
        // Sanitise: corrupt/tampered saves must never yield NaN/negative stats
        const clean = (v, d) => (typeof v === 'number' && Number.isFinite(v) && v >= 0) ? Math.min(v, 1e6) : d;
        if (saved.turns) Object.keys(model.turns).forEach((k) => { model.turns[k] = clean(saved.turns[k], 1); });
        if (saved.dirs) Object.keys(model.dirs).forEach((k) => { model.dirs[k] = clean(saved.dirs[k], 1); });
        if (Array.isArray(saved.zones) && saved.zones.length === 16) {
          model.zones = saved.zones.map((v) => clean(v, 1));
        }
        model.observations = Math.floor(clean(saved.observations, 0));
      } catch (e) { /* ignore corrupt saves */ }
    }

    function zoneIndex(x, y, cols, rows) {
      const zx = Math.min(3, Math.floor((x / cols) * 4));
      const zy = Math.min(3, Math.floor((y / rows) * 4));
      return zy * 4 + zx;
    }

    return {
      model,
      observeMove(fromDir, toDir, cell, maze) {
        model.turns[turnKind(fromDir, toDir)] += 1;
        model.dirs[toDir] += 1;
        model.zones[zoneIndex(cell.x, cell.y, maze.cols, maze.rows)] += 1;
        model.observations += 1;
      },
      // 0..1 — how much data the ghost has on you.
      confidence() {
        const o = Math.max(0, model.observations || 0);
        return o / (o + 60);
      },
      learningPercent() {
        return Math.max(0, Math.min(100, Math.round(this.confidence() * 100)));
      },
      favouriteTurn() {
        let best = 'straight', bestV = -1;
        Object.keys(model.turns).forEach((k) => {
          if (model.turns[k] > bestV) { bestV = model.turns[k]; best = k; }
        });
        return best;
      },
      favouriteZone() {
        let bi = 0;
        model.zones.forEach((v, i) => { if (v > model.zones[bi]) bi = i; });
        const names = ['top-left', 'top', 'top', 'top-right',
          'left', 'centre', 'centre', 'right',
          'left', 'centre', 'centre', 'right',
          'bottom-left', 'bottom', 'bottom', 'bottom-right'];
        return names[bi];
      },
      // Score a candidate next cell for the simulated player.
      _score(maze, fromDir, nb, goal) {
        let s = 0;
        s += Math.log(model.turns[turnKind(fromDir, nb.dir.name)] + 1) * 1.6;
        s += Math.log(model.dirs[nb.dir.name] + 1) * 0.5;
        s += Math.log(model.zones[zoneIndex(nb.x, nb.y, maze.cols, maze.rows)] + 1) * 0.8;
        if (goal) {
          const d = Math.abs(nb.x - goal.x) + Math.abs(nb.y - goal.y);
          s -= d * 0.35; // players usually head for keys/exit
        }
        return s;
      },
      // Simulate the player `steps` cells ahead. Returns predicted cells.
      predict(maze, pos, dirName, steps, goal) {
        const path = [];
        let cur = { x: pos.x, y: pos.y };
        let dir = dirName;
        const seen = new Set([cur.y * maze.cols + cur.x]);
        for (let i = 0; i < steps; i++) {
          const options = neighbors(maze, cur.x, cur.y);
          if (!options.length) break;
          let best = null, bestS = -Infinity;
          options.forEach((nb) => {
            let s = this._score(maze, dir, nb, goal);
            if (seen.has(nb.y * maze.cols + nb.x)) s -= 2.5; // avoid loops
            if (s > bestS) { bestS = s; best = nb; }
          });
          cur = { x: best.x, y: best.y };
          dir = best.dir.name;
          seen.add(cur.y * maze.cols + cur.x);
          path.push({ x: cur.x, y: cur.y });
        }
        return path;
      },
      serialize() {
        return JSON.parse(JSON.stringify(model));
      },
      reset() {
        model.turns = { straight: 1, left: 1, right: 1, back: 1 };
        model.dirs = { up: 1, right: 1, down: 1, left: 1 };
        model.zones = new Array(16).fill(1);
        model.observations = 0;
      },
    };
  }

  // ---------- Level definitions ----------
  function levelConfig(level) {
    const l = Math.max(1, level);
    return {
      level: l,
      cols: Math.min(11 + l * 2, 25),
      rows: Math.min(9 + l * 2, 21),
      keys: Math.min(1 + Math.floor(l / 2), 4),
      playerSpeed: 5.2, // cells per second
      ghostSpeed: Math.min(3.1 + l * 0.28, 5.6),
      ghostThinkMs: Math.max(650 - l * 60, 220), // replanning interval
      predictSteps: Math.min(2 + l, 9), // how far ahead it predicts
      interceptChance: Math.min(0.25 + l * 0.09, 0.9), // use prediction vs chase
    };
  }

  const api = {
    hashSeed, makeRng, DIRS, DIR_BY_NAME,
    generateMaze, cellAt, neighbors, canMove,
    aStar, distances, turnKind, createLearner, levelConfig,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.GhostLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
