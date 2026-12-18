import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Hand, Menu, MoreVertical } from 'lucide-react'
import { MESES } from '../lib/constants'
import { Modal } from './ui'

/**
 * Cabeçalho padrão da tela de designação (Campo, AVI e TPL):
 * filtro `< mês/ano >`, chip de status e botão flutuante de ações.
 */
export interface StatusDesignacao {
  rotulo: string
  estilo: string
  ponto: string
}

/** Item do menu de ações da escala. */
export interface AcaoMenu {
  icone: ReactNode
  titulo: string
  onClick: () => void
  desabilitado?: boolean
}

function ItemMenu({
  acao,
  aoSelecionar,
}: {
  acao: AcaoMenu
  aoSelecionar: () => void
}) {
  const estiloIcone =
    acao.titulo === 'Limpar designação'
      ? 'bg-perigo-fundo text-perigo-texto'
      : 'bg-primary-100 text-primary-700'

  return (
    <button
      type="button"
      role="menuitem"
      disabled={acao.desabilitado}
      onClick={aoSelecionar}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${estiloIcone}`}
        aria-hidden="true"
      >
        {acao.icone}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{acao.titulo}</span>
      </span>
    </button>
  )
}

export function MenuAcoesDesignacao({
  rotulo = 'Ações da designação',
  acoes,
  flutuante = false,
  fundo = 'bottom-[calc(6rem+env(safe-area-inset-bottom,0px))]',
}: {
  rotulo?: string
  acoes: AcaoMenu[]
  flutuante?: boolean
  /** Posição vertical do botão flutuante (campo: 6rem; TPL: 5rem). */
  fundo?: string
}) {
  const [menuAberto, setMenuAberto] = useState(false)
  const acaoAposFechar = useRef<(() => void) | null>(null)

  function executarAcaoAposFechar() {
    const executar = acaoAposFechar.current
    acaoAposFechar.current = null
    executar?.()
  }

  return (
    <div
      className={
        flutuante
          // `mb-0!`: dentro de um wrapper `space-y-*` (margin-block-end do
          // Tailwind v4, especificidade 0,2,0) a margem deslocaria o fixo
          // para cima — important vence a regra do espaço.
          ? `fixed right-5 z-30 mb-0! ${fundo}`
          : 'relative flex shrink-0 items-center gap-1.5'
      }
    >
      <button
        type="button"
        aria-label={rotulo}
        aria-haspopup="dialog"
        aria-expanded={menuAberto}
        onClick={() => setMenuAberto((aberto) => !aberto)}
        className={
          flutuante
            ? 'flex size-12 items-center justify-center rounded-full bg-teal-solid text-white transition-all hover:bg-primario-hover active:scale-95 dark:border dark:border-[#498896]/30 dark:shadow-lg dark:shadow-black/50 dark:hover:bg-[#498896]'
            : 'flex size-9 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-canvas hover:text-ink'
        }
      >
        {flutuante ? (
          <Menu className="size-6" aria-hidden="true" />
        ) : (
          <MoreVertical className="size-5" aria-hidden="true" />
        )}
      </button>

      <Modal
        aberto={menuAberto}
        aoFechar={() => setMenuAberto(false)}
        aoFecharConcluido={executarAcaoAposFechar}
        titulo={rotulo}
        tituloOculto
      >
        <div
          role="menu"
          aria-label={rotulo}
          className="divide-y divide-line-soft px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
        >
          {acoes.map((acao) => (
            <ItemMenu
              key={acao.titulo}
              acao={acao}
              aoSelecionar={() => {
                acaoAposFechar.current = acao.onClick
                setMenuAberto(false)
              }}
            />
          ))}
        </div>
      </Modal>
    </div>
  )
}

export function CabecalhoDesignacao({
  ano,
  mes,
  aoMudarData,
  status,
  acoes,
  rotuloMenu = 'Ações da designação',
  ocultarStatus = false,
  dicaSwipeVisivel = false,
}: {
  ano: number
  mes: number
  aoMudarData: (ano: number, mes: number) => void
  status: StatusDesignacao
  acoes: AcaoMenu[]
  rotuloMenu?: string
  /** Esconde o chip de status (o status passa a aparecer junto da lista). */
  ocultarStatus?: boolean
  /** Exibe a dica de gesto lateral na navegação mensal. */
  dicaSwipeVisivel?: boolean
}) {
  function mudarMes(direcao: -1 | 1) {
    const novoMes = mes + direcao
    if (novoMes < 0) aoMudarData(ano - 1, 11)
    else if (novoMes > 11) aoMudarData(ano + 1, 0)
    else aoMudarData(ano, novoMes)
  }

  return (
    <header className="flex items-center justify-between gap-2">
      <div
        className="relative flex min-w-0 flex-1 items-center gap-1 rounded-xl border border-line bg-card p-1 dark:rounded-2xl dark:border-white/5 dark:bg-[#14191d]"
      >
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => mudarMes(-1)}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95 dark:bg-transparent dark:text-[#498896] dark:hover:bg-transparent dark:hover:text-white"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 touch-pan-y truncate px-1 text-center text-[15px] font-bold tracking-tight text-ink dark:text-sm dark:text-white">
          {MESES[mes]} <span className="font-semibold text-muted dark:font-normal dark:text-gray-400">{ano}</span>
        </p>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => mudarMes(1)}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95 dark:bg-transparent dark:text-[#498896] dark:hover:bg-transparent dark:hover:text-white"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
        {dicaSwipeVisivel ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-card px-3 py-2 text-xs font-semibold text-ink dark:border dark:border-white/10 dark:bg-[#1c2328] dark:gap-1.5 dark:px-3.5 dark:py-1 dark:text-[11px] dark:font-medium dark:text-gray-300"
          >
            <Hand className="swipe-mes-mao size-4 text-primary-700 dark:text-[#498896]" />
            Deslize para trocar o mês
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {!ocultarStatus ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${status.estilo}`}
            role="status"
          >
            <span className={`size-1.5 rounded-full ${status.ponto}`} aria-hidden="true" />
            {status.rotulo}
          </span>
        ) : null}
      </div>
      <MenuAcoesDesignacao flutuante rotulo={rotuloMenu} acoes={acoes} />
    </header>
  )
}

/**
 * Barra de ações flutuante acima da Bottom Nav (referência "Voluntários":
 * contêiner fixo em 76px, sem fundo, com o botão em pílula de largura total).
 * Usado pelos botões de novo item e pelas ações da lista em ajuste.
 */
export function BarraFixa({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-30 mb-0! px-4">
      <div className="pointer-events-auto mx-auto flex w-full max-w-[640px] gap-2">
        {children}
      </div>
    </div>
  )
}
