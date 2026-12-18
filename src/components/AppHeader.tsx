import { ChevronLeft } from 'lucide-react'
import MenuConta from './MenuConta'
import SinoNotificacoes from './SinoNotificacoes'
import type { Notificacao } from './SinoNotificacoes'

interface AppHeaderProps {
  titulo: string
  notificacoes: Notificacao[]
  /** Nome do usuário logado (para as iniciais do avatar). */
  nomeUsuario?: string
  /** Presente na tela de montagem (volta para o resumo). */
  aoVoltar?: () => void
  /** Abre a área de perfil. */
  aoAbrirPerfil?: () => void
  /** Encerra a sessão da conta. */
  aoSair?: () => void
  /** Cabeçalho compacto em telas com maior densidade de conteúdo. */
  compacto?: boolean
  /** Título em destaque (24px) na home de Designações. */
  tituloDestaque?: boolean
}

/**
 * Header de topo: barra sólida branca (cinza-azulada no escuro) com divisor
 * de 1px, título da página à esquerda (depois do voltar, quando há) e, à
 * direita, o sino de notificações seguido do avatar da conta (36px), todos
 * na mesma linha. O avatar abre o menu da conta para baixo.
 */
export default function AppHeader({
  titulo,
  notificacoes,
  nomeUsuario = '',
  aoVoltar,
  aoAbrirPerfil,
  aoSair,
  compacto = false,
  tituloDestaque = false,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-superficie text-ink dark:border-white/[0.04] dark:bg-[#0B0F12]/95 dark:text-gray-100 dark:backdrop-blur-md">
      <div
        className={`mx-auto flex w-full max-w-[640px] items-center justify-between gap-3 px-5 ${
          compacto ? 'pb-3 pt-4' : 'pb-6 pt-6'
        }`}
      >
        {/* Esquerda: voltar (quando há) + título da página. */}
        <div className="flex min-w-0 items-center gap-1">
          {aoVoltar ? (
            <button
              type="button"
              aria-label="Voltar"
              onClick={aoVoltar}
              className="-ml-2.5 flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-line-soft active:bg-neutro-200 dark:hover:bg-white/5"
            >
              <ChevronLeft className="size-6" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
          <h1
            className={`min-w-0 truncate font-bold tracking-tight text-ink dark:text-white ${
              tituloDestaque ? 'text-2xl' : 'text-xl'
            }`}
          >
            {titulo}
          </h1>
        </div>

        {/* Direita: sino de notificações + avatar com o menu da conta. */}
        <div className="flex shrink-0 items-center gap-3.5">
          <SinoNotificacoes notificacoes={notificacoes} />
          {aoAbrirPerfil && aoSair ? (
            <MenuConta nome={nomeUsuario} aoAbrirPerfil={aoAbrirPerfil} aoSair={aoSair} />
          ) : null}
        </div>
      </div>
    </header>
  )
}
