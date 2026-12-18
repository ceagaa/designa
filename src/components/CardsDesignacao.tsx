import type { ReactNode } from 'react'
import { CalendarDays, Clock, Map as Mapa, MapPin } from 'lucide-react'
import { ddMm, isoDeHoje } from '../lib/datas'
import { nomeDiaCurto } from '../lib/constants'
import { Kicker } from './ui'

/**
 * Cards de designação compartilhados entre a tela do administrador e a página
 * pública: mesmo visual, cores e fontes nos dois lados. O que muda é apenas o
 * que cada tela exibe ao redor (botões de admin, filtros etc.).
 */

/** Data de hoje resolvida uma vez (evita Date instável no render). */
const HOJE_ISO = isoDeHoje()

/** Bloco rotulado dentro de um card de destaque (Data, Designação, Voluntários…). */
function Bloco({
  rotulo,
  valor,
  destaque,
  className = '',
}: {
  rotulo: string
  valor: ReactNode
  destaque?: boolean
  className?: string
}) {
  return (
    <div className={`rounded-xl bg-teal-deep px-3 py-2 dark:border dark:border-[#1e7b89] dark:bg-[#146a77] dark:px-3.5 dark:py-2.5 ${className}`}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-white/70 dark:tracking-wider dark:text-white/80">{rotulo}</p>
      <p
        className={`mt-0.5 truncate ${destaque ? 'text-[15px] font-bold' : 'text-sm font-semibold'} dark:text-white`}
      >
        {valor}
      </p>
    </div>
  )
}

/* ------------------------------- CAMPO ------------------------------- */

/** Aviso do bloco Territórios, compartilhado entre admin e página pública. */
export function AvisoTerritorios({ variante = 'publico' }: { variante?: 'publico' | 'interno' }) {
  const interno = variante === 'interno'
  return (
    <div
      className={`relative z-10 mt-2 flex items-center gap-2 rounded-xl border border-dashed px-3 py-2.5 ${
        interno
          ? 'border-line bg-canvas text-teal dark:mt-3.5 dark:rounded-2xl dark:border-[#498896]/30 dark:bg-[#0b0f12] dark:px-3.5 dark:text-gray-200'
          : 'border-white/45 bg-teal-deep text-white'
      }`}
    >
      <Mapa
        className={`size-4 shrink-0 ${interno ? 'dark:text-[#498896]' : ''}`}
        aria-hidden="true"
      />
      <span className="text-sm font-semibold dark:text-xs">Territórios</span>
      <span
        className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
          interno
            ? 'bg-primary-50 text-teal dark:bg-[#0d5c68]/30 dark:font-semibold dark:text-[#498896]'
            : 'bg-white text-teal-solid'
        }`}
      >
        Em breve
      </span>
    </div>
  )
}

/** Card de destaque do Campo: quem dirige a próxima (ou a atual) saída. */
export function CardHeroCampo({
  rotulo,
  especial,
  dia,
  nome,
  ajudante,
  local,
  horario,
  ehHoje,
  rodape,
  variante = 'publico',
}: {
  rotulo: string
  especial?: string | null
  dia: string
  nome?: string | null
  ajudante?: string | null
  local: string
  horario: string
  ehHoje: boolean
  /** Bloco extra do administrador (ex.: Territórios). */
  rodape?: ReactNode
  variante?: 'publico' | 'interno'
}) {
  const interno = variante === 'interno'
  return (
    <section
      className={`relative overflow-hidden rounded-2xl ${
        interno
          ? 'border border-teal/20 bg-card p-4 text-ink dark:rounded-3xl dark:border-[#0d5c68]/50 dark:p-5'
          : 'bg-teal-solid p-6 text-white dark:border dark:border-white/10 dark:p-5'
      }`}
    >
      {interno ? (
        <div
          className="absolute -right-12 -top-12 hidden size-36 rounded-full bg-teal-deep/20 blur-2xl dark:block dark:bg-[#0d5c68]/20"
          aria-hidden="true"
        />
      ) : null}
      <div className="relative z-10 flex items-center justify-between gap-3 dark:gap-2">
        <Kicker
          className={
            interno
              ? 'text-amber dark:whitespace-nowrap dark:text-[#D48806]'
              : 'text-white/80'
          }
        >
          {rotulo}
        </Kicker>
        <span className="flex shrink-0 items-center gap-2">
          {especial ? (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide ${
                interno
                  ? 'bg-amber-bg text-amber dark:border dark:border-[#D48806]/40 dark:bg-[#D48806]/15 dark:text-[#D48806]'
                  : 'bg-white text-teal-solid dark:bg-[#D48806] dark:py-1 dark:text-white'
              }`}
            >
              {especial}
            </span>
          ) : null}
          {ehHoje ? (
            <span
              className={`flex items-center gap-1.5 rounded-full py-0.5 text-xs font-bold tracking-wide ${
                interno
                  ? 'bg-amber-bg px-2 text-amber dark:bg-[#D48806] dark:text-[#0b0f12]'
                  : 'bg-white px-2.5 text-primary-800 dark:bg-[#D48806] dark:py-1 dark:text-white'
              }`}
            >
              <span
                className={`size-1.5 animate-pulse rounded-full ${
                  interno ? 'bg-amber dark:bg-[#0b0f12]' : 'bg-crimson dark:bg-white'
                }`}
                aria-hidden="true"
              />
              HOJE
            </span>
          ) : null}
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-bold tracking-wide ${
              interno
                ? 'bg-amber-bg text-amber dark:border dark:border-[#D48806]/40 dark:bg-[#D48806]/15 dark:px-2.5 dark:py-1 dark:font-semibold dark:text-[#D48806]'
                : 'bg-teal-deep text-white dark:border dark:border-white/10 dark:bg-black/25 dark:px-2.5 dark:py-1 dark:text-[11px] dark:font-semibold dark:text-white'
            }`}
          >
            {dia}
          </span>
        </span>
      </div>
      <div className={`relative z-10 mt-3 ${interno ? '' : 'dark:mt-4'}`}>
        <p
          className={`text-[30px] font-extrabold leading-tight sm:text-4xl ${
            interno ? 'text-ink dark:text-white' : 'dark:text-[32px] dark:leading-[1.1] dark:tracking-tight'
          }`}
        >
          {nome ?? 'Sem designação'}
        </p>
        {ajudante ? (
          <p
            className={`mt-0.5 text-sm ${
              interno
                ? 'text-muted dark:mt-1.5 dark:text-gray-400'
                : 'text-white/75 dark:mt-2.5 dark:font-medium dark:text-white/80'
            }`}
          >
            <span
              className={`font-semibold ${
                interno ? 'text-ink-soft dark:font-medium dark:text-gray-200' : 'text-white/60 dark:text-white'
              }`}
            >
              Ajudante:
            </span>{' '}
            {ajudante}
          </p>
        ) : null}
      </div>
      <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 dark:mt-5 dark:gap-2.5">
        <span
          className={`flex min-w-0 items-center gap-2 rounded-xl px-3 py-2.5 ${
            interno
              ? 'bg-canvas text-teal dark:border dark:border-white/5 dark:bg-[#0b0f12] dark:text-[#498896]'
              : 'bg-teal-deep dark:border dark:border-white/10 dark:bg-black/20'
          }`}
        >
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <span
            className={`truncate ${
              interno
                ? 'text-sm text-ink dark:text-xs dark:font-medium dark:text-gray-200'
                : 'text-sm dark:text-[13px] dark:font-semibold dark:text-white'
            }`}
          >
            {local}
          </span>
        </span>
        <span
          className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ${
            interno
              ? 'bg-canvas text-teal dark:border dark:border-white/5 dark:bg-[#0b0f12] dark:text-[#498896]'
              : 'bg-teal-deep dark:border dark:border-white/10 dark:bg-black/20'
          }`}
        >
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          <span
            className={`${
              interno ? 'text-sm text-ink dark:text-xs dark:text-gray-200' : 'text-sm dark:text-[13px] dark:font-semibold dark:text-white'
            }`}
          >
            {horario}
          </span>
        </span>
      </div>
      {rodape}
    </section>
  )
}

export interface ItemListaCampo {
  key: string
  iso: string
  diaSemana: number
  horario: string
  local: string
  nome?: string | null
  ajudante?: string | null
  especial?: string | null
  /** Selo à direita da linha de nomes (ex.: PRÓXIMA na página pública). */
  selo?: string | null
  /** Anel de destaque (próxima designação na página pública). */
  destaque?: boolean
}

/** Linha de "Próximos dias" do Campo (idêntica no admin e na página pública). */
export function LinhaCampo({
  item,
  variante = 'publico',
}: {
  item: ItemListaCampo
  variante?: 'publico' | 'interno'
}) {
  const interno = variante === 'interno'
  const ehHoje = item.iso === HOJE_ISO
  return (
    <article
      className={`flex w-full items-center gap-3.5 rounded-xl border border-line bg-card p-4 dark:rounded-2xl dark:border ${
        ehHoje ? 'escala-hoje' : item.destaque && !ehHoje ? 'ring-2 ring-teal/35' : ''
      } ${interno ? 'dark:border-white/5 dark:bg-[#14191d]' : 'dark:border-[#232c32] dark:bg-[#161c20]'}`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal dark:bg-[#0d5c68]/20 ${
          interno
            ? 'size-10 dark:border dark:border-[#498896]/20 dark:text-[#498896]'
            : 'size-10 dark:size-11 dark:border dark:border-[#0d5c68]/30 dark:text-[#147a8a]'
        }`}
      >
        <CalendarDays className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          {ehHoje ? (
            <span className="flex items-center gap-1 rounded-full bg-teal-solid px-2 py-0.5 text-[11px] font-bold text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-crimson" aria-hidden="true" />
              HOJE
            </span>
          ) : null}
          <span
            className={`font-semibold text-ink dark:font-bold dark:text-white ${
              interno ? '' : 'dark:text-[14px]'
            }`}
          >
            {nomeDiaCurto(item.diaSemana)}, {ddMm(item.iso)}
          </span>
          {item.especial ? (
            <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-bold text-ink-soft">
              {item.especial}
            </span>
          ) : null}
          <span
            className={`ml-auto flex min-w-0 items-center gap-1 text-muted ${
              interno
                ? 'dark:text-xs dark:text-gray-400'
                : 'dark:text-xs dark:font-medium dark:text-slate-400'
            }`}
          >
            <span className="shrink-0">{item.horario} -</span>
            <span className="truncate">{item.local}</span>
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
          {item.nome ? (
            <span
              className={`font-bold text-teal ${
                interno
                  ? 'text-[15px] dark:text-xs dark:font-semibold dark:text-[#498896]'
                  : 'text-[15px] dark:text-[13px] dark:font-semibold dark:text-[#147a8a]'
              }`}
            >
              {item.nome}
            </span>
          ) : (
            <span className="text-[15px] font-bold text-crimson dark:font-medium dark:text-[#D48806]">
              Sem designação
            </span>
          )}
          {item.ajudante && item.nome ? (
            <span
              className={`font-medium text-faint ${
                interno
                  ? 'text-[13px] dark:text-xs dark:text-gray-400'
                  : 'text-[13px] dark:text-[13px] dark:text-slate-400'
              }`}
            >
              / {item.ajudante}
            </span>
          ) : null}
          {item.selo ? (
            <span className="ml-auto shrink-0 rounded-full bg-teal-tint px-2.5 py-0.5 text-[11px] font-bold text-teal">
              {item.selo}
            </span>
          ) : null}
        </span>
      </span>
    </article>
  )
}

/* -------------------------------- AVI -------------------------------- */

/** Card de destaque do AVI: a próxima reunião e quem serve em cada função. */
export function CardHeroAvi({
  rotulo,
  dia,
  ehHoje,
  linhas,
  designadas,
  total,
}: {
  rotulo: string
  dia: string
  ehHoje: boolean
  linhas: Array<{ id: string; rotulo: string; nome: string | null }>
  designadas: number
  total: number
}) {
  const faltam = total - designadas
  return (
    <section
      className={`relative overflow-hidden rounded-2xl bg-teal-solid p-6 text-white ${
        ehHoje ? 'escala-hoje-branco' : ''
      }`}
    >
      <div className="relative z-10 flex items-center justify-between gap-3">
        <Kicker className="text-white/80">{rotulo}</Kicker>
        {ehHoje ? (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold tracking-wide text-primary-800">
            <span className="size-1.5 animate-pulse rounded-full bg-crimson" aria-hidden="true" />
            HOJE
          </span>
        ) : null}
      </div>
      <div className="relative z-10 mt-3">
        <p className="text-[34px] font-extrabold leading-tight sm:text-4xl">{dia}</p>
        {faltam ? (
          <p className="mt-1.5 text-sm text-white/75">
            {faltam} funç{faltam === 1 ? 'ão' : 'ões'} ainda sem designação.
          </p>
        ) : null}
      </div>
      <div className="relative z-10 mt-4 grid grid-cols-2 gap-2">
        {linhas.map((linha) => (
          <div
            key={linha.id}
            className="rounded-xl bg-teal-deep px-3 py-2.5"
          >
            <p className="truncate text-[13px] font-semibold text-white/75">
              {linha.rotulo}
            </p>
            <p
              className={`mt-0.5 truncate text-base font-bold ${
                linha.nome ? '' : 'text-white/60'
              }`}
            >
              {linha.nome ?? 'Sem designação'}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

export interface ItemListaAvi {
  key: string
  iso: string
  diaSemana: number
  resumo: string
  designadas: number
  total: number
  /** Funções da reunião, na ordem da planilha, para a lista hierárquica. */
  funcoes?: Array<{ id: string; rotulo: string; nome: string | null }>
}

/** Linha de "Designações futuras" do AVI (idêntica no admin e na página pública). */
export function LinhaAvi({ item }: { item: ItemListaAvi }) {
  const ehHoje = item.iso === HOJE_ISO
  return (
    <article
      className={`flex w-full items-start gap-3.5 rounded-xl border border-line bg-card p-5 ${
        ehHoje ? 'escala-hoje' : ''
      }`}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal">
        <CalendarDays className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {ehHoje ? (
            <span className="flex items-center gap-1 rounded-full bg-teal-solid px-2 py-0.5 text-[11px] font-bold text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-crimson" aria-hidden="true" />
              HOJE
            </span>
          ) : null}
          <span className="text-[15px] font-bold leading-tight text-ink">
            {nomeDiaCurto(item.diaSemana)}, {ddMm(item.iso)}
          </span>
        </span>

        {item.funcoes?.length ? (
          <span className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5">
            {item.funcoes.map((funcao) => (
              <span key={funcao.id} className="flex min-w-0 flex-col">
                <span className="truncate text-[10px] font-bold uppercase tracking-wide text-muted">
                  {funcao.rotulo}
                </span>
                <span
                  className={`truncate text-sm font-semibold leading-snug ${
                    funcao.nome ? 'text-ink' : 'text-faint'
                  }`}
                >
                  {funcao.nome ?? 'A definir'}
                </span>
              </span>
            ))}
          </span>
        ) : (
          <span
            className={`mt-2 block break-words text-[13px] leading-snug ${
              item.resumo ? 'text-muted' : 'text-crimson'
            }`}
          >
            {item.resumo || 'Sem designação'}
          </span>
        )}
      </span>
    </article>
  )
}

/* -------------------------------- TPL -------------------------------- */

/** Card de destaque do TPL: a próxima saída, a dupla, a retirada, o turno e o local. */
export function CardHeroTpl({
  rotulo,
  dia,
  ehHoje,
  retirada,
  turno,
  local,
  nomes,
  variante = 'publico',
}: {
  rotulo: string
  dia: string
  ehHoje: boolean
  retirada: string
  turno: string
  local: string | null
  nomes: Array<string | null>
  variante?: 'publico' | 'interno'
}) {
  const interno = variante === 'interno'
  const dupla = nomes.filter((n): n is string => Boolean(n))
  if (interno) {
    return (
      <section className="relative overflow-hidden rounded-2xl border border-line bg-card p-5 text-ink dark:border-white/10 dark:bg-[#161c20]">
        <div className="flex items-center justify-between gap-3">
          <Kicker className="text-amber dark:text-[#D48806]">{rotulo}</Kicker>
          <span className="flex shrink-0 items-center gap-2">
            {ehHoje ? (
              <span className="flex items-center gap-1.5 rounded-full bg-amber-bg px-2.5 py-1 text-[11px] font-bold tracking-wide text-amber dark:bg-[#D48806] dark:text-[#0b0f12]">
                <span className="size-1.5 rounded-full bg-amber dark:bg-[#0b0f12]" aria-hidden="true" />
                HOJE
              </span>
            ) : null}
            <span className="rounded-full border border-amber/30 bg-amber-bg px-2.5 py-1 text-xs font-semibold text-amber dark:border-[#D48806]/30 dark:bg-[#D48806]/10 dark:text-[#D48806]">
              {dia}
            </span>
          </span>
        </div>
        <h2 className="mt-3 text-xl font-extrabold leading-tight dark:text-2xl dark:font-bold dark:text-white">
          {dupla.length ? dupla.join(' & ') : 'Sem designação'}
        </h2>
        <p className="mt-1 text-sm text-muted dark:text-gray-400">
          Retirada:{' '}
          <span className="font-semibold text-ink dark:font-medium dark:text-gray-200">{retirada}</span>
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <span className="flex min-w-0 items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-teal dark:border dark:border-white/5 dark:bg-[#0b1114] dark:text-[#498896]">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate text-sm text-ink dark:text-xs dark:font-medium dark:text-gray-200">
              {local || 'A definir'}
            </span>
          </span>
          <span className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-teal dark:border dark:border-white/5 dark:bg-[#0b1114] dark:text-[#498896]">
            <Clock className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-sm text-ink dark:text-xs dark:font-medium dark:text-gray-200">{turno}</span>
          </span>
        </div>
      </section>
    )
  }
  return (
    <section className="relative overflow-hidden rounded-2xl bg-teal-solid p-6 text-white dark:border dark:border-[#197482] dark:p-4">
      <div className="relative z-10 flex items-center justify-between gap-3">
        <Kicker className="text-white/80 dark:text-white/90">{rotulo}</Kicker>
        <span className="flex shrink-0 items-center gap-2">
          {ehHoje ? (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold tracking-wide text-primary-800 dark:bg-[#D48806] dark:text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-crimson dark:bg-white" aria-hidden="true" />
              HOJE
            </span>
          ) : null}
          <span className="rounded-full bg-teal-deep px-3 py-0.5 text-xs font-bold tracking-wide text-white dark:bg-[#09434c] dark:border dark:border-[#1c7b8a]">
            {dia}
          </span>
        </span>
      </div>
      <div className="relative z-10 mt-4 grid grid-cols-2 gap-2.5">
        <Bloco
          rotulo="Voluntários"
          valor={dupla.length ? dupla.join(' & ') : 'Sem designação'}
          destaque
          className="col-span-2"
        />
        <Bloco rotulo="Retirada" valor={retirada} destaque />
        <Bloco rotulo="Turno" valor={turno} destaque />
        <Bloco rotulo="Local" valor={local || 'A definir'} destaque className="col-span-2" />
      </div>
    </section>
  )
}

export interface ItemListaTpl {
  key: string
  iso: string
  diaSemana: number
  /** Turno pronto (Manhã/Tarde/Noite) ou horário específico. */
  turno: string
  /** Retirada: ponto de apoio onde a equipe pega o carrinho. */
  retirada: string
  /** Local, abaixo dos nomes. */
  local: string
  nomes: Array<string | null>
}

/** Linha de "Próximos dias" do TPL (idêntica no admin e na página pública). */
export function LinhaTpl({
  item,
  variante = 'publico',
}: {
  item: ItemListaTpl
  variante?: 'publico' | 'interno'
}) {
  const interno = variante === 'interno'
  const ehHoje = item.iso === isoDeHoje()
  const dupla = item.nomes.filter((n): n is string => Boolean(n))
  return (
    <article
      className={`flex w-full items-start gap-3.5 rounded-xl border border-line bg-card p-4 dark:rounded-2xl dark:border dark:p-3.5 ${
        interno ? 'dark:border-white/5 dark:bg-[#14191d]' : 'dark:border-[#232b30] dark:bg-[#161c20]'
      }`}
    >
      <span
        className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal ${
          interno
            ? 'dark:bg-[#0d5c68]/20 dark:border dark:border-[#498896]/20 dark:text-[#498896]'
            : 'dark:bg-[#102b30] dark:border dark:border-[#173e45] dark:text-[#2ca3b5]'
        }`}
      >
        <CalendarDays className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          {ehHoje ? (
            <span
              className={`flex items-center gap-1 rounded-full bg-teal-solid px-2 py-0.5 text-[11px] font-bold text-white ${
                interno
                  ? 'dark:border dark:border-[#D48806]/30 dark:bg-[#D48806]/20 dark:text-[10px] dark:text-[#D48806]'
                  : 'dark:bg-[#D48806] dark:text-[10px] dark:text-white'
              }`}
            >
              <span
                className={`size-1.5 animate-pulse rounded-full ${
                  interno ? 'bg-crimson dark:bg-[#D48806]' : 'bg-crimson dark:bg-white'
                }`}
                aria-hidden="true"
              />
              HOJE
            </span>
          ) : null}
          <span
            className={`font-semibold text-ink dark:text-white ${
              interno
                ? 'dark:text-[14px] dark:font-semibold'
                : 'dark:text-[14px] dark:font-bold'
            }`}
          >
            {nomeDiaCurto(item.diaSemana)}, {ddMm(item.iso)}
          </span>
          <span
            className={`ml-auto shrink-0 text-[13px] font-semibold text-ink ${
              interno ? 'dark:text-[12px] dark:text-[#D48806]' : 'dark:text-[12px] dark:text-slate-300'
            }`}
          >
            {item.turno}
          </span>
        </span>

        <span
          className={`mt-1.5 block truncate text-[13px] leading-snug font-semibold text-ink ${
            interno ? 'dark:font-medium dark:text-gray-200' : 'dark:font-medium dark:text-slate-200'
          }`}
        >
          {item.retirada}
        </span>

        <span
          className={`mt-0.5 block break-words text-[15px] leading-snug ${
            dupla.length ? 'font-bold text-teal' : 'font-bold text-crimson'
          } ${
            dupla.length
              ? interno
                ? 'dark:text-[13px] dark:font-medium dark:text-[#498896]'
                : 'dark:text-[13px] dark:font-semibold dark:text-[#2ca3b5]'
              : 'dark:text-[13px] dark:font-medium dark:text-[#D48806]'
          }`}
        >
          {dupla.length ? dupla.join(' / ') : 'Sem designação'}
        </span>

        {item.local ? (
          <span
            className={`mt-0.5 block truncate text-[13px] leading-snug text-muted ${
              interno ? 'dark:text-[12px] dark:text-gray-400' : 'dark:text-[12px] dark:text-slate-400'
            }`}
          >
            {item.local}
          </span>
        ) : null}
      </span>
    </article>
  )
}
