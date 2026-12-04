# Regras do Blefe (RN-*)

Jogo de cartas de blefe e influência, de 2 a 6 pessoas. Nomes, personagens e arte são
próprios; a mecânica segue a família dos jogos de "dedução social com cartas ocultas".
O motor (`packages/rules`) implementa exatamente o que está aqui; mudança de regra muda
este arquivo no mesmo commit.

## Preparação

- **RN-01** Baralho da Corte com 15 cartas: 3 de cada um dos 5 personagens.
- **RN-02** Personagens: Coronel, Jagunço, Contrabandista, Cartomante e Benzedeira.
- **RN-03** Cada jogador recebe 2 cartas viradas para baixo (influências) e 2 moedas. O resto
  do baralho fica embaralhado no centro. O tesouro é ilimitado.
- **RN-04** Joga primeiro o primeiro da ordem dos assentos; numa revanche, quem venceu a
  partida anterior. A vez segue a ordem dos assentos, pulando os exilados.
- **RN-05** Com 2 jogadores, quem começa tem 1 moeda só. (A preparação especial de 2
  jogadores, com escolha de carta por conjunto, fica para depois.)

## A vez

- **RN-10** Na sua vez, escolha exatamente uma ação. Não dá para passar.
- **RN-11** Ações gerais: **Renda** (+1, ninguém impede), **Ajuda Externa** (+2, qualquer
  outro bloqueia dizendo ser Coronel), **Golpe** (paga 7, o alvo perde uma influência,
  ninguém impede nem contesta).
- **RN-12** Ações de personagem (é preciso *dizer* que tem; pode ser blefe):
  - Coronel — **Cobrar**: +3.
  - Jagunço — **Encomendar**: paga 3, o alvo perde uma influência. O alvo bloqueia dizendo
    ser Benzedeira.
  - Contrabandista — **Extorquir**: leva 2 moedas do alvo (1 se ele só tem 1). O alvo bloqueia
    dizendo ser Contrabandista ou Cartomante.
  - Cartomante — **Trocar**: compra 2 do baralho, fica com tantas quantas influências tinha e
    devolve o resto, embaralhando.
- **RN-13** Com 10 moedas ou mais no começo da vez, o Golpe é obrigatório.
- **RN-14** Não se pode escolher como alvo um exilado nem a si mesmo.
- **RN-15** O custo (Golpe 7, Encomenda 3) sai na declaração. Bloqueio aceito faz a ação
  falhar e o custo **não** volta.

## Janelas de resposta

- **RN-20** Depois de uma ação de personagem, todos os outros vivos podem, ao mesmo tempo,
  contestar, bloquear (se podem) ou deixar passar. A primeira contestação ou bloqueio que
  chega ao servidor vale; se todos deixam passar, a ação acontece.
- **RN-21** A Ajuda Externa não tem personagem: a janela é só de bloqueio, aberta a todos.
- **RN-22** Depois de um bloqueio, todos menos quem bloqueou podem contestá-lo ou deixar
  passar. Todos deixam passar: a ação falha.
- **RN-23** Contestação procedente (não tinha o personagem): quem blefou perde uma influência.
  Se era a ação, ela falha e o custo volta; se era o bloqueio, ele cai e a ação acontece.
- **RN-24** Contestação improcedente (tinha): quem contestou perde uma influência; quem provou
  devolve a carta ao baralho, embaralha e compra outra. Se era a ação, ela ainda pode ser
  bloqueada (a janela reabre só para quem pode bloquear, sem nova contestação da ação); se
  era o bloqueio, a ação falha.
- **RN-25** Dá para perder as duas influências numa Encomenda: uma por contestar (ou blefar a
  Benzedeira) e errar, outra pela encomenda.

## Influência e fim

- **RN-30** Quem perde influência escolhe qual carta revelar; com uma só, ela é revelada sem
  pergunta. Carta revelada fica à mostra e não conta mais.
- **RN-31** Sem influência, o jogador é exilado: as moedas voltam ao tesouro e ele não age
  nem responde mais.
- **RN-32** A partida acaba quando sobra um jogador com influência: ele vence. Não há placar.

## Tempo (sala, não motor)

- **RN-40** Cada decisão tem prazo, pelo ritmo da mesa (calmo, normal, rápido). Estourou, o
  sistema decide o mais conservador: Renda (ou o Golpe obrigatório no primeiro vivo), deixar
  passar, revelar a primeira carta, ficar com as cartas que tinha.
- **RN-41** Numa janela de resposta, o prazo é um só para todos: um "deixar passar" não
  renova o tempo dos outros.

## Fora por enquanto

- Golpe Declarado (opcional), variante do Inquisidor, 7 a 10 jogadores.
