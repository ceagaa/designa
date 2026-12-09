import type {
  DadosTpl,
  LocalTpl,
  ParticipanteTpl,
  PeriodoTpl,
  PontoTpl,
} from '../lib/dominio'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Eye,
  FileDown,
  ListPlus,
  LogOut,
  MapPin,
  Pencil,
  PencilLine,
  Plus,
  RefreshCcw,
  Share2,
  Trash2,
} from 'lucide-react'
import { ORDEM_DIAS, infoDia } from '../lib/constants'
import { isoDeHoje } from '../lib/datas'
import {
  TITULO_TPL,
  TURNOS_TPL,
  linhasFixasTplPara,
  normalizarDadosTpl,
  proximasOcorrenciasTpl,
  tplTemMigracaoLegada,
  turnoProntoDe,
  turnoTexto,
} from '../lib/tpl'
import { ErroAuth, carregarSetorExtenso, salvarDadosSetor } from '../lib/authApi'
import type { TipoToast } from './Toast'
import { baixarPdf } from '../lib/export'
import TplCard from './TplCard'
import { Botao, Chip, Input, MenuKebab, Modal, PopConfirm, Rotulo, Select, Vazio } from './ui'
import { CardHeroTpl, LinhaTpl } from './CardsDesignacao'
import { novoId } from '../lib/utilitarios'
import { BarraFixa, MenuAcoesDesignacao } from './CabecalhoDesignacao'

type FormPonto = { tipo: 'ponto'; id?: string; nome: string }
type FormLocal = { tipo: 'local'; id?: string; nome: string }
type FormPeriodo = {
  tipo: 'periodo'
  id?: string
  pontoId: string
  localId: string
  diaSemana: number
  inicio: string
  fim: string
  dupla: [string, string]
}
type Formulario = FormPonto | FormLocal | FormPeriodo | null

type Excluindo = { tipo: 'ponto' | 'local' | 'periodo'; id: string; nome: string } | null

interface VoluntarioTpl {
  id: string
  nome: string
  ativo: boolean
}

function periodoForm(dados: DadosTpl): FormPeriodo {
  const padrao = TURNOS_TPL[0]
  return {
    tipo: 'periodo',
    pontoId: dados.pontos[0]?.id ?? '',
    localId: dados.locais[0]?.id ?? '',
    diaSemana: 3,
    inicio: padrao.inicio,
    fim: padrao.fim,
    dupla: ['', ''],
  }
}

function CartaoSecao({
  titulo,
  descricao,
  icone: Icone,
  quantidade,
  aoNovo,
  vazio,
  desabilitado,
  children,
}: {
  titulo: string
  descricao: string
  icone: LucideIcon
  quantidade: number
  aoNovo: () => void
  vazio: { texto: string; rotulo: string; desabilitado?: boolean }
  /** Trava os botões de criar enquanto o setor ainda carrega. */
  desabilitado?: boolean
  children?: ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-base font-semibold text-ink">
            <Icone className="size-4 text-teal" aria-hidden="true" />
            {titulo}
          </h3>
          <p className="mt-0.5 text-[13px] text-muted">{descricao}</p>
        </div>
        {quantidade ? (
          <button
            type="button"
            aria-label={vazio.rotulo}
            title={vazio.rotulo}
            onClick={aoNovo}
            disabled={desabilitado}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal text-white shadow-sm transition-all hover:bg-primario-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="rounded-2xl bg-card p-4 shadow-sm">
        {quantidade ? (
          children
        ) : (
          <div className="flex flex-col items-center gap-3 py-5 text-center">
            <Icone className="size-7 text-muted" aria-hidden="true" />
            <p className="max-w-sm text-sm text-muted">{vazio.texto}</p>
            <Botao
              variante="primario"
              onClick={aoNovo}
              disabled={vazio.desabilitado || desabilitado}
            >
              <ListPlus className="size-4" aria-hidden="true" />
              {vazio.rotulo}
            </Botao>
          </div>
        )}
      </div>
    </section>
  )
}

/**
 * Tela do setor TPL. Cada período recorrente mantém uma dupla fixa; as datas
 * são calculadas apenas para exibir a designação de hoje e as próximas.
 */
export default function TelaTpl({
  slug,
  aoAvisar,
  aoSair,
  aoIrParaPessoas,
  aoAbrirConfiguracao,
  aoRegistrarVoltar,
  modoConfiguracao = false,
}: {
  slug: string
  aoAvisar: (texto: string, tipo?: TipoToast) => void
  aoSair?: () => void
  aoIrParaPessoas?: () => void
  /** Abre a configuração do TPL (a estrutura mora em Ajustes). */
  aoAbrirConfiguracao?: () => void
  /** Diz ao header global como "voltar" dentro da tela (fecha o editor de escala). */
  aoRegistrarVoltar?: (aoVoltar: (() => void) | null) => void
  /** Em Ajustes, mostra a estrutura do setor; fora dele, a escala. */
  modoConfiguracao?: boolean
}) {
  const [dadosBrutos, setDadosBrutos] = useState<unknown>(null)
  const [voluntariosTpl, setVoluntariosTpl] = useState<VoluntarioTpl[]>([])
  const [congregacao, setCongregacao] = useState('')
  const [carregado, setCarregado] = useState(false)
  const [falhaCarga, setFalhaCarga] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [agora, setAgora] = useState(() => new Date())
  const [form, setForm] = useState<Formulario>(null)
  const [erroForm, setErroForm] = useState('')
  /** Período com horário manual (início/fim) em vez de um turno pronto. */
  const [horarioEspecifico, setHorarioEspecifico] = useState(false)
  const [excluindo, setExcluindo] = useState<Excluindo>(null)
  /** Abre o editor das duplas fixas por período recorrente. */
  const [ajustando, setAjustando] = useState(false)
  const [duplasRascunho, setDuplasRascunho] = useState<Record<string, [string, string]>>({})
  const [salvandoDuplas, setSalvandoDuplas] = useState(false)
  const [verCompletaAberto, setVerCompletaAberto] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  /** O botão voltar do header global fecha o editor antes de sair da tela. */
  useEffect(() => {
    aoRegistrarVoltar?.(ajustando ? () => setAjustando(false) : null)
    return () => aoRegistrarVoltar?.(null)
  }, [ajustando, aoRegistrarVoltar])

  const dados: DadosTpl = useMemo(() => normalizarDadosTpl(dadosBrutos), [dadosBrutos])
  const migracaoLegada = tplTemMigracaoLegada(dadosBrutos)

  useEffect(() => {
    let vivo = true
    setCarregado(false)
    setFalhaCarga(false)
    carregarSetorExtenso('TPL')
      .then((resposta) => {
        if (!vivo) return
        setDadosBrutos(resposta.dados)
        setVoluntariosTpl(resposta.dirigentes ?? [])
        setCongregacao(resposta.config?.congregacao ?? '')
        setCarregado(true)
      })
      .catch((falha: unknown) => {
        if (!vivo) return
        setDadosBrutos(null)
        setCarregado(true)
        const expirada = falha instanceof ErroAuth && (falha.status === 401 || falha.status === 403)
        setFalhaCarga(!expirada)
        if (expirada) aoAvisar('Sessão expirada. Entre novamente.', 'erro')
      })
    return () => {
      vivo = false
    }
    // Recarrega por tentativa.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa])

  // Participantes antigos (cadastro do setor) + voluntários atuais do TPL.
  const participantes = useMemo<ParticipanteTpl[]>(() => {
    const mapa = new Map<string, ParticipanteTpl>()
    for (const p of dados.participantes) mapa.set(p.id, p)
    for (const p of voluntariosTpl) {
      mapa.set(p.id, { id: p.id, nome: p.nome, ativo: p.ativo })
    }
    return [...mapa.values()].sort(
      (a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome),
    )
  }, [dados.participantes, voluntariosTpl])

  const dadosComParticipantes = useMemo(
    () => ({ ...dados, participantes }),
    [dados, participantes],
  )

  const porId = useMemo(() => new Map(participantes.map((p) => [p.id, p])), [participantes])
  const ocorrencias = useMemo(
    () => proximasOcorrenciasTpl(dados.periodos, agora, 9),
    [dados.periodos, agora],
  )
  const linhasFixas = useMemo(
    () => linhasFixasTplPara(dadosComParticipantes),
    [dadosComParticipantes],
  )
  const destaque = ocorrencias[0] ?? null
  const posteriores = ocorrencias.slice(1)
  const semEstrutura = !dados.pontos.length || !dados.periodos.length
  const semParticipantes = !participantes.some((p) => p.ativo)

  async function persistir(novos: DadosTpl): Promise<boolean> {
    // Nunca grave com o setor ainda carregando: `dados` estaria incompleto e o
    // PUT apagaria os pontos, períodos e duplas fixas já salvos.
    if (!carregado) return false
    try {
      await salvarDadosSetor('TPL', novos as unknown as Record<string, unknown>)
      setDadosBrutos(novos)
      return true
    } catch (falha) {
      if (falha instanceof ErroAuth && (falha.status === 401 || falha.status === 403)) {
        aoAvisar('Sessão expirada. Entre novamente.')
      } else {
        aoAvisar('Não foi possível salvar na nuvem. Tente de novo.', 'erro')
      }
      return false
    }
  }

  async function confirmarMigracao() {
    if (await persistir(dados)) {
      aoAvisar('Lista fixa salva. Revise as duplas importadas da escala mensal.')
    }
  }

  function abrirEditorDuplas() {
    setDuplasRascunho(
      Object.fromEntries(
        dados.periodos.map((periodo) => [
          periodo.id,
          [periodo.dupla?.[0] ?? '', periodo.dupla?.[1] ?? ''],
        ]),
      ),
    )
    setAjustando(true)
  }

  function alterarDupla(periodoId: string, posicao: 0 | 1, idIrmao: string) {
    const periodo = dados.periodos.find((p) => p.id === periodoId)
    if (!periodo) return
    const novo: [string, string] = [...(duplasRascunho[periodoId] ?? periodo.dupla ?? ['', ''])]
    const outro = novo[posicao === 0 ? 1 : 0]
    if (idIrmao && outro === idIrmao) {
      aoAvisar('A mesma pessoa não pode ocupar as duas posições da dupla.', 'erro')
      return
    }
    novo[posicao] = idIrmao
    setDuplasRascunho({ ...duplasRascunho, [periodoId]: novo })
  }

  async function salvarDuplas() {
    setSalvandoDuplas(true)
    const ok = await persistir({
      ...dados,
      periodos: dados.periodos.map((periodo) => ({
        ...periodo,
        dupla: duplasRascunho[periodo.id] ?? periodo.dupla ?? [],
      })),
    })
    setSalvandoDuplas(false)
    if (ok) {
      setAjustando(false)
      aoAvisar('Lista fixa salva.')
    }
  }

  async function aoPdf() {
    if (!cardRef.current || !linhasFixas.length) {
      aoAvisar('Cadastre períodos antes de baixar o PDF.', 'erro')
      return
    }
    try {
      const [ano, mes] = isoDeHoje().split('-')
      await baixarPdf(cardRef.current, `${ano}-${Number(mes)}`, 'tpl', `TPL ${congregacao}`)
    } catch {
      aoAvisar('Não foi possível gerar o PDF.', 'erro')
    }
  }

  function compartilharLink() {
    if (!slug) {
      aoAvisar('Slug público indisponível.', 'erro')
      return
    }
    const href = `${window.location.origin}/tpl/${encodeURIComponent(slug)}`
    const mensagem = `Lista fixa de ${TITULO_TPL}: ${href}`
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(mensagem)}`
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
  }

  /* ----------------------------- Estrutura (CRUD) ----------------------------- */

  function novoPonto() {
    setErroForm('')
    setForm({ tipo: 'ponto', nome: '' })
  }

  function novoLocal() {
    setErroForm('')
    setForm({ tipo: 'local', nome: '' })
  }

  function novoPeriodo() {
    setErroForm('')
    setHorarioEspecifico(false)
    setForm(periodoForm(dados))
  }

  /** Editar período: turno pronto já vem marcado; horário manual abre os campos. */
  function editarPeriodo(p: PeriodoTpl) {
    setErroForm('')
    setHorarioEspecifico(turnoProntoDe(p) === null)
    setForm({
      tipo: 'periodo',
      id: p.id,
      pontoId: p.pontoId,
      localId: p.localId ?? '',
      diaSemana: p.diaSemana,
      inicio: p.inicio,
      fim: p.fim,
      dupla: [p.dupla?.[0] ?? '', p.dupla?.[1] ?? ''],
    })
  }

  async function salvarFormulario() {
    if (!form) return
    let novos: DadosTpl | null = null

    if (form.tipo === 'ponto') {
      const nome = form.nome.trim()
      if (!nome) {
        setErroForm('Informe o nome do ponto de apoio.')
        return
      }
      const pontos: PontoTpl[] = form.id
        ? dados.pontos.map((p) => (p.id === form.id ? { ...p, nome } : p))
        : [...dados.pontos, { id: novoId('ponto'), nome }]
      novos = { ...dados, pontos }
    } else if (form.tipo === 'local') {
      const nome = form.nome.trim()
      if (!nome) {
        setErroForm('Informe o nome do local.')
        return
      }
      const local: LocalTpl = { id: form.id ?? novoId('local'), nome }
      const locais = form.id
        ? dados.locais.map((l) => (l.id === form.id ? local : l))
        : [...dados.locais, local]
      novos = { ...dados, locais }
    } else {
      if (!form.pontoId) {
        setErroForm('Escolha o ponto de apoio.')
        return
      }
      if (form.inicio >= form.fim) {
        setErroForm('O horário final deve ser depois do inicial.')
        return
      }
      if (form.dupla[0] && form.dupla[0] === form.dupla[1]) {
        setErroForm('A mesma pessoa não pode ocupar as duas posições da dupla.')
        return
      }
      const periodo: PeriodoTpl = {
        id: form.id ?? novoId('periodo'),
        pontoId: form.pontoId,
        localId: form.localId,
        diaSemana: form.diaSemana,
        inicio: form.inicio,
        fim: form.fim,
        dupla: form.dupla,
      }
      const periodos = form.id
        ? dados.periodos.map((p) => (p.id === form.id ? periodo : p))
        : [...dados.periodos, periodo]
      novos = { ...dados, periodos }
    }

    const ok = await persistir(novos)
    if (!ok) return
    setForm(null)
    setErroForm('')
  }

  async function excluirConfirmado() {
    if (!excluindo) return
    let novos: DadosTpl
    if (excluindo.tipo === 'ponto') {
      novos = {
        ...dados,
        pontos: dados.pontos.filter((p) => p.id !== excluindo.id),
        periodos: dados.periodos.filter((p) => p.pontoId !== excluindo.id),
      }
    } else if (excluindo.tipo === 'periodo') {
      novos = {
        ...dados,
        periodos: dados.periodos.filter((p) => p.id !== excluindo.id),
      }
    } else {
      novos = {
        ...dados,
        locais: dados.locais.filter((local) => local.id !== excluindo.id),
        periodos: dados.periodos.map((periodo) =>
          periodo.localId === excluindo.id ? { ...periodo, localId: '' } : periodo,
        ),
      }
    }
    const ok = await persistir(novos)
    if (!ok) return
    setExcluindo(null)
    aoAvisar('Item excluído.', 'remocao')
  }

  const hoje = isoDeHoje()
  const ehHoje = Boolean(destaque && destaque.iso === hoje)

  function nomesDe(ids: Array<string | undefined>): Array<string | null> {
    return ids.map((id) => (id ? (porId.get(id)?.nome ?? null) : null))
  }

  const nomesDestaque = destaque ? nomesDe(destaque.periodo.dupla ?? []) : []
  const rotuloDestaque = ehHoje ? 'Designação de hoje' : 'Próxima designação'
  const retiradaDestaque = destaque
    ? (dados.pontos.find((p) => p.id === destaque.periodo.pontoId)?.nome ?? 'Ponto')
    : ''
  const turnoDestaque = destaque ? turnoTexto(destaque.periodo) : ''
  const localDestaque = destaque
    ? (dados.locais.find((l) => l.id === destaque.periodo.localId)?.nome ?? null)
    : null
  const diaDestaque = destaque
    ? `${infoDia(destaque.diaSemana).curto}, ${destaque.iso.slice(8, 10)}/${destaque.iso.slice(5, 7)}`
    : ''

  return (
    <div className={`space-y-5 ${ajustando && !modoConfiguracao ? 'pb-24' : ''}`}>
      {migracaoLegada && carregado ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-teal-tint px-3 py-3 text-[13px] text-ink">
          <p className="min-w-0 flex-1">
            As designações mensais foram importadas usando a dupla preenchida mais recente de
            cada período. Revise a lista e confirme para salvar o novo formato.
          </p>
          <Botao variante="primario" className="shrink-0" onClick={confirmarMigracao}>
            Confirmar migração
          </Botao>
        </div>
      ) : null}
      {!modoConfiguracao ? (
        <div className="space-y-4">
          {ajustando ? (
            <header className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-ink">Designações fixas</h2>
                <p className="text-[13px] text-muted">Cada dupla se repete neste período.</p>
              </div>
            </header>
          ) : (
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-ink">Testemunho Público Local</h2>
                <p className="text-[13px] text-muted">Designações fixas · atualização em tempo real</p>
              </div>
              <MenuAcoesDesignacao
                rotulo="Ações da lista fixa"
                acoes={[
                  {
                    titulo: 'Visualizar designação',
                    icone: <Eye className="size-4" aria-hidden="true" />,
                    cor: 'bg-teal-tint text-teal',
                    desabilitado: !linhasFixas.length,
                    onClick: () => setVerCompletaAberto(true),
                  },
                  {
                    titulo: 'Baixar PDF',
                    icone: <FileDown className="size-4" aria-hidden="true" />,
                    cor: 'bg-teal-tint text-teal',
                    desabilitado: !linhasFixas.length,
                    onClick: aoPdf,
                  },
                  {
                    titulo: 'Compartilhar designação',
                    icone: <Share2 className="size-4" aria-hidden="true" />,
                    cor: 'bg-teal-tint text-teal',
                    desabilitado: !slug,
                    onClick: compartilharLink,
                  },
                  {
                    titulo: 'Ajustar designação',
                    icone: <PencilLine className="size-4" aria-hidden="true" />,
                    cor: 'bg-teal-tint text-teal',
                    desabilitado: !carregado,
                    onClick: abrirEditorDuplas,
                  },
                ]}
              />
            </header>
          )}

          {falhaCarga ? (
            <p className="flex items-center justify-between gap-2 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
              Não foi possível carregar os dados do setor.
              <button
                type="button"
                className="font-bold text-crimson underline"
                onClick={() => setTentativa((t) => t + 1)}
              >
                Tentar de novo
              </button>
            </p>
          ) : null}

          {carregado && semEstrutura ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
              <p className="min-w-0 flex-1">
                Cadastre pontos de apoio e períodos antes de definir a lista fixa.
              </p>
              <Botao
                variante="fantasma"
                className="shrink-0 text-crimson"
                onClick={() => aoAbrirConfiguracao?.()}
              >
                Abrir configuração
              </Botao>
            </div>
          ) : carregado && semParticipantes ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
              <p className="min-w-0 flex-1">
                Nenhum voluntário do TPL ativo. Cadastre em Voluntários para montar as duplas.
              </p>
              {aoIrParaPessoas ? (
                <Botao
                  variante="fantasma"
                  className="shrink-0 text-crimson"
                  onClick={aoIrParaPessoas}
                >
                  Abrir Voluntários
                </Botao>
              ) : null}
            </div>
          ) : null}

          {ajustando ? (
            <div className="space-y-3">
              {dados.periodos.length ? (
                dados.periodos
                  .slice()
                  .sort(
                    (a, b) =>
                      a.diaSemana - b.diaSemana ||
                      a.inicio.localeCompare(b.inicio) ||
                      a.id.localeCompare(b.id),
                  )
                  .map((periodo) => {
                    const ponto = dados.pontos.find((p) => p.id === periodo.pontoId)
                    const local = dados.locais.find((l) => l.id === periodo.localId)
                    return (
                      <article key={periodo.id} className="rounded-2xl bg-card p-4 shadow-sm">
                        <p className="text-sm font-semibold text-ink">
                          {infoDia(periodo.diaSemana).nome} · {turnoTexto(periodo)}
                        </p>
                        <p className="mt-0.5 text-[13px] text-muted">
                          Retirada: {ponto?.nome ?? 'Ponto'} · Local: {local?.nome ?? 'A definir'}
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          {[0, 1].map((posicao) => {
                            const idAtual =
                              duplasRascunho[periodo.id]?.[posicao] ??
                              periodo.dupla?.[posicao] ??
                              ''
                            return (
                              <div key={posicao}>
                                <label
                                  htmlFor={`tpl-${periodo.id}-${posicao}`}
                                  className="block text-[12px] font-semibold text-muted"
                                >
                                  {posicao === 0 ? '1º participante' : '2º participante'}
                                </label>
                                <Select
                                  id={`tpl-${periodo.id}-${posicao}`}
                                  className="mt-0.5"
                                  value={idAtual}
                                  onChange={(e) =>
                                    alterarDupla(periodo.id, posicao as 0 | 1, e.target.value)
                                  }
                                >
                                  <option value="">Sem participante</option>
                                  {participantes
                                    .filter((p) => p.ativo || p.id === idAtual)
                                    .map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.nome}
                                      </option>
                                    ))}
                                </Select>
                              </div>
                            )
                          })}
                        </div>
                      </article>
                    )
                  })
              ) : (
                <Vazio
                  icone={ListPlus}
                  titulo="Nenhum período cadastrado."
                  acao={
                    <Botao variante="primario" onClick={() => aoAbrirConfiguracao?.()}>
                      <ListPlus className="size-4" aria-hidden="true" />
                      Montar estrutura
                    </Botao>
                  }
                />
              )}
            </div>
          ) : !carregado ? (
            <section className="h-[15rem] animate-pulse rounded-2xl bg-card" aria-hidden="true" />
          ) : semEstrutura ? null : destaque ? (
            <>
              <CardHeroTpl
                rotulo={rotuloDestaque}
                dia={diaDestaque}
                ehHoje={ehHoje}
                retirada={retiradaDestaque}
                turno={turnoDestaque}
                local={localDestaque}
                nomes={nomesDestaque}
              />
              {posteriores.length ? (
                <section className="space-y-3">
                  <h3 className="px-1 text-lg font-semibold text-ink">Próximas designações</h3>
                  <div className="flex flex-col gap-2">
                    {posteriores.map((oc) => {
                      const ponto = dados.pontos.find((p) => p.id === oc.periodo.pontoId)
                      const local = dados.locais.find((l) => l.id === oc.periodo.localId)
                      return (
                        <LinhaTpl
                          key={oc.key}
                          item={{
                            key: oc.key,
                            iso: oc.iso,
                            diaSemana: oc.diaSemana,
                            retirada: ponto?.nome ?? 'Ponto',
                            turno: turnoTexto(oc.periodo),
                            local: local?.nome ?? '',
                            nomes: nomesDe(oc.periodo.dupla ?? []),
                          }}
                        />
                      )
                    })}
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <Vazio
              icone={ListPlus}
              titulo="Não há designações futuras configuradas."
              acao={
              <Botao variante="primario" onClick={abrirEditorDuplas}>
                  Ajustar lista fixa
                </Botao>
              }
            />
          )}

        </div>
      ) : (
        <div className="space-y-6">
          {falhaCarga ? (
            <p className="flex items-center justify-between gap-2 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
              Não foi possível carregar os dados do setor.
              <button
                type="button"
                className="font-bold text-crimson underline"
                onClick={() => setTentativa((t) => t + 1)}
              >
                Tentar de novo
              </button>
            </p>
          ) : null}

          <CartaoSecao
            titulo="Pontos de apoio"
            descricao="Onde a equipe retira o carrinho"
            icone={MapPin}
            quantidade={dados.pontos.length}
            aoNovo={novoPonto}
            desabilitado={!carregado}
            vazio={{
              texto: 'Nenhum ponto de apoio. Cadastre onde a equipe retira o carrinho.',
              rotulo: 'Adicionar ponto de apoio',
            }}
          >
            <ul className="divide-y divide-line-soft">
              {dados.pontos.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">
                    {p.nome}
                  </span>
                  <MenuKebab
                    rotulo={`Opções de ${p.nome}`}
                    itens={[
                      {
                        rotulo: 'Editar',
                        icone: <Pencil className="size-4" aria-hidden="true" />,
                        onClick: () => {
                          setErroForm('')
                          setForm({ tipo: 'ponto', id: p.id, nome: p.nome })
                        },
                      },
                      {
                        rotulo: 'Excluir',
                        icone: <Trash2 className="size-4" aria-hidden="true" />,
                        perigo: true,
                        onClick: () =>
                          setExcluindo({ tipo: 'ponto', id: p.id, nome: p.nome }),
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          </CartaoSecao>

          <CartaoSecao
            titulo="Locais"
            descricao="Onde a equipe trabalha com o carrinho"
            icone={MapPin}
            quantidade={dados.locais.length}
            aoNovo={novoLocal}
            desabilitado={!carregado}
            vazio={{
              texto: 'Nenhum local cadastrado. Cadastre onde a equipe vai trabalhar com o carrinho.',
              rotulo: 'Adicionar local',
            }}
          >
            <ul className="divide-y divide-line-soft">
              {dados.locais.map((local) => (
                <li
                  key={local.id}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">
                    {local.nome}
                  </span>
                  <MenuKebab
                    rotulo={`Opções de ${local.nome}`}
                    itens={[
                      {
                        rotulo: 'Editar',
                        icone: <Pencil className="size-4" aria-hidden="true" />,
                        onClick: () => {
                          setErroForm('')
                          setForm({ tipo: 'local', id: local.id, nome: local.nome })
                        },
                      },
                      {
                        rotulo: 'Excluir',
                        icone: <Trash2 className="size-4" aria-hidden="true" />,
                        perigo: true,
                        onClick: () =>
                          setExcluindo({ tipo: 'local', id: local.id, nome: local.nome }),
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          </CartaoSecao>

          <CartaoSecao
            titulo="Períodos e dias"
            descricao="Dia, horário, ponto e dupla fixa de cada período"
            icone={RefreshCcw}
            quantidade={dados.periodos.length}
            aoNovo={novoPeriodo}
            desabilitado={!carregado}
            vazio={{
              texto: dados.pontos.length
                ? 'Nenhum período. Defina o dia da semana e o turno (ex.: Quinta · Manhã).'
                : 'Cadastre um ponto de apoio antes de criar períodos.',
              rotulo: 'Adicionar período',
              desabilitado: !dados.pontos.length,
            }}
          >
            <ul className="divide-y divide-line-soft">
              {[...dados.periodos]
                .sort(
                  (a, b) =>
                    a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio),
                )
                .map((p) => {
                  const ponto = dados.pontos.find((x) => x.id === p.pontoId)
                  const local = dados.locais.find((x) => x.id === p.localId)
                  const rotuloPeriodo = `${infoDia(p.diaSemana).nome} ${turnoTexto(p)}`
                  const dupla = (p.dupla ?? [])
                    .map((id) => porId.get(id)?.nome)
                    .filter((nome): nome is string => Boolean(nome))
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span className="min-w-0 text-sm text-ink">
                        <span className="block font-semibold">
                          {infoDia(p.diaSemana).nome} · {turnoTexto(p)}
                        </span>
                        <span className="block text-muted">
                          Retirada: {ponto?.nome ?? 'Ponto removido'} · Local:{' '}
                          {local?.nome ?? 'A definir'}
                        </span>
                        <span className={dupla.length ? 'block font-semibold text-teal' : 'block text-crimson'}>
                          {dupla.length ? dupla.join(' / ') : 'Dupla não definida'}
                        </span>
                      </span>
                      <MenuKebab
                        rotulo={`Opções de ${rotuloPeriodo}`}
                        itens={[
                          {
                            rotulo: 'Editar',
                            icone: <Pencil className="size-4" aria-hidden="true" />,
                            onClick: () => editarPeriodo(p),
                          },
                          {
                            rotulo: 'Excluir',
                            icone: <Trash2 className="size-4" aria-hidden="true" />,
                            perigo: true,
                            onClick: () =>
                              setExcluindo({ tipo: 'periodo', id: p.id, nome: rotuloPeriodo }),
                          },
                        ]}
                      />
                    </li>
                  )
                })}
            </ul>
          </CartaoSecao>
        </div>
      )}

      {aoSair ? (
        <Botao variante="secundario" className="w-full" onClick={aoSair}>
          <LogOut className="size-4" aria-hidden="true" />
          Sair da conta
        </Botao>
      ) : null}

      {ajustando && !modoConfiguracao ? (
        <BarraFixa>
          <Botao
            variante="secundario"
            className="w-full px-3"
            onClick={() => setAjustando(false)}
          >
            Cancelar
          </Botao>
          <Botao
            variante="primario"
            className="w-full px-3"
            disabled={salvandoDuplas}
            onClick={salvarDuplas}
          >
            {salvandoDuplas ? 'Salvando…' : 'Salvar lista'}
          </Botao>
        </BarraFixa>
      ) : null}

      {linhasFixas.length ? (
        <div
          className="fixed left-[-10000px] top-0 w-[760px] overflow-hidden"
          aria-hidden="true"
        >
          <TplCard
            ref={cardRef}
            congregacao={congregacao}
            linhas={linhasFixas}
          />
        </div>
      ) : null}

      <Modal
        aberto={verCompletaAberto}
        aoFechar={() => setVerCompletaAberto(false)}
        titulo="Lista fixa de designações"
        descricao="Cada dupla se repete no período indicado."
      >
        <div className="space-y-2 px-5 pb-8 pt-2">
          {linhasFixas.map((linha) => (
            <article key={linha.id} className="rounded-xl bg-card p-4">
              <p className="text-sm font-semibold text-ink">
                {infoDia(linha.diaSemana).nome} · {linha.turno}
              </p>
              <p className="mt-1 text-[13px] text-muted">
                Retirada: {linha.ponto} · Local: {linha.local || 'A definir'}
              </p>
              <p className={`mt-1 text-sm font-semibold ${linha.dupla.length ? 'text-teal' : 'text-crimson'}`}>
                {linha.dupla.length ? linha.dupla.join(' / ') : 'Dupla não definida'}
              </p>
            </article>
          ))}
          {!linhasFixas.length ? (
            <p className="rounded-xl bg-card px-4 py-5 text-center text-sm text-muted">
              Nenhum período cadastrado.
            </p>
          ) : null}
        </div>
      </Modal>

      {/* Formulários da estrutura */}
      <Modal
        aberto={form !== null}
        aoFechar={() => setForm(null)}
        titulo={
          !form
            ? ''
            : form.tipo === 'ponto'
              ? form.id
                ? 'Editar ponto'
                : 'Novo ponto'
              : form.tipo === 'local'
                ? form.id
                  ? 'Editar local'
                  : 'Novo local'
                : form.id
                  ? 'Editar período'
                  : 'Novo período'
        }

      >
        {form ? (
          <div className="space-y-4 px-5 py-4">
            {form.tipo === 'ponto' ? (
              <div>
                <Rotulo htmlFor="tpl-ponto-nome">Onde retirar o carrinho</Rotulo>
                <Input
                  id="tpl-ponto-nome"
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Ex.: Praça Central"
                  autoFocus
                />
              </div>
            ) : form.tipo === 'local' ? (
              <div>
                <Rotulo htmlFor="tpl-local-nome">Local</Rotulo>
                <Input
                  id="tpl-local-nome"
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Ex.: Praça Central"
                  autoFocus
                />
              </div>
            ) : (
              <>
                <div>
                  <Rotulo htmlFor="tpl-periodo-ponto">Onde retirar o carrinho</Rotulo>
                  <Select
                    id="tpl-periodo-ponto"
                    value={form.pontoId}
                    onChange={(e) => setForm({ ...form, pontoId: e.target.value })}
                  >
                    {dados.pontos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Rotulo htmlFor="tpl-periodo-local">Local</Rotulo>
                  <Select
                    id="tpl-periodo-local"
                    value={form.localId}
                    onChange={(e) => setForm({ ...form, localId: e.target.value })}
                  >
                    <option value="">Local a definir</option>
                    {dados.locais.map((local) => (
                      <option key={local.id} value={local.id}>
                        {local.nome}
                      </option>
                    ))}
                  </Select>
                </div>
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink">
                    Dia da semana
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {ORDEM_DIAS.map((idx) => (
                      <Chip
                        key={idx}
                        ativo={form.diaSemana === idx}
                        onClick={() => setForm({ ...form, diaSemana: idx })}
                      >
                        {infoDia(idx).curto}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink">Turno</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {TURNOS_TPL.map((turno) => (
                      <Chip
                        key={turno.id}
                        ativo={
                          !horarioEspecifico &&
                          form.inicio === turno.inicio &&
                          form.fim === turno.fim
                        }
                        onClick={() => {
                          setHorarioEspecifico(false)
                          setForm({ ...form, inicio: turno.inicio, fim: turno.fim })
                        }}
                      >
                        {turno.rotulo}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                {horarioEspecifico ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Rotulo htmlFor="tpl-periodo-inicio">Início</Rotulo>
                      <Input
                        id="tpl-periodo-inicio"
                        type="time"
                        value={form.inicio}
                        onChange={(e) => setForm({ ...form, inicio: e.target.value })}
                      />
                    </div>
                    <div>
                      <Rotulo htmlFor="tpl-periodo-fim">Fim</Rotulo>
                      <Input
                        id="tpl-periodo-fim"
                        type="time"
                        value={form.fim}
                        onChange={(e) => setForm({ ...form, fim: e.target.value })}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHorarioEspecifico(true)}
                    className="text-[13px] font-semibold text-muted underline decoration-dotted underline-offset-4 transition-colors hover:text-teal"
                  >
                    Adicionar horário específico
                  </button>
                )}
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink">
                    Dupla fixa
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[0, 1].map((posicao) => {
                      const idAtual = form.dupla[posicao]
                      return (
                        <div key={posicao}>
                          <label
                            htmlFor={`tpl-periodo-dupla-${posicao}`}
                            className="block text-[12px] font-semibold text-muted"
                          >
                            {posicao === 0 ? '1º participante' : '2º participante'}
                          </label>
                          <Select
                            id={`tpl-periodo-dupla-${posicao}`}
                            className="mt-0.5"
                            value={idAtual}
                            onChange={(e) => {
                              const dupla: [string, string] = [...form.dupla]
                              dupla[posicao] = e.target.value
                              setForm({ ...form, dupla })
                            }}
                          >
                            <option value="">Sem participante</option>
                            {participantes
                              .filter((p) => p.ativo || p.id === idAtual)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.nome}
                                </option>
                              ))}
                          </Select>
                        </div>
                      )
                    })}
                  </div>
                </fieldset>
              </>
            )}

            {erroForm ? (
              <p role="alert" className="text-sm font-semibold text-crimson">
                {erroForm}
              </p>
            ) : null}

            <div className="flex items-center gap-2">
              <Botao onClick={() => setForm(null)}>Cancelar</Botao>
              <Botao variante="primario" className="flex-1" onClick={salvarFormulario}>
                Salvar
              </Botao>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Exclusão confirmada */}
      <PopConfirm
        aberto={excluindo !== null}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir item"
        descricao={
          excluindo
            ? excluindo.tipo === 'ponto'
              ? `${excluindo.nome} e seus períodos serão removidos da estrutura.`
              : `${excluindo.nome} será removido. Esta ação não pode ser desfeita.`
            : ''
        }
        aoConfirmar={excluirConfirmado}
      />

    </div>
  )
}
