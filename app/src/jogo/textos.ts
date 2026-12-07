/**
 * Nomes e frases do jogo, num lugar só. Os personagens, as ações e o histórico
 * falam a mesma língua em todas as telas.
 */

import type { Acao, Lance, MotivoDaPerda, Personagem } from '@blefe/rules';

export interface Figura {
  nome: string;
  emoji: string;
  cor: string;
  /** O que a carta faz, em uma linha. */
  poder: string;
}

/** Arte própria: cor e emoji, sem imitar carta de jogo nenhum. */
export const FIGURAS: Record<Personagem, Figura> = {
  CORONEL: { nome: 'Coronel', emoji: '🎩', cor: '#e0a33a', poder: 'Cobra 3 moedas · bloqueia a Ajuda Externa' },
  JAGUNCO: { nome: 'Jagunço', emoji: '🗡️', cor: '#ef4d5a', poder: 'Paga 3 e encomenda uma influência' },
  CONTRABANDISTA: { nome: 'Contrabandista', emoji: '🧳', cor: '#6594fa', poder: 'Extorque 2 moedas · bloqueia extorsão' },
  CARTOMANTE: { nome: 'Cartomante', emoji: '🔮', cor: '#b580ca', poder: 'Troca cartas com o baralho · bloqueia extorsão' },
  BENZEDEIRA: { nome: 'Benzedeira', emoji: '🌿', cor: '#3fb98a', poder: 'Fecha o corpo: bloqueia a encomenda' },
};

export const NOME_ACAO: Record<Acao, string> = {
  RENDA: 'Renda',
  AJUDA: 'Ajuda Externa',
  GOLPE: 'Golpe',
  COBRAR: 'Cobrar',
  ENCOMENDAR: 'Encomendar',
  EXTORQUIR: 'Extorquir',
  TROCAR: 'Trocar',
};

export const RESUMO_ACAO: Record<Acao, string> = {
  RENDA: '+1 moeda. Ninguém impede.',
  AJUDA: '+2 moedas. Qualquer Coronel bloqueia.',
  GOLPE: 'Paga 7: o alvo perde uma influência. Ninguém impede.',
  COBRAR: '+3 moedas, dizendo ser Coronel.',
  ENCOMENDAR: 'Paga 3, dizendo ser Jagunço: o alvo perde uma influência.',
  EXTORQUIR: 'Leva 2 moedas do alvo, dizendo ser Contrabandista.',
  TROCAR: 'Compra 2 cartas, fica com as que quiser, dizendo ser Cartomante.',
};

/** Um ícone por ação, para o botão e o palco. */
export const ICONE_ACAO: Record<Acao, string> = {
  RENDA: '🪙',
  AJUDA: '🤝',
  GOLPE: '💥',
  COBRAR: '🎩',
  ENCOMENDAR: '🗡️',
  EXTORQUIR: '🧳',
  TROCAR: '🔮',
};

/** O efeito em moedas (ou cartas), curto, para o selo do botão. */
export const EFEITO_ACAO: Record<Acao, { texto: string; tipo: 'ganho' | 'custo' | 'neutro' }> = {
  RENDA: { texto: '+1', tipo: 'ganho' },
  AJUDA: { texto: '+2', tipo: 'ganho' },
  GOLPE: { texto: '−7', tipo: 'custo' },
  COBRAR: { texto: '+3', tipo: 'ganho' },
  ENCOMENDAR: { texto: '−3', tipo: 'custo' },
  EXTORQUIR: { texto: '+2', tipo: 'ganho' },
  TROCAR: { texto: '⇄', tipo: 'neutro' },
};

/** A linha de baixo do botão das ações gerais (as de personagem dizem "como X"). */
export const DICA_ACAO: Partial<Record<Acao, string>> = {
  RENDA: 'ninguém impede',
  AJUDA: 'o Coronel bloqueia',
  GOLPE: 'ninguém impede',
};

export const MOTIVO: Record<MotivoDaPerda, string> = {
  GOLPE: 'pelo Golpe',
  ENCOMENDA: 'pela encomenda',
  CONTESTOU_E_ERROU: 'por duvidar à toa',
  BLEFE_DESMASCARADO: 'pelo blefe desmascarado',
};

export const nomeDe = (p: Personagem): string => FIGURAS[p].nome;

/** Ícone e tom de cada lance no histórico: o olho acha o que importa. */
export function marcaDoLance(l: Lance): { icone: string; tom: 'ruim' | 'bom' | 'neutro' } {
  switch (l.tipo) {
    case 'INICIO': return { icone: '🎬', tom: 'neutro' };
    case 'DECLAROU': return { icone: l.acao ? ICONE_ACAO[l.acao] : '•', tom: 'neutro' };
    case 'CONTESTOU': return { icone: '🤨', tom: 'neutro' };
    case 'PROVOU': return { icone: '✅', tom: 'bom' };
    case 'NAO_PROVOU': return { icone: '🤥', tom: 'ruim' };
    case 'BLOQUEOU': return { icone: '🛡️', tom: 'neutro' };
    case 'BLOQUEIO_ACEITO': return { icone: '🛡️', tom: 'neutro' };
    case 'RESOLVEU': return { icone: '✔', tom: 'neutro' };
    case 'PERDEU': return { icone: '💔', tom: 'ruim' };
    case 'ELIMINADO': return { icone: '🚪', tom: 'ruim' };
    case 'TROCOU': return { icone: '🔮', tom: 'neutro' };
    case 'VENCEU': return { icone: '🏆', tom: 'bom' };
  }
}

/** A frase de um lance do histórico. `nome` resolve o apelido (ou "Você"). */
export function frasesDoLance(l: Lance, nome: (id: string | null | undefined) => string): string {
  const quem = nome(l.playerId);
  const p = l.personagem ? nomeDe(l.personagem) : '';
  switch (l.tipo) {
    case 'INICIO': return `${quem} começa a partida`;
    case 'DECLAROU': {
      const contra = l.alvo ? ` contra ${nome(l.alvo)}` : '';
      return l.acao ? `${quem} pede ${NOME_ACAO[l.acao]}${contra}${p ? ` (diz ser ${p})` : ''}` : quem;
    }
    case 'CONTESTOU': return `${quem} duvida que ${nome(l.alvo)} seja ${p}`;
    case 'PROVOU': return `${quem} mostra ${p} e troca a carta`;
    case 'NAO_PROVOU': return `${quem} não tinha ${p}!`;
    case 'BLOQUEOU': return `${quem} bloqueia com ${p}`;
    case 'BLOQUEIO_ACEITO': return `O bloqueio de ${quem} valeu`;
    case 'RESOLVEU':
      if (l.acao === 'EXTORQUIR') return `${quem} leva ${l.moedas ?? 0} de ${nome(l.alvo)}`;
      if (l.acao === 'ENCOMENDAR') return `A encomenda contra ${nome(l.alvo)} vingou`;
      return `${quem} ganha ${l.moedas ?? 0} ${l.moedas === 1 ? 'moeda' : 'moedas'}`;
    case 'PERDEU': return `${quem} perde ${p}${l.motivo ? ` ${MOTIVO[l.motivo]}` : ''}${l.automatico ? ' (automático)' : ''}`;
    case 'ELIMINADO': return `${quem} foi exilado`;
    case 'TROCOU': return `${quem} trocou cartas com o baralho`;
    case 'VENCEU': return `${quem} venceu!`;
  }
}
