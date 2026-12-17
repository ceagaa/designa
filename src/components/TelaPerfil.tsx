import type { Usuario } from '../lib/dominio'
import { ROTULO_SETOR } from '../lib/dominio'
import { Building2, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { Botao } from './ui'
import { iniciais } from '../lib/utilitarios'

/**
 * Área de perfil: identidade da conta logada, departamento que gerencia e a
 * congregação, com a saída da conta no fim. Cartão com divisores internos
 * (referência "Meu perfil").
 */
export default function TelaPerfil({
  usuario,
  aoSair,
}: {
  usuario: Usuario
  aoSair: () => void
}) {
  const ehAdmin = usuario.papel === 'ADMIN'
  const departamento = ehAdmin
    ? 'Administrador geral'
    : usuario.setor
      ? ROTULO_SETOR[usuario.setor]
      : 'Ajudante'

  return (
    <div className="flex flex-col">
      <header className="flex flex-col items-center gap-4 pb-8 text-center">
        <span
          className="flex size-24 items-center justify-center rounded-full border-2 border-teal/50 bg-teal-tint text-2xl font-extrabold text-teal dark:border-[#0d5c68] dark:bg-[#0d5c68]/30 dark:text-3xl dark:font-bold dark:text-[#498896] dark:tracking-wider dark:shadow-lg"
          aria-hidden="true"
        >
          {iniciais(usuario.nome)}
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-ink dark:text-gray-100">
            {usuario.nome}
          </h1>
          <p className="mt-1 truncate text-sm text-muted dark:text-gray-400">{usuario.email}</p>
        </div>
      </header>

      <ul className="mb-8 overflow-hidden rounded-2xl border border-line bg-card dark:border-white/5">
        <li>
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-teal-tint text-teal dark:bg-[#0d5c68]/20 dark:text-[#498896]">
                <ShieldCheck className="size-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink dark:text-gray-100">Departamento</p>
                <p className="mt-0.5 max-w-[165px] text-xs leading-relaxed text-muted dark:text-gray-400">
                  {ehAdmin
                    ? 'Gerencia todos os setores da congregação'
                    : 'Acesso apenas a este setor'}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-right text-sm font-semibold text-amber dark:text-xs">
              {departamento}
            </span>
          </div>
        </li>
        <li>
          <div className="mx-4 h-px bg-line dark:bg-white/5" />
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-tint text-teal dark:bg-[#0d5c68]/20 dark:text-[#498896]">
                <Building2 className="size-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink dark:text-gray-100">Congregação</p>
                <p className="mt-0.5 text-xs text-muted dark:text-gray-400">
                  {usuario.congregacao.numero
                    ? `Nº ${usuario.congregacao.numero}`
                    : 'Número não informado'}
                </p>
              </div>
            </div>
            <span className="max-w-[40%] shrink-0 truncate text-right text-sm font-semibold text-amber dark:text-xs">
              {usuario.congregacao.nome}
            </span>
          </div>
        </li>
        <li>
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-tint text-teal dark:bg-[#0d5c68]/20 dark:text-[#498896]">
                <UserRound className="size-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink dark:text-gray-100">Conta</p>
                <p className="mt-0.5 text-xs text-muted dark:text-gray-400">
                  {ehAdmin ? 'Administrador' : 'Ajudante por convite'}
                </p>
              </div>
            </div>
          </div>
        </li>
      </ul>

      <Botao
        variante="secundario"
        className="mt-2 w-full dark:border-white/10 dark:bg-[#14191d] dark:font-semibold dark:hover:border-white/20"
        onClick={aoSair}
      >
        <LogOut className="size-5 dark:text-gray-300" strokeWidth={1.8} aria-hidden="true" />
        Sair da conta
      </Botao>
    </div>
  )
}
