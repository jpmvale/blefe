import type { Personagem } from '@blefe/rules';
import { FIGURAS } from '../jogo/textos';

/**
 * A carta de um personagem. `revelada` = influência perdida: fica apagada,
 * riscada e com o selo de perdida, mas o personagem continua legível (é
 * informação pública e decide jogadas). Sem `personagem`, é o verso (carta
 * oculta de outra pessoa).
 *
 * Três tamanhos de leitura: minúscula (só o emoji, nos assentos), pequena
 * (emoji e nome) e grande (com a faixa do poder).
 */
export function Carta({
  personagem, revelada = false, largura = 92, selecionada = false, detalhe = true, destaque = false, semNome = false,
}: {
  personagem: Personagem | null;
  revelada?: boolean;
  largura?: number;
  selecionada?: boolean;
  detalhe?: boolean;
  /** Pode ser escolhida agora (perder influência): brilha para chamar o toque. */
  destaque?: boolean;
  /** Só a arte, sem o nome (o leque da capa). */
  semNome?: boolean;
}) {
  const altura = Math.round(largura * 1.4);
  const raio = Math.max(5, Math.round(largura * 0.1));
  if (!personagem) {
    return (
      <span className="carta carta--verso" style={{ width: largura, height: altura, borderRadius: raio }} aria-label="carta virada">
        <span className="carta-selo" style={{ width: largura * 0.52, height: largura * 0.52, fontSize: largura * 0.26 }} aria-hidden>🌵</span>
      </span>
    );
  }
  const f = FIGURAS[personagem];
  const minuscula = largura < 50;
  const pequena = largura < 80;
  return (
    <span
      className={[
        'carta',
        revelada ? 'carta--revelada' : '',
        selecionada ? 'carta--selecionada' : '',
        destaque ? 'carta--destaque' : '',
        minuscula ? 'carta--mini' : '',
      ].join(' ')}
      style={{ width: largura, height: altura, borderRadius: raio, ['--cor-carta' as string]: f.cor }}
      aria-label={`${f.nome}${revelada ? ' (revelada)' : ''}`}
      title={`${f.nome}${revelada ? ' (perdida)' : ''}: ${f.poder}`}
    >
      <span className="carta-arte" aria-hidden style={{ fontSize: largura * (minuscula ? 0.5 : pequena ? 0.42 : 0.38) }}>{f.emoji}</span>
      {!minuscula && !semNome && (
        <strong className="carta-nome" style={{ fontSize: Math.max(9, Math.min(15, largura * 0.12)) }}>{f.nome}</strong>
      )}
      {detalhe && !pequena && <span className="carta-poder" style={{ fontSize: Math.max(9, largura * 0.095) }}>{f.poder}</span>}
      {revelada && <span className="carta-perdida" aria-hidden style={{ fontSize: Math.max(8, largura * 0.11) }}>{minuscula ? '✕' : 'perdida'}</span>}
    </span>
  );
}
