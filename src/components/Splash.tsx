/**
 * Splash (DESIGN.md): fundo sólido teal com apenas o check branco do
 * favicon — mesma geometria (viewBox 32×32, traço 4.4, pontas arredondadas),
 * sem o texto "designa".
 *
 * O ícone é `aria-hidden` de propósito: o anúncio para leitores de
 * tela vem do `role="status"` com a frase sr-only.
 */
export default function Splash({ saindo }: { saindo: boolean }) {
  return (
    <div
      role="status"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-teal-solid px-6 text-center text-white splash ${
        saindo ? 'splash-saindo' : ''
      }`}
    >
      <span className="sr-only">Carregando Designa…</span>

      <svg
        viewBox="0 0 32 32"
        className="splash-logo w-64 max-w-none sm:w-72"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M8.5 17.2 13.6 22.3 23.5 10.5"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
