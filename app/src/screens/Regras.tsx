import { PERSONAGENS } from '@blefe/rules';
import { Carta } from '../components/Carta';
import { Gaveta } from '../components/Gaveta';
import { FIGURAS } from '../jogo/textos';

/** As regras, acessíveis a qualquer momento sem sair da mesa. */
export function Regras({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Gaveta titulo="Como se joga" aoFechar={aoFechar}>
      <div className="pilha" style={{ gap: 14, fontSize: 15 }}>
        <section className="pilha" style={{ gap: 6 }}>
          <span className="rotulo">objetivo</span>
          <p>Cada pessoa começa com 2 cartas viradas para baixo (as suas <strong>influências</strong>) e 2 moedas. Perdeu as duas cartas, foi exilado. Vence quem sobrar.</p>
          <p>Na sua vez, escolha <strong>uma</strong> ação. Você pode dizer que tem qualquer personagem, mesmo sem ter: é o blefe.</p>
        </section>
        <section className="pilha" style={{ gap: 6 }}>
          <span className="rotulo">ações de qualquer um</span>
          <ul style={{ paddingLeft: 20 }}>
            <li><strong>Renda:</strong> +1 moeda. Ninguém impede.</li>
            <li><strong>Ajuda Externa:</strong> +2 moedas. Quem diz ser Coronel pode bloquear.</li>
            <li><strong>Golpe:</strong> paga 7 e o alvo perde uma influência. Ninguém impede. Com 10 moedas ou mais, é obrigatório.</li>
          </ul>
        </section>
        <section className="pilha" style={{ gap: 8 }}>
          <span className="rotulo">os personagens (3 de cada no baralho)</span>
          {PERSONAGENS.map((p) => (
            <div key={p} className="linha" style={{ gap: 10, alignItems: 'center' }}>
              <Carta personagem={p} largura={52} detalhe={false} semNome />
              <span style={{ fontSize: 14 }}>
                <strong style={{ color: FIGURAS[p].cor }}>{FIGURAS[p].nome}.</strong> {DETALHE[p]}
              </span>
            </div>
          ))}
        </section>
        <section className="pilha" style={{ gap: 6 }}>
          <span className="rotulo">duvidar</span>
          <p>Quando alguém diz ter um personagem (para agir ou para bloquear), qualquer um pode <strong>duvidar</strong>.</p>
          <ul style={{ paddingLeft: 20 }}>
            <li>Se era blefe, quem blefou perde uma influência e a ação (ou o bloqueio) cai. Se foi uma ação paga, as moedas voltam.</li>
            <li>Se era verdade, quem duvidou perde uma influência. A carta mostrada volta ao baralho e o dono compra outra.</li>
          </ul>
          <p>Bloqueio aceito faz a ação falhar, mas o que foi pago não volta. Dá para perder as duas cartas numa encomenda: uma por blefar a Benzedeira, outra pela encomenda.</p>
        </section>
        <section className="pilha" style={{ gap: 6 }}>
          <span className="rotulo">detalhes</span>
          <p>Quem perde uma influência escolhe qual carta revelar. Carta revelada fica à mostra e não vale mais.</p>
          <p>Moedas não se emprestam nem se dão. Promessas no chat valem o quanto vale a palavra de quem prometeu.</p>
          <p>Com 2 jogadores, quem começa tem só 1 moeda. Quem venceu a partida anterior começa a próxima.</p>
          <p>Demorou demais? O sistema decide pelo jeito mais seguro: Renda, deixar passar, revelar a primeira carta.</p>
        </section>
      </div>
    </Gaveta>
  );
}

const DETALHE: Record<(typeof PERSONAGENS)[number], string> = {
  CORONEL: 'Cobrar: pega 3 moedas. Bloqueia a Ajuda Externa de qualquer um.',
  JAGUNCO: 'Encomendar: paga 3 e o alvo perde uma influência. A Benzedeira do alvo bloqueia.',
  CONTRABANDISTA: 'Extorquir: leva 2 moedas de alguém (1, se só tiver 1). Bloqueia extorsão.',
  CARTOMANTE: 'Trocar: compra 2 cartas do baralho, fica com as que quiser e devolve o resto. Bloqueia extorsão.',
  BENZEDEIRA: 'Fecha o corpo: bloqueia a encomenda feita contra você.',
};
