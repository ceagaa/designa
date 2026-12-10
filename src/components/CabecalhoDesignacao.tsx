import type { ReactNode } from 'react'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Menu, MoreVertical } from 'lucide-react'
import { MESES } from '../lib/constants'

/**
 * Cabeçalho padrão da tela de designação (Campo, AVI e TPL):
 * filtro `< mês/ano >`, chip de status e menu ⋮ com as ações do mês.
 */
export interface StatusDesignacao {
  rotulo: string
  estilo: string
  ponto: string
}

/** Item do menu ⋮ (ações da escala do mês). */
export interface AcaoMenu {
  icone: ReactNode
  cor: string
  titulo: string
  texto?: string
  onClick: () => void
  desabilitado?: boolean
}

function ItemMenu({
  acao,
  aoFecharMenu,
}: {
  acao: AcaoMenu
  aoFecharMenu: () => void
}) {
const temDescricao = Boolean(acao.texto)

  return (
    <button
      type="button"
      role="menuitem"
      disabled={acao.desabilitado}
      onClick={() => {
        aoFecharMenu()
        acao.onClick()
      }}
      className={`flex w-full ${temDescricao ? 'items-start' : 'items-center'} gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${temDescricao ? 'mt-0.5' : ''} ${acao.cor}`}
        aria-hidden="true"
      >
        {acao.icone}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{acao.titulo}</span>
        {acao.texto ? (
          <span className="block text-[12px] leading-snug text-muted">{acao.texto}</span>
        ) : null}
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

  return (
    <div
      className={
        flutuante
          ? 'fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-50 -translate-x-1/2'
          : 'relative flex shrink-0 items-center gap-1.5'
      }
      style={
        flutuante
          ? { left: 'calc(50% + min(448px, 100vw) / 3)' }
          : undefined
      }
    >
      <button
        type="button"
        aria-label={rotulo}
        aria-haspopup="menu"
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

      {menuAberto ? (
        <>
          <button
            type="button"
            aria-label="Fechar menu"
            tabIndex={-1}
            onClick={() => setMenuAberto(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div
            role="menu"
            aria-label={rotulo}
            className={
              flutuante
                ? 'absolute bottom-full right-0 z-50 mb-2 w-[17rem] divide-y divide-line-soft overflow-hidden rounded-xl border border-line bg-card py-0.5 shadow-xl'
                : 'absolute right-0 top-full z-50 mt-1.5 w-[17rem] divide-y divide-line-soft overflow-hidden rounded-xl border border-line bg-card py-0.5 shadow-xl'
            }
          >
            {acoes.map((acao, i) => (
              <ItemMenu key={i} acao={acao} aoFecharMenu={() => setMenuAberto(false)} />
            ))}
          </div>
        </>
      ) : null}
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
}: {
  ano: number
  mes: number
  aoMudarData: (ano: number, mes: number) => void
  status: StatusDesignacao
  acoes: AcaoMenu[]
  rotuloMenu?: string
  /** Esconde o chip de status (o status passa a aparecer junto da lista). */
  ocultarStatus?: boolean
}) {
  return (
    <header className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-1 rounded-xl bg-card p-1 shadow-sm">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => (mes === 0 ? aoMudarData(ano - 1, 11) : aoMudarData(ano, mes - 1))}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate px-1 text-center text-[15px] font-bold tracking-tight text-ink">
          {MESES[mes]} <span className="font-semibold text-muted">{ano}</span>
        </p>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => (mes === 11 ? aoMudarData(ano + 1, 0) : aoMudarData(ano, mes + 1))}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-teal transition-all hover:bg-teal-tint active:scale-95"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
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
        <MenuAcoesDesignacao rotulo={rotuloMenu} acoes={acoes} />
      </div>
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
