import { useState } from 'react';
import { BOT_DIFFICULTIES, LIMITS, type BotDifficulty, type ChatMessage, type PublicPlayer, type RoomView } from '@blefe/protocol';
import { RITMOS, type Ritmo } from '@blefe/rules';
import { Avatar } from '../components/Avatar';
import { Chat } from '../components/Chat';
import { linkDoConvite } from '../net/sessao';
import { avisar } from '../state/loja';

const NOME_DIFICULDADE: Record<BotDifficulty, string> = { FACIL: 'fácil', MEDIO: 'médio', DIFICIL: 'difícil' };
const NOME_RITMO: Record<Ritmo, string> = { CALMO: 'Calmo', NORMAL: 'Normal', RAPIDO: 'Rápido' };
const EXPLICA_RITMO: Record<Ritmo, string> = {
  CALMO: '90 s para a ação e 25 s para duvidar ou bloquear. Bom para jogar conversando.',
  NORMAL: '45 s para a ação e 15 s para duvidar ou bloquear.',
  RAPIDO: '25 s para a ação e 8 s para duvidar ou bloquear. Sem tempo para pensar demais.',
};

type Enviar = (tipo: string, payload?: unknown) => void;

/** A sala de espera: convite, quem senta onde, as regras da partida e o pronto. */
export function Lobby({
  sala, eu, chat, enviar, aoSair, aoAbrirRegras,
}: {
  sala: RoomView;
  eu: string;
  chat: ChatMessage[];
  enviar: Enviar;
  aoSair: () => void;
  aoAbrirRegras: () => void;
}) {
  const souHost = sala.hostId === eu;
  const euJogador = sala.players.find((p) => p.id === eu);
  const porId = new Map(sala.players.map((p) => [p.id, p]));
  const sentados = sala.ordem.map((id) => porId.get(id)).filter((p): p is PublicPlayer => p !== undefined);
  const assistindo = sala.players.filter((p) => p.isSpectator);
  const faltaPronto = sentados.filter((p) => !p.pronto);
  const podeComecar = sentados.length >= LIMITS.minPlayers && faltaPronto.length === 0 && sentados.some((p) => !p.bot);
  const [dificuldade, setDificuldade] = useState<BotDifficulty>('MEDIO');

  const link = linkDoConvite(sala.code);
  const compartilhar = async () => {
    const texto = `Bora blefar? Entra na mesa ${sala.code}:`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Blefe', text: texto, url: link });
        return;
      }
    } catch { /* cancelou: tenta copiar */ }
    try {
      await navigator.clipboard.writeText(link);
      avisar('Link copiado');
    } catch {
      avisar(link);
    }
  };

  const mover = (id: string, delta: number) => {
    const ordem = [...sala.ordem];
    const i = ordem.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= ordem.length) return;
    [ordem[i], ordem[j]] = [ordem[j]!, ordem[i]!];
    enviar('host:setOrdem', { ordem });
  };

  const host = porId.get(sala.hostId ?? '');

  return (
    <div className="pilha" style={{ gap: 16 }}>
      <header className="linha" style={{ justifyContent: 'space-between', paddingTop: 8 }}>
        <div className="pilha" style={{ gap: 2 }}>
          <span className="rotulo">sala</span>
          <strong style={{ fontSize: 30, letterSpacing: '0.2em', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{sala.code}</strong>
        </div>
        <div className="linha">
          <button className="fantasma" onClick={aoAbrirRegras} style={{ padding: '0 12px' }}>Regras</button>
          <button className="fantasma" onClick={aoSair} style={{ padding: '0 12px' }}>Sair</button>
        </div>
      </header>

      <button className="principal" onClick={() => void compartilhar()}>🔗 Convidar pelo link</button>

      <section className="cartao pilha" style={{ gap: 10 }}>
        <div className="linha" style={{ justifyContent: 'space-between', marginBottom: 2 }}>
          <span className="rotulo">na mesa · {sentados.length}/{LIMITS.maxPlayers}</span>
          <span className="fraco" style={{ fontSize: 12 }}>joga nesta ordem</span>
        </div>
        {sentados.map((p, i) => (
          <div key={p.id} className={`lugar ${p.id === eu ? 'lugar--eu' : ''}`}>
            <span className="fraco" style={{ width: 20, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{i + 1}º</span>
            <span className="avatar-pronto">
              <Avatar avatar={p.avatar} />
              {p.pronto && <span className="check" aria-hidden>✓</span>}
            </span>
            <div className="pilha" style={{ gap: 0, flex: 1, minWidth: 0 }}>
              <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.nickname}{p.id === eu && <span className="fraco" style={{ fontWeight: 400 }}> (você)</span>}
              </span>
              <span className="fraco" style={{ fontSize: 12 }}>
                <span style={{ color: p.pronto ? 'var(--nota-alta)' : 'var(--texto-apagado)' }}>{p.pronto ? 'pronto' : 'esperando'}</span>
                {p.bot ? ` · bot ${NOME_DIFICULDADE[p.bot.difficulty]}` : p.id === sala.hostId ? ' · anfitrião' : p.connection === 'DESCONECTADO' ? ' · caiu' : ''}
                {p.silenciado && ' · silenciado'}
              </span>
            </div>
            {souHost && (
              <div className="linha" style={{ gap: 4 }}>
                {sentados.length > 1 && (
                  <>
                    <button className="fantasma botao-mini" aria-label={`Subir ${p.nickname}`} disabled={i === 0} onClick={() => mover(p.id, -1)}>↑</button>
                    <button className="fantasma botao-mini" aria-label={`Descer ${p.nickname}`} disabled={i === sentados.length - 1} onClick={() => mover(p.id, 1)}>↓</button>
                  </>
                )}
                {p.bot ? (
                  <button className="fantasma botao-mini" aria-label={`Tirar ${p.nickname}`} onClick={() => enviar('host:removeBot', { playerId: p.id })}>✕</button>
                ) : p.id !== eu ? (
                  <MenuDoHost jogador={p} enviar={enviar} />
                ) : <span style={{ width: 34 }} aria-hidden />}
              </div>
            )}
          </div>
        ))}
        {sentados.length < LIMITS.maxPlayers && (
          <div className="lugar lugar--vago">
            {LIMITS.maxPlayers - sentados.length === 1 ? 'Um lugar vago' : `${LIMITS.maxPlayers - sentados.length} lugares vagos`}: mande o link ou chame um bot
          </div>
        )}
        {souHost && sentados.length < LIMITS.maxPlayers && (
          <div className="linha">
            <div className="segmentado" style={{ flex: 1 }}>
              {BOT_DIFFICULTIES.map((d) => (
                <button key={d} aria-pressed={dificuldade === d} onClick={() => setDificuldade(d)}>{NOME_DIFICULDADE[d]}</button>
              ))}
            </div>
            <button className="fantasma" onClick={() => enviar('host:addBot', { difficulty: dificuldade })}>+ Bot</button>
          </div>
        )}
        {assistindo.length > 0 && (
          <p className="fraco">Assistindo: {assistindo.map((p) => p.nickname).join(', ')}</p>
        )}
      </section>

      <section className="cartao pilha" style={{ gap: 12 }}>
        <span className="rotulo">regras da partida{!souHost && host ? ` · quem escolhe é ${host.nickname}` : ''}</span>
        <div className="linha" style={{ justifyContent: 'space-between' }}>
          <span>Ritmo</span>
          <div className="segmentado" role="group" aria-label="Ritmo">
            {RITMOS.map((r) => (
              <button
                key={r}
                aria-pressed={sala.options.ritmo === r}
                disabled={!souHost}
                onClick={() => enviar('host:setOptions', { options: { ritmo: r } })}
              >
                {NOME_RITMO[r]}
              </button>
            ))}
          </div>
        </div>
        <p className="fraco">{EXPLICA_RITMO[sala.options.ritmo]}</p>
      </section>

      {euJogador && !euJogador.isSpectator ? (
        <div className="linha">
          <button
            className={euJogador.pronto ? 'fantasma' : undefined}
            style={{ flex: 1, height: 48 }}
            onClick={() => enviar('player:setPronto', { pronto: !euJogador.pronto })}
          >
            {euJogador.pronto ? '✓ Pronto (desfazer)' : 'Estou pronto'}
          </button>
          <button className="fantasma" onClick={() => enviar('player:setSpectator', { spectator: true })}>Assistir</button>
        </div>
      ) : (
        <button className="fantasma" disabled={sentados.length >= LIMITS.maxPlayers} onClick={() => enviar('player:setSpectator', { spectator: false })}>
          Sentar na mesa
        </button>
      )}

      {souHost && (
        <div className="pilha" style={{ gap: 6 }}>
          <button className="principal" disabled={!podeComecar} onClick={() => enviar('host:startMatch')}>
            🃏 Começar partida
          </button>
          {!podeComecar && (
            <span className="fraco" style={{ textAlign: 'center' }}>
              {sentados.length < LIMITS.minPlayers
                ? 'Precisa de pelo menos 2 na mesa.'
                : `Esperando: ${faltaPronto.map((p) => p.nickname).join(', ')}`}
            </span>
          )}
        </div>
      )}
      {!souHost && host && <p className="fraco" style={{ textAlign: 'center' }}>Quem começa a partida é {host.nickname}.</p>}

      <section className="pilha" style={{ gap: 8 }}>
        <span className="rotulo">conversa</span>
        <Chat
          mensagens={chat}
          jogadores={sala.players}
          eu={eu}
          silenciado={euJogador?.silenciado ?? false}
          aoEnviar={(text) => enviar('chat:send', { text })}
          altura={180}
        />
      </section>
    </div>
  );
}

function MenuDoHost({ jogador, enviar }: { jogador: PublicPlayer; enviar: Enviar }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <button className="fantasma" aria-label={`Opções para ${jogador.nickname}`} aria-expanded={aberto} onClick={() => setAberto((v) => !v)} style={{ padding: '0 8px', minHeight: 34 }}>⋯</button>
      {aberto && (
        <div className="cartao pilha" style={{ position: 'absolute', right: 0, top: 38, zIndex: 5, gap: 6, padding: 8, width: 170 }}>
          <button className="fantasma" onClick={() => { setAberto(false); enviar('host:silenciar', { playerId: jogador.id, silenciado: !jogador.silenciado }); }}>
            {jogador.silenciado ? 'Liberar chat' : 'Silenciar'}
          </button>
          <button className="perigo" onClick={() => { setAberto(false); enviar('host:kick', { playerId: jogador.id }); }}>
            Expulsar
          </button>
        </div>
      )}
    </div>
  );
}
