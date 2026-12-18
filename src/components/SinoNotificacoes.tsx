import { useEffect, useRef, useState } from 'react'
import { Bell, CalendarCheck2, CalendarClock, CircleAlert, CloudOff, Users } from 'lucide-react'

export interface Notificacao {
  id: string
  titulo: string
  detalhe?: string
  tom: 'neutro' | 'sucesso' | 'alerta'
  aoClicar?: () => void
}

const ICONE: Record<Notificacao['tom'], typeof Bell> = {
  neutro: CalendarClock,
  sucesso: CalendarCheck2,
  alerta: CircleAlert,
}

const TOM: Record<Notificacao['tom'], { caixa: string; texto: string }> = {
  neutro: { caixa: 'border border-line bg-canvas text-ink-soft', texto: 'text-muted' },
  sucesso: { caixa: 'bg-success-bg text-success', texto: 'text-success' },
  alerta: { caixa: 'bg-amber-bg text-ink', texto: 'text-ink-soft' },
}

interface SinoProps {
  notificacoes: Notificacao[]
}

/** Notificações já exibidas neste aparelho (sobrevive ao recarregar a página). */
const CHAVE_VISTAS = 'dirigentes:notificacoes-vistas'

function vistasSalvas(): Set<string> {
  try {
    const bruto = localStorage.getItem(CHAVE_VISTAS)
    const lista: unknown = bruto ? JSON.parse(bruto) : []
    return new Set(Array.isArray(lista) ? lista.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function salvarVistas(vistas: Set<string>): void {
  try {
    localStorage.setItem(CHAVE_VISTAS, JSON.stringify([...vistas]))
  } catch {
    /* armazenamento indisponível */
  }
}

/**
 * Sino de notificações do header: lista o que precisa de atenção
 * (pendências, escala do próximo mês, sincronização) com badge de novas.
 * O que já foi visto fica guardado no aparelho e não volta a contar como novo.
 */
export default function SinoNotificacoes({ notificacoes }: SinoProps) {
  const [aberto, setAberto] = useState(false)
  const [vistas, setVistas] = useState<Set<string>>(vistasSalvas)
  const raiz = useRef<HTMLDivElement>(null)

  const novas = notificacoes.filter((n) => !vistas.has(n.id)).length

  useEffect(() => {
    if (!aberto) return undefined
    function aoClicarFora(evento: MouseEvent) {
      if (!raiz.current?.contains(evento.target as Node)) setAberto(false)
    }
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAberto(false)
    }
    document.addEventListener('mousedown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('mousedown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto])

  function alternar() {
    const proximo = !aberto
    setAberto(proximo)
    if (proximo) {
      const todas = new Set([...vistas, ...notificacoes.map((n) => n.id)])
      setVistas(todas)
      salvarVistas(todas)
    }
  }

  return (
    <div ref={raiz} className="relative shrink-0">
      <button
        type="button"
        aria-label={
          novas
            ? `Notificações, ${novas} nova${novas === 1 ? '' : 's'}`
            : 'Notificações'
        }
        aria-expanded={aberto}
        aria-haspopup="true"
        onClick={alternar}
        className="hit-area relative flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-line-soft hover:text-ink dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-white"
      >
        <Bell className="size-6" strokeWidth={1.8} aria-hidden="true" />
        {novas > 0 ? (
          // Ponto âmbar "quando houver" (referência de Ajustes/Sobre); a
          // contagem segue no aria-label e no menu.
          <span
            className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-amber ring-2 ring-superficie dark:bg-[#D48806] dark:ring-[#0B0F12]"
            aria-hidden="true"
          />
        ) : null}
      </button>

      {aberto ? (
        <div
          role="menu"
          aria-label="Notificações"
          className="absolute right-0 top-[calc(100%+6px)] z-20 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-card"
        >
          <p className="border-b border-line-soft px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
            Notificações
          </p>
          {notificacoes.length ? (
            <ul className="max-h-80 overflow-y-auto">
              {notificacoes.map((n) => {
                const Icone = ICONE[n.tom]
                return (
                  <li key={n.id} className="border-b border-line-soft last:border-0">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAberto(false)
                        n.aoClicar?.()
                      }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas"
                    >
                      <span
                        className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${TOM[n.tom].caixa}`}
                      >
                        <Icone className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {n.titulo}
                        </span>
                        {n.detalhe ? (
                          <span className={`block text-[13px] ${TOM[n.tom].texto}`}>
                            {n.detalhe}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted">
              <Users className="size-4" aria-hidden="true" />
              Tudo em dia por aqui.
            </p>
          )}
          {notificacoes.some((n) => n.tom === 'alerta') ? (
            <p className="flex items-center gap-1.5 bg-canvas px-4 py-2 text-[12px] text-muted">
              <CloudOff className="size-3.5" aria-hidden="true" />
              Dados salvos no D1 e neste aparelho.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
