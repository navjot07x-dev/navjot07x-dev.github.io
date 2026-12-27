/* Node tests for Ghost Learns You logic. Run: node tests/logic.test.js */
'use strict';
const assert = require('assert');
const L = require('../logic.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok -', name);
}

test('seeded RNG is deterministic', () => {
  const a = L.makeRng('daily-2026-12-27');
  const b = L.makeRng('daily-2026-12-27');
  for (let i = 0; i < 20; i++) assert.strictEqual(a(), b());
});

test('maze is fully solvable (every cell reachable)', () => {
  for (const [cols, rows] of [[13, 11], [17, 13], [25, 21]]) {
    const maze = L.generateMaze(cols, rows, L.makeRng('maze-' + cols));
    const dist = L.distances(maze, { x: 0, y: 0 });
    assert.ok(dist.every((d) => d !== Infinity), `unreachable cell in ${cols}x${rows}`);
  }
});

test('same seed makes same maze (daily mode)', () => {
  const m1 = L.generateMaze(15, 11, L.makeRng('ghost-daily-2026-12-27'));
  const m2 = L.generateMaze(15, 11, L.makeRng('ghost-daily-2026-12-27'));
  assert.deepStrictEqual(
    m1.cells.map((c) => c.walls.join('')),
    m2.cells.map((c) => c.walls.join(''))
  );
});

test('A* finds optimal path on an open grid', () => {
  // Open 5x5: no interior walls.
  const cells = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    cells.push({
      x, y,
      walls: [y === 0, x === 4, y === 4, x === 0],
    });
  }
  const maze = { cols: 5, rows: 5, cells };
  const path = L.aStar(maze, { x: 0, y: 0 }, { x: 4, y: 4 });
  assert.strictEqual(path.length - 1, 8, 'Manhattan distance is 8');
});

test('A* path respects walls and reaches goal in a maze', () => {
  const maze = L.generateMaze(17, 13, L.makeRng('astar-check'));
  const path = L.aStar(maze, { x: 0, y: 0 }, { x: 16, y: 12 });
  assert.ok(path && path.length > 1);
  assert.deepStrictEqual(path[path.length - 1], { x: 16, y: 12 });
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    assert.strictEqual(Math.abs(dx) + Math.abs(dy), 1, 'steps are adjacent');
    const dir = L.DIRS.find((d) => d.dx === dx && d.dy === dy);
    assert.ok(L.canMove(maze, path[i - 1].x, path[i - 1].y, dir.name), 'no wall clipping');
  }
  // Optimal: length equals BFS distance.
  const dist = L.distances(maze, { x: 0, y: 0 });
  assert.strictEqual(path.length - 1, dist[12 * 17 + 16]);
});

test('learning model records behaviour and confidence grows', () => {
  const maze = L.generateMaze(13, 11, L.makeRng('learn'));
  const learner = L.createLearner();
  assert.strictEqual(learner.learningPercent(), 0);
  // Player always turns left.
  for (let i = 0; i < 40; i++) {
    learner.observeMove('up', 'left', { x: 2, y: 2 }, maze);
  }
  assert.strictEqual(learner.favouriteTurn(), 'left');
  assert.ok(learner.learningPercent() > 30, 'confidence grew: ' + learner.learningPercent());
  assert.ok(learner.favouriteZone().includes('left') || learner.favouriteZone().includes('top'));
});

test('prediction changes after training (ghost really adapts)', () => {
  // Open room, player heading up; untrained vs left-trained prediction.
  const cells = [];
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    cells.push({ x, y, walls: [y === 0, x === 8, y === 8, x === 0] });
  }
  const maze = { cols: 9, rows: 9, cells };
  const fresh = L.createLearner();
  const before = fresh.predict(maze, { x: 4, y: 4 }, 'up', 4, null);
  const trained = L.createLearner();
  for (let i = 0; i < 60; i++) trained.observeMove('up', 'left', { x: 1, y: 4 }, maze);
  const after = trained.predict(maze, { x: 4, y: 4 }, 'up', 4, null);
  assert.notDeepStrictEqual(after, before, 'trained prediction should differ');
  assert.ok(after[0].x < 4, 'left-trained ghost predicts player turning left first');
  assert.ok(before[0].x >= 4, 'untrained ghost does not predict a left turn');
});

test('learner serialize/reset round-trip', () => {
  const maze = L.generateMaze(11, 9, L.makeRng('ser'));
  const a = L.createLearner();
  for (let i = 0; i < 10; i++) a.observeMove('right', 'down', { x: 5, y: 5 }, maze);
  const b = L.createLearner(a.serialize());
  assert.strictEqual(b.favouriteTurn(), a.favouriteTurn());
  assert.strictEqual(b.learningPercent(), a.learningPercent());
  b.reset();
  assert.strictEqual(b.learningPercent(), 0);
});

test('level config scales difficulty fairly', () => {
  const l1 = L.levelConfig(1);
  const l5 = L.levelConfig(5);
  assert.ok(l1.ghostSpeed < l1.playerSpeed, 'ghost slower than player on level 1');
  assert.ok(l5.ghostSpeed > l1.ghostSpeed, 'ghost faster later');
  assert.ok(l5.cols > l1.cols && l5.predictSteps > l1.predictSteps);
  assert.ok(l5.interceptChance > l1.interceptChance);
});

/* Balance simulation: a naive bot (BFS to nearest key, then exit, with
   occasional random detours) vs the ghost (A* chase + prediction intercept),
   discrete steps scaled by speed ratio. Ghost must catch the bot sometimes;
   the bot must sometimes finish level 1. */
test('balance: ghost catches naive bot sometimes, bot can win level 1', () => {
  const cfg = L.levelConfig(1);
  let catches = 0, wins = 0, runs = 0;
  for (let seed = 0; seed < 40; seed++) {
    const rng = L.makeRng('balance-' + seed);
    const maze = L.generateMaze(cfg.cols, cfg.rows, rng);
    const start = { x: 0, y: 0 };
    const dist = L.distances(maze, start);
    let exit = start, bestD = -1;
    maze.cells.forEach((c) => {
      const d = dist[c.y * cfg.cols + c.x];
      if (d > bestD) { bestD = d; exit = { x: c.x, y: c.y }; }
    });
    const keys = [];
    const sorted = maze.cells.slice().sort(
      (a, b) => dist[b.y * cfg.cols + b.x] - dist[a.y * cfg.cols + a.x]);
    for (const c of sorted) {
      if (keys.length >= cfg.keys) break;
      if (c.x === exit.x && c.y === exit.y) continue;
      if (keys.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 5)) continue;
      keys.push({ x: c.x, y: c.y });
    }
    let player = { ...start };
    let ghost = { x: cfg.cols - 1, y: 0 };
    let playerDir = 'right';
    const learner = L.createLearner();
    const remaining = keys.slice();
    let ghostAcc = 0;
    let outcome = 'timeout';
    for (let step = 0; step < 600; step++) {
      // Bot: head to nearest key or exit, 15% random neighbour (naive).
      const targets = remaining.length ? remaining : [exit];
      let goal = targets[0], goalPath = null;
      targets.forEach((t) => {
        const p = L.aStar(maze, player, t);
        if (p && (!goalPath || p.length < goalPath.length)) { goalPath = p; goal = t; }
      });
      let next = goalPath && goalPath[1];
      if (rng() < 0.15) {
        const opts = L.neighbors(maze, player.x, player.y);
        next = opts[Math.floor(rng() * opts.length)];
      }
      if (next) {
        const dir = L.DIRS.find((d) => d.dx === next.x - player.x && d.dy === next.y - player.y);
        learner.observeMove(playerDir, dir.name, next, maze);
        playerDir = dir.name;
        player = { x: next.x, y: next.y };
      }
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (remaining[i].x === player.x && remaining[i].y === player.y) remaining.splice(i, 1);
      }
      if (!remaining.length && player.x === exit.x && player.y === exit.y) { outcome = 'win'; break; }
      // Ghost moves at speed ratio, replans with prediction intercept.
      ghostAcc += cfg.ghostSpeed / cfg.playerSpeed;
      while (ghostAcc >= 1) {
        ghostAcc -= 1;
        let target = player;
        if (rng() < cfg.interceptChance) {
          const pred = learner.predict(maze, player, playerDir, cfg.predictSteps, goal);
          if (pred.length) target = pred[pred.length - 1];
        }
        const gp = L.aStar(maze, ghost, target);
        if (gp && gp[1]) ghost = { x: gp[1].x, y: gp[1].y };
        if (ghost.x === player.x && ghost.y === player.y) { outcome = 'caught'; break; }
      }
      if (outcome === 'caught') break;
      if (ghost.x === player.x && ghost.y === player.y) { outcome = 'caught'; break; }
    }
    runs++;
    if (outcome === 'caught') catches++;
    if (outcome === 'win') wins++;
  }
  console.log(`  balance over ${runs} runs: bot wins ${wins}, caught ${catches}`);
  assert.ok(catches > 0, 'ghost should catch a naive bot at least sometimes');
  assert.ok(wins > 0, 'bot should be able to win level 1 at least sometimes');
});

test('A* returns null when goal is walled off, [start] when start is goal', () => {
  const cells = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    cells.push({ x, y, walls: [true, true, true, true] });
  }
  const maze = { cols: 3, rows: 3, cells };
  assert.strictEqual(L.aStar(maze, { x: 0, y: 0 }, { x: 2, y: 2 }), null);
  assert.deepStrictEqual(L.aStar(maze, { x: 1, y: 1 }, { x: 1, y: 1 }), [{ x: 1, y: 1 }]);
  assert.deepStrictEqual(L.neighbors(maze, 1, 1), []);
  assert.strictEqual(L.canMove(maze, 1, 1, 'up'), false);
  assert.strictEqual(L.canMove(maze, -1, 0, 'right'), false);
});

test('level config caps hold at very high levels', () => {
  const l100 = L.levelConfig(100);
  assert.strictEqual(l100.cols, 25);
  assert.strictEqual(l100.rows, 21);
  assert.strictEqual(l100.keys, 4);
  assert.ok(l100.ghostSpeed <= 5.6 && l100.ghostThinkMs >= 220);
  assert.ok(l100.predictSteps <= 9 && l100.interceptChance <= 0.9);
});

test('prediction returns at most `steps` adjacent cells', () => {
  const maze = L.generateMaze(13, 11, L.makeRng('pred-len'));
  const learner = L.createLearner();
  const path = learner.predict(maze, { x: 0, y: 0 }, 'right', 5, { x: 12, y: 10 });
  assert.ok(path.length <= 5);
  let prev = { x: 0, y: 0 };
  path.forEach((c) => {
    assert.strictEqual(Math.abs(c.x - prev.x) + Math.abs(c.y - prev.y), 1);
    prev = c;
  });
});

test('corrupt learner saves are sanitised (no NaN crash in predict)', () => {
  const maze = L.generateMaze(13, 11, L.makeRng('corrupt'));
  const bad = L.createLearner({
    turns: { left: 'x', straight: null },
    dirs: { up: -100 },
    zones: new Array(16).fill(null),
    observations: -5,
  });
  assert.ok(bad.learningPercent() >= 0 && bad.learningPercent() <= 100,
    'percent in range, got ' + bad.learningPercent());
  const path = bad.predict(maze, { x: 0, y: 0 }, 'right', 3, { x: 12, y: 10 });
  assert.ok(Array.isArray(path) && path.length > 0, 'predict survives corrupt save');
});

console.log(`\nAll ${passed} tests passed.`);
