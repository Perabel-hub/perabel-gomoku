import { GomokuEngine } from '../games/gomoku/gomoku.engine.js';
import { syncGomokuSeats } from '../games/gomoku/gomoku-seats.js';
import type { GameRequest } from '../messaging/game-transport.js';
import type { GameRoom } from '../rooms/room.types.js';
const engine = new GomokuEngine();

// The central server commits this reply only if its input snapshot is still current.
export function execute(request: GameRequest): GameRoom {
  if (request?.version !== 1 || request.gameType !== 'gomoku' || request.room?.gameType !== 'gomoku')
    throw new Error('지원하지 않는 게임 또는 프로토콜 버전입니다.');
  const room = structuredClone(request.room);
  const { operation, actor, data } = request;
  if (operation !== 'advance' && ![...room.players, ...room.spectatorIds].includes(actor))
    throw new Error('방에 참가한 사용자만 요청할 수 있습니다.');
  switch (operation) {
    case 'start':
      if (room.hostId !== actor || room.status !== 'watting') throw new Error('대기 중인 방의 방장만 시작할 수 있습니다.');
      if (room.players.length !== 2) throw new Error('게임 참가 인원을 확인해 주세요.');
      if (Object.keys(room.disconnected ?? {}).length) throw new Error('상대의 재접속을 기다리고 있습니다.');
      syncGomokuSeats(room);
      room.returnedIds = [];
      room.status = 'playing';
      engine.start(room);
      break;
    case 'gomokuMove': if (Object.keys(room.disconnected ?? {}).length) throw new Error('상대의 재접속을 기다리고 있습니다.'); engine.move(room, actor, data as Parameters<GomokuEngine['move']>[2]); break;
    case 'gomokuResign': engine.resign(room, actor, data as Parameters<GomokuEngine['resign']>[2]); break;
    case 'gomokuUndo': if (Object.keys(room.disconnected ?? {}).length) throw new Error('상대의 재접속을 기다리고 있습니다.'); engine.undo(room, actor, data as Parameters<GomokuEngine['undo']>[2]); break;
    case 'gomokuDraw': engine.draw(room, actor, data as Parameters<GomokuEngine['draw']>[2]); break;
    case 'advance':
      if (!Object.keys(room.disconnected ?? {}).length) engine.advance(room);
      break;
    default: throw new Error('이 게임 서버에서 지원하지 않는 명령입니다.');
  }
  return room;
}
