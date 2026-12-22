import type { RoomBase } from '@perabel-hub/game-core';
import type { GomokuState } from '../gomoku/gomoku.types.js';
import type { GameType } from '../gomoku/game.types.js';

export interface GameRoom extends RoomBase<GameType> {
  gomokuSeats?: [string | null, string | null];
  gomoku?: GomokuState | null;
  gomokuTurnSeconds?: number;
  gomokuAllowUndo?: boolean;
  gomokuForbidDoubleThree?: boolean;
  boardSize?: number;
}
