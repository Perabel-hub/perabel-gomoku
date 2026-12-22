import { assertConnected, createExecutor } from '@perabel-hub/game-core';
import type { GameRoom } from '../rooms/room.types.js';
import { GomokuEngine } from '../gomoku/gomoku.engine.js';
import { syncGomokuSeats } from '../gomoku/gomoku-seats.js';

const engine = new GomokuEngine();

export const execute = createExecutor<GameRoom>({
  gameType: 'gomoku',
  start(room) {
    syncGomokuSeats(room);
    engine.start(room);
  },
  advance: room => engine.advance(room),
  commands: {
    gomokuMove(room, actor, data) {
      assertConnected(room);
      engine.move(room, actor, data as Parameters<GomokuEngine['move']>[2]);
    },
    gomokuResign(room, actor, data) {
      engine.resign(room, actor, data as Parameters<GomokuEngine['resign']>[2]);
    },
    gomokuUndo(room, actor, data) {
      assertConnected(room);
      engine.undo(room, actor, data as Parameters<GomokuEngine['undo']>[2]);
    },
    gomokuDraw(room, actor, data) {
      engine.draw(room, actor, data as Parameters<GomokuEngine['draw']>[2]);
    },
  },
});
