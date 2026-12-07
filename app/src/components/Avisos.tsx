import type { Aviso } from '../state/loja';

const ESTILO: Record<Aviso['tipo'], { fundo: string; texto: string; borda: string; icone: string }> = {
  info: { fundo: '#1f2840', texto: 'var(--texto)', borda: '#3a4766', icone: '💬' },
  erro: { fundo: '#4a1a24', texto: '#ffd0d5', borda: '#ef4d5a', icone: '⚠️' },
  ponto: { fundo: '#43320f', texto: '#ffe2a6', borda: '#e0a33a', icone: '⚡' },
};

/** Os avisos de passagem: quem pontuou, quem passou, o que deu errado. */
export function Avisos({ avisos }: { avisos: Aviso[] }) {
  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed', top: 'calc(10px + env(safe-area-inset-top))', left: 0, right: 0, zIndex: 30,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, pointerEvents: 'none',
      }}
    >
      {avisos.map((a) => {
        const e = ESTILO[a.tipo];
        return (
          <div
            key={a.id}
            className="aviso"
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              maxWidth: 'min(440px, calc(100% - 32px))',
              padding: '6px 14px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 500,
              lineHeight: 1.3,
              background: e.fundo,
              color: e.texto,
              boxShadow: `0 8px 24px rgba(0,0,0,0.5), inset 0 0 0 1px ${e.borda}`,
            }}
          >
            <span aria-hidden>{e.icone}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.texto}</span>
          </div>
        );
      })}
    </div>
  );
}
