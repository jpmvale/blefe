import type { Personagem } from '@blefe/rules';
import { FIGURAS } from '../jogo/textos';

/**
 * A carta de um personagem. `revelada` = influência perdida: fica apagada e
 * riscada. Sem `personagem`, é o verso (carta oculta de outra pessoa).
 */
export function Carta({
  personagem, revelada = false, largura = 92, selecionada = false, detalhe = true,
}: {
  personagem: Personagem | null;
  revelada?: boolean;
  largura?: number;
  selecionada?: boolean;
  detalhe?: boolean;
}) {
  const altura = Math.round(largura * 1.4);
  if (!personagem) {
    return (
      <span className="carta carta--verso" style={{ width: largura, height: altura }} aria-label="carta virada">
        <span style={{ fontSize: largura * 0.34 }} aria-hidden>🌵</span>
      </span>
    );
  }
  const f = FIGURAS[personagem];
  const pequena = largura < 70;
  const minuscula = largura < 44;
  return (
    <span
      className={`carta ${revelada ? 'carta--revelada' : ''} ${selecionada ? 'carta--selecionada' : ''}`}
      style={{ width: largura, height: altura, ['--cor-carta' as string]: f.cor }}
      aria-label={`${f.nome}${revelada ? ' (revelada)' : ''}`}
      title={f.nome}
    >
      <span aria-hidden style={{ fontSize: largura * (pequena ? 0.42 : 0.36), lineHeight: 1 }}>{f.emoji}</span>
      {!minuscula && <strong style={{ fontSize: Math.max(9, largura * 0.13), lineHeight: 1.1 }}>{f.nome}</strong>}
      {detalhe && !pequena && <span className="carta-poder" style={{ fontSize: Math.max(9, largura * 0.1) }}>{f.poder}</span>}
    </span>
  );
}
