import { useState } from 'react'
import { CircleHelp } from 'lucide-react'
import type { Tema } from '../lib/tema'
import { temaSalvo } from '../lib/tema'
import ModalInfo from './ModalInfo'

/**
 * Botão de informação + sheet "Sobre o app": lista de opções (Política,
 * Aparência, Versão), cada uma abrindo a própria página dentro do sheet, com
 * botão de voltar. Usado nas páginas públicas; a área logada abre o sheet pelo
 * menu da conta (que passa `semAparencia`, porque a Aparência é item próprio
 * do menu).
 *
 * `variante="cabecalho"` deixa o botão sem borda, no mesmo espírito dos
 * controles do header.
 *
 * Autocontido, o tema já é aplicado no documento pelo `iniciarTema()` de
 * main.tsx, então aqui basta ler a escolha salva para o modal abrir marcado.
 */
export default function InfoApp({
  variante = 'publico',
}: {
  variante?: 'publico' | 'cabecalho'
}) {
  const [aberto, setAberto] = useState(false)
  const [tema, setTema] = useState<Tema>(() => temaSalvo())

  const caixa =
    variante === 'cabecalho'
      ? 'flex size-8 shrink-0 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-line-soft hover:text-ink dark:text-slate-400 dark:hover:bg-transparent dark:hover:text-white'
      : 'flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-soft transition-colors hover:border-teal/40 hover:text-teal dark:border-[#232c32] dark:bg-[#161c20] dark:text-slate-400 dark:hover:border-[#232c32] dark:hover:text-white'

  return (
    <>
      <button
        type="button"
        aria-label="Sobre o app"
        title="Sobre o app"
        onClick={() => setAberto(true)}
        className={caixa}
      >
        <CircleHelp className="size-4" strokeWidth={1.8} aria-hidden="true" />
      </button>

      <ModalInfo
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        tema={tema}
        aoMudarTema={setTema}
      />
    </>
  )
}
