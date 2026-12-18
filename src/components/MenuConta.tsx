import { useEffect, useRef, useState } from 'react'
import { Info, LogOut, Palette, UserRound } from 'lucide-react'
import type { Tema } from '../lib/tema'
import { temaSalvo } from '../lib/tema'
import { iniciais } from '../lib/utilitarios'
import ModalInfo, { EscolherTema } from './ModalInfo'
import { Modal } from './ui'

interface MenuContaProps {
  /** Nome do usuário logado (para as iniciais do avatar). */
  nome: string
  /** Abre a área de perfil. */
  aoAbrirPerfil: () => void
  /** Encerra a sessão da conta. */
  aoSair: () => void
}

/**
 * Avatar do header (ao lado do sino): abre o menu da conta para baixo (Meu
 * perfil, Aparência, Sobre o app e Sair). Os dois últimos moravam na lista
 * de Ajustes; agora são itens próprios deste menu.
 */
export default function MenuConta({ nome, aoAbrirPerfil, aoSair }: MenuContaProps) {
  const [menuAberto, setMenuAberto] = useState(false)
  const [sobreAberto, setSobreAberto] = useState(false)
  const [aparenciaAberta, setAparenciaAberta] = useState(false)
  const [tema, setTema] = useState<Tema>(() => temaSalvo())
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuAberto) return undefined
    function aoClicarFora(evento: MouseEvent) {
      if (!raiz.current?.contains(evento.target as Node)) setMenuAberto(false)
    }
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setMenuAberto(false)
    }
    document.addEventListener('mousedown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('mousedown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [menuAberto])

  function fecharMenu() {
    setMenuAberto(false)
  }

  return (
    <div ref={raiz} className="relative shrink-0">
      <button
        type="button"
        aria-label="Abrir menu da conta"
        aria-haspopup="menu"
        aria-expanded={menuAberto}
        onClick={() => setMenuAberto((atual) => !atual)}
        className="flex size-9 items-center justify-center rounded-full border border-teal/30 bg-teal-tint text-xs font-bold text-teal transition-colors hover:bg-teal/10 dark:border-[#2A7B88]/60 dark:bg-[#0D5C68]/40 dark:text-sm dark:font-semibold dark:text-[#99F6E4] dark:hover:bg-[#0D5C68]/60"
      >
        <span aria-hidden="true">{iniciais(nome)}</span>
      </button>

      {menuAberto ? (
        <div
          role="menu"
          aria-label="Conta"
          className="absolute top-[calc(100%+6px)] right-0 z-40 w-48 divide-y divide-line-soft overflow-hidden rounded-2xl border border-line bg-card"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fecharMenu()
              aoAbrirPerfil()
            }}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas"
          >
            <UserRound className="size-4 shrink-0 text-muted" aria-hidden="true" />
            Meu perfil
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fecharMenu()
              setAparenciaAberta(true)
            }}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas"
          >
            <Palette className="size-4 shrink-0 text-muted" aria-hidden="true" />
            Aparência
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fecharMenu()
              setSobreAberto(true)
            }}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas"
          >
            <Info className="size-4 shrink-0 text-muted" aria-hidden="true" />
            Sobre o app
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fecharMenu()
              aoSair()
            }}
            className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-crimson transition-colors hover:bg-crimson-bg"
          >
            <LogOut className="size-4 shrink-0" aria-hidden="true" />
            Sair
          </button>
        </div>
      ) : null}

      <ModalInfo
        aberto={sobreAberto}
        aoFechar={() => setSobreAberto(false)}
        tema={tema}
        aoMudarTema={setTema}
        semAparencia
      />

      <Modal
        aberto={aparenciaAberta}
        aoFechar={() => setAparenciaAberta(false)}
        titulo="Aparência"
      >
        <div className="px-4 pb-8 pt-2 dark:px-5 dark:pb-9 dark:pt-3">
          <EscolherTema tema={tema} aoMudarTema={setTema} />
        </div>
      </Modal>
    </div>
  )
}
