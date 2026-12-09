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
    <div className="min-h-svh bg-fundo">
      <header className="bg-primary-500 px-5 pb-8 pt-6 text-white">
        <div className="mx-auto flex w-full max-w-md items-start gap-3">
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-primary-600"
            aria-hidden="true"
          >
            <BookOpen className="size-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold leading-snug tracking-tight text-white">
              {TITULO_TPL}
              {congregacao ? `, ${congregacao}` : ''}
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-white/80">
              {ehHoje ? 'Designação de hoje' : 'Próximas designações'}
            </p>
          </div>
          <InfoApp variante="cabecalho" />
        </div>
      </header>

      <main className="mx-auto -mt-4 w-full max-w-md rounded-t-[24px] bg-fundo px-5 pb-16 pt-6">
        {estado === 'carregando' ? (
          <div
            className="flex items-center justify-center rounded-xl bg-card p-5 shadow-sm"
            aria-label="Carregando"
          >
            <Loader2 className="size-4 animate-spin text-teal" aria-hidden="true" />
          </div>
        ) : estado === 'erro' ? (
          <div className="rounded-xl bg-card p-5 text-center shadow-sm">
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
          <div className="rounded-xl bg-card p-5 text-center shadow-sm">
            <p className="text-sm text-muted">Ainda não há designações cadastradas neste link.</p>
          </div>
        ) : (
          <div className="space-y-5">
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
              <section className="space-y-3">
                <div className="flex items-end justify-between gap-2 px-1">
                  <h2 className="text-lg font-semibold text-ink">Próximas designações</h2>
                  <p className="text-[13px] text-muted">
                    {posteriores.length} próxima{posteriores.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {posteriores.map((oc) => (
                    <LinhaTpl key={oc.key} item={itemDe(oc)} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-md px-5 pb-10 text-center text-xs font-semibold text-muted">
        Atualizado automaticamente · Designa
      </footer>
    </div>
  )
}
