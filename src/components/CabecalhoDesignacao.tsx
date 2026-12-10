import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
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
}: {
  rotulo?: string
  acoes: AcaoMenu[]
  flutuante?: boolean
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
          ? 'fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-50 -translate-x-1/2'
          : 'relative flex shrink-0 items-center gap-1.5'
      }
      style={
        flutuante
          ? { left: 'calc(50% + min(149.333px, 33.333333vw) - 4px)' }
          : undefined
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
            ? 'flex size-12 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg transition-all hover:bg-primary-700 active:scale-95'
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
          className="divide-y divide-line-soft px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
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
  setorSwipe,
}: {
  ano: number
  mes: number
  aoMudarData: (ano: number, mes: number) => void
  status: StatusDesignacao
  acoes: AcaoMenu[]
  rotuloMenu?: string
  /** Esconde o chip de status (o status passa a aparecer junto da lista). */
  ocultarStatus?: boolean
  /** Exibe a dica de swipe apenas na primeira visita a este setor. */
  setorSwipe?: 'CAMPO' | 'AUDIO_VIDEO'
}) {
  const [mostrarDicaSwipe, setMostrarDicaSwipe] = useState(false)
  const toqueInicial = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!setorSwipe) return undefined

    const chaveDica = `designa:dica-swipe-mes:${setorSwipe}`
    if (localStorage.getItem(chaveDica)) return undefined

    const frame = requestAnimationFrame(() => {
      setMostrarDicaSwipe(true)
    })
    return () => cancelAnimationFrame(frame)
  }, [setorSwipe])

  function dispensarDicaSwipe() {
    if (setorSwipe) localStorage.setItem(`designa:dica-swipe-mes:${setorSwipe}`, '1')
    setMostrarDicaSwipe(false)
  }

  function mudarMes(direcao: -1 | 1) {
    dispensarDicaSwipe()
    const novoMes = mes + direcao
    if (novoMes < 0) aoMudarData(ano - 1, 11)
    else if (novoMes > 11) aoMudarData(ano + 1, 0)
    else aoMudarData(ano, novoMes)
  }

  function iniciarSwipe(evento: React.PointerEvent<HTMLDivElement>) {
    if (
      evento.pointerType === 'mouse' ||
      (evento.target instanceof Element && evento.target.closest('button'))
    ) {
      return
    }
    toqueInicial.current = { x: evento.clientX, y: evento.clientY }
  }

  function finalizarSwipe(evento: React.PointerEvent<HTMLDivElement>) {
    const inicio = toqueInicial.current
    toqueInicial.current = null
    if (!inicio) return

    const deltaX = evento.clientX - inicio.x
    const deltaY = evento.clientY - inicio.y
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return

    mudarMes(deltaX < 0 ? 1 : -1)
  }

  return (
    <header className="flex items-center justify-between gap-2">
      <div
        className="relative flex min-w-0 flex-1 touch-pan-y items-center gap-1 rounded-xl bg-card p-1 shadow-sm"
        onPointerDown={iniciarSwipe}
        onPointerUp={finalizarSwipe}
        onPointerCancel={() => {
          toqueInicial.current = null
        }}
      >
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => mudarMes(-1)}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 touch-pan-y truncate px-1 text-center text-[15px] font-bold tracking-tight text-ink">
          {MESES[mes]} <span className="font-semibold text-muted">{ano}</span>
        </p>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => mudarMes(1)}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
        {mostrarDicaSwipe ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-card px-3 py-2 text-xs font-semibold text-ink shadow-lg"
          >
            <Hand className="swipe-mes-mao size-4 text-primary-700" />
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
 * Envelope da barra fixa acima da Bottom Nav (mobile-first: safe-area + blur).
 * Usado pelo botão de novo voluntário.
 */
export function BarraFixa({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-line bg-surface/95 px-4 py-2.5 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[640px] gap-2">{children}</div>
    </div>
  )
}
