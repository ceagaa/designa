import type { DadosTpl } from '../lib/dominio'
import type { OcorrenciaTpl } from '../lib/tpl'
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Loader2, RefreshCcw } from 'lucide-react'
import { isoDeHoje } from '../lib/datas'
import { infoDia } from '../lib/constants'
import { buscar } from '../lib/api'
import {
  TITULO_TPL,
  normalizarDadosTpl,
  proximasOcorrenciasTpl,
  turnoTexto,
} from '../lib/tpl'
import { Botao } from './ui'
import InfoApp from './InfoApp'
import { CardHeroTpl, LinhaTpl } from './CardsDesignacao'

type Estado = 'carregando' | 'pronto' | 'vazio' | 'erro'

/**
 * Rota pública /tpl/:slug: mostra a designação de hoje ou a próxima ocorrência
 * da lista fixa, sem filtro mensal e sem expor telefones.
 */
export default function TelaTplPublica({ slug }: { slug: string }) {
  const [estado, setEstado] = useState<Estado>('carregando')
  const [dadosBrutos, setDadosBrutos] = useState<unknown>(null)
  const [congregacao, setCongregacao] = useState('')
  const [tentativa, setTentativa] = useState(0)
  const [agora, setAgora] = useState(() => new Date())

  const dados: DadosTpl = useMemo(() => normalizarDadosTpl(dadosBrutos), [dadosBrutos])

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let vivo = true
    buscar(`/api/tpl/publico/${encodeURIComponent(slug)}`)
      .then(async (resposta) => {
        if (!vivo) return
        if (!resposta.ok) {
          setEstado('erro')
          return
        }
        const corpo = (await resposta.json()) as {
          congregacao?: { nome?: string }
          dados?: unknown
        }
        const brutos = corpo.dados ?? null
        const normalizado = normalizarDadosTpl(brutos)
        setDadosBrutos(brutos)
        setCongregacao(corpo.congregacao?.nome ?? '')
        setEstado(normalizado.periodos.length ? 'pronto' : 'vazio')
      })
      .catch(() => {
        if (vivo) setEstado('erro')
      })
    return () => {
      vivo = false
    }
  }, [slug, tentativa])

  const proximas = useMemo(
    () => proximasOcorrenciasTpl(dados.periodos, agora, 9),
    [dados.periodos, agora],
  )
  const destaque = proximas[0] ?? null
  const ehHoje = Boolean(destaque && destaque.iso === isoDeHoje())
  const posteriores = proximas.slice(1)
  const porId = useMemo(
    () => new Map(dados.participantes.map((p) => [p.id, p])),
    [dados.participantes],
  )

  function itemDe(oc: OcorrenciaTpl) {
    const ponto = dados.pontos.find((p) => p.id === oc.periodo.pontoId)
    const local = dados.locais.find((l) => l.id === oc.periodo.localId)
    const nomes = (oc.periodo.dupla ?? []).map((id) =>
      id ? (porId.get(id)?.nome ?? null) : null,
    )
    return {
      key: oc.key,
      iso: oc.iso,
      diaSemana: oc.diaSemana,
      retirada: ponto?.nome ?? 'Ponto',
      turno: turnoTexto(oc.periodo),
      local: local?.nome ?? '',
      nomes,
    }
  }

  const itemDestaque = destaque ? itemDe(destaque) : null

  return (
    <div className="min-h-svh bg-fundo dark:bg-[#0e1417]">
      <header className="border-b border-line bg-superficie px-5 pb-4 pt-5 text-ink dark:border-[#232b30] dark:bg-[#0e1417]">
        <div className="mx-auto flex w-full max-w-[640px] items-center gap-3.5">
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-teal/30 bg-teal-tint text-teal dark:border-[#0d5c68]/30 dark:bg-[#0d5c68]/15 dark:text-[#2dd4bf]"
            aria-hidden="true"
          >
            <BookOpen className="size-5" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[17px] font-bold leading-snug tracking-tight text-ink dark:text-white">
              {TITULO_TPL}
              {congregacao ? `, ${congregacao}` : ''}
            </h1>
            <p className="mt-0.5 text-[13px] font-medium text-muted dark:text-slate-400">
              {ehHoje ? 'Designação de hoje' : 'Próximas designações'}
            </p>
          </div>
          <InfoApp variante="cabecalho" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[640px] bg-fundo px-4 pb-8 pt-5 space-y-6 dark:bg-[#0e1417]">
        {estado === 'carregando' ? (
          <div
            className="flex items-center justify-center rounded-xl border border-line bg-card p-5"
            aria-label="Carregando"
          >
            <Loader2 className="size-4 animate-spin text-teal" aria-hidden="true" />
          </div>
        ) : estado === 'erro' ? (
          <div className="rounded-xl border border-line bg-card p-5 text-center">
            <p className="text-sm text-muted">
              Não foi possível carregar esta lista. Verifique o link.
            </p>
            <Botao
              variante="secundario"
              className="mt-3"
              onClick={() => {
                setEstado('carregando')
                setTentativa((t) => t + 1)
              }}
            >
              <RefreshCcw className="size-4" aria-hidden="true" />
              Tentar de novo
            </Botao>
          </div>
        ) : estado === 'vazio' ? (
          <div className="rounded-xl border border-line bg-card p-5 text-center">
            <p className="text-sm text-muted">Ainda não há designações cadastradas neste link.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {itemDestaque ? (
              <CardHeroTpl
                rotulo={ehHoje ? 'Designação de hoje' : 'Próxima designação'}
                dia={`${infoDia(itemDestaque.diaSemana).curto}, ${itemDestaque.iso.slice(8, 10)}/${itemDestaque.iso.slice(5, 7)}`}
                ehHoje={ehHoje}
                retirada={itemDestaque.retirada}
                turno={itemDestaque.turno}
                local={itemDestaque.local}
                nomes={itemDestaque.nomes}
              />
            ) : (
              <section className="rounded-2xl border border-dashed border-line bg-card px-6 py-9 text-center">
                <p className="mx-auto max-w-sm text-sm text-muted">
                  Não há designações futuras configuradas.
                </p>
              </section>
            )}

            {posteriores.length ? (
              <section>
                <div className="mb-3 flex items-baseline justify-between gap-2 px-0.5">
                  <h2 className="text-[16px] font-bold tracking-tight text-ink dark:text-white">
                    Próximas designações
                  </h2>
                  <p className="text-[12px] font-medium text-muted dark:text-slate-400">
                    {posteriores.length} próxima{posteriores.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  {posteriores.map((oc) => (
                    <LinhaTpl key={oc.key} item={itemDe(oc)} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-[640px] px-4 pb-10 text-center text-xs font-semibold text-muted">
        Atualizado automaticamente · Designa
      </footer>
    </div>
  )
}
