# Blefe

Jogo de cartas de blefe com os amigos, direto no navegador — cada um no seu aparelho, numa
sala com link de convite. De 2 a 6 pessoas: cada um tem duas cartas viradas para baixo e
diz ser quem quiser. Quem duvidar errado perde; quem for pego no blefe, também.

Personagens: **Coronel** (cobra 3), **Jagunço** (encomenda), **Contrabandista** (extorque),
**Cartomante** (troca cartas) e **Benzedeira** (fecha o corpo). Regras completas em
[`docs/regras.md`](docs/regras.md).

Irmão do [Dominó](https://github.com/jpmvale/domino) e do Fronteiras: mesma arquitetura,
mesmo design system (Nocturne) e o mesmo jeito de publicar na VPS.

## O que tem

- Sala com código de 5 letras e link `/j/{código}` que chega no WhatsApp como cartão.
- Lobby com pronto, ordem da roda e ritmo (calmo, normal, rápido).
- Bots em três níveis (fácil, médio, difícil) para completar a mesa.
- Janelas de resposta simultâneas: todo mundo pode duvidar ou bloquear ao mesmo tempo.
- Chat da sala, com silenciar e expulsar.
- Espectadores, reconexão sozinha, pausa por ausência e bot assumindo o assento de quem sai.
- Revanche (quem venceu começa) ou volta ao lobby.

## Desenvolvimento

Requer Node 22+ (a imagem de produção usa o 24).

```bash
npm install
npm run build:client   # obrigatório antes do primeiro `npm start`
npm start              # http://localhost:3000
npm test
npm run typecheck
```

Sem `REDIS_URL` as salas ficam em memória e morrem com o processo; com ele, uma partida
atravessa um reinício exatamente onde estava (`npm run redis` sobe um local).

## Arquitetura

```
packages/rules/      motor de regras — puro e determinístico, sem I/O
packages/bot/        decisão dos bots, alimentada pela mesma projeção do humano
packages/protocol/   contrato cliente ↔ servidor + validação (zod, só no servidor)
packages/room/       sala: lobby, host, pausa, relógio, chat, bots no assento
packages/store/      RoomStore em memória e Redis
server/              HTTP (Hono) + WebSocket (ws) num processo só
app/                 cliente Vite + React
```

- **O servidor é a única autoridade.** O cliente é uma tela.
- **Sincronização por retrato:** a cada mudança, cada pessoa recebe a sala já projetada
  para ela. Carta oculta alheia e baralho nunca saem do servidor — só a contagem.
- **A vez é uma máquina de estados** (`Etapa`): escolher ação, janela de resposta, janela de
  bloqueio, perder influência, trocar cartas. Cada decisão aberta sobe `etapaSeq`, e jogada
  de etapa velha é recusada.
- **A partida nunca fica sem saída:** toda decisão tem prazo, e quem estoura recebe a
  jogada mais conservadora.

## Testes

- `packages/rules`: cenários de cada regra e 1.000 partidas aleatórias de 2 a 6 jogadores,
  conferindo invariantes a cada jogada e o vazamento de carta oculta para cada visão.
- `packages/bot`: 300 partidas só de bots, todas legais, e o difícil vencendo mais que o fácil.
- `packages/room`: lobby, prazos da janela de resposta, pausa, bot assumindo, revanche.
- `server`: HTTP e WebSocket reais, com uma mesa jogando com bots.

## Produção

Prevista em `https://blefe.imp-software.cloud`, na VPS dos outros projetos. O workflow
`Deploy` só publica com `DEPLOY_ENABLED=true` nas variáveis do repositório. Passo a passo em
[`deploy/README.md`](deploy/README.md).
