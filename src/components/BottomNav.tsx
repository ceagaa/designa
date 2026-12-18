import type { AbaNav } from '../lib/dominio'
import type { LucideIcon } from 'lucide-react'
import { CalendarDays, Settings, Users } from 'lucide-react'

interface ItemNav {
  id: AbaNav
  rotulo: string
  Icone: LucideIcon
}

const ITENS: Record<AbaNav, ItemNav> = {
  designacoes: { id: 'designacoes', rotulo: 'Designações', Icone: CalendarDays },
  pessoas: { id: 'pessoas', rotulo: 'Voluntários', Icone: Users },
  ajustes: { id: 'ajustes', rotulo: 'Configurações', Icone: Settings },
}

/**
 * Barra inferior fixa (spec 2): fundo sólido, divisor de 1px no topo,
 * z-30 e altura de 64px + respiro de área segura. O item ativo ganha a
 * pílula em teal; os inativos ficam em tom apagado.
 */
export default function BottomNav({
  itens,
  aba,
  aoMudar,
}: {
  itens: AbaNav[]
  aba: AbaNav
  aoMudar: (aba: AbaNav) => void
}) {
  if (!itens.length) return null

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-superficie pb-[env(safe-area-inset-bottom,0px)] dark:border-white/[0.06] dark:bg-[#0B0F12]/95 dark:backdrop-blur-md"
    >
      <ul className="mx-auto flex h-16 w-full max-w-[640px] items-center justify-around px-2">
        {itens.map((id) => {
          const { rotulo, Icone } = ITENS[id]
          const ativa = aba === id
          return (
            <li key={id} className="min-w-0">
              <button
                type="button"
                aria-current={ativa ? 'page' : undefined}
                onClick={() => aoMudar(id)}
                className={`flex w-24 flex-col items-center justify-center gap-1 py-1 transition-colors ${
                  ativa
                    ? 'text-primary-500 dark:text-[#2A7B88]'
                    : 'text-neutro-500 hover:text-neutro-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                <span
                  className={`flex h-7 w-10 items-center justify-center rounded-full ${
                    ativa ? 'bg-teal-solid text-white dark:bg-[#0D5C68]/40 dark:text-[#2A7B88]' : ''
                  }`}
                >
                  <Icone
                    className="size-5"
                    strokeWidth={ativa ? 2 : 1.8}
                    aria-hidden="true"
                  />
                </span>
                <span
                  className={`w-full truncate text-center text-[11px] ${
                    ativa ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {rotulo}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
