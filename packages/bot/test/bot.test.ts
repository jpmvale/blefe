import { describe, expect, it } from 'vitest';
import {
  aguardando,
  applyMove,
  checkInvariants,
  createMatch,
  createRng,
  DEFAULT_OPTIONS,
  project,
  type MatchState,
  type Move,
} from '@blefe/rules';
import { BOT_DIFFICULTIES, decidir, type BotDifficulty } from '../src/index.js';

function jogadaDoBot(s: MatchState, id: string, d: BotDifficulty, seed: string): Move {
  const decisao = decidir(project(s, id), id, d, createRng(seed));
  return { ...decisao, playerId: id, etapa: s.etapaSeq } as Move;
}

describe('bots', () => {
  it('300 partidas só de bots terminam, com toda decisão legal', () => {
    const vitorias: Record<BotDifficulty, number> = { FACIL: 0, MEDIO: 0, DIFICIL: 0 };
    for (let n = 0; n < 300; n++) {
      const ids = Array.from({ length: 2 + (n % 5) }, (_, i) => `b${i}`);
      const nivel = new Map(ids.map((id, i) => [id, BOT_DIFFICULTIES[(i + n) % 3]!]));
      let s = createMatch({ matchId: `m${n}`, seed: `bots:${n}`, playerIds: ids, options: DEFAULT_OPTIONS });
      let passos = 0;
      while (s.endReason === null) {
        const id = aguardando(s)[0]!;
        const r = applyMove(s, jogadaDoBot(s, id, nivel.get(id)!, `${n}:${passos}`));
        if (!r.ok) throw new Error(`partida ${n}: bot ${nivel.get(id)} fez jogada ilegal (${r.motivo})`);
        s = r.state;
        expect(checkInvariants(s)).toEqual([]);
        if (++passos > 3000) throw new Error(`partida ${n} não terminou`);
      }
      vitorias[nivel.get(s.vencedores![0]!)!]++;
    }
    // O difícil precisa ganhar mais que o fácil, senão o nível é só um nome.
    expect(vitorias.DIFICIL).toBeGreaterThan(vitorias.FACIL);
  });

  it('bloqueia com a carta que tem', () => {
    let s = createMatch({ matchId: 'm', seed: 'x', playerIds: ['a', 'b'], options: DEFAULT_OPTIONS });
    s = {
      ...s,
      jogadores: {
        a: { moedas: 3, cartas: [{ id: 'JAGUNCO-1', personagem: 'JAGUNCO', revelada: false }, { id: 'CORONEL-1', personagem: 'CORONEL', revelada: false }] },
        b: { moedas: 2, cartas: [{ id: 'BENZEDEIRA-1', personagem: 'BENZEDEIRA', revelada: false }, { id: 'CORONEL-2', personagem: 'CORONEL', revelada: false }] },
      },
      baralho: s.baralho.filter((c) => !['JAGUNCO-1', 'CORONEL-1', 'BENZEDEIRA-1', 'CORONEL-2'].includes(c.id))
        .concat(Object.values(s.jogadores).flatMap((j) => j.cartas).filter((c) => !['JAGUNCO-1', 'CORONEL-1', 'BENZEDEIRA-1', 'CORONEL-2'].includes(c.id))),
    };
    const r = applyMove(s, { tipo: 'ACAO', playerId: 'a', etapa: s.etapaSeq, acao: 'ENCOMENDAR', alvo: 'b' });
    if (!r.ok) throw new Error(r.motivo);
    for (const d of BOT_DIFFICULTIES) {
      expect(decidir(project(r.state, 'b'), 'b', d, createRng('z'))).toEqual({ tipo: 'BLOQUEAR', personagem: 'BENZEDEIRA' });
    }
  });
});
