import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { execute } from '../dist/worker/execute.js';
import { hasPossibleFive } from '../dist/gomoku/gomoku-draw.js';

const type = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).name.replace('@perabel/', '').replace('-server', '');
const boardGame = !['gomoku', 'poker'].includes(type);
export function room() {
  return { id: 'match-room', roomCode: '123456', name: 'test', hostId: 'a', maxPlayer: 8,
    chat: [], players: ['a', 'b'], spectatorIds: ['watcher'], status: 'watting',
    readyPlayerIds: [], gameType: type, poker: null, boardSize: type === 'go' ? 9 : 15,
    gomokuTurnSeconds: 60, gomokuAllowUndo: true, gomokuForbidDoubleThree: true };
}
export function request(snapshot, operation, actor = 'a', data) {
  return { version: 1, gameType: type, room: snapshot, operation, actor, data };
}
function move(snapshot, actor, changes = {}) {
  const g = snapshot.gomoku ?? snapshot.boardGame ?? snapshot.poker;
  return request(snapshot, type === 'gomoku' ? 'gomokuMove' : boardGame ? 'boardMove' : 'pokerAction', actor,
    { id: g.id, moveNumber: g.moves?.length, ...(type === 'gomoku' ? { x: 0, y: 0 } : boardGame ? g.legalMoves[0] : { action: 'fold' }), ...changes });
}

test('starts only its own game and never mutates the input snapshot', () => {
  const initial = room(), before = structuredClone(initial);
  const started = execute(request(initial, 'start'));
  assert.deepEqual(initial, before);
  assert.equal(started.status, 'playing');
  assert.ok(started.gomoku ?? started.boardGame ?? started.poker);
  for (const bad of [null, {}, { ...request(initial, 'start'), version: 2 },
    { ...request(initial, 'start'), gameType: 'another-game' },
    request({ ...initial, gameType: 'another-game' }, 'start')]) assert.throws(() => execute(bad));
  assert.throws(() => execute(request(initial, 'unsupported')));
});

test('rejects non-host starts, invalid player counts, outsiders and disconnections', () => {
  for (const actor of ['b', 'watcher', 'outsider']) assert.throws(() => execute(request(room(), 'start', actor)));
  assert.throws(() => execute(request({ ...room(), players: ['a'] }, 'start')));
  assert.throws(() => execute(request({ ...room(), players: Array.from({ length: 8 }, (_, i) => String(i)) }, 'start', 'a')));
  assert.throws(() => execute(request({ ...room(), disconnected: { b: Date.now() + 60_000 } }, 'start')));
  const started = execute(request(room(), 'start'));
  assert.throws(() => execute(request(started, 'start')));
});

test('rejects spectator moves and invalid game ids without modifying state', () => {
  const started = execute(request(room(), 'start')), before = structuredClone(started);
  assert.throws(() => execute(move(started, 'watcher')));
  assert.throws(() => execute(move(started, 'a', { id: 'stale' })));
  assert.deepEqual(started, before);
});

test('executes a legal action and rejects stale board move numbers', () => {
  const started = execute(request(room(), 'start'));
  const actor = (started.gomoku ?? started.boardGame ?? started.poker).turnId;
  const next = execute(move(started, actor));
  assert.notDeepEqual(next, started);
  if (type !== 'poker') {
    const g = next.gomoku ?? next.boardGame;
    assert.equal(g.moves.length, 1);
    assert.throws(() => execute(move(next, g.turnId, { moveNumber: 0 })));
    const waiting = { ...next, disconnected: { b: Date.now() + 60_000 } };
    assert.throws(() => execute(move(waiting, g.turnId)));
  }
});

if (type === 'gomoku') {
  test('draw requires the opponent to accept the current offer, never a spectator or stale request', () => {
    let state = execute(request(room(), 'start'));
    const draw = (actor, action, requestId = state.gomoku.drawRequest?.id) => execute(request(state, 'gomokuDraw', actor, { id: state.gomoku.id, moveNumber: state.gomoku.moves.length, action, requestId }));
    assert.throws(() => draw('watcher', 'request'));
    state = draw('a', 'request');
    const first = state.gomoku.drawRequest.id;
    assert.equal(state.gomoku.phase, 'playing');
    assert.throws(() => draw('a', 'accept'));
    assert.throws(() => draw('watcher', 'accept'));
    state = draw('b', 'reject');
    assert.equal(state.gomoku.drawRequest, null);
    state = draw('a', 'request');
    assert.throws(() => draw('b', 'accept', first));
    assert.throws(() => execute(move(state, 'a')));
    assert.equal(state.gomoku.drawRequest.playerId, 'a');
    state = draw('b', 'reject');
    state = execute(move(state, 'a'));
    assert.equal(state.gomoku.drawRequest, null);
    state = draw('b', 'request');
    state = draw('a', 'accept');
    assert.equal(state.gomoku.phase, 'finished');
    assert.equal(state.gomoku.winnerId, null);
    assert.equal(state.gomoku.endsAt, 0);
    assert.equal(state.gomoku.drawRequest, null);
  });
  test('detects five in a row, resignation, and server-side timeout', () => {
    let state = execute(request(room(), 'start'));
    for (let x = 0; x < 5; x++) {
      state = execute(move(state, 'a', { x, y: 0 }));
      if (x < 4) state = execute(move(state, 'b', { x, y: 2 }));
    }
    assert.equal(state.gomoku.winnerId, 'a');
    assert.deepEqual([...state.gomoku.winningCells].sort((a,b)=>a-b), [0,1,2,3,4]);
    let active = execute(request(room(), 'start'));
    active.gomoku.endsAt = Date.now() - 1;
    const expired = execute(request(active, 'advance', ''));
    assert.equal(expired.gomoku.winnerId, 'b');
    active = execute(request(room(), 'start'));
    assert.equal(execute(request(active, 'gomokuResign', 'a', { id: active.gomoku.id })).gomoku.winnerId, 'b');
  });
}
if (type === 'chess') {
  test('recognizes Fool’s Mate through serialized requests', () => {
    let state = execute(request(room(), 'start'));
    assert.equal(state.boardGame.legalMoves.length, 20);
    for (const [actor, from, to] of [['a', 53, 45], ['b', 12, 28], ['a', 54, 38], ['b', 3, 39]])
      state = execute(move(state, actor, { from, to }));
    assert.equal(state.boardGame.phase, 'finished');
    assert.equal(state.boardGame.winnerId, 'b');
  });
}
if (type === 'go') {
  test('requires two passes and both scoring approvals', () => {
    let state = execute(request(room(), 'start'));
    state = execute(move(state, 'a', { pass: true }));
    state = execute(move(state, 'b', { pass: true }));
    assert.equal(state.boardGame.phase, 'scoring');
    state = execute(move(state, 'a', { action: 'approve' }));
    assert.equal(state.boardGame.phase, 'scoring');
    state = execute(move(state, 'b', { action: 'approve' }));
    assert.equal(state.boardGame.phase, 'finished');
    assert.deepEqual(state.boardGame.score, [0, 6.5]);
  });
}
if (type === 'othello') {
  test('flips captured stones and completes a full game', () => {
    let state = execute(request(room(), 'start'));
    assert.deepEqual(state.boardGame.legalMoves.map(m => m.to).sort(), [19, 26, 37, 44]);
    state = execute(move(state, 'a', { to: 19 }));
    assert.equal(state.boardGame.board[27], 'b');
    for (let i = 0; i < 60 && state.boardGame.phase === 'playing'; i++) state = execute(move(state, state.boardGame.turnId));
    assert.equal(state.boardGame.phase, 'finished');
  });
}

test('draw detection checks all five-cell directions and only ends when both colors are blocked', () => {
  const size = 9;
  const pattern = Array.from({ length: size * size }, (_, i) => (i % size + 2 * Math.floor(i / size)) % 4 < 2 ? 1 : 2);
  assert.equal(hasPossibleFive(pattern, size), false);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    for (const stone of [1, 2]) {
      const board = [...pattern];
      const y = dy < 0 ? 4 : 0;
      for (let i = 0; i < 5; i++) board[(y + dy * i) * size + dx * i] = i === 4 ? 0 : stone;
      assert.equal(hasPossibleFive(board, size), true);
    }
  }
  for (const boardSize of [9, 13, 15, 19]) {
    assert.equal(hasPossibleFive(Array(boardSize ** 2).fill(0), boardSize), true);
  }
});

test('automatically draws a blocked board before it fills, and rejects further moves', () => {
  const size = 9;
  let state = execute(request({ ...room(), boardSize: size, gomokuForbidDoubleThree: false }, 'start'));
  const pattern = Array.from({ length: size * size }, (_, i) => (i % size + 2 * Math.floor(i / size)) % 4 < 2 ? 1 : 2);
  // Leave several spaces. Choose a black placement which blocks the last possible white run.
  let fixture;
  for (let last = 0; last < pattern.length && !fixture; last++) {
    if (pattern[last] !== 1) continue;
    for (let hole = 0; hole < pattern.length && !fixture; hole++) {
      if (hole === last) continue;
      const after = [...pattern]; after[hole] = 0;
      const before = [...after]; before[last] = 0;
      if (hasPossibleFive(before, size) && !hasPossibleFive(after, size)) fixture = { before, last };
    }
  }
  assert.ok(fixture, 'a final blocking move exists');
  state.gomoku.board = fixture.before;
  state.gomoku.moves = fixture.before.flatMap((stone, i) => stone ? [{ x: i % size, y: Math.floor(i / size), stone }] : []);
  state = execute(move(state, 'a', { x: fixture.last % size, y: Math.floor(fixture.last / size) }));
  assert.equal(state.gomoku.phase, 'finished');
  assert.equal(state.gomoku.winnerId, null);
  assert.equal(state.gomoku.endsAt, 0);
  assert.equal(state.gomoku.turnId, '');
  assert.deepEqual(state.gomoku.winningCells, []);
  assert.ok(state.gomoku.board.includes(0));
  assert.match(state.gomoku.result, /무승부/);
  assert.throws(() => execute(move(state, 'b')));
});
