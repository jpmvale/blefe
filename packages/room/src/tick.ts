/**
 * O relógio da sala: carência de conexão, pausa, decisão estourada, bots e
 * expiração. Chamado pelo servidor a cada poucos milissegundos, só quando
 * algum prazo venceu (`nextDeadline`).
 */

import { LIMITS } from '@blefe/protocol';
import { aguardando, applyMove, autoMove, createRng, project, type Move } from '@blefe/rules';
import { decidir } from '@blefe/bot';
import { garantirHost } from './anfitriao.js';
import { absentMatchPlayers, atualizarPrazos, pauseMatch, sealMatchEnd } from './room.js';
import {
  isAbsent,
  isOnline,
  isPresent,
  type Emission,
  type Room,
  type RoomCtx,
} from './types.js';

export interface TickResult {
  room: Room;
  emissions: Emission[];
  changed: boolean;
}

const notice = (code: string, params?: Record<string, unknown>): Emission => ({
  audience: 'ALL',
  event: { type: 'system:notice', payload: params ? { code, params } : { code } },
});

/** O próximo instante em que algo pode mudar sozinho. */
export function nextDeadline(room: Room): number | null {
  const candidates: number[] = [];
  for (const p of room.players) {
    if (p.connection === 'RECONECTANDO' && p.socketLostAt !== null) {
      candidates.push(p.socketLostAt + LIMITS.transportGraceMs);
    }
  }
  if (room.pause) {
    if (!room.pause.decisionAnnounced) candidates.push(room.pause.decisionUnlockedAt);
    candidates.push(room.pause.hardDeadline);
  }
  if (room.phaseDeadline !== null && room.status === 'EM_PARTIDA') candidates.push(room.phaseDeadline);
  if (room.botDeadline !== null && room.status === 'EM_PARTIDA') candidates.push(room.botDeadline);
  candidates.push(room.createdAt + LIMITS.roomMaxLifeMs);
  if (!room.players.some((p) => isPresent(p) && isOnline(p) && p.bot === null)) {
    candidates.push(room.lastActivityAt + LIMITS.lobbyIdleMs);
  }
  return Math.min(...candidates);
}

export function tick(room: Room, ctx: RoomCtx): TickResult {
  let current = room;
  const emissions: Emission[] = [];
  let changed = false;

  const step = (result: { room: Room; emissions: Emission[] }): void => {
    if (result.room !== current || result.emissions.length > 0) changed = true;
    current = result.room;
    emissions.push(...result.emissions);
  };

  step(expireTransportGrace(current, ctx));
  step(advancePause(current, ctx));
  step(advanceMatchClock(current, ctx));
  step(expireRoom(current, ctx));

  const sealed = sealMatchEnd(current);
  if (sealed !== current) {
    current = sealed;
    changed = true;
  }

  return {
    room: changed ? { ...current, stateVersion: current.stateVersion + 1 } : current,
    emissions,
    changed,
  };
}

/** A carência acabou: quem não voltou está ausente, e a partida pausa. */
function expireTransportGrace(room: Room, ctx: RoomCtx): { room: Room; emissions: Emission[] } {
  let players = room.players;
  let any = false;
  for (const p of room.players) {
    if (p.connection !== 'RECONECTANDO' || p.socketLostAt === null) continue;
    if (ctx.now < p.socketLostAt + LIMITS.transportGraceMs) continue;
    any = true;
    players = players.map((x) => (x.id === p.id ? { ...x, connection: 'DESCONECTADO' as const } : x));
  }
  if (!any) return { room, emissions: [] };

  const emissions: Emission[] = [];
  let next: Room = { ...room, players };
  if (next.status === 'EM_PARTIDA' && absentMatchPlayers(next).length > 0) next = pauseMatch(next, ctx);
  next = garantirHost(next, emissions);
  return { room: next, emissions };
}

function advancePause(room: Room, ctx: RoomCtx): { room: Room; emissions: Emission[] } {
  if (room.status !== 'PAUSADA' || !room.pause || !room.match) return { room, emissions: [] };

  // Teto da pausa: ninguém fica preso numa mesa parada.
  if (ctx.now >= room.pause.hardDeadline) {
    return {
      room: {
        ...room,
        status: 'FIM_DE_PARTIDA',
        pause: null,
        phaseDeadline: null,
        botDeadline: null,
        match: { ...room.match, etapa: 'FIM', endReason: 'ENCERRADA_POR_AUSENCIA', vencedores: [] },
      },
      emissions: [notice('PAUSA_ESGOTADA')],
    };
  }

  if (!room.pause.decisionAnnounced && ctx.now >= room.pause.decisionUnlockedAt) {
    return {
      room: { ...room, pause: { ...room.pause, decisionAnnounced: true } },
      emissions: [notice('DECISAO_LIBERADA')],
    };
  }
  return { room, emissions: [] };
}

/**
 * Os bots respondem quando o prazo deles vence; gente que estourou o próprio
 * prazo recebe a jogada automática. Tudo dentro da MESMA etapa: se um bot
 * contesta e a etapa muda, os outros esperam a próxima rodada do relógio, e a
 * mesa tem tempo de ver o que aconteceu.
 */
function advanceMatchClock(room: Room, ctx: RoomCtx): { room: Room; emissions: Emission[] } {
  const m = room.match;
  if (room.status !== 'EM_PARTIDA' || !m || m.endReason !== null) return { room, emissions: [] };
  const vezDosBots = room.botDeadline !== null && ctx.now >= room.botDeadline;
  const vezDeGente = room.phaseDeadline !== null && ctx.now >= room.phaseDeadline;
  if (!vezDosBots && !vezDeGente) return { room, emissions: [] };

  const porId = new Map(room.players.map((p) => [p.id, p]));
  const emissions: Emission[] = [];
  const seq = m.etapaSeq;
  let match = m;

  for (let guarda = 0; guarda < 12 && match.endReason === null && match.etapaSeq === seq; guarda++) {
    const espera = aguardando(match);
    const bot = vezDosBots ? espera.find((id) => porId.get(id)?.bot) : undefined;
    // Ausente: a pausa cuida. Não se joga por quem caiu.
    const gente = vezDeGente
      ? espera.find((id) => { const p = porId.get(id); return p !== undefined && p.bot === null && !isAbsent(p); })
      : undefined;
    const quem = bot ?? gente;
    if (quem === undefined) break;

    let move: Move;
    if (quem === bot) {
      try {
        const d = decidir(project(match, quem), quem, porId.get(quem)!.bot!.difficulty, createRng(ctx.randomSeed()));
        move = { ...d, playerId: quem, etapa: match.etapaSeq } as Move;
      } catch {
        move = autoMove(match, quem);
      }
    } else {
      move = autoMove(match, quem);
      emissions.push(notice('JOGADA_AUTOMATICA', { playerId: quem }));
    }

    let r = applyMove(match, move);
    if (!r.ok) r = applyMove(match, autoMove(match, quem));
    if (!r.ok) break;
    match = r.state;
  }

  if (match === m) {
    // Nada a fazer com o prazo vencido (quem falta está ausente): desarma, senão
    // o relógio giraria em falso a cada tick.
    return {
      room: {
        ...room,
        botDeadline: vezDosBots ? null : room.botDeadline,
        phaseDeadline: vezDeGente ? null : room.phaseDeadline,
      },
      emissions: [],
    };
  }
  return { room: atualizarPrazos({ ...room, match }, ctx.now, false), emissions };
}

function expireRoom(room: Room, ctx: RoomCtx): { room: Room; emissions: Emission[] } {
  if (room.status === 'ENCERRADA') return { room, emissions: [] };
  const tooOld = ctx.now >= room.createdAt + LIMITS.roomMaxLifeMs;
  const nobodyOnline = !room.players.some((p) => isPresent(p) && isOnline(p) && p.bot === null);
  const idle = nobodyOnline && ctx.now >= room.lastActivityAt + LIMITS.lobbyIdleMs;
  if (!tooOld && !idle) return { room, emissions: [] };
  return { room: { ...room, status: 'ENCERRADA', phaseDeadline: null, botDeadline: null, pause: null }, emissions: [] };
}
