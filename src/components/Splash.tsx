/**
 * Splash (DESIGN.md): fundo sólido teal (#0D5C68) com o logotipo sozinho,
 * na versão branca (`LOGOTIPOW.png`), sem caixa, brilho ou sombra atrás.
 *
 * O texto visível é `aria-hidden` de propósito: o anúncio para leitores de
 * tela vem do `role="status"` com a frase sr-only.
 */
import Logo from './Logo'

export default function Splash({ saindo }: { saindo: boolean }) {
  return (
    <div
      role="status"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-teal-solid px-6 text-center text-white splash ${
        saindo ? 'splash-saindo' : ''
      }`}
    >
      <span className="sr-only">Carregando Designa…</span>

      <div className="relative flex flex-col items-center" aria-hidden="true">
        <div className="splash-logo">
          <Logo sempreBranca alt="" className="w-60 max-w-none sm:w-72" />
        </div>
      </div>
    </div>
  )
}
