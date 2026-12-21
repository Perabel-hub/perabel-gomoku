import type { GameRoom } from '../rooms/room.types.js';
import type { GameType } from '../gomoku/game.types.js';
export const SUBJECT_PREFIX = 'perabel.games.v1';
export type GameOperation = 'start' | 'gomokuMove' | 'gomokuResign' | 'gomokuUndo' | 'gomokuDraw' | 'advance';
export interface GameRequest {
    version: 1;
    gameType: GameType;
    operation: GameOperation;
    room: GameRoom;
    actor: string;
    data?: unknown;
}
export type GameReply = {
    success: true;
    room: GameRoom;
} | {
    success: false;
    message: string;
};
