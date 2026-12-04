/**
 * O motor: distribui, valida a ação, abre as janelas de contestação e
 * bloqueio, resolve quem perde influência e decide o fim da partida.
 *
 * Toda função aqui devolve estado novo e nunca muta o anterior.
 *
 * A vez é uma pequena máquina de estados (`Etapa`). Toda decisão que alguém
 * precisa tomar abre uma etapa nova e sobe `etapaSeq`; quando as perdas
 * pendentes acabam, `vez.depois` diz por onde a vez continua. Assim o estado é
 * sempre serializável: nenhuma continuação vive num closure.
 */

import { createRng } from './rng.js';
import {
  CARTAS_DA_TROCA,
  CARTAS_POR_JOGADOR,
  COPIAS_POR_PERSONAGEM,
  GANHO,
  GOLPE_OBRIGATORIO,
  MAX_JOGADORES,
  MIN_JOGADORES,
  MOEDAS_INICIAIS,
  PERSONAGENS,
  REGRAS,
  type Acao,
  type Carta,
  type CartaId,
  type EndReason,
  type EngineResult,
  type Jogador,
  type Lance,
  type MatchOptions,
  type MatchState,
  type MotivoDaPerda,
  type Move,
  type Personagem,
  type PlayerId,
  type Vez,
} from './types.js';

/** Quantos lances o estado guarda. O resto da história não importa à mesa. */
export const LOG_MAX = 120;

export interface CreateMatchParams {
  matchId: string;
  seed: string;
  playerIds: PlayerId[];
  options: MatchOptions;
  /** Quem joga primeiro. O padrão é o primeiro da ordem. */
  iniciante?: PlayerId;
}

const fail = (code: Extract<EngineResult, { ok: false }>['code'], motivo: string): EngineResult =>
  ({ ok: false, code, motivo });

// ---------------------------------------------------------------------------
// Baralho
// ---------------------------------------------------------------------------

export function baralhoCompleto(): Carta[] {
  const cartas: Carta[] = [];
  for (const p of PERSONAGENS) {
    for (let i = 1; i <= COPIAS_POR_PERSONAGEM; i++) cartas.push({ id: `${p}-${i}`, personagem: p, revelada: false });
  }
  return cartas;
}

/** Fisher–Yates com o PRNG da partida. */
export function embaralhar<T>(itens: readonly T[], rng: { nextInt(n: number): number }): T[] {
  const out = [...itens];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Cada embaralhamento usa uma semente derivada própria. */
function embaralharBaralho(state: MatchState, cartas: readonly Carta[]): { state: MatchState; cartas: Carta[] } {
  const rng = createRng(`${state.seed}:baralho:${state.rngSeq}`);
  return { state: { ...state, rngSeq: state.rngSeq + 1 }, cartas: embaralhar(cartas, rng) };
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export const influencia = (j: Jogador | undefined): number =>
  j ? j.cartas.filter((c) => !c.revelada).length : 0;

export const estaVivo = (state: MatchState, id: PlayerId): boolean => influencia(state.jogadores[id]) > 0;

export const vivos = (state: MatchState): PlayerId[] => state.playerOrder.filter((id) => estaVivo(state, id));

const temPersonagem = (j: Jogador, p: Personagem): boolean =>
  j.cartas.some((c) => !c.revelada && c.personagem === p);

/** Quem o motor está esperando agora. Vazio só no fim. */
export function aguardando(state: MatchState): PlayerId[] {
  const v = state.vez;
  switch (state.etapa) {
    case 'ESCOLHER_ACAO':
    case 'TROCAR_CARTAS':
      return [v.ator];
    case 'RESPOSTA_ACAO':
    case 'RESPOSTA_BLOQUEIO':
      return [...v.pendentes];
    case 'PERDER_INFLUENCIA':
      return v.perdas[0] ? [v.perdas[0].quem] : [];
    case 'FIM':
      return [];
  }
}

export const isAutomaticPhase = (_state: MatchState): boolean => false;

/** Quem pode bloquear a ação em curso. */
function bloqueadoresPossiveis(state: MatchState): PlayerId[] {
  const { acao, ator, alvo } = state.vez;
  if (!acao) return [];
  const regra = REGRAS[acao];
  if (regra.quemBloqueia === 'QUALQUER') return vivos(state).filter((id) => id !== ator);
  if (regra.quemBloqueia === 'ALVO' && alvo && estaVivo(state, alvo)) return [alvo];
  return [];
}

/** As ações possíveis de quem está na vez, com os alvos válidos. */
export function acoesPossiveis(state: MatchState, playerId: PlayerId): { acao: Acao; alvos: PlayerId[] }[] {
  if (state.endReason !== null || state.etapa !== 'ESCOLHER_ACAO' || state.vez.ator !== playerId) return [];
  const eu = state.jogadores[playerId]!;
  const outros = vivos(state).filter((id) => id !== playerId);
  const obrigado = eu.moedas >= GOLPE_OBRIGATORIO;
  const out: { acao: Acao; alvos: PlayerId[] }[] = [];
  for (const acao of Object.keys(REGRAS) as Acao[]) {
    const regra = REGRAS[acao];
    if (obrigado && acao !== 'GOLPE') continue;
    if (eu.moedas < regra.custo) continue;
    if (regra.alvo && outros.length === 0) continue;
    out.push({ acao, alvos: regra.alvo ? outros : [] });
  }
  return out;
}

/** O que alguém pode responder na janela aberta. `null` se não está nela. */
export function respostasPossiveis(
  state: MatchState,
  playerId: PlayerId,
): { contestar: boolean; bloquear: Personagem[] } | null {
  const v = state.vez;
  if (state.endReason !== null || !v.pendentes.includes(playerId)) return null;
  if (state.etapa === 'RESPOSTA_BLOQUEIO') return { contestar: true, bloquear: [] };
  if (state.etapa !== 'RESPOSTA_ACAO' || !v.acao) return null;
  const regra = REGRAS[v.acao];
  const contestar = regra.personagem !== null && !v.acaoContestada;
  const bloquear = bloqueadoresPossiveis(state).includes(playerId) ? [...regra.bloqueadores] : [];
  return { contestar, bloquear };
}

// ---------------------------------------------------------------------------
// Criação
// ---------------------------------------------------------------------------

export function createMatch({ matchId, seed, playerIds, options, iniciante }: CreateMatchParams): MatchState {
  if (playerIds.length < MIN_JOGADORES || playerIds.length > MAX_JOGADORES) {
    throw new RangeError(`o Blefe é de ${MIN_JOGADORES} a ${MAX_JOGADORES} jogadores`);
  }
  const primeiro = iniciante && playerIds.includes(iniciante) ? iniciante : playerIds[0]!;
  const baralho = embaralhar(baralhoCompleto(), createRng(`${seed}:inicio`));
  const jogadores: Record<PlayerId, Jogador> = {};
  playerIds.forEach((id, i) => {
    jogadores[id] = {
      // RN-05: com 2 jogadores, quem começa tem 1 moeda só.
      moedas: playerIds.length === 2 && id === primeiro ? MOEDAS_INICIAIS - 1 : MOEDAS_INICIAIS,
      cartas: baralho.slice(i * CARTAS_POR_JOGADOR, (i + 1) * CARTAS_POR_JOGADOR),
    };
  });
  const state: MatchState = {
    id: matchId,
    seed,
    options,
    playerOrder: [...playerIds],
    jogadores,
    baralho: baralho.slice(playerIds.length * CARTAS_POR_JOGADOR),
    etapa: 'ESCOLHER_ACAO',
    etapaSeq: 1,
    vez: novaVez(1, primeiro),
    rngSeq: 0,
    log: [],
    seq: 0,
    endReason: null,
    vencedores: null,
  };
  return registrar(state, { tipo: 'INICIO', playerId: primeiro });
}

function novaVez(numero: number, ator: PlayerId): Vez {
  return {
    numero,
    ator,
    acao: null,
    alvo: null,
    acaoContestada: false,
    bloqueio: null,
    pendentes: [],
    perdas: [],
    depois: 'FIM_DA_VEZ',
    compradas: [],
    pago: 0,
  };
}

function registrar(state: MatchState, lance: Omit<Lance, 'seq' | 'vez'>): MatchState {
  const seq = state.seq + 1;
  const log = [...state.log, { ...lance, seq, vez: state.vez.numero }].slice(-LOG_MAX);
  return { ...state, seq, log };
}

const comVez = (state: MatchState, patch: Partial<Vez>): MatchState => ({ ...state, vez: { ...state.vez, ...patch } });

const comJogador = (state: MatchState, id: PlayerId, patch: Partial<Jogador>): MatchState => ({
  ...state,
  jogadores: { ...state.jogadores, [id]: { ...state.jogadores[id]!, ...patch } },
});

const abrirEtapa = (state: MatchState, etapa: MatchState['etapa']): MatchState =>
  ({ ...state, etapa, etapaSeq: state.etapaSeq + 1 });

// ---------------------------------------------------------------------------
// Jogadas
// ---------------------------------------------------------------------------

export function applyMove(state: MatchState, move: Move): EngineResult {
  if (state.endReason !== null || state.etapa === 'FIM') return fail('WRONG_STATUS', 'PARTIDA_ENCERRADA');
  if (move.etapa !== state.etapaSeq) return fail('STALE_MOVE', 'JOGADA_ATRASADA');
  if (!state.jogadores[move.playerId]) return fail('FORBIDDEN_CARD', 'NAO_ESTA_NA_PARTIDA');
  if (!aguardando(state).includes(move.playerId)) return fail('NOT_YOUR_TURN', 'NAO_E_SUA_VEZ');

  switch (move.tipo) {
    case 'ACAO':
      if (state.etapa !== 'ESCOLHER_ACAO') return fail('WRONG_STATUS', 'FORA_DA_ETAPA');
      return declarar(state, move.playerId, move.acao, move.alvo);
    case 'PASSAR':
      if (state.etapa !== 'RESPOSTA_ACAO' && state.etapa !== 'RESPOSTA_BLOQUEIO') return fail('WRONG_STATUS', 'FORA_DA_ETAPA');
      return { ok: true, state: passar(state, move.playerId) };
    case 'CONTESTAR':
      return contestar(state, move.playerId);
    case 'BLOQUEAR':
      return bloquear(state, move.playerId, move.personagem);
    case 'PERDER':
      if (state.etapa !== 'PERDER_INFLUENCIA') return fail('WRONG_STATUS', 'FORA_DA_ETAPA');
      return perder(state, move.playerId, move.cartaId);
    case 'TROCAR':
      if (state.etapa !== 'TROCAR_CARTAS') return fail('WRONG_STATUS', 'FORA_DA_ETAPA');
      return trocar(state, move.playerId, move.manter);
  }
}

function declarar(state: MatchState, ator: PlayerId, acao: Acao, alvo: PlayerId | null): EngineResult {
  const possivel = acoesPossiveis(state, ator).find((a) => a.acao === acao);
  if (!possivel) {
    const eu = state.jogadores[ator]!;
    if (eu.moedas >= GOLPE_OBRIGATORIO) return fail('ILLEGAL_MOVE', 'GOLPE_OBRIGATORIO');
    if (eu.moedas < REGRAS[acao].custo) return fail('ILLEGAL_MOVE', 'MOEDAS_INSUFICIENTES');
    return fail('ILLEGAL_MOVE', 'ACAO_INVALIDA');
  }
  const regra = REGRAS[acao];
  if (regra.alvo) {
    if (alvo === null || !possivel.alvos.includes(alvo)) return fail('ILLEGAL_MOVE', 'ALVO_INVALIDO');
  } else if (alvo !== null) {
    return fail('ILLEGAL_MOVE', 'ACAO_SEM_ALVO');
  }

  // O custo sai na declaração (RN-15): volta só se o blefe for desmascarado.
  let next = comJogador(state, ator, { moedas: state.jogadores[ator]!.moedas - regra.custo });
  next = comVez(next, { acao, alvo, pago: regra.custo });
  next = registrar(next, {
    tipo: 'DECLAROU',
    playerId: ator,
    acao,
    alvo,
    ...(regra.personagem ? { personagem: regra.personagem } : {}),
  });

  if (acao === 'RENDA') return { ok: true, state: resolverAcao(next) };
  if (acao === 'GOLPE') {
    next = comVez(next, { perdas: [{ quem: alvo!, motivo: 'GOLPE' }], depois: 'FIM_DA_VEZ' });
    return { ok: true, state: processarPerdas(next) };
  }
  return { ok: true, state: abrirJanelaDaAcao(next) };
}

/**
 * Janela de resposta à ação: contestar (se há personagem e ninguém contestou
 * ainda) e bloquear (quem pode). Sem ninguém que possa responder, resolve.
 */
function abrirJanelaDaAcao(state: MatchState): MatchState {
  const v = state.vez;
  const regra = REGRAS[v.acao!];
  const podeContestar = regra.personagem !== null && !v.acaoContestada;
  const bloqueadores = bloqueadoresPossiveis(state);
  const pendentes = podeContestar
    ? vivos(state).filter((id) => id !== v.ator)
    : bloqueadores;
  if (pendentes.length === 0) return resolverAcao(state);
  return abrirEtapa(comVez(state, { pendentes }), 'RESPOSTA_ACAO');
}

function passar(state: MatchState, quem: PlayerId): MatchState {
  const pendentes = state.vez.pendentes.filter((id) => id !== quem);
  const next = comVez(state, { pendentes });
  if (pendentes.length > 0) return next;

  // Todos deixaram passar.
  if (state.etapa === 'RESPOSTA_BLOQUEIO') {
    const b = state.vez.bloqueio!;
    const bloqueado = registrar(next, { tipo: 'BLOQUEIO_ACEITO', playerId: b.quem, personagem: b.personagem });
    return fimDaVez(bloqueado);
  }
  return resolverAcao(next);
}

function contestar(state: MatchState, desafiante: PlayerId): EngineResult {
  const r = respostasPossiveis(state, desafiante);
  if (!r?.contestar) return fail('ILLEGAL_MOVE', 'NAO_DA_PARA_CONTESTAR');
  const v = state.vez;
  const sobreBloqueio = state.etapa === 'RESPOSTA_BLOQUEIO';
  const desafiado = sobreBloqueio ? v.bloqueio!.quem : v.ator;
  const personagem = sobreBloqueio ? v.bloqueio!.personagem : REGRAS[v.acao!].personagem!;

  let next = registrar(comVez(state, { pendentes: [] }), {
    tipo: 'CONTESTOU', playerId: desafiante, alvo: desafiado, personagem,
  });
  const dono = next.jogadores[desafiado]!;

  if (temPersonagem(dono, personagem)) {
    // RN-24: provou. Mostra, devolve ao baralho, embaralha e compra outra.
    next = registrar(next, { tipo: 'PROVOU', playerId: desafiado, personagem });
    next = substituirCarta(next, desafiado, personagem);
    next = comVez(next, {
      perdas: [{ quem: desafiante, motivo: 'CONTESTOU_E_ERROU' }],
      // Ação provada ainda pode ser bloqueada; bloqueio provado derruba a ação.
      ...(sobreBloqueio ? { depois: 'FIM_DA_VEZ' as const } : { depois: 'JANELA_DE_BLOQUEIO' as const, acaoContestada: true }),
    });
    return { ok: true, state: processarPerdas(next) };
  }

  // RN-23: não provou. Perde influência; a ação (ou o bloqueio) cai.
  next = registrar(next, { tipo: 'NAO_PROVOU', playerId: desafiado, personagem });
  if (sobreBloqueio) {
    next = comVez(next, {
      bloqueio: null,
      perdas: [{ quem: desafiado, motivo: 'BLEFE_DESMASCARADO' }],
      depois: 'RESOLVER_ACAO',
    });
  } else {
    // O custo volta para quem blefou a ação (RN-23).
    next = comJogador(next, v.ator, { moedas: next.jogadores[v.ator]!.moedas + v.pago });
    next = comVez(next, { pago: 0, perdas: [{ quem: desafiado, motivo: 'BLEFE_DESMASCARADO' }], depois: 'FIM_DA_VEZ' });
  }
  return { ok: true, state: processarPerdas(next) };
}

function bloquear(state: MatchState, quem: PlayerId, personagem: Personagem): EngineResult {
  const r = respostasPossiveis(state, quem);
  if (!r || !r.bloquear.includes(personagem)) return fail('ILLEGAL_MOVE', 'NAO_DA_PARA_BLOQUEAR');
  let next = registrar(state, { tipo: 'BLOQUEOU', playerId: quem, personagem, alvo: state.vez.ator });
  const pendentes = vivos(next).filter((id) => id !== quem);
  next = comVez(next, { bloqueio: { quem, personagem }, pendentes });
  return { ok: true, state: abrirEtapa(next, 'RESPOSTA_BLOQUEIO') };
}

/** Devolve a carta mostrada ao baralho, embaralha e compra uma nova. */
function substituirCarta(state: MatchState, id: PlayerId, personagem: Personagem): MatchState {
  const j = state.jogadores[id]!;
  const idx = j.cartas.findIndex((c) => !c.revelada && c.personagem === personagem);
  const mostrada = j.cartas[idx]!;
  const embaralhado = embaralharBaralho(state, [...state.baralho, mostrada]);
  const [nova, ...resto] = embaralhado.cartas;
  const cartas = j.cartas.map((c, i) => (i === idx ? nova! : c));
  return { ...comJogador(embaralhado.state, id, { cartas }), baralho: resto };
}

/**
 * Anda a fila de perdas. Quem já não tem influência sai da fila; quem tem uma
 * carta só perde essa, sem precisar escolher. Fila vazia: segue a vez.
 */
function processarPerdas(state: MatchState): MatchState {
  let next = state;
  for (;;) {
    if (next.endReason !== null) return next;
    const [primeira, ...resto] = next.vez.perdas;
    if (!primeira) return continuar(next);
    const j = next.jogadores[primeira.quem]!;
    const ocultas = j.cartas.filter((c) => !c.revelada);
    if (ocultas.length === 0) {
      next = comVez(next, { perdas: resto });
      continue;
    }
    if (ocultas.length === 1) {
      next = revelar(comVez(next, { perdas: resto }), primeira.quem, ocultas[0]!.id, primeira.motivo, false);
      continue;
    }
    return abrirEtapa(next, 'PERDER_INFLUENCIA');
  }
}

function perder(state: MatchState, quem: PlayerId, cartaId: CartaId): EngineResult {
  const [primeira, ...resto] = state.vez.perdas;
  if (!primeira || primeira.quem !== quem) return fail('NOT_YOUR_TURN', 'NAO_E_SUA_VEZ');
  const carta = state.jogadores[quem]!.cartas.find((c) => c.id === cartaId);
  if (!carta) return fail('FORBIDDEN_CARD', 'CARTA_NAO_E_SUA');
  if (carta.revelada) return fail('ILLEGAL_MOVE', 'CARTA_JA_REVELADA');
  const next = revelar(comVez(state, { perdas: resto }), quem, cartaId, primeira.motivo, false);
  return { ok: true, state: processarPerdas(next) };
}

function revelar(state: MatchState, quem: PlayerId, cartaId: CartaId, motivo: MotivoDaPerda, automatico: boolean): MatchState {
  const j = state.jogadores[quem]!;
  const cartas = j.cartas.map((c) => (c.id === cartaId ? { ...c, revelada: true } : c));
  const carta = cartas.find((c) => c.id === cartaId)!;
  let next = comJogador(state, quem, { cartas });
  next = registrar(next, {
    tipo: 'PERDEU', playerId: quem, personagem: carta.personagem, motivo, ...(automatico ? { automatico } : {}),
  });

  if (influencia(next.jogadores[quem]) === 0) {
    // RN-31: exilado devolve as moedas ao tesouro.
    next = comJogador(next, quem, { moedas: 0 });
    next = registrar(next, { tipo: 'ELIMINADO', playerId: quem });
    next = comVez(next, { pendentes: next.vez.pendentes.filter((id) => id !== quem) });
    const restantes = vivos(next);
    if (restantes.length === 1) {
      next = registrar(next, { tipo: 'VENCEU', playerId: restantes[0]! });
      return { ...next, etapa: 'FIM', etapaSeq: next.etapaSeq + 1, endReason: 'VITORIA', vencedores: [restantes[0]!] };
    }
  }
  return next;
}

function continuar(state: MatchState): MatchState {
  switch (state.vez.depois) {
    case 'RESOLVER_ACAO':
      return resolverAcao(state);
    case 'JANELA_DE_BLOQUEIO':
      return abrirJanelaDaAcao(state);
    case 'FIM_DA_VEZ':
      return fimDaVez(state);
  }
}

/** A ação passou por todas as janelas: acontece. */
function resolverAcao(state: MatchState): MatchState {
  const v = state.vez;
  const acao = v.acao!;
  const ator = v.ator;
  // Quem agiu pode ter sido eliminado no meio do caminho (contestou e perdeu).
  if (!estaVivo(state, ator)) return fimDaVez(state);

  switch (acao) {
    case 'RENDA':
    case 'AJUDA':
    case 'COBRAR': {
      const ganho = GANHO[acao]!;
      const next = comJogador(state, ator, { moedas: state.jogadores[ator]!.moedas + ganho });
      return fimDaVez(registrar(next, { tipo: 'RESOLVEU', playerId: ator, acao, moedas: ganho }));
    }
    case 'EXTORQUIR': {
      const alvo = v.alvo!;
      const levado = Math.min(GANHO.EXTORQUIR!, state.jogadores[alvo]!.moedas);
      let next = comJogador(state, alvo, { moedas: state.jogadores[alvo]!.moedas - levado });
      next = comJogador(next, ator, { moedas: next.jogadores[ator]!.moedas + levado });
      return fimDaVez(registrar(next, { tipo: 'RESOLVEU', playerId: ator, acao, alvo, moedas: levado }));
    }
    case 'ENCOMENDAR': {
      const alvo = v.alvo!;
      const next = registrar(state, { tipo: 'RESOLVEU', playerId: ator, acao, alvo });
      if (!estaVivo(next, alvo)) return fimDaVez(next);
      return processarPerdas(comVez(next, { perdas: [{ quem: alvo, motivo: 'ENCOMENDA' }], depois: 'FIM_DA_VEZ' }));
    }
    case 'TROCAR': {
      const compradas = state.baralho.slice(0, CARTAS_DA_TROCA);
      const next = { ...comVez(state, { compradas }), baralho: state.baralho.slice(CARTAS_DA_TROCA) };
      return abrirEtapa(next, 'TROCAR_CARTAS');
    }
    case 'GOLPE':
      // O Golpe nunca passa por aqui: a perda já foi enfileirada na declaração.
      return fimDaVez(state);
  }
}

/** Cartas que a Cartomante tem para escolher: as ocultas dela e as compradas. */
export function opcoesDaTroca(state: MatchState): { cartas: Carta[]; manter: number } | null {
  if (state.etapa !== 'TROCAR_CARTAS') return null;
  const j = state.jogadores[state.vez.ator]!;
  const ocultas = j.cartas.filter((c) => !c.revelada);
  return { cartas: [...ocultas, ...state.vez.compradas], manter: ocultas.length };
}

function trocar(state: MatchState, quem: PlayerId, manter: CartaId[]): EngineResult {
  const opcoes = opcoesDaTroca(state)!;
  const ids = new Set(opcoes.cartas.map((c) => c.id));
  if (new Set(manter).size !== manter.length || manter.length !== opcoes.manter) {
    return fail('ILLEGAL_MOVE', 'ESCOLHA_A_QUANTIDADE_CERTA');
  }
  if (!manter.every((id) => ids.has(id))) return fail('FORBIDDEN_CARD', 'CARTA_NAO_E_SUA');

  const j = state.jogadores[quem]!;
  const novas = opcoes.cartas.filter((c) => manter.includes(c.id));
  const devolvidas = opcoes.cartas.filter((c) => !manter.includes(c.id));
  let i = 0;
  const cartas = j.cartas.map((c) => (c.revelada ? c : novas[i++]!));
  const embaralhado = embaralharBaralho(state, [...state.baralho, ...devolvidas]);
  let next: MatchState = { ...comJogador(embaralhado.state, quem, { cartas }), baralho: embaralhado.cartas };
  next = comVez(next, { compradas: [] });
  next = registrar(next, { tipo: 'TROCOU', playerId: quem });
  return { ok: true, state: fimDaVez(next) };
}

function fimDaVez(state: MatchState): MatchState {
  if (state.endReason !== null) return state;
  const ordem = state.playerOrder;
  const i = ordem.indexOf(state.vez.ator);
  let proximo = state.vez.ator;
  for (let k = 1; k <= ordem.length; k++) {
    const id = ordem[(i + k) % ordem.length]!;
    if (estaVivo(state, id)) { proximo = id; break; }
  }
  const next = { ...state, vez: novaVez(state.vez.numero + 1, proximo) };
  return abrirEtapa(next, 'ESCOLHER_ACAO');
}

// ---------------------------------------------------------------------------
// Tempo estourado e fim
// ---------------------------------------------------------------------------

/**
 * A jogada que o sistema faz por quem estourou o tempo. Sempre legal por
 * construção, e sempre a mais conservadora: Renda (ou o Golpe obrigatório),
 * deixar passar, revelar a primeira carta, ficar com as cartas que tinha.
 */
export function autoMove(state: MatchState, playerId: PlayerId): Move {
  const etapa = state.etapaSeq;
  switch (state.etapa) {
    case 'ESCOLHER_ACAO': {
      const eu = state.jogadores[playerId]!;
      if (eu.moedas >= GOLPE_OBRIGATORIO) {
        const alvo = vivos(state).find((id) => id !== playerId)!;
        return { tipo: 'ACAO', playerId, etapa, acao: 'GOLPE', alvo };
      }
      return { tipo: 'ACAO', playerId, etapa, acao: 'RENDA', alvo: null };
    }
    case 'RESPOSTA_ACAO':
    case 'RESPOSTA_BLOQUEIO':
      return { tipo: 'PASSAR', playerId, etapa };
    case 'PERDER_INFLUENCIA': {
      const carta = state.jogadores[playerId]!.cartas.find((c) => !c.revelada)!;
      return { tipo: 'PERDER', playerId, etapa, cartaId: carta.id };
    }
    case 'TROCAR_CARTAS': {
      const j = state.jogadores[playerId]!;
      return { tipo: 'TROCAR', playerId, etapa, manter: j.cartas.filter((c) => !c.revelada).map((c) => c.id) };
    }
    case 'FIM':
      throw new Error('partida encerrada não tem jogada automática');
  }
}

export function endMatch(state: MatchState, reason: EndReason): MatchState {
  if (state.endReason !== null) return state;
  return { ...state, etapa: 'FIM', etapaSeq: state.etapaSeq + 1, endReason: reason, vencedores: [] };
}
