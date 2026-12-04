import { useEffect, useState } from 'react';
import { TEMPOS, type ChatMessage, type Jogada, type PublicPlayer, type RoomView } from '@blefe/protocol';
import { REGRAS, type Acao, type MatchView, type Personagem } from '@blefe/rules';
import { Avatar } from '../components/Avatar';
import { Carta } from '../components/Carta';
import { Chat } from '../components/Chat';
import { Gaveta } from '../components/Gaveta';
import { frasesDoLance, MOTIVO, NOME_ACAO, nomeDe, RESUMO_ACAO } from '../jogo/textos';

type Enviar = (tipo: string, payload?: unknown) => void;

const ORDEM_DAS_ACOES: Acao[] = ['RENDA', 'AJUDA', 'COBRAR', 'EXTORQUIR', 'TROCAR', 'ENCOMENDAR', 'GOLPE'];

function useAgora(intervalo = 250): number {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), intervalo);
    return () => clearInterval(t);
  }, [intervalo]);
  return agora;
}

export function Mesa({
  sala, eu, chat, naoLidas, enviar, aoAbrirRegras, aoSair, aoLerChat,
}: {
  sala: RoomView;
  eu: string;
  chat: ChatMessage[];
  naoLidas: number;
  enviar: Enviar;
  aoAbrirRegras: () => void;
  aoSair: () => void;
  aoLerChat: () => void;
}) {
  const m = sala.match!;
  const agora = useAgora();
  const [chatAberto, setChatAberto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const porId = new Map(sala.players.map((p) => [p.id, p]));
  const nome = (id: string | null | undefined) =>
    id === null || id === undefined ? 'Alguém' : id === eu ? 'Você' : porId.get(id)?.nickname ?? 'Alguém';
  const souHost = sala.hostId === eu;
  const euSentado = m.playerOrder.includes(eu);
  const partidaAcabou = sala.status === 'FIM_DE_PARTIDA';
  const jogar = (jogada: Jogada) => enviar('move:play', { matchId: m.matchId, etapa: m.etapaSeq, jogada });

  // Quem senta onde, a partir de mim (ou do primeiro, para quem assiste).
  const base = euSentado ? m.playerOrder.indexOf(eu) : 0;
  const n = m.playerOrder.length;
  const rodados = m.playerOrder.map((_, i) => m.playerOrder[(base + i) % n]!);
  const outros = euSentado ? rodados.slice(1) : rodados;
  const jogadorDe = (id: string) => m.jogadores.find((j) => j.id === id)!;

  const prazo = sala.phaseDeadline;
  const tempos = TEMPOS[m.options.ritmo];
  const total = m.etapa === 'ESCOLHER_ACAO' ? tempos.acao
    : m.etapa === 'PERDER_INFLUENCIA' ? tempos.perda
      : m.etapa === 'TROCAR_CARTAS' ? tempos.troca : tempos.resposta;
  const restante = prazo ? Math.max(0, prazo - agora) : 0;
  const euEsperado = m.aguardando.includes(eu) && sala.status === 'EM_PARTIDA';

  const assento = (id: string) => {
    const p = porId.get(id);
    const j = jogadorDe(id);
    const naVez = m.ator === id && !partidaAcabou;
    const esperado = m.aguardando.includes(id) && !naVez;
    const status = !j.vivo ? 'exilado'
      : p?.connection === 'DESCONECTADO' ? 'caiu'
        : esperado ? 'pensando…'
          : p?.bot ? 'bot' : p?.emSegundoPlano ? 'fora da tela' : ' ';
    return (
      <div
        key={id}
        className={`cartao ${naVez ? 'na-vez' : ''} ${esperado ? 'esperando' : ''} ${j.vivo ? '' : 'fora'}`}
        style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}
      >
        <div className="linha" style={{ gap: 6, minWidth: 0, maxWidth: '100%' }}>
          {p && <Avatar avatar={p.avatar} tamanho={24} />}
          <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p?.nickname ?? 'saiu'}
          </span>
        </div>
        <div className="linha" style={{ gap: 4 }}>
          {Array.from({ length: j.ocultas }, (_, i) => <Carta key={`o${i}`} personagem={null} largura={30} />)}
          {j.reveladas.map((r, i) => <Carta key={`r${i}`} personagem={r} revelada largura={30} detalhe={false} />)}
        </div>
        <span className="moedas" style={{ fontSize: 13 }} aria-label={`${j.moedas} moedas`}>🪙 {j.moedas}</span>
        <span className="fraco" style={{ fontSize: 11 }}>{status}</span>
      </div>
    );
  };

  const eu_ = euSentado ? jogadorDe(eu) : null;

  return (
    <div className="mesa-layout">
      <div className="pilha" style={{ gap: 10, minWidth: 0 }}>
        <header className="linha" style={{ justifyContent: 'space-between', gap: 8 }}>
          <div className="linha" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="chip">vez {m.vezNumero}</span>
            <span className="chip" title="Cartas no Baralho da Corte">baralho {m.baralho}</span>
          </div>
          <div className="linha" style={{ gap: 4 }}>
            <button className="fantasma mesa-chat-botao" onClick={() => { setChatAberto(true); aoLerChat(); }} style={{ padding: '0 10px', position: 'relative' }} aria-label="Abrir chat">
              💬
              {naoLidas > 0 && (
                <span style={{ position: 'absolute', top: 2, right: 2, minWidth: 16, height: 16, borderRadius: 8, background: 'var(--vidas)', color: '#fff', fontSize: 10, display: 'grid', placeItems: 'center' }}>
                  {naoLidas}
                </span>
              )}
            </button>
            <button className="fantasma" onClick={() => setMenuAberto(true)} style={{ padding: '0 10px' }} aria-label="Menu">☰</button>
          </div>
        </header>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(outros.length, 3)}, minmax(0, 1fr))`, gap: 6 }}>
          {outros.map(assento)}
        </div>

        <div className="feltro" style={{ minHeight: 150, padding: 14, display: 'grid', placeItems: 'center' }}>
          <Palco view={m} nome={nome} eu={eu} />
          {sala.status === 'PAUSADA' && <Pausa sala={sala} eu={eu} agora={agora} enviar={enviar} porId={porId} />}
        </div>

        {prazo && sala.status === 'EM_PARTIDA' && (
          <div aria-hidden style={{ height: 4, borderRadius: 2, background: 'var(--superficie-2)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, (restante / total) * 100)}%`, background: euEsperado && restante < 6000 ? 'var(--vidas)' : 'var(--acento)', transition: 'width 250ms linear' }} />
          </div>
        )}

        {euSentado && eu_ && !partidaAcabou && (
          <section className={`cartao pilha ${euEsperado ? 'na-vez' : ''}`} style={{ padding: 10, gap: 10 }}>
            <div className="linha" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600 }}>{eu_.vivo ? 'Suas cartas' : 'Você foi exilado'}</span>
              <span className="linha" style={{ gap: 10 }}>
                {euEsperado && <span className="fraco">{Math.ceil(restante / 1000)}s</span>}
                <span className="moedas">🪙 {eu_.moedas}</span>
              </span>
            </div>
            <MinhaVez view={m} nome={nome} jogar={jogar} />
          </section>
        )}
        {!euSentado && !partidaAcabou && <p className="fraco" style={{ textAlign: 'center' }}>Você está assistindo. Entra na próxima partida.</p>}

        {partidaAcabou && <FimDaPartida sala={sala} m={m} eu={eu} nome={nome} souHost={souHost} enviar={enviar} aoSair={aoSair} />}

        <Historico view={m} nome={nome} />
      </div>

      <aside className="mesa-lateral">
        <div className="cartao pilha mesa-chat-lateral" style={{ gap: 8 }}>
          <span className="rotulo">conversa</span>
          <Chat mensagens={chat} jogadores={sala.players} eu={eu} silenciado={porId.get(eu)?.silenciado ?? false} aoEnviar={(text) => enviar('chat:send', { text })} altura={360} />
        </div>
      </aside>

      {chatAberto && (
        <Gaveta titulo="Conversa" aoFechar={() => { setChatAberto(false); aoLerChat(); }}>
          <Chat mensagens={chat} jogadores={sala.players} eu={eu} silenciado={porId.get(eu)?.silenciado ?? false} aoEnviar={(text) => enviar('chat:send', { text })} altura={320} />
        </Gaveta>
      )}

      {menuAberto && (
        <Gaveta titulo={`Sala ${sala.code}`} aoFechar={() => setMenuAberto(false)}>
          <div className="pilha" style={{ gap: 10 }}>
            <p className="fraco">Ritmo {m.options.ritmo === 'CALMO' ? 'calmo' : m.options.ritmo === 'RAPIDO' ? 'rápido' : 'normal'}</p>
            <button className="fantasma" onClick={() => { setMenuAberto(false); aoAbrirRegras(); }}>Regras</button>
            {souHost && !partidaAcabou && (
              <button className="perigo" onClick={() => { setMenuAberto(false); enviar('host:endMatch'); }}>Encerrar partida</button>
            )}
            <button className="perigo" onClick={aoSair}>Sair da mesa</button>
            {euSentado && !partidaAcabou && <p className="fraco" style={{ fontSize: 12 }}>Se você sair, um bot assume suas cartas e a partida segue.</p>}
          </div>
        </Gaveta>
      )}
    </div>
  );
}

/** O centro da mesa: o que está acontecendo agora, em uma frase. */
function Palco({ view: m, nome, eu }: { view: MatchView; nome: (id: string | null | undefined) => string; eu: string }) {
  if (m.endReason) {
    return <strong style={{ fontSize: 18, textAlign: 'center' }}>{m.vencedores?.length ? `${nome(m.vencedores[0])} venceu!` : 'Partida encerrada'}</strong>;
  }
  const ator = nome(m.ator);
  const regra = m.acao ? REGRAS[m.acao] : null;
  const declaracao = m.acao ? (
    <div className="pilha" style={{ gap: 6, alignItems: 'center', textAlign: 'center' }}>
      {regra?.personagem && <Carta personagem={regra.personagem} largura={64} detalhe={false} />}
      <strong style={{ fontSize: 17 }}>
        {ator} pede {NOME_ACAO[m.acao]}{m.alvo ? ` contra ${nome(m.alvo)}` : ''}
      </strong>
      {regra?.personagem && <span className="fraco">{m.ator === eu ? 'Você diz' : 'Diz'} ser {nomeDe(regra.personagem)}{m.acaoContestada ? ' (e provou)' : ''}</span>}
    </div>
  ) : null;

  const esperando = m.aguardando.filter((id) => id !== eu).map((id) => nome(id));
  const linhaEspera = esperando.length > 0 ? <span className="fraco">Esperando {esperando.join(', ')}</span> : null;

  switch (m.etapa) {
    case 'ESCOLHER_ACAO':
      return (
        <div className="pilha" style={{ gap: 4, alignItems: 'center', textAlign: 'center' }}>
          <strong style={{ fontSize: 18 }}>{m.ator === eu ? 'Sua vez' : `Vez de ${ator}`}</strong>
          <span className="fraco">{m.ator === eu ? 'Escolha uma ação abaixo.' : 'Escolhendo a ação…'}</span>
        </div>
      );
    case 'RESPOSTA_ACAO':
      return (
        <div className="pilha" style={{ gap: 8, alignItems: 'center' }}>
          {declaracao}
          {linhaEspera}
        </div>
      );
    case 'RESPOSTA_BLOQUEIO':
      return (
        <div className="pilha" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
          <span className="fraco">{ator} pediu {NOME_ACAO[m.acao!]}{m.alvo ? ` contra ${nome(m.alvo)}` : ''}</span>
          <Carta personagem={m.bloqueio!.personagem} largura={64} detalhe={false} />
          <strong style={{ fontSize: 17 }}>{nome(m.bloqueio!.quem)} bloqueia com {nomeDe(m.bloqueio!.personagem)}</strong>
          {linhaEspera}
        </div>
      );
    case 'PERDER_INFLUENCIA':
      return (
        <div className="pilha" style={{ gap: 6, alignItems: 'center', textAlign: 'center' }}>
          <strong style={{ fontSize: 17 }}>
            {m.aguardando[0] === eu ? 'Você perde uma influência' : `${nome(m.aguardando[0])} perde uma influência`}
          </strong>
          {m.motivoDaPerda && <span className="fraco">{MOTIVO[m.motivoDaPerda]}</span>}
          {m.aguardando[0] !== eu && <span className="fraco">Escolhendo qual carta revelar…</span>}
        </div>
      );
    case 'TROCAR_CARTAS':
      return (
        <div className="pilha" style={{ gap: 6, alignItems: 'center', textAlign: 'center' }}>
          <Carta personagem="CARTOMANTE" largura={64} detalhe={false} />
          <strong style={{ fontSize: 17 }}>{m.ator === eu ? 'Escolha com quais cartas ficar' : `${ator} está trocando cartas`}</strong>
        </div>
      );
    case 'FIM':
      return <strong>Fim</strong>;
  }
}

/** As minhas cartas e o que eu posso fazer agora. */
function MinhaVez({ view: m, nome, jogar }: { view: MatchView; nome: (id: string | null | undefined) => string; jogar: (j: Jogada) => void }) {
  const o = m.minhasOpcoes;
  const [acao, setAcao] = useState<Acao | null>(null);
  const [manter, setManter] = useState<string[]>([]);
  // Etapa nova: limpa a seleção pela metade.
  useEffect(() => { setAcao(null); setManter([]); }, [m.etapaSeq]);

  const tenho = new Set(m.minhasCartas.filter((c) => !c.revelada).map((c) => c.personagem));

  if (o.troca) {
    const troca = o.troca;
    const alternar = (id: string) =>
      setManter((atual) => atual.includes(id) ? atual.filter((x) => x !== id) : atual.length < troca.manter ? [...atual, id] : atual);
    return (
      <div className="pilha" style={{ gap: 10 }}>
        <span>Fique com {troca.manter} {troca.manter === 1 ? 'carta' : 'cartas'}. As outras voltam ao baralho.</span>
        <div className="linha" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {troca.cartas.map((c) => (
            <button key={c.id} className="botao-carta" onClick={() => alternar(c.id)} aria-pressed={manter.includes(c.id)}>
              <Carta personagem={c.personagem} largura={74} selecionada={manter.includes(c.id)} detalhe={false} />
            </button>
          ))}
        </div>
        <button disabled={manter.length !== troca.manter} onClick={() => jogar({ tipo: 'TROCAR', manter })}>Ficar com essas</button>
      </div>
    );
  }

  const cartas = (
    <div className="linha" style={{ gap: 10, justifyContent: 'center' }}>
      {m.minhasCartas.map((c) => {
        const podePerder = o.perder?.includes(c.id) ?? false;
        return (
          <button
            key={c.id}
            className="botao-carta"
            disabled={!podePerder}
            onClick={() => jogar({ tipo: 'PERDER', cartaId: c.id })}
            aria-label={podePerder ? `Revelar ${nomeDe(c.personagem)}` : nomeDe(c.personagem)}
          >
            <Carta personagem={c.personagem} revelada={c.revelada} largura={104} />
          </button>
        );
      })}
    </div>
  );

  if (o.perder) {
    return (
      <div className="pilha" style={{ gap: 8 }}>
        <strong style={{ color: 'var(--vidas)', textAlign: 'center' }}>Toque na carta que você vai revelar</strong>
        {cartas}
      </div>
    );
  }

  if (o.resposta) {
    const r = o.resposta;
    const sobreBloqueio = m.etapa === 'RESPOSTA_BLOQUEIO';
    const quem = sobreBloqueio ? nome(m.bloqueio!.quem) : nome(m.ator);
    const personagem: Personagem | null = sobreBloqueio ? m.bloqueio!.personagem : m.acao ? REGRAS[m.acao].personagem : null;
    return (
      <div className="pilha" style={{ gap: 10 }}>
        {cartas}
        <div className="pilha" style={{ gap: 8 }}>
          {r.bloquear.map((p) => (
            <button key={p} onClick={() => jogar({ tipo: 'BLOQUEAR', personagem: p })}>
              Bloquear com {nomeDe(p)}{tenho.has(p) ? '' : ' (blefe)'}
            </button>
          ))}
          {r.contestar && personagem && (
            <button className="perigo" onClick={() => jogar({ tipo: 'CONTESTAR' })}>
              Duvidar: {quem} não é {nomeDe(personagem)}!
            </button>
          )}
          <button className="fantasma" onClick={() => jogar({ tipo: 'PASSAR' })}>Deixar passar</button>
        </div>
      </div>
    );
  }

  if (o.acoes.length > 0) {
    const possiveis = new Map(o.acoes.map((a) => [a.acao, a.alvos]));
    const alvos = acao ? possiveis.get(acao) ?? [] : [];
    return (
      <div className="pilha" style={{ gap: 10 }}>
        {cartas}
        <div className="acoes">
          {ORDEM_DAS_ACOES.map((a) => {
            const p = REGRAS[a].personagem;
            const pode = possiveis.has(a);
            const blefe = p !== null && !tenho.has(p);
            return (
              <button
                key={a}
                className={`acao ${a === 'GOLPE' ? 'acao--perigo' : ''}`}
                disabled={!pode}
                aria-pressed={acao === a}
                onClick={() => {
                  if (REGRAS[a].alvo) setAcao(acao === a ? null : a);
                  else jogar({ tipo: 'ACAO', acao: a, alvo: null });
                }}
              >
                <span>{NOME_ACAO[a]}{p ? ` · ${nomeDe(p)}` : ''}{pode && blefe ? ' 🤥' : ''}</span>
                <small>{RESUMO_ACAO[a]}</small>
              </button>
            );
          })}
        </div>
        {acao && (
          <div className="pilha" style={{ gap: 6 }}>
            <span className="rotulo">{NOME_ACAO[acao]} contra quem?</span>
            <div className="linha" style={{ gap: 6, flexWrap: 'wrap' }}>
              {alvos.map((id) => (
                <button key={id} className="fantasma" onClick={() => jogar({ tipo: 'ACAO', acao, alvo: id })}>
                  {nome(id)} · 🪙 {m.jogadores.find((j) => j.id === id)?.moedas}
                </button>
              ))}
            </div>
          </div>
        )}
        {o.acoes.length === 1 && o.acoes[0]!.acao === 'GOLPE' && (
          <span className="fraco" style={{ textAlign: 'center' }}>Com 10 moedas ou mais, o Golpe é obrigatório.</span>
        )}
        <span className="fraco" style={{ fontSize: 12, textAlign: 'center' }}>🤥 = você não tem esse personagem: é blefe.</span>
      </div>
    );
  }

  return cartas;
}

function Pausa({ sala, eu, agora, enviar, porId }: {
  sala: RoomView; eu: string; agora: number; enviar: Enviar; porId: Map<string, PublicPlayer>;
}) {
  const pausa = sala.pause!;
  const nomes = pausa.absentPlayerIds.map((id) => porId.get(id)?.nickname ?? 'alguém').join(', ');
  const liberada = agora >= pausa.decisionUnlockedAt;
  const souHost = sala.hostId === eu;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'rgba(4,6,12,0.88)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="pilha" style={{ gap: 10, textAlign: 'center', maxWidth: 320 }}>
        <strong style={{ fontSize: 18 }}>Partida pausada</strong>
        <p>Esperando {nomes} voltar.</p>
        {!liberada ? (
          <p className="fraco">Decisão liberada em {Math.ceil((pausa.decisionUnlockedAt - agora) / 1000)}s</p>
        ) : souHost ? (
          <div className="pilha" style={{ gap: 8 }}>
            <button onClick={() => enviar('host:resolveAbsence', { action: 'BOT_ASSUME' })}>Um bot assume</button>
            <button className="perigo" onClick={() => enviar('host:resolveAbsence', { action: 'ENCERRAR' })}>Encerrar partida</button>
          </div>
        ) : (
          <p className="fraco">O anfitrião decide se um bot assume.</p>
        )}
        <p className="fraco" style={{ fontSize: 12 }}>A partida acaba sozinha em {Math.max(0, Math.ceil((pausa.hardDeadline - agora) / 60_000))} min.</p>
      </div>
    </div>
  );
}

function FimDaPartida({ sala, m, eu, nome, souHost, enviar, aoSair }: {
  sala: RoomView; m: MatchView; eu: string; nome: (id: string | null | undefined) => string; souHost: boolean; enviar: Enviar; aoSair: () => void;
}) {
  const vencedor = m.vencedores?.[0];
  return (
    <section className="cartao pilha" style={{ gap: 12, textAlign: 'center' }}>
      <strong style={{ fontSize: 22 }}>
        {m.endReason === 'VITORIA'
          ? vencedor === eu ? 'Você venceu! 🎉' : `${nome(vencedor)} venceu`
          : m.endReason === 'ENCERRADA_POR_AUSENCIA' ? 'Partida encerrada por ausência' : 'Partida encerrada'}
      </strong>
      <div className="pilha" style={{ gap: 6 }}>
        {m.jogadores.map((j) => (
          <div key={j.id} className="linha" style={{ justifyContent: 'space-between' }}>
            <span>{nome(j.id)}</span>
            <span className="linha" style={{ gap: 4 }}>
              {j.reveladas.map((r, i) => <Carta key={i} personagem={r} revelada largura={26} detalhe={false} />)}
              {j.vivo && <span className="fraco">{j.ocultas} de pé</span>}
            </span>
          </div>
        ))}
      </div>
      {souHost ? (
        <div className="linha">
          <button style={{ flex: 1 }} onClick={() => enviar('host:rematch')}>Revanche</button>
          <button className="fantasma" onClick={() => enviar('host:toLobby')}>Arrumar a mesa</button>
        </div>
      ) : (
        <p className="fraco">Esperando {nome(sala.hostId)} decidir a revanche.</p>
      )}
      <button className="fantasma" onClick={aoSair}>Sair</button>
    </section>
  );
}

function Historico({ view, nome }: { view: MatchView; nome: (id: string | null | undefined) => string }) {
  const linhas = [...view.log].reverse().slice(0, 30).map((l) => ({ seq: l.seq, texto: frasesDoLance(l, nome) }));
  if (linhas.length === 0) return null;
  return (
    <details className="cartao" style={{ padding: '8px 12px' }} open>
      <summary className="fraco" style={{ cursor: 'pointer' }}>Histórico</summary>
      <ul style={{ listStyle: 'none', marginTop: 6, gap: 4, maxHeight: 220, overflowY: 'auto' }} className="pilha">
        {linhas.map((l) => <li key={l.seq} className="fraco">{l.texto}</li>)}
      </ul>
    </details>
  );
}
