/**
 * Decisão dos bots.
 *
 * O bot recebe a MESMA projeção de um humano (`MatchView`): as cartas dele, as
 * reveladas da mesa, as moedas e o histórico público. As cartas ocultas dos
 * outros não existem deste lado, então não há como ele trapacear nem por
 * descuido.
 *
 * Três dificuldades:
 * - `FACIL`: age ao acaso entre o que pode pagar, blefa sem critério e quase
 *   nunca contesta.
 * - `MEDIO`: usa os personagens que tem, blefa às vezes, bloqueia com o que tem
 *   e contesta quando a conta das cartas visíveis diz que é mentira.
 * - `DIFICIL`: além disso, mira quem está mais perto de vencer, blefa o que a
 *   mesa ainda não viu e arrisca o bloqueio quando ia morrer de qualquer jeito.
 */

import {
  COPIAS_POR_PERSONAGEM,
  GOLPE_OBRIGATORIO,
  REGRAS,
  type Acao,
  type CartaId,
  type MatchView,
  type Personagem,
  type PlayerId,
  type Rng,
} from '@blefe/rules';

export const BOT_DIFFICULTIES = ['FACIL', 'MEDIO', 'DIFICIL'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];

export type Decisao =
  | { tipo: 'ACAO'; acao: Acao; alvo: PlayerId | null }
  | { tipo: 'PASSAR' }
  | { tipo: 'CONTESTAR' }
  | { tipo: 'BLOQUEAR'; personagem: Personagem }
  | { tipo: 'PERDER'; cartaId: CartaId }
  | { tipo: 'TROCAR'; manter: CartaId[] };

/** Ordem de apego: a última da lista é a primeira a ir embora. */
const VALOR: Record<Personagem, number> = {
  CORONEL: 5,
  JAGUNCO: 4,
  BENZEDEIRA: 3.5,
  CONTRABANDISTA: 3,
  CARTOMANTE: 2,
};

const chance = (rng: Rng, p: number): boolean => rng.nextInt(1000) < p * 1000;

function minhasOcultas(v: MatchView): Personagem[] {
  return v.minhasCartas.filter((c) => !c.revelada).map((c) => c.personagem);
}

/** Quantas cópias do personagem eu já sei onde estão (minhas + reveladas). */
function copiasConhecidas(v: MatchView, p: Personagem): number {
  const minhas = minhasOcultas(v).filter((x) => x === p).length;
  const reveladas = v.jogadores.reduce((s, j) => s + j.reveladas.filter((x) => x === p).length, 0);
  return minhas + reveladas;
}

/** Quanto alguém ameaça: influência pesa mais que moeda. */
function ameaca(v: MatchView, id: PlayerId): number {
  const j = v.jogadores.find((x) => x.id === id)!;
  return j.ocultas * 10 + j.moedas;
}

function alvoPreferido(v: MatchView, alvos: PlayerId[], difficulty: BotDifficulty, rng: Rng, porMoedas = false): PlayerId {
  if (difficulty === 'FACIL') return alvos[rng.nextInt(alvos.length)]!;
  const nota = (id: PlayerId) => {
    const j = v.jogadores.find((x) => x.id === id)!;
    return (porMoedas ? j.moedas * 10 : ameaca(v, id)) + rng.nextInt(100) / 1000;
  };
  return [...alvos].sort((a, b) => nota(b) - nota(a))[0]!;
}

/** O personagem foi declarado por alguém nesta partida e não caiu desde então? */
function declarouAntes(v: MatchView, id: PlayerId, p: Personagem): boolean {
  return v.log.some((l) => l.playerId === id && (l.tipo === 'DECLAROU' || l.tipo === 'BLOQUEOU') && l.personagem === p);
}

function escolherAcao(v: MatchView, eu: PlayerId, difficulty: BotDifficulty, rng: Rng): Decisao {
  const opcoes = v.minhasOpcoes.acoes;
  const pode = (a: Acao) => opcoes.find((o) => o.acao === a);
  const meu = v.jogadores.find((j) => j.id === eu)!;
  const tenho = new Set(minhasOcultas(v));

  const golpe = pode('GOLPE');
  if (golpe && (meu.moedas >= GOLPE_OBRIGATORIO || difficulty !== 'FACIL')) {
    return { tipo: 'ACAO', acao: 'GOLPE', alvo: alvoPreferido(v, golpe.alvos, difficulty, rng) };
  }

  if (difficulty === 'FACIL') {
    const o = opcoes[rng.nextInt(opcoes.length)]!;
    return { tipo: 'ACAO', acao: o.acao, alvo: o.alvos.length ? o.alvos[rng.nextInt(o.alvos.length)]! : null };
  }

  const blefe = difficulty === 'DIFICIL' ? 0.22 : 0.12;
  // Blefar personagem que a mesa já esgotou é pedir para ser contestado.
  const blefavel = (p: Personagem) => copiasConhecidas(v, p) < COPIAS_POR_PERSONAGEM;
  const usa = (p: Personagem) => tenho.has(p) || (blefavel(p) && chance(rng, blefe));

  const encomendar = pode('ENCOMENDAR');
  if (encomendar && usa('JAGUNCO')) {
    return { tipo: 'ACAO', acao: 'ENCOMENDAR', alvo: alvoPreferido(v, encomendar.alvos, difficulty, rng) };
  }
  if (pode('COBRAR') && usa('CORONEL')) return { tipo: 'ACAO', acao: 'COBRAR', alvo: null };

  const extorquir = pode('EXTORQUIR');
  if (extorquir) {
    const ricos = extorquir.alvos.filter((id) => (v.jogadores.find((j) => j.id === id)?.moedas ?? 0) >= 2);
    if (ricos.length > 0 && usa('CONTRABANDISTA')) {
      return { tipo: 'ACAO', acao: 'EXTORQUIR', alvo: alvoPreferido(v, ricos, difficulty, rng, true) };
    }
  }
  if (pode('TROCAR') && tenho.has('CARTOMANTE') && !tenho.has('CORONEL') && chance(rng, 0.5)) {
    return { tipo: 'ACAO', acao: 'TROCAR', alvo: null };
  }

  // Ajuda é arriscada se alguém já mostrou que tem (ou diz ter) Coronel.
  const coronelNaMesa = v.jogadores.some((j) => j.id !== eu && j.vivo && declarouAntes(v, j.id, 'CORONEL'));
  if (pode('AJUDA') && !coronelNaMesa && chance(rng, 0.6)) return { tipo: 'ACAO', acao: 'AJUDA', alvo: null };
  return { tipo: 'ACAO', acao: 'RENDA', alvo: null };
}

function responder(v: MatchView, eu: PlayerId, difficulty: BotDifficulty, rng: Rng): Decisao {
  const r = v.minhasOpcoes.resposta!;
  const tenho = minhasOcultas(v);
  const minhaInfluencia = tenho.length;
  const sobreBloqueio = v.etapa === 'RESPOSTA_BLOQUEIO';
  const desafiado = sobreBloqueio ? v.bloqueio!.quem : v.ator;
  const personagem = sobreBloqueio ? v.bloqueio!.personagem : v.acao ? REGRAS[v.acao].personagem : null;
  const souAlvo = v.alvo === eu;

  // 1. Bloquear com o que tenho, sempre.
  const comCarta = r.bloquear.find((p) => tenho.includes(p));
  if (comCarta) return { tipo: 'BLOQUEAR', personagem: comCarta };

  // 2. Contestar quando é certeza: todas as cópias já estão à vista.
  if (r.contestar && personagem && copiasConhecidas(v, personagem) >= COPIAS_POR_PERSONAGEM) {
    return { tipo: 'CONTESTAR' };
  }

  // 3. Encomenda contra mim com uma influência só: morrer calado não é opção.
  if (!sobreBloqueio && souAlvo && v.acao === 'ENCOMENDAR' && minhaInfluencia === 1 && difficulty !== 'FACIL') {
    if (r.bloquear.includes('BENZEDEIRA') && chance(rng, difficulty === 'DIFICIL' ? 0.7 : 0.5)) {
      return { tipo: 'BLOQUEAR', personagem: 'BENZEDEIRA' };
    }
    if (r.contestar) return { tipo: 'CONTESTAR' };
  }

  // 4. Blefar o bloqueio de vez em quando.
  if (r.bloquear.length > 0 && difficulty !== 'FACIL') {
    const p = r.bloquear[rng.nextInt(r.bloquear.length)]!;
    const prob = (difficulty === 'DIFICIL' ? 0.25 : 0.12) * (copiasConhecidas(v, p) >= 2 ? 0.3 : 1);
    if (copiasConhecidas(v, p) < COPIAS_POR_PERSONAGEM && chance(rng, prob)) return { tipo: 'BLOQUEAR', personagem: p };
  }

  // 5. Contestar por desconfiança.
  if (r.contestar && personagem) {
    const conhecidas = copiasConhecidas(v, personagem);
    let prob = difficulty === 'FACIL' ? 0.05 : 0.06 + conhecidas * 0.12;
    // Quem já declarou o mesmo personagem antes parece mais honesto.
    if (declarouAntes(v, desafiado, personagem)) prob *= 0.5;
    // Com uma influência só, contestar errado é morrer.
    if (minhaInfluencia === 1) prob *= 0.5;
    // Ação que me tira coisa vale o risco.
    if (souAlvo && difficulty === 'DIFICIL') prob *= 1.6;
    if (chance(rng, Math.min(prob, 0.85))) return { tipo: 'CONTESTAR' };
  }
  return { tipo: 'PASSAR' };
}

export function decidir(v: MatchView, eu: PlayerId, difficulty: BotDifficulty, rng: Rng): Decisao {
  const o = v.minhasOpcoes;
  if (o.perder) {
    const minhas = v.minhasCartas.filter((c) => o.perder!.includes(c.id));
    const pior = difficulty === 'FACIL'
      ? minhas[rng.nextInt(minhas.length)]!
      : [...minhas].sort((a, b) => VALOR[a.personagem] - VALOR[b.personagem])[0]!;
    return { tipo: 'PERDER', cartaId: pior.id };
  }
  if (o.troca) {
    const ordenadas = difficulty === 'FACIL'
      ? o.troca.cartas
      : [...o.troca.cartas].sort((a, b) => VALOR[b.personagem] - VALOR[a.personagem]);
    // Duas iguais protegem menos que duas diferentes: o médio e o difícil variam.
    const escolhidas: typeof ordenadas = [];
    for (const c of ordenadas) {
      if (escolhidas.length >= o.troca.manter) break;
      if (difficulty !== 'FACIL' && escolhidas.some((e) => e.personagem === c.personagem)
        && ordenadas.filter((x) => !escolhidas.includes(x) && x !== c).length >= o.troca.manter - escolhidas.length) continue;
      escolhidas.push(c);
    }
    for (const c of ordenadas) if (escolhidas.length < o.troca.manter && !escolhidas.includes(c)) escolhidas.push(c);
    return { tipo: 'TROCAR', manter: escolhidas.map((c) => c.id) };
  }
  if (o.resposta) return responder(v, eu, difficulty, rng);
  if (o.acoes.length > 0) return escolherAcao(v, eu, difficulty, rng);
  throw new Error('bot sem decisão a tomar');
}
