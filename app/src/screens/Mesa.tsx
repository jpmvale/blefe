import { useEffect, useState, type ReactNode } from 'react';
import { TEMPOS, type Avatar as AvatarProto, type ChatMessage, type Jogada, type PublicPlayer, type RoomView } from '@blefe/protocol';
import { REGRAS, type Acao, type MatchView, type Personagem } from '@blefe/rules';
import { Avatar } from '../components/Avatar';
import { Carta } from '../components/Carta';
import { Chat } from '../components/Chat';
import { Gaveta } from '../components/Gaveta';
import { EFEITO_ACAO, FIGURAS, frasesDoLance, ICONE_ACAO, marcaDoLance, MOTIVO, NOME_ACAO, nomeDe, DICA_ACAO, RESUMO_ACAO } from '../jogo/textos';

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

  const avatarDe = (id: string | null | undefined) => (id ? porId.get(id)?.avatar : undefined);

  const assento = (id: string) => {
    const p = porId.get(id);
    const j = jogadorDe(id);
    const emJogo = !partidaAcabou && sala.status === 'EM_PARTIDA';
    const naVez = m.ator === id && !partidaAcabou;
    const esperado = m.aguardando.includes(id) && !naVez && emJogo;
    const ehAlvo = m.alvo === id && m.acao !== null && emJogo;
    const bloqueia = m.bloqueio?.quem === id && emJogo;
    const vencedor = partidaAcabou && m.vencedores?.includes(id);
    const status = !j.vivo ? 'exilado'
      : p?.connection === 'DESCONECTADO' ? 'caiu'
        : esperado ? 'pensando…'
          : p?.bot ? 'bot' : p?.emSegundoPlano ? 'fora da tela' : ' ';
    const selo = vencedor ? { texto: '🏆 venceu', classe: 'vez' }
      : bloqueia ? { texto: '🛡️ bloqueia', classe: 'bloqueio' }
        : ehAlvo ? { texto: '🎯 alvo', classe: 'alvo' }
          : naVez ? { texto: 'na vez', classe: 'vez' } : null;
    return (
      <div
        key={id}
        className={`assento ${naVez ? 'na-vez' : ''} ${esperado ? 'esperando' : ''} ${ehAlvo ? 'alvo' : ''} ${j.vivo ? '' : 'fora'}`}
      >
        {selo && <span className={`selo-assento selo-assento--${selo.classe}`}>{selo.texto}</span>}
        <div className="linha" style={{ gap: 6, minWidth: 0, maxWidth: '100%' }}>
          {p && <Avatar avatar={p.avatar} tamanho={22} />}
          <span className="assento-nome">{p?.nickname ?? 'saiu'}</span>
        </div>
        <div className="linha" style={{ gap: 4 }}>
          {Array.from({ length: j.ocultas }, (_, i) => <Carta key={`o${i}`} personagem={null} largura={30} />)}
          {j.reveladas.map((r, i) => <Carta key={`r${i}`} personagem={r} revelada largura={30} detalhe={false} />)}
        </div>
        <Moedas valor={j.moedas} tamanho={13} />
        <span className="assento-status">
          {esperado && <span className="ponto-status" aria-hidden />}
          {status}
        </span>
      </div>
    );
  };

  const eu_ = euSentado ? jogadorDe(eu) : null;
  const urgente = euEsperado && restante < 6000;
  const colunas = Math.min(outros.length, 3);

  return (
    <div className="mesa-layout">
      <div className="pilha" style={{ gap: 12, minWidth: 0 }}>
        <header className="linha" style={{ justifyContent: 'space-between', gap: 8 }}>
          <div className="linha" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="chip">Vez {m.vezNumero}</span>
            <span className="chip" title="Cartas no Baralho da Corte">🂠 {m.baralho} no baralho</span>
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

        <div
          className="assentos"
          style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))`, paddingTop: 6, rowGap: 14 }}
        >
          {outros.map(assento)}
        </div>

        <div className="feltro" style={{ minHeight: 170, padding: '18px 14px 22px', display: 'grid', placeItems: 'center' }}>
          <Palco key={`${m.etapaSeq}-${partidaAcabou}`} view={m} nome={nome} eu={eu} avatarDe={avatarDe} />
          {prazo && sala.status === 'EM_PARTIDA' && (
            <div className="relogio-mesa" aria-hidden>
              <div style={{ width: `${Math.min(100, (restante / total) * 100)}%`, background: urgente ? 'var(--vidas)' : 'var(--acento)' }} />
            </div>
          )}
          {sala.status === 'PAUSADA' && <Pausa sala={sala} eu={eu} agora={agora} enviar={enviar} porId={porId} />}
        </div>

        {euSentado && eu_ && !partidaAcabou && (
          <section className={`cartao pilha ${euEsperado ? 'na-vez' : ''}`} style={{ padding: 12, gap: 12 }}>
            <div className="linha" style={{ justifyContent: 'space-between' }}>
              <span className="linha" style={{ gap: 8 }}>
                {porId.get(eu) && <Avatar avatar={porId.get(eu)!.avatar} tamanho={24} />}
                <span style={{ fontWeight: 600 }}>{eu_.vivo ? 'Suas cartas' : 'Você foi exilado'}</span>
              </span>
              <span className="linha" style={{ gap: 10 }}>
                {euEsperado && (
                  <span className="chip" style={urgente ? { color: '#fff', background: 'var(--vidas)', boxShadow: 'none' } : undefined} aria-label={`${Math.ceil(restante / 1000)} segundos`}>
                    ⏱ {Math.ceil(restante / 1000)}s
                  </span>
                )}
                <Moedas valor={eu_.moedas} tamanho={16} />
              </span>
            </div>
            <MinhaVez view={m} eu={eu} nome={nome} jogar={jogar} minhasMoedas={eu_.moedas} avatarDe={avatarDe} />
          </section>
        )}
        {!euSentado && !partidaAcabou && <p className="fraco" style={{ textAlign: 'center' }}>👀 Você está assistindo. Entra na próxima partida.</p>}

        {partidaAcabou && <FimDaPartida sala={sala} m={m} eu={eu} nome={nome} souHost={souHost} enviar={enviar} aoSair={aoSair} avatarDe={avatarDe} />}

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

type Nome = (id: string | null | undefined) => string;
type AvatarDe = (id: string | null | undefined) => AvatarProto | undefined;

/** Moedas com a ficha dourada. Pulsa quando o valor muda (a `key` remonta). */
function Moedas({ valor, tamanho = 14 }: { valor: number; tamanho?: number }) {
  return (
    <span className="moedas" style={{ fontSize: tamanho }} aria-label={`${valor} ${valor === 1 ? 'moeda' : 'moedas'}`}>
      <span className="moeda" aria-hidden />
      <span key={valor} className="moedas--mudou">{valor}</span>
    </span>
  );
}

/** Quem age (com o que diz ter) e contra quem: avatar, carta, seta, alvo. */
function Duelo({ de, para, avatarDe, children }: { de: string; para: string | null; avatarDe: AvatarDe; children: ReactNode }) {
  const a = avatarDe(de);
  const b = para ? avatarDe(para) : undefined;
  return (
    <div className="duelo">
      {a && <span aria-hidden><Avatar avatar={a} tamanho={36} /></span>}
      {children}
      {b && <><span className="duelo-seta" aria-hidden>➜</span><span aria-hidden><Avatar avatar={b} tamanho={36} /></span></>}
    </div>
  );
}

/** O centro da mesa: o que está acontecendo agora, em uma frase. */
function Palco({ view: m, nome, eu, avatarDe }: { view: MatchView; nome: Nome; eu: string; avatarDe: AvatarDe }) {
  if (m.endReason) {
    const vencedor = m.vencedores?.[0];
    const av = avatarDe(vencedor);
    return (
      <div className="palco pilha" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
        <span className="trofeu" aria-hidden>{vencedor ? '🏆' : '🏁'}</span>
        {vencedor && av && <Avatar avatar={av} tamanho={44} />}
        <strong className="palco-titulo" style={{ fontSize: 22 }}>
          {vencedor ? (vencedor === eu ? 'Você venceu!' : `${nome(vencedor)} venceu!`) : 'Partida encerrada'}
        </strong>
      </div>
    );
  }
  const ator = nome(m.ator);
  const regra = m.acao ? REGRAS[m.acao] : null;

  const esperando = m.aguardando.filter((id) => id !== eu).map((id) => nome(id));
  const linhaEspera = esperando.length > 0 ? <span className="fraco">Esperando {esperando.join(', ')}…</span> : null;
  const contra = m.alvo ? ` contra ${m.alvo === eu ? 'você' : nome(m.alvo)}` : '';

  let conteudo: ReactNode;
  switch (m.etapa) {
    case 'ESCOLHER_ACAO': {
      const av = avatarDe(m.ator);
      conteudo = (
        <div className="pilha" style={{ gap: 6, alignItems: 'center', textAlign: 'center' }}>
          {av && <Avatar avatar={av} tamanho={40} />}
          <strong className="palco-titulo">{m.ator === eu ? 'Sua vez' : `Vez de ${ator}`}</strong>
          <span className="fraco">{m.ator === eu ? 'Escolha uma ação abaixo.' : 'Escolhendo a ação…'}</span>
        </div>
      );
      break;
    }
    case 'RESPOSTA_ACAO':
      conteudo = (
        <div className="pilha" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
          <Duelo de={m.ator} para={m.alvo} avatarDe={avatarDe}>
            {regra?.personagem
              ? <Carta personagem={regra.personagem} largura={64} detalhe={false} />
              : <span style={{ fontSize: 40 }} aria-hidden>{ICONE_ACAO[m.acao!]}</span>}
          </Duelo>
          <strong className="palco-titulo">{m.ator === eu ? 'Você pede' : `${ator} pede`} {NOME_ACAO[m.acao!]}{contra}</strong>
          {regra?.personagem && (
            <span style={{ color: 'var(--texto-medio)' }}>
              {m.ator === eu ? 'Você diz' : 'Diz'} ser <strong>{nomeDe(regra.personagem)}</strong>{m.acaoContestada ? ' (e provou ✅)' : ''}
            </span>
          )}
          {linhaEspera}
        </div>
      );
      break;
    case 'RESPOSTA_BLOQUEIO':
      conteudo = (
        <div className="pilha" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
          <span className="fraco">{m.ator === eu ? 'Você pediu' : `${ator} pediu`} {NOME_ACAO[m.acao!]}{contra}</span>
          <Duelo de={m.bloqueio!.quem} para={m.ator} avatarDe={avatarDe}>
            <Carta personagem={m.bloqueio!.personagem} largura={64} detalhe={false} />
          </Duelo>
          <strong className="palco-titulo">🛡️ {m.bloqueio!.quem === eu ? 'Você bloqueia' : `${nome(m.bloqueio!.quem)} bloqueia`} com {nomeDe(m.bloqueio!.personagem)}</strong>
          {linhaEspera}
        </div>
      );
      break;
    case 'PERDER_INFLUENCIA': {
      const quem = m.aguardando[0];
      const av = avatarDe(quem);
      conteudo = (
        <div className="pilha" style={{ gap: 6, alignItems: 'center', textAlign: 'center' }}>
          <div className="linha" style={{ gap: 8 }}>
            {av && <Avatar avatar={av} tamanho={40} />}
            <span style={{ fontSize: 30 }} aria-hidden>💔</span>
          </div>
          <strong className="palco-titulo">
            {quem === eu ? 'Você perde uma influência' : `${nome(quem)} perde uma influência`}
          </strong>
          {m.motivoDaPerda && <span style={{ color: 'var(--texto-medio)' }}>{MOTIVO[m.motivoDaPerda]}</span>}
          {quem !== eu && <span className="fraco">Escolhendo qual carta revelar…</span>}
        </div>
      );
      break;
    }
    case 'TROCAR_CARTAS':
      conteudo = (
        <div className="pilha" style={{ gap: 8, alignItems: 'center', textAlign: 'center' }}>
          <Carta personagem="CARTOMANTE" largura={64} detalhe={false} />
          <strong className="palco-titulo">{m.ator === eu ? 'Escolha com quais cartas ficar' : `${ator} está trocando cartas`}</strong>
        </div>
      );
      break;
    case 'FIM':
      conteudo = <strong>Fim</strong>;
      break;
  }
  return <div className="palco" style={{ display: 'grid', placeItems: 'center' }}>{conteudo}</div>;
}

/** As minhas cartas e o que eu posso fazer agora. */
function MinhaVez({ view: m, eu, nome, jogar, minhasMoedas, avatarDe }: {
  view: MatchView; eu: string; nome: Nome; jogar: (j: Jogada) => void; minhasMoedas: number; avatarDe: AvatarDe;
}) {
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
      <div className="pilha" style={{ gap: 12 }}>
        <span style={{ textAlign: 'center' }}>
          Fique com <strong>{troca.manter} {troca.manter === 1 ? 'carta' : 'cartas'}</strong>. As outras voltam ao baralho.
        </span>
        <div className="linha entra" style={{ gap: 10, flexWrap: 'wrap', justifyContent: 'center', paddingTop: 8 }}>
          {troca.cartas.map((c) => {
            const marcada = manter.includes(c.id);
            return (
              <button key={c.id} className="botao-carta" onClick={() => alternar(c.id)} aria-pressed={marcada} aria-label={`${marcada ? 'Soltar' : 'Ficar com'} ${nomeDe(c.personagem)}`}>
                <Carta personagem={c.personagem} largura={74} selecionada={marcada} detalhe={false} />
                {marcada && <span className="marca-escolha" aria-hidden>✓</span>}
              </button>
            );
          })}
        </div>
        <button className="principal" disabled={manter.length !== troca.manter} onClick={() => jogar({ tipo: 'TROCAR', manter })}>
          {manter.length === troca.manter ? 'Ficar com essas' : `Escolha mais ${troca.manter - manter.length}`}
        </button>
      </div>
    );
  }

  const cartas = (
    <div className="linha" style={{ gap: 12, justifyContent: 'center' }}>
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
            <Carta personagem={c.personagem} revelada={c.revelada} largura={104} destaque={podePerder} />
          </button>
        );
      })}
    </div>
  );

  if (o.perder) {
    return (
      <div className="pilha" style={{ gap: 10 }}>
        <strong style={{ color: '#ff8f99', textAlign: 'center' }}>Toque na carta que você vai revelar</strong>
        {cartas}
      </div>
    );
  }

  if (o.resposta) {
    const r = o.resposta;
    const sobreBloqueio = m.etapa === 'RESPOSTA_BLOQUEIO';
    const quem = sobreBloqueio ? nome(m.bloqueio!.quem) : nome(m.ator);
    const personagem: Personagem | null = sobreBloqueio ? m.bloqueio!.personagem : m.acao ? REGRAS[m.acao].personagem : null;
    const contraMim = !sobreBloqueio && m.alvo === eu;
    return (
      <div className="pilha" style={{ gap: 12 }}>
        {cartas}
        <p className="resposta-pergunta">
          {personagem
            ? <>{quem} diz ser <strong style={{ color: FIGURAS[personagem].cor }}>{nomeDe(personagem)}</strong>{contraMim ? ', contra você' : ''}. Vai deixar?</>
            : <>{quem} pede {NOME_ACAO[m.acao!]}. Vai deixar?</>}
        </p>
        <div className="pilha" style={{ gap: 8 }}>
          {r.contestar && personagem && (
            <button className="botao-duvidar" onClick={() => jogar({ tipo: 'CONTESTAR' })}>
              🤨 Duvidar: {quem} não é {nomeDe(personagem)}!
            </button>
          )}
          {r.bloquear.map((p) => (
            <button
              key={p}
              className="botao-bloqueio"
              style={{ ['--cor-carta' as string]: FIGURAS[p].cor }}
              onClick={() => jogar({ tipo: 'BLOQUEAR', personagem: p })}
            >
              🛡️ Bloquear com {nomeDe(p)}{tenho.has(p) ? '' : <span className="etiqueta-blefe">blefe</span>}
            </button>
          ))}
          <button className="fantasma" onClick={() => jogar({ tipo: 'PASSAR' })}>Deixar passar</button>
        </div>
      </div>
    );
  }

  if (o.acoes.length > 0) {
    const possiveis = new Map(o.acoes.map((a) => [a.acao, a.alvos]));
    const alvos = acao ? possiveis.get(acao) ?? [] : [];
    const golpeObrigatorio = o.acoes.length === 1 && o.acoes[0]!.acao === 'GOLPE';
    return (
      <div className="pilha" style={{ gap: 12 }}>
        {cartas}
        {golpeObrigatorio && (
          <span style={{ textAlign: 'center', color: '#ff8f99', fontWeight: 600 }}>Com 10 moedas ou mais, o Golpe é obrigatório.</span>
        )}
        <div className="acoes">
          {ORDEM_DAS_ACOES.map((a) => {
            const p = REGRAS[a].personagem;
            const pode = possiveis.has(a);
            const blefe = p !== null && !tenho.has(p);
            const falta = REGRAS[a].custo - minhasMoedas;
            const efeito = EFEITO_ACAO[a];
            return (
              <button
                key={a}
                className={`acao ${a === 'GOLPE' ? 'acao--perigo' : ''} ${a === 'GOLPE' && golpeObrigatorio ? 'acao--obrigatoria' : ''}`}
                style={p ? { ['--cor-acao' as string]: FIGURAS[p].cor } : undefined}
                disabled={!pode}
                title={RESUMO_ACAO[a]}
                aria-pressed={acao === a}
                onClick={() => {
                  if (REGRAS[a].alvo) setAcao(acao === a ? null : a);
                  else jogar({ tipo: 'ACAO', acao: a, alvo: null });
                }}
              >
                <span className="acao-icone" aria-hidden>{ICONE_ACAO[a]}</span>
                <span className="acao-nome">{NOME_ACAO[a]}</span>
                <span className={`acao-efeito acao-efeito--${efeito.tipo}`} aria-hidden>{efeito.texto}</span>
                <small>
                  {!pode && falta > 0
                    ? `Faltam ${falta} ${falta === 1 ? 'moeda' : 'moedas'}`
                    : p
                      ? <>como <span className="acao-personagem">{nomeDe(p)}</span>{pode && blefe && <span className="etiqueta-blefe" title="Você não tem esse personagem">blefe</span>}</>
                      : DICA_ACAO[a]}
                </small>
              </button>
            );
          })}
        </div>
        {acao && (
          <div className="pilha" style={{ gap: 6 }}>
            <span className="rotulo">{ICONE_ACAO[acao]} {NOME_ACAO[acao]} contra quem?</span>
            <div className="alvos">
              {alvos.map((id) => {
                const j = m.jogadores.find((x) => x.id === id);
                const av = avatarDe(id);
                return (
                  <button key={id} className="alvo-botao" onClick={() => jogar({ tipo: 'ACAO', acao, alvo: id })}>
                    {av && <Avatar avatar={av} tamanho={28} />}
                    <span className="pilha" style={{ gap: 0, minWidth: 0 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nome(id)}</span>
                      <span className="fraco" style={{ fontSize: 12, fontWeight: 400 }}>
                        {j?.moedas} {j?.moedas === 1 ? 'moeda' : 'moedas'} · {j?.ocultas} {j?.ocultas === 1 ? 'carta' : 'cartas'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <span className="fraco" style={{ fontSize: 12, textAlign: 'center' }}>
          <span className="etiqueta-blefe" style={{ marginLeft: 0 }}>blefe</span> = você não tem esse personagem. Pode, mas alguém pode duvidar.
        </span>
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

function FimDaPartida({ sala, m, eu, nome, souHost, enviar, aoSair, avatarDe }: {
  sala: RoomView; m: MatchView; eu: string; nome: Nome; souHost: boolean; enviar: Enviar; aoSair: () => void; avatarDe: AvatarDe;
}) {
  const vencedores = new Set(m.vencedores ?? []);
  // Vencedor primeiro, depois quem resistiu mais (cartas de pé), depois a ordem da mesa.
  const ordem = [...m.jogadores].sort((a, b) =>
    Number(vencedores.has(b.id)) - Number(vencedores.has(a.id)) || b.ocultas - a.ocultas);
  return (
    <section className="cartao pilha" style={{ gap: 12, textAlign: 'center' }}>
      <span className="rotulo">
        {m.endReason === 'VITORIA' ? 'como terminou'
          : m.endReason === 'ENCERRADA_POR_AUSENCIA' ? 'encerrada por ausência' : 'encerrada pelo anfitrião'}
      </span>
      <div className="pilha" style={{ gap: 4 }}>
        {ordem.map((j) => {
          const av = avatarDe(j.id);
          const venceu = vencedores.has(j.id);
          return (
            <div key={j.id} className={`placar-linha ${venceu ? 'placar-linha--vencedor' : ''}`}>
              {av && <Avatar avatar={av} tamanho={30} />}
              <span style={{ flex: 1, fontWeight: j.id === eu || venceu ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {venceu && '👑 '}{nome(j.id)}
              </span>
              <span className="linha" style={{ gap: 4 }}>
                {Array.from({ length: j.ocultas }, (_, i) => <Carta key={`o${i}`} personagem={null} largura={30} />)}
                {j.reveladas.map((r, i) => <Carta key={i} personagem={r} revelada largura={30} detalhe={false} />)}
              </span>
            </div>
          );
        })}
      </div>
      {souHost ? (
        <div className="linha">
          <button className="principal" style={{ flex: 1 }} onClick={() => enviar('host:rematch')}>Revanche</button>
          <button className="fantasma" style={{ minHeight: 52 }} onClick={() => enviar('host:toLobby')}>Arrumar a mesa</button>
        </div>
      ) : (
        <p className="fraco">Esperando {nome(sala.hostId)} decidir a revanche.</p>
      )}
      <button className="fantasma" onClick={aoSair}>Sair</button>
    </section>
  );
}

function Historico({ view, nome }: { view: MatchView; nome: Nome }) {
  const linhas = [...view.log].reverse().slice(0, 30).map((l) => ({ seq: l.seq, texto: frasesDoLance(l, nome), ...marcaDoLance(l) }));
  if (linhas.length === 0) return null;
  return (
    <details className="cartao historico" style={{ padding: '8px 12px' }} open>
      <summary className="rotulo" style={{ cursor: 'pointer', minHeight: 28 }}>histórico</summary>
      <ul style={{ listStyle: 'none', marginTop: 6, gap: 5, maxHeight: 220, overflowY: 'auto' }} className="pilha">
        {linhas.map((l) => (
          <li key={l.seq} className={l.tom === 'neutro' ? '' : `lance--${l.tom}`}>
            <span className="historico-icone" aria-hidden>{l.icone}</span>
            <span>{l.texto}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
