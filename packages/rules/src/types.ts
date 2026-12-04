/**
 * Tipos do motor de regras do Blefe.
 *
 * O motor é puro e determinístico: tempo e aleatoriedade entram por parâmetro
 * (a semente da partida), nunca de `Date.now()` ou `Math.random()`. É o que
 * permite simular mil partidas num teste e reproduzir qualquer bug pela
 * semente.
 *
 * Regras completas e as escolhas de cada variação em `docs/regras.md` (RN-*).
 */

export type PlayerId = string;

/** Os cinco personagens da Corte. Nomes e arte próprios (RN-02). */
export const PERSONAGENS = ['CORONEL', 'JAGUNCO', 'CONTRABANDISTA', 'CARTOMANTE', 'BENZEDEIRA'] as const;
export type Personagem = (typeof PERSONAGENS)[number];

/** `"CORONEL-1"`, `"BENZEDEIRA-3"`. Estável na partida inteira. */
export type CartaId = string;

export interface Carta {
  id: CartaId;
  personagem: Personagem;
  /** Revelada = influência perdida, virada para cima até o fim (RN-30). */
  revelada: boolean;
}

export const COPIAS_POR_PERSONAGEM = 3;
export const TOTAL_DE_CARTAS = PERSONAGENS.length * COPIAS_POR_PERSONAGEM;
export const CARTAS_POR_JOGADOR = 2;
export const MOEDAS_INICIAIS = 2;
export const MIN_JOGADORES = 2;
export const MAX_JOGADORES = 6;
/** Com isso ou mais no começo da vez, só o Golpe é permitido (RN-13). */
export const GOLPE_OBRIGATORIO = 10;

export const ACOES = ['RENDA', 'AJUDA', 'GOLPE', 'COBRAR', 'ENCOMENDAR', 'EXTORQUIR', 'TROCAR'] as const;
export type Acao = (typeof ACOES)[number];

export interface RegraDaAcao {
  custo: number;
  /** Precisa escolher outro jogador. */
  alvo: boolean;
  /** Personagem que quem age declara ter. `null` nas ações gerais. */
  personagem: Personagem | null;
  /** Quem bloqueia declara um destes. */
  bloqueadores: readonly Personagem[];
  /** `QUALQUER`: qualquer outro jogador vivo pode bloquear. `ALVO`: só o alvo. */
  quemBloqueia: 'QUALQUER' | 'ALVO' | null;
}

export const REGRAS: Record<Acao, RegraDaAcao> = {
  RENDA: { custo: 0, alvo: false, personagem: null, bloqueadores: [], quemBloqueia: null },
  AJUDA: { custo: 0, alvo: false, personagem: null, bloqueadores: ['CORONEL'], quemBloqueia: 'QUALQUER' },
  GOLPE: { custo: 7, alvo: true, personagem: null, bloqueadores: [], quemBloqueia: null },
  COBRAR: { custo: 0, alvo: false, personagem: 'CORONEL', bloqueadores: [], quemBloqueia: null },
  ENCOMENDAR: { custo: 3, alvo: true, personagem: 'JAGUNCO', bloqueadores: ['BENZEDEIRA'], quemBloqueia: 'ALVO' },
  EXTORQUIR: { custo: 0, alvo: true, personagem: 'CONTRABANDISTA', bloqueadores: ['CONTRABANDISTA', 'CARTOMANTE'], quemBloqueia: 'ALVO' },
  TROCAR: { custo: 0, alvo: false, personagem: 'CARTOMANTE', bloqueadores: [], quemBloqueia: null },
};

/** Moedas que cada ação rende a quem age, quando dá certo. */
export const GANHO: Partial<Record<Acao, number>> = { RENDA: 1, AJUDA: 2, COBRAR: 3, EXTORQUIR: 2 };
/** Quantas cartas a Cartomante compra para escolher. */
export const CARTAS_DA_TROCA = 2;

/**
 * Ritmo da mesa: quanto tempo cada um tem para decidir. Muda só o relógio da
 * sala, nunca a regra.
 */
export const RITMOS = ['CALMO', 'NORMAL', 'RAPIDO'] as const;
export type Ritmo = (typeof RITMOS)[number];

export interface MatchOptions {
  ritmo: Ritmo;
}

export const DEFAULT_OPTIONS: MatchOptions = { ritmo: 'NORMAL' };

export interface Jogador {
  moedas: number;
  /** Sempre duas, reveladas ou não. */
  cartas: Carta[];
}

/**
 * O ponto da vez em que a partida está.
 *
 * - `ESCOLHER_ACAO`: quem está na vez escolhe uma ação.
 * - `RESPOSTA_ACAO`: os outros podem contestar a ação ou bloqueá-la.
 * - `RESPOSTA_BLOQUEIO`: todos menos quem bloqueou podem contestar o bloqueio.
 * - `PERDER_INFLUENCIA`: alguém escolhe qual carta revelar.
 * - `TROCAR_CARTAS`: a Cartomante escolhe com quais cartas fica.
 * - `FIM`: a partida acabou.
 */
export type Etapa =
  | 'ESCOLHER_ACAO'
  | 'RESPOSTA_ACAO'
  | 'RESPOSTA_BLOQUEIO'
  | 'PERDER_INFLUENCIA'
  | 'TROCAR_CARTAS'
  | 'FIM';

export type MotivoDaPerda = 'GOLPE' | 'ENCOMENDA' | 'CONTESTOU_E_ERROU' | 'BLEFE_DESMASCARADO';

export interface Perda {
  quem: PlayerId;
  motivo: MotivoDaPerda;
}

/** O que fazer quando as perdas pendentes acabarem. */
export type Continuacao = 'RESOLVER_ACAO' | 'JANELA_DE_BLOQUEIO' | 'FIM_DA_VEZ';

export interface Bloqueio {
  quem: PlayerId;
  personagem: Personagem;
}

export interface Vez {
  numero: number;
  ator: PlayerId;
  acao: Acao | null;
  alvo: PlayerId | null;
  /** A ação já foi contestada (e provada): ninguém mais contesta. */
  acaoContestada: boolean;
  bloqueio: Bloqueio | null;
  /** Quem ainda pode responder na janela aberta. */
  pendentes: PlayerId[];
  perdas: Perda[];
  depois: Continuacao;
  /** Cartas compradas pela Cartomante, ainda fora do baralho. */
  compradas: Carta[];
  /** Quanto quem age pagou pela ação (devolvido se o blefe cair). */
  pago: number;
}

export type TipoDeLance =
  | 'INICIO'
  | 'DECLAROU'
  | 'CONTESTOU'
  | 'PROVOU'
  | 'NAO_PROVOU'
  | 'BLOQUEOU'
  | 'BLOQUEIO_ACEITO'
  | 'RESOLVEU'
  | 'PERDEU'
  | 'ELIMINADO'
  | 'TROCOU'
  | 'VENCEU';

export interface Lance {
  seq: number;
  vez: number;
  tipo: TipoDeLance;
  playerId: PlayerId | null;
  acao?: Acao;
  alvo?: PlayerId | null;
  /** Personagem declarado, mostrado ou revelado. Sempre informação pública. */
  personagem?: Personagem;
  moedas?: number;
  motivo?: MotivoDaPerda;
  /** O sistema decidiu por quem estourou o tempo. */
  automatico?: boolean;
}

export type EndReason = 'VITORIA' | 'ENCERRADA_PELO_HOST' | 'ENCERRADA_POR_AUSENCIA';

export interface MatchState {
  id: string;
  seed: string;
  options: MatchOptions;
  playerOrder: PlayerId[];
  jogadores: Record<PlayerId, Jogador>;
  /** O Baralho da Corte, de cima para baixo. */
  baralho: Carta[];
  etapa: Etapa;
  /** Sobe a cada decisão nova aberta. Jogada de etapa velha é recusada. */
  etapaSeq: number;
  vez: Vez;
  /** Quantos embaralhamentos já aconteceram: cada um tem semente própria. */
  rngSeq: number;
  log: Lance[];
  seq: number;
  endReason: EndReason | null;
  vencedores: PlayerId[] | null;
}

export type Move =
  | { tipo: 'ACAO'; playerId: PlayerId; etapa: number; acao: Acao; alvo: PlayerId | null }
  | { tipo: 'PASSAR'; playerId: PlayerId; etapa: number }
  | { tipo: 'CONTESTAR'; playerId: PlayerId; etapa: number }
  | { tipo: 'BLOQUEAR'; playerId: PlayerId; etapa: number; personagem: Personagem }
  | { tipo: 'PERDER'; playerId: PlayerId; etapa: number; cartaId: CartaId }
  | { tipo: 'TROCAR'; playerId: PlayerId; etapa: number; manter: CartaId[] };

export type EngineError =
  | 'WRONG_STATUS' | 'STALE_MOVE' | 'NOT_YOUR_TURN' | 'FORBIDDEN_CARD' | 'ILLEGAL_MOVE';

export type EngineResult =
  | { ok: true; state: MatchState }
  | { ok: false; code: EngineError; motivo: string };
