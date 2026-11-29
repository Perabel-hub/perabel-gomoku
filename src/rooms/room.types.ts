import type { GomokuState } from '../games/gomoku/gomoku.types.js';
import type { GameType } from '../games/catalog.js';

export interface GameRoom {
  id: string;
  roomCode: string;
  name: string;
  hostId: string;
  maxPlayer: number;
  memberProfiles?: Record<string, { name: string; photo: string }>;
  chat: {
    id: string;
    playerId: string;
    text: string;
    sentAt: number;
    clientMessageId?: string;
  }[];
  players: string[];
  spectatorIds: string[];
  status: 'watting' | 'playing';
  readyPlayerIds: string[];
  gameType: GameType;
  gomokuSeats?: [string | null, string | null];
  gomoku?: GomokuState | null;
  returnedIds?: string[];
  gomokuTurnSeconds?: number;
  gomokuAllowUndo?: boolean;
  gomokuForbidDoubleThree?: boolean;
  boardSize?: number;
  hasPassword?: boolean;
  disconnected?: Record<string, number>;
}
