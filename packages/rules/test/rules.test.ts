import { describe, expect, it } from 'vitest';
import {
  aguardando,
  applyMove,
  checkInvariants,
  createMatch,
  createRng,
  DEFAULT_OPTIONS,
  project,
  type Carta,
  type MatchState,
  type Move,
  type Personagem,
  type PlayerId,
  type Rng,
} from '../src/index.js';

const carta = (personagem: Personagem, n: number): Carta => ({ id: `${personagem}-${n}`, personagem, revelada: false });

/**
 * Partida com as mãos escolhidas a dedo. O baralho fica com o resto, na ordem
 * de `baralhoCompleto`.
 */
function partida(maos: Record<PlayerId, [Personagem, Personagem]>, moedas: Record<PlayerId, number> = {}): MatchState {
  const ids = Object.keys(maos);
  const base = createMatch({ matchId: 'm', seed: 's', playerIds: ids, options: DEFAULT_OPTIONS });
  const usadas = new Map<Personagem, number>();
  const tirar = (p: Personagem): Carta => {
    const n = (usadas.get(p) ?? 0) + 1;
    usadas.set(p, n);
    return carta(p, n);
  };
  const jogadores: MatchState['jogadores'] = {};
  for (const id of ids) jogadores[id] = { moedas: moedas[id] ?? 2, cartas: maos[id]!.map(tirar) };
  const usadasIds = new Set(Object.values(jogadores).flatMap((j) => j.cartas.map((c) => c.id)));
  const baralho = [...base.baralho, ...Object.values(base.jogadores).flatMap((j) => j.cartas)]
    .filter((c) => !usadasIds.has(c.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  return { ...base, jogadores, baralho };
}

type SemEtapa<T> = T extends unknown ? Omit<T, 'etapa'> : never;

function jogar(state: MatchState, move: SemEtapa<Move>): MatchState {
  const r = applyMove(state, { ...move, etapa: state.etapaSeq } as Move);
  if (!r.ok) throw new Error(`${move.tipo} recusado: ${r.motivo}`);
  expect(checkInvariants(r.state)).toEqual([]);
  return r.state;
}

/** Todos os pendentes deixam passar. */
function todosPassam(state: MatchState): MatchState {
  let s = state;
  const seq = s.etapaSeq;
  for (const id of aguardando(s)) {
    if (s.etapaSeq !== seq) break;
    s = jogar(s, { tipo: 'PASSAR', playerId: id });
  }
  return s;
}

const moedasDe = (s: MatchState, id: PlayerId) => s.jogadores[id]!.moedas;
const influenciaDe = (s: MatchState, id: PlayerId) => s.jogadores[id]!.cartas.filter((c) => !c.revelada).length;

describe('preparação', () => {
  it('duas cartas e duas moedas para cada um, o resto no baralho', () => {
    const s = createMatch({ matchId: 'm', seed: 'x', playerIds: ['a', 'b', 'c', 'd'], options: DEFAULT_OPTIONS });
    for (const id of ['a', 'b', 'c', 'd']) {
      expect(s.jogadores[id]!.cartas).toHaveLength(2);
      expect(s.jogadores[id]!.moedas).toBe(2);
    }
    expect(s.baralho).toHaveLength(15 - 8);
    expect(s.etapa).toBe('ESCOLHER_ACAO');
    expect(s.vez.ator).toBe('a');
    expect(checkInvariants(s)).toEqual([]);
  });

  it('com 2 jogadores, quem começa tem 1 moeda (RN-05)', () => {
    const s = createMatch({ matchId: 'm', seed: 'x', playerIds: ['a', 'b'], options: DEFAULT_OPTIONS, iniciante: 'b' });
    expect(s.vez.ator).toBe('b');
    expect(moedasDe(s, 'b')).toBe(1);
    expect(moedasDe(s, 'a')).toBe(2);
  });

  it('recusa menos de 2 e mais de 6', () => {
    expect(() => createMatch({ matchId: 'm', seed: 'x', playerIds: ['a'], options: DEFAULT_OPTIONS })).toThrow();
    expect(() => createMatch({ matchId: 'm', seed: 'x', playerIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], options: DEFAULT_OPTIONS })).toThrow();
  });
});

describe('ações gerais', () => {
  it('Renda: +1 e passa a vez, sem janela', () => {
    let s = partida({ a: ['CORONEL', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'RENDA', alvo: null });
    expect(moedasDe(s, 'a')).toBe(3);
    expect(s.vez.ator).toBe('b');
    expect(s.etapa).toBe('ESCOLHER_ACAO');
  });

  it('Ajuda Externa: qualquer um bloqueia com Coronel; aceito, ninguém ganha', () => {
    let s = partida({ a: ['JAGUNCO', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'], c: ['CORONEL', 'BENZEDEIRA'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'AJUDA', alvo: null });
    expect(s.etapa).toBe('RESPOSTA_ACAO');
    expect(aguardando(s).sort()).toEqual(['b', 'c']);
    s = jogar(s, { tipo: 'BLOQUEAR', playerId: 'c', personagem: 'CORONEL' });
    expect(s.etapa).toBe('RESPOSTA_BLOQUEIO');
    expect(aguardando(s).sort()).toEqual(['a', 'b']);
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(2);
    expect(s.vez.ator).toBe('b');
  });

  it('Ajuda Externa sem bloqueio: +2', () => {
    let s = partida({ a: ['JAGUNCO', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'AJUDA', alvo: null });
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(4);
  });

  it('Golpe: paga 7, não tem janela, o alvo escolhe a carta', () => {
    let s = partida({ a: ['JAGUNCO', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] }, { a: 7 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'GOLPE', alvo: 'b' });
    expect(moedasDe(s, 'a')).toBe(0);
    expect(s.etapa).toBe('PERDER_INFLUENCIA');
    expect(aguardando(s)).toEqual(['b']);
    s = jogar(s, { tipo: 'PERDER', playerId: 'b', cartaId: 'BENZEDEIRA-1' });
    expect(s.jogadores.b!.cartas.find((c) => c.id === 'BENZEDEIRA-1')!.revelada).toBe(true);
    expect(s.vez.ator).toBe('b');
  });

  it('com 10 moedas, só Golpe (RN-13)', () => {
    const s = partida({ a: ['CORONEL', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] }, { a: 10 });
    const r = applyMove(s, { tipo: 'ACAO', playerId: 'a', etapa: s.etapaSeq, acao: 'COBRAR', alvo: null });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toBe('GOLPE_OBRIGATORIO');
    expect(project(s, 'a').minhasOpcoes.acoes.map((x) => x.acao)).toEqual(['GOLPE']);
  });

  it('sem moedas para o custo, recusa', () => {
    const s = partida({ a: ['CORONEL', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] });
    const r = applyMove(s, { tipo: 'ACAO', playerId: 'a', etapa: s.etapaSeq, acao: 'ENCOMENDAR', alvo: 'b' });
    expect(r.ok).toBe(false);
  });
});

describe('contestação', () => {
  it('ação verdadeira contestada: quem contestou perde, a carta mostrada é trocada, a ação acontece', () => {
    let s = partida({ a: ['CORONEL', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'COBRAR', alvo: null });
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'b' });
    expect(s.log.some((l) => l.tipo === 'PROVOU' && l.personagem === 'CORONEL')).toBe(true);
    // A carta mostrada voltou para o baralho e outra entrou no lugar.
    expect(s.jogadores.a!.cartas.map((c) => c.id)).not.toContain('CORONEL-1');
    expect(s.etapa).toBe('PERDER_INFLUENCIA');
    s = jogar(s, { tipo: 'PERDER', playerId: 'b', cartaId: 'CARTOMANTE-1' });
    expect(moedasDe(s, 'a')).toBe(5);
    expect(s.vez.ator).toBe('b');
  });

  it('blefe contestado: quem blefou perde e a ação falha', () => {
    let s = partida({ a: ['CARTOMANTE', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'COBRAR', alvo: null });
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'b' });
    expect(aguardando(s)).toEqual(['a']);
    s = jogar(s, { tipo: 'PERDER', playerId: 'a', cartaId: 'CARTOMANTE-1' });
    expect(moedasDe(s, 'a')).toBe(2);
    expect(influenciaDe(s, 'b')).toBe(2);
  });

  it('Encomenda blefada e desmascarada devolve as 3 moedas (RN-23)', () => {
    let s = partida({ a: ['CORONEL', 'CORONEL'], b: ['CARTOMANTE', 'BENZEDEIRA'] }, { a: 3 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'ENCOMENDAR', alvo: 'b' });
    expect(moedasDe(s, 'a')).toBe(0);
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'b' });
    s = jogar(s, { tipo: 'PERDER', playerId: 'a', cartaId: 'CORONEL-1' });
    expect(moedasDe(s, 'a')).toBe(3);
    expect(influenciaDe(s, 'b')).toBe(2);
  });

  it('qualquer um contesta, mesmo fora da ação', () => {
    let s = partida({ a: ['CARTOMANTE', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'], c: ['CORONEL', 'CORONEL'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'EXTORQUIR', alvo: 'b' });
    expect(aguardando(s).sort()).toEqual(['b', 'c']);
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'c' });
    s = jogar(s, { tipo: 'PERDER', playerId: 'a', cartaId: 'JAGUNCO-1' });
    expect(moedasDe(s, 'b')).toBe(2);
  });

  it('ação provada ainda pode ser bloqueada pelo alvo', () => {
    let s = partida({ a: ['CONTRABANDISTA', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'], c: ['CORONEL', 'CORONEL'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'EXTORQUIR', alvo: 'b' });
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'c' });
    s = jogar(s, { tipo: 'PERDER', playerId: 'c', cartaId: 'CORONEL-1' });
    expect(s.etapa).toBe('RESPOSTA_ACAO');
    expect(aguardando(s)).toEqual(['b']);
    expect(project(s, 'b').minhasOpcoes.resposta).toEqual({ contestar: false, bloquear: ['CONTRABANDISTA', 'CARTOMANTE'] });
    s = jogar(s, { tipo: 'BLOQUEAR', playerId: 'b', personagem: 'CARTOMANTE' });
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(2);
    expect(moedasDe(s, 'b')).toBe(2);
  });
});

describe('bloqueio', () => {
  it('Benzedeira blefada e contestada: perde duas, uma pelo blefe e outra pela encomenda', () => {
    let s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['CARTOMANTE', 'CORONEL'] }, { a: 3 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'ENCOMENDAR', alvo: 'b' });
    s = jogar(s, { tipo: 'BLOQUEAR', playerId: 'b', personagem: 'BENZEDEIRA' });
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'a' });
    s = jogar(s, { tipo: 'PERDER', playerId: 'b', cartaId: 'CARTOMANTE-1' });
    // A segunda perda é a última carta: revelada sem escolha, e a partida acaba.
    expect(influenciaDe(s, 'b')).toBe(0);
    expect(s.endReason).toBe('VITORIA');
    expect(s.vencedores).toEqual(['a']);
    expect(s.etapa).toBe('FIM');
    expect(moedasDe(s, 'b')).toBe(0);
  });

  it('bloqueio verdadeiro contestado: quem contestou perde e a ação falha, sem devolver o custo', () => {
    let s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['BENZEDEIRA', 'CORONEL'] }, { a: 3 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'ENCOMENDAR', alvo: 'b' });
    s = jogar(s, { tipo: 'BLOQUEAR', playerId: 'b', personagem: 'BENZEDEIRA' });
    s = jogar(s, { tipo: 'CONTESTAR', playerId: 'a' });
    s = jogar(s, { tipo: 'PERDER', playerId: 'a', cartaId: 'CORONEL-1' });
    expect(influenciaDe(s, 'b')).toBe(2);
    expect(moedasDe(s, 'a')).toBe(0);
    expect(s.vez.ator).toBe('b');
  });

  it('bloqueio aceito: o custo da Encomenda não volta (RN-15)', () => {
    let s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['BENZEDEIRA', 'CORONEL'] }, { a: 3 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'ENCOMENDAR', alvo: 'b' });
    s = jogar(s, { tipo: 'BLOQUEAR', playerId: 'b', personagem: 'BENZEDEIRA' });
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(0);
    expect(influenciaDe(s, 'b')).toBe(2);
  });

  it('só o alvo bloqueia a Extorsão, e só com Contrabandista ou Cartomante', () => {
    let s = partida({ a: ['CONTRABANDISTA', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'], c: ['CORONEL', 'CORONEL'] });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'EXTORQUIR', alvo: 'b' });
    expect(project(s, 'c').minhasOpcoes.resposta).toEqual({ contestar: true, bloquear: [] });
    const r = applyMove(s, { tipo: 'BLOQUEAR', playerId: 'b', etapa: s.etapaSeq, personagem: 'BENZEDEIRA' });
    expect(r.ok).toBe(false);
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(4);
    expect(moedasDe(s, 'b')).toBe(0);
  });

  it('Extorsão de quem tem 1 moeda leva só 1', () => {
    let s = partida({ a: ['CONTRABANDISTA', 'JAGUNCO'], b: ['CARTOMANTE', 'BENZEDEIRA'] }, { b: 1 });
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'EXTORQUIR', alvo: 'b' });
    s = todosPassam(s);
    expect(moedasDe(s, 'a')).toBe(3);
    expect(moedasDe(s, 'b')).toBe(0);
  });
});

describe('Cartomante', () => {
  it('compra 2, escolhe 2, devolve 2 ao baralho', () => {
    let s = partida({ a: ['CARTOMANTE', 'JAGUNCO'], b: ['CORONEL', 'BENZEDEIRA'] });
    const baralhoAntes = s.baralho.length;
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'TROCAR', alvo: null });
    s = todosPassam(s);
    expect(s.etapa).toBe('TROCAR_CARTAS');
    const v = project(s, 'a');
    expect(v.minhasOpcoes.troca!.cartas).toHaveLength(4);
    expect(v.minhasOpcoes.troca!.manter).toBe(2);
    // O outro jogador não vê as compradas.
    expect(project(s, 'b').minhasOpcoes.troca).toBeNull();
    const compradas = s.vez.compradas.map((c) => c.id);
    s = jogar(s, { tipo: 'TROCAR', playerId: 'a', manter: compradas });
    expect(s.jogadores.a!.cartas.map((c) => c.id).sort()).toEqual([...compradas].sort());
    expect(s.baralho.length).toBe(baralhoAntes);
  });

  it('com uma influência só, fica com uma', () => {
    let s = partida({ a: ['CARTOMANTE', 'JAGUNCO'], b: ['CORONEL', 'BENZEDEIRA'] });
    s = { ...s, jogadores: { ...s.jogadores, a: { ...s.jogadores.a!, cartas: s.jogadores.a!.cartas.map((c, i) => (i === 1 ? { ...c, revelada: true } : c)) } } };
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'TROCAR', alvo: null });
    s = todosPassam(s);
    const troca = project(s, 'a').minhasOpcoes.troca!;
    expect(troca.manter).toBe(1);
    expect(troca.cartas).toHaveLength(3);
    const r = applyMove(s, { tipo: 'TROCAR', playerId: 'a', etapa: s.etapaSeq, manter: troca.cartas.slice(0, 2).map((c) => c.id) });
    expect(r.ok).toBe(false);
    s = jogar(s, { tipo: 'TROCAR', playerId: 'a', manter: [troca.cartas[2]!.id] });
    expect(s.jogadores.a!.cartas[1]!.revelada).toBe(true);
  });
});

describe('vez e eliminação', () => {
  it('quem é exilado sai da roda', () => {
    let s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['CARTOMANTE', 'CORONEL'], c: ['BENZEDEIRA', 'BENZEDEIRA'] }, { a: 7 });
    s = { ...s, jogadores: { ...s.jogadores, b: { ...s.jogadores.b!, cartas: s.jogadores.b!.cartas.map((c, i) => (i === 0 ? { ...c, revelada: true } : c)) } } };
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'GOLPE', alvo: 'b' });
    expect(influenciaDe(s, 'b')).toBe(0);
    expect(s.vez.ator).toBe('c');
  });

  it('jogada de etapa velha é recusada', () => {
    let s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['CARTOMANTE', 'CORONEL'] });
    const velha = s.etapaSeq;
    s = jogar(s, { tipo: 'ACAO', playerId: 'a', acao: 'AJUDA', alvo: null });
    const r = applyMove(s, { tipo: 'PASSAR', playerId: 'b', etapa: velha });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('STALE_MOVE');
  });

  it('fora da vez é recusado', () => {
    const s = partida({ a: ['JAGUNCO', 'CORONEL'], b: ['CARTOMANTE', 'CORONEL'] });
    const r = applyMove(s, { tipo: 'ACAO', playerId: 'b', etapa: s.etapaSeq, acao: 'RENDA', alvo: null });
    expect(r.ok).toBe(false);
  });
});

/** Escolhe uma jogada legal qualquer para quem está sendo esperado. */
function jogadaAleatoria(s: MatchState, id: PlayerId, rng: Rng): Move {
  const v = project(s, id);
  const o = v.minhasOpcoes;
  const etapa = s.etapaSeq;
  if (o.perder) return { tipo: 'PERDER', playerId: id, etapa, cartaId: o.perder[rng.nextInt(o.perder.length)]! };
  if (o.troca) {
    const ids = o.troca.cartas.map((c) => c.id);
    const manter: string[] = [];
    while (manter.length < o.troca.manter) {
      const c = ids[rng.nextInt(ids.length)]!;
      if (!manter.includes(c)) manter.push(c);
    }
    return { tipo: 'TROCAR', playerId: id, etapa, manter };
  }
  if (o.resposta) {
    const n = rng.nextInt(10);
    if (n === 0 && o.resposta.contestar) return { tipo: 'CONTESTAR', playerId: id, etapa };
    if (n === 1 && o.resposta.bloquear.length) return { tipo: 'BLOQUEAR', playerId: id, etapa, personagem: o.resposta.bloquear[rng.nextInt(o.resposta.bloquear.length)]! };
    return { tipo: 'PASSAR', playerId: id, etapa };
  }
  const a = o.acoes[rng.nextInt(o.acoes.length)]!;
  return { tipo: 'ACAO', playerId: id, etapa, acao: a.acao, alvo: a.alvos.length ? a.alvos[rng.nextInt(a.alvos.length)]! : null };
}

describe('simulação', () => {
  it('1.000 partidas aleatórias terminam, sem quebrar invariante nem vazar carta oculta', () => {
    for (let n = 0; n < 1000; n++) {
      const rng = createRng(`sim:${n}`);
      const jogadores = 2 + (n % 5);
      const ids = Array.from({ length: jogadores }, (_, i) => `p${i}`);
      let s = createMatch({ matchId: `m${n}`, seed: `seed:${n}`, playerIds: ids, options: DEFAULT_OPTIONS });
      let passos = 0;
      while (s.endReason === null) {
        const espera = aguardando(s);
        const quem = espera[rng.nextInt(espera.length)]!;
        const r = applyMove(s, jogadaAleatoria(s, quem, rng));
        if (!r.ok) throw new Error(`partida ${n}: jogada legal recusada (${r.motivo})`);
        s = r.state;
        const erros = checkInvariants(s);
        if (erros.length) throw new Error(`partida ${n}, passo ${passos}: ${erros.join('; ')}`);

        // Vazamento: ninguém recebe o id de carta oculta de outro.
        if (passos % 7 === 0) {
          for (const viewer of [...ids, null]) {
            const json = JSON.stringify(project(s, viewer));
            for (const outro of ids) {
              if (outro === viewer) continue;
              for (const c of s.jogadores[outro]!.cartas) {
                if (!c.revelada && json.includes(`"${c.id}"`)) throw new Error(`vazou ${c.id} de ${outro} para ${viewer}`);
              }
            }
            for (const c of s.baralho) if (json.includes(`"${c.id}"`)) throw new Error(`vazou ${c.id} do baralho`);
          }
        }
        if (++passos > 5000) throw new Error(`partida ${n} não terminou`);
      }
      expect(s.vencedores).toHaveLength(1);
    }
  });
});
