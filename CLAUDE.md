# Blefe — guia para o Claude Code

Jogo de cartas de blefe e influência no navegador, com salas de 2 a 6 pessoas, link de
convite, chat e bots. Regras em [`docs/regras.md`](docs/regras.md) (RN-*). Mesma arquitetura
do Dominó, do Fronteiras e do FDP. Infra e operação seguem o guia
`vps-infra/docs/guia-novo-projeto.md`.

## Como trabalhar aqui

1. **Gerenciador de pacotes:** `npm` (workspaces).
2. **Idioma:** documentação, código de domínio, commits e conversa em pt-BR.
3. **Commits:** `tipo: frase` curta em português, com corpo dizendo o porquê.
4. **O motor é puro:** `packages/rules` não lê relógio nem sorteia sozinho; tempo e acaso
   entram por parâmetro (o CI confere).
5. **O servidor é a autoridade:** o cliente não importa `room`, `bot` nem `store`.
6. **Nada oculto vaza:** carta oculta e baralho só saem pela projeção (`projection.ts`, por
   allowlist), e só para o dono. Os testes de vazamento estão em `rules`, `room` e `server`.
7. **Original:** nomes, personagens e arte são próprios. Não copiar marca, nomes nem arte
   de jogo existente.
8. **Antes de commitar:** `npm run typecheck && npm test`.
