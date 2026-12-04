/**
 * Invariantes que valem em qualquer estado da partida. A simulação de
 * propriedade confere todos a cada jogada.
 */

import { aguardando, influencia, vivos } from './engine.js';
import { CARTAS_POR_JOGADOR, TOTAL_DE_CARTAS, type MatchState } from './types.js';

export function checkInvariants(state: MatchState): string[] {
  const erros: string[] = [];

  // INV-1: as 15 cartas estão sempre em algum lugar, e em um só.
  const todas = [
    ...Object.values(state.jogadores).flatMap((j) => j.cartas),
    ...state.baralho,
    ...state.vez.compradas,
  ].map((c) => c.id);
  if (todas.length !== TOTAL_DE_CARTAS) erros.push(`INV-1: ${todas.length} cartas em vez de ${TOTAL_DE_CARTAS}`);
  if (new Set(todas).size !== todas.length) erros.push('INV-1: carta repetida');

  // INV-2: carta revelada nunca está no baralho; todo jogador tem duas cartas.
  if (state.baralho.some((c) => c.revelada)) erros.push('INV-2: carta revelada no baralho');
  for (const [id, j] of Object.entries(state.jogadores)) {
    if (j.cartas.length !== CARTAS_POR_JOGADOR) erros.push(`INV-2: ${id} com ${j.cartas.length} cartas`);
    if (j.moedas < 0) erros.push(`INV-3: ${id} com moedas negativas`);
    // INV-4: exilado não tem moedas.
    if (influencia(j) === 0 && j.moedas !== 0) erros.push(`INV-4: ${id} exilado com moedas`);
  }

  // INV-5: partida em curso tem pelo menos dois vivos e alguém a esperar;
  // no fim, sobra no máximo um.
  const restantes = vivos(state);
  if (state.endReason === null) {
    if (restantes.length < 2) erros.push('INV-5: partida em curso com menos de dois vivos');
    if (aguardando(state).length === 0) erros.push('INV-5: ninguém a esperar');
    if (state.etapa === 'FIM') erros.push('INV-5: etapa FIM sem endReason');
  } else if (state.endReason === 'VITORIA' && restantes.length !== 1) {
    erros.push('INV-5: vitória com mais de um vivo');
  }

  // INV-6: só gente viva é esperada.
  for (const id of aguardando(state)) {
    if (!restantes.includes(id)) erros.push(`INV-6: esperando ${id}, que está fora`);
  }

  // INV-7: cartas compradas só existem na troca.
  if (state.vez.compradas.length > 0 && state.etapa !== 'TROCAR_CARTAS') erros.push('INV-7: compradas fora da troca');

  return erros;
}
