/**
 * O que cada jogador tem direito de ver.
 *
 * Montado por allowlist: só sai o que está escrito aqui. As cartas ocultas dos
 * outros e o baralho nunca saem — só a contagem. Carta revelada é pública. As
 * cartas compradas pela Cartomante só aparecem para quem está trocando.
 */

import {
  acoesPossiveis,
  aguardando,
  estaVivo,
  influencia,
  opcoesDaTroca,
  respostasPossiveis,
} from './engine.js';
import type {
  Acao,
  Bloqueio,
  Carta,
  CartaId,
  EndReason,
  Etapa,
  Lance,
  MatchOptions,
  MatchState,
  MotivoDaPerda,
  Personagem,
  PlayerId,
} from './types.js';

export interface JogadorVisivel {
  id: PlayerId;
  moedas: number;
  /** Personagens já revelados, na ordem das cartas. */
  reveladas: Personagem[];
  /** Quantas cartas ainda viradas para baixo. */
  ocultas: number;
  vivo: boolean;
}

export interface MinhasOpcoes {
  /** Na minha vez: as ações que posso declarar e os alvos de cada uma. */
  acoes: { acao: Acao; alvos: PlayerId[] }[];
  /** Numa janela aberta para mim. */
  resposta: { contestar: boolean; bloquear: Personagem[] } | null;
  /** Tenho de escolher qual carta revelar. */
  perder: CartaId[] | null;
  /** Sou a Cartomante escolhendo. */
  troca: { cartas: Carta[]; manter: number } | null;
}

export interface MatchView {
  matchId: string;
  options: MatchOptions;
  playerOrder: PlayerId[];
  jogadores: JogadorVisivel[];
  /** As minhas duas cartas, com as ocultas à mostra. Vazio para quem assiste. */
  minhasCartas: Carta[];
  baralho: number;
  etapa: Etapa;
  etapaSeq: number;
  vezNumero: number;
  /** Quem está na vez (quem age). */
  ator: PlayerId;
  acao: Acao | null;
  alvo: PlayerId | null;
  acaoContestada: boolean;
  bloqueio: Bloqueio | null;
  /** Quem a mesa está esperando. Público: todo mundo vê quem ainda não respondeu. */
  aguardando: PlayerId[];
  /** Motivo da perda que está sendo escolhida agora. */
  motivoDaPerda: MotivoDaPerda | null;
  minhasOpcoes: MinhasOpcoes;
  log: Lance[];
  endReason: EndReason | null;
  vencedores: PlayerId[] | null;
}

const VAZIAS: MinhasOpcoes = { acoes: [], resposta: null, perder: null, troca: null };

export function project(state: MatchState, viewerId: PlayerId | null): MatchView {
  const sentado = viewerId !== null && state.playerOrder.includes(viewerId);
  const v = state.vez;

  const jogadores: JogadorVisivel[] = state.playerOrder.map((id) => {
    const j = state.jogadores[id]!;
    return {
      id,
      moedas: j.moedas,
      reveladas: j.cartas.filter((c) => c.revelada).map((c) => c.personagem),
      ocultas: influencia(j),
      vivo: estaVivo(state, id),
    };
  });

  let minhasOpcoes = VAZIAS;
  if (sentado && state.endReason === null) {
    const perdaMinha = state.etapa === 'PERDER_INFLUENCIA' && v.perdas[0]?.quem === viewerId;
    const trocaMinha = state.etapa === 'TROCAR_CARTAS' && v.ator === viewerId;
    minhasOpcoes = {
      acoes: acoesPossiveis(state, viewerId),
      resposta: respostasPossiveis(state, viewerId),
      perder: perdaMinha
        ? state.jogadores[viewerId]!.cartas.filter((c) => !c.revelada).map((c) => c.id)
        : null,
      troca: trocaMinha ? opcoesDaTroca(state) : null,
    };
  }

  return {
    matchId: state.id,
    options: state.options,
    playerOrder: [...state.playerOrder],
    jogadores,
    minhasCartas: sentado ? state.jogadores[viewerId]!.cartas.map((c) => ({ ...c })) : [],
    baralho: state.baralho.length,
    etapa: state.etapa,
    etapaSeq: state.etapaSeq,
    vezNumero: v.numero,
    ator: v.ator,
    acao: v.acao,
    alvo: v.alvo,
    acaoContestada: v.acaoContestada,
    bloqueio: v.bloqueio,
    aguardando: aguardando(state),
    motivoDaPerda: state.etapa === 'PERDER_INFLUENCIA' ? v.perdas[0]?.motivo ?? null : null,
    minhasOpcoes,
    // O log só carrega o que já é público: personagem declarado, mostrado ou revelado.
    log: state.log.map((l) => ({ ...l })),
    endReason: state.endReason,
    vencedores: state.vencedores,
  };
}
