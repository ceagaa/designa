import type {
  AptidaoId,
  Campo,
  Dirigente,
  FrequenciaId,
  RegrasDepartamento,
  RegrasPorDepartamento,
  ReuniaoAvi,
  SetorId,
} from '../lib/dominio'
import { useId, useMemo, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronLeft,
  CircleAlert,
  MapPin,
  Trash,
  UserPlus,
  Volume2,
} from 'lucide-react'
import {
  FUNCOES_AVI,
  REGRAS_PADRAO,
  departamentosDe,
  regrasDoDepartamento,
} from '../lib/dominio'
import {
  FREQUENCIAS,
  HORARIOS_PADRAO,
  ORDEM_DIAS,
  frequenciaValida,
  infoDia,
} from '../lib/constants'
import { Botao, Chip, Input, Kicker, Modal, PopConfirm, Rotulo, Toggle, Vazio } from './ui'
import { BarraFixa } from './CabecalhoDesignacao'
import { iniciais, novoId } from '../lib/utilitarios'

type FormDirigente = Partial<Dirigente> & {
  nome: string
  ativo: boolean
  frequencia: FrequenciaId | string
  dias: number[]
  horarios: string[]
  departamentos: SetorId[]
  reunioes: ReuniaoAvi
}

const DEPARTAMENTOS: ReadonlyArray<{
  id: SetorId
  rotulo: string
  descricao: string
  Icone: typeof MapPin
}> = [
  {
    id: 'CAMPO',
    rotulo: 'Campo',
    descricao: 'Dirige no serviço de campo, com ou sem ajudante.',
    Icone: MapPin,
  },
  {
    id: 'AUDIO_VIDEO',
    rotulo: 'AVI',
    descricao: 'Áudio, Vídeo & Indicadores nas reuniões.',
    Icone: Volume2,
  },
  {
    id: 'TPL',
    rotulo: 'TPL',
    descricao: 'Testemunho Público Local com o carrinho.',
    Icone: BookOpen,
  },
]

const ROTULO_DEPARTAMENTO: Record<SetorId, string> = {
  CAMPO: 'Campo',
  AUDIO_VIDEO: 'AVI',
  TPL: 'TPL',
}

const ORDEM_DEPARTAMENTO: Record<SetorId, number> = {
  CAMPO: 0,
  AUDIO_VIDEO: 1,
  TPL: 2,
}

/** Ordena e remove repetições para manter a exibição previsível. */
function ordenarDepartamentos(lista: SetorId[]): SetorId[] {
  return [...new Set(lista)].sort(
    (a, b) => ORDEM_DEPARTAMENTO[a] - ORDEM_DEPARTAMENTO[b],
  )
}

const FREQUENCIAS_MENSAL: ReadonlyArray<{ valor: 1 | 2 | 3; rotulo: string }> = [
  { valor: 1, rotulo: '1x no mês' },
  { valor: 2, rotulo: 'Até 2x' },
  { valor: 3, rotulo: 'Até 3x' },
]

const REUNIOES_AVI: ReadonlyArray<{ valor: ReuniaoAvi; rotulo: string }> = [
  { valor: 'semana', rotulo: 'Semana' },
  { valor: 'fds', rotulo: 'Final de semana' },
  { valor: 'ambos', rotulo: 'Os dois' },
]

/**
 * Departamentos da ficha. Fichas antigas (sem `departamentos`) caem no AVI
 * quando já tinham aptidão; as demais continuam no Campo.
 */
function departamentosDaFicha(
  d: Dirigente,
  aptidoes: Record<string, AptidaoId[]> | null,
): SetorId[] {
  const lista = departamentosDe(d)
  if (lista.length) return ordenarDepartamentos(lista)
  if (aptidoes?.[d.id]?.length) return ['AUDIO_VIDEO']
  return ['CAMPO']
}

function formularioVazio(frequenciaPadrao?: string): FormDirigente {
  const frequenciaCampo = frequenciaValida(frequenciaPadrao)
  return {
    nome: '',
    ativo: true,
    frequencia: frequenciaCampo,
    limiteMensal: 1,
    regrasDepartamento: {
      CAMPO: { frequencia: frequenciaCampo, limiteMensal: 1 },
      AUDIO_VIDEO: { ...REGRAS_PADRAO.AUDIO_VIDEO },
    },
    dias: [],
    horarios: [],
    diasAjudante: [],
    departamentos: [],
    reunioes: 'ambos',
  }
}

/**
 * Regras iniciais da ficha: preserva o que já estava salvo e, ao adicionar um
 * departamento novo, começa com o padrão dele (Campo segue a frequência padrão
 * das configurações; AVI começa mensal, até 3x).
 */
function regrasDaFicha(
  d: Dirigente,
  departamentos: SetorId[],
  frequenciaPadrao: string,
): RegrasPorDepartamento {
  const salvas = d.regrasDepartamento ?? {}
  return {
    CAMPO:
      salvas.CAMPO || departamentos.includes('CAMPO')
        ? regrasDoDepartamento(d, 'CAMPO')
        : { frequencia: frequenciaValida(frequenciaPadrao), limiteMensal: 1 },
    AUDIO_VIDEO:
      salvas.AUDIO_VIDEO || departamentos.includes('AUDIO_VIDEO')
        ? regrasDoDepartamento(d, 'AUDIO_VIDEO')
        : { ...REGRAS_PADRAO.AUDIO_VIDEO },
  }
}

/** Subcard interno: agrupa opções relacionadas com cabeçalho próprio (NN/g:
 * apresentar escolhas como grupos claramente separados reduz a sensação de
 * "tudo junto"). */
function SubPainel({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl bg-canvas p-3.5 dark:bg-transparent dark:p-0">
      <div className="mb-3">
        <Kicker className="block text-muted dark:text-xs dark:font-bold dark:text-gray-300">
          {titulo}
        </Kicker>
        {descricao ? (
          <p className="mt-1 text-[12px] text-muted dark:text-gray-400">{descricao}</p>
        ) : null}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

type OpcaoEscolha = { valor: string | number; rotulo: string }

/**
 * Escolha única em lista vertical: 1 opção por linha, alvo de toque ~44px.
 * NN/g: lista sempre visível tem carga cognitiva menor que dropdown/select, e
 * o radio deixa claro que só uma opção vale — ao contrário dos chips, que
 * servem à seleção múltipla. É `input[type=radio]` nativo: setas do grupo,
 * anúncio no leitor de tela e clique no rótulo inteiro vêm de graça.
 */
function ListaEscolha({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
  legenda = true,
  ajuda,
}: {
  rotulo: string
  opcoes: ReadonlyArray<OpcaoEscolha>
  valor: string | number
  aoEscolher: (valor: string | number) => void
  /** Esconde a legenda visível quando o subcard já rotula o grupo. */
  legenda?: boolean
  ajuda?: string
}) {
  const nome = useId()
  return (
    <fieldset>
      <legend
        className={
          legenda
            ? 'mb-1.5 text-[13px] font-semibold text-ink dark:text-xs dark:font-medium dark:text-gray-400'
            : 'sr-only'
        }
      >
        {rotulo}
      </legend>
      <div className="space-y-1.5">
        {opcoes.map((op) => {
          const ativo = op.valor === valor
          return (
            <label
              key={op.valor}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${
                ativo
                  ? 'border-teal bg-teal-tint dark:border-[#2b7a88] dark:bg-[#0d5c68] dark:text-white'
                  : 'border-line bg-paper hover:border-teal dark:border-[#1f262b] dark:bg-[#0b0f12] dark:text-gray-400 dark:hover:border-[#2b7a88]'
              }`}
            >
              <input
                type="radio"
                name={nome}
                value={op.valor}
                checked={ativo}
                onChange={() => aoEscolher(op.valor)}
                className="size-4.5 shrink-0 accent-teal"
              />
              <span
                className={`min-w-0 flex-1 text-sm ${
                  ativo
                    ? 'font-bold text-ink dark:font-semibold dark:text-white'
                    : 'font-semibold text-ink-soft dark:font-medium dark:text-gray-400'
                }`}
              >
                {op.rotulo}
              </span>
            </label>
          )
        })}
      </div>
      {ajuda ? (
        <p className="mt-1.5 text-[13px] text-muted dark:text-[11px] dark:leading-relaxed dark:text-gray-500">
          {ajuda}
        </p>
      ) : null}
    </fieldset>
  )
}

/** Frequência e teto mensal do rodízio, próprios do departamento. */
function RegrasDesignacao({
  setor,
  regras,
  aoAlterar,
}: {
  setor: 'CAMPO' | 'AUDIO_VIDEO'
  regras: RegrasDepartamento
  aoAlterar: (patch: Partial<RegrasDepartamento>) => void
}) {
  return (
    <div data-regras={setor}>
      <SubPainel titulo="Regras do rodízio" descricao="Frequência e limite neste departamento">
        <ListaEscolha
          rotulo="Frequência de designação"
          opcoes={FREQUENCIAS.map((f) => ({ valor: f.id, rotulo: f.label }))}
          valor={regras.frequencia}
          aoEscolher={(valor) => aoAlterar({ frequencia: valor as FrequenciaId })}
        />
        <ListaEscolha
          rotulo="Frequência mensal"
          opcoes={FREQUENCIAS_MENSAL}
          valor={regras.limiteMensal}
          aoEscolher={(valor) => aoAlterar({ limiteMensal: Number(valor) as 1 | 2 | 3 })}
          ajuda="Limite de designações no mês neste departamento."
        />
      </SubPainel>
    </div>
  )
}

/** Cabeçalho de um card de departamento na ficha do voluntário. */
function CabecalhoDepartamento({
  id,
  descricao,
}: {
  id: SetorId
  descricao: string
}) {
  const dep = DEPARTAMENTOS.find((d) => d.id === id)
  if (!dep) return null
  const Icone = dep.Icone
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-tint text-teal dark:bg-[#0d5c68]/15 dark:text-[#2b7a88]"
        aria-hidden="true"
      >
        <Icone className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink dark:text-xs dark:uppercase dark:tracking-wider dark:text-gray-300">
          {dep.rotulo}
        </p>
        <p className="text-[12px] text-muted dark:text-gray-400">{descricao}</p>
      </div>
    </div>
  )
}

interface CadastroDirigentesProps {
  dirigentes: Dirigente[]
  campos: Campo[]
  frequenciaPadrao: string
  ano: number
  mes: number
  /** Designações efetivas do mês corrente (iso → id). */
  efetivas: Record<string, string>
  aoAlterar: (lista: Dirigente[]) => void
  /** Designações AVI por voluntário. Oculto quando null. */
  aptidoes?: Record<string, AptidaoId[]> | null
  /** Salva as designações AVI de um voluntário. */
  aoDefinirAptidoes?: (idIrmao: string, aptidoes: AptidaoId[]) => void
  /** Abre a tela Locais quando faltam dias de campo. */
  aoConfigurar?: () => void
}

/**
 * Tela de Voluntários: a lista mostra só nome, departamentos e disponibilidade.
 * "Novo voluntário" abre um modal com as opções de cadastro (departamentos) e,
 * depois do Continuar, a página de edição com a ficha completa em chips ,
 * igual aos campos do AVI.
 */
export default function CadastroDirigentes({
  dirigentes,
  campos,
  frequenciaPadrao,
  ano,
  mes,
  efetivas,
  aoAlterar,
  aptidoes = null,
  aoDefinirAptidoes,
  aoConfigurar,
}: CadastroDirigentesProps) {
  const [form, setForm] = useState<FormDirigente | null>(null)
  /** Cadastro novo abre um modal com as opções de departamento antes da ficha. */
  const [opcoesAbertas, setOpcoesAbertas] = useState(false)
  /** Departamentos marcados no modal de opções (novo ou ao trocar). */
  const [depsEscolhidas, setDepsEscolhidas] = useState<SetorId[]>([])
  const [erro, setErro] = useState('')
  const [excluindo, setExcluindo] = useState<Dirigente | null>(null)
  const [aptidoesForm, setAptidoesForm] = useState<AptidaoId[]>([])

  const horarios = useMemo(() => {
    const conjunto = new Set([...HORARIOS_PADRAO])
    for (const c of campos) if (c.horario) conjunto.add(c.horario)
    for (const d of dirigentes) for (const h of d.horarios ?? []) conjunto.add(h)
    return [...conjunto].sort()
  }, [campos, dirigentes])

  const contagem = useMemo(() => {
    const mapa: Record<string, number> = {}
    for (const id of Object.values(efetivas)) {
      if (id) mapa[id] = (mapa[id] ?? 0) + 1
    }
    return mapa
  }, [efetivas])

  const temCampo = dirigentes.some((d) =>
    departamentosDaFicha(d, aptidoes).includes('CAMPO'),
  )
  /** Departamentos escolhidos no modal de opções (ou os atuais, ao editar). */
  const departamentosAtuais = DEPARTAMENTOS.filter((dep) =>
    form?.departamentos.includes(dep.id),
  )
  const IconeDepartamento = departamentosAtuais[0]?.Icone ?? MapPin
  const regrasCampo = form?.regrasDepartamento?.CAMPO ?? REGRAS_PADRAO.CAMPO
  const regrasAvi = form?.regrasDepartamento?.AUDIO_VIDEO ?? REGRAS_PADRAO.AUDIO_VIDEO

  function abrir(novo: Dirigente | null = null) {
    setErro('')
    if (!novo) {
      // O modal de opções escolhe os departamentos antes de montar a ficha.
      setAptidoesForm([])
      setDepsEscolhidas([])
      setOpcoesAbertas(true)
      return
    }
    const departamentos = departamentosDaFicha(novo, aptidoes)
    setForm({
      ...novo,
      departamentos,
      regrasDepartamento: regrasDaFicha(novo, departamentos, frequenciaPadrao),
      reunioes: novo.reunioes ?? 'ambos',
      dias: [...(novo.dias ?? [])],
      horarios: [...(novo.horarios ?? [])],
      diasAjudante: [...(novo.diasAjudante ?? [])],
    })
    setAptidoesForm(aptidoes?.[novo.id] ?? [])
    setOpcoesAbertas(false)
  }

  function fechar() {
    setForm(null)
    setErro('')
  }

  function alternar<K extends keyof FormDirigente>(campo: K, valor: FormDirigente[K]) {
    setForm((f) => (f ? { ...f, [campo]: valor } : f))
  }

  /** Altera frequência/limite de um departamento sem tocar no outro. */
  function alterarRegras(
    setor: 'CAMPO' | 'AUDIO_VIDEO',
    patch: Partial<RegrasDepartamento>,
  ) {
    setForm((f) => {
      if (!f) return f
      const atual = f.regrasDepartamento?.[setor] ?? REGRAS_PADRAO[setor]
      return {
        ...f,
        regrasDepartamento: {
          ...f.regrasDepartamento,
          [setor]: { ...atual, ...patch },
        },
      }
    })
  }

  /** Marca/desmarca um departamento no modal de opções (mínimo 1). */
  function alternarDepartamento(id: SetorId) {
    setDepsEscolhidas((atual) =>
      atual.includes(id)
        ? atual.filter((s) => s !== id)
        : ordenarDepartamentos([...atual, id]),
    )
  }

  /** Fecha o modal de opções e segue para a ficha com os departamentos escolhidos. */
  function continuarOpcoes() {
    if (!depsEscolhidas.length) return
    setOpcoesAbertas(false)
    setForm((f) =>
      f
        ? { ...f, departamentos: depsEscolhidas }
        : { ...formularioVazio(frequenciaPadrao), departamentos: depsEscolhidas },
    )
  }

  function alternarNaLista(campo: 'dias' | 'horarios' | 'diasAjudante', valor: number | string) {
    setForm((f) => {
      if (!f) return f
      const lista = new Set<number | string>(f[campo])
      if (lista.has(valor)) lista.delete(valor)
      else lista.add(valor)
      return {
        ...f,
        [campo]: [...lista].sort((a, b) => String(a).localeCompare(String(b))),
      }
    })
  }

  function alternarAptidaoForm(aptidao: AptidaoId) {
    setAptidoesForm((atual) =>
      atual.includes(aptidao)
        ? atual.filter((a) => a !== aptidao)
        : [...atual, aptidao],
    )
  }

  function salvar() {
    if (!form?.nome.trim()) {
      setErro('Informe o nome do voluntário.')
      return
    }
    if (!form.departamentos.length) {
      setErro('Escolha pelo menos um departamento.')
      return
    }

    const id = form.id ?? novoId('dir')
    const departamentos = ordenarDepartamentos(form.departamentos)
    const incluiCampo = departamentos.includes('CAMPO')
    const incluiAvi = departamentos.includes('AUDIO_VIDEO')
    const regraCampo = form.regrasDepartamento?.CAMPO ?? {
      frequencia: frequenciaValida(form.frequencia),
      limiteMensal:
        form.limiteMensal === 2 || form.limiteMensal === 3 ? form.limiteMensal : 1,
    }
    const regraAvi = form.regrasDepartamento?.AUDIO_VIDEO ?? {
      ...REGRAS_PADRAO.AUDIO_VIDEO,
    }
    const regrasDepartamento: RegrasPorDepartamento = {
      ...(incluiCampo ? { CAMPO: regraCampo } : {}),
      ...(incluiAvi ? { AUDIO_VIDEO: regraAvi } : {}),
    }
    const principal = incluiCampo ? regraCampo : incluiAvi ? regraAvi : null
    const registro: Dirigente = {
      ...form,
      id,
      nome: form.nome.trim(),
      telefone: (form.telefone ?? '').trim(),
      ativo: form.ativo !== false,
      departamentos,
      // Compatibilidade: fichas antigas leem só o departamento principal.
      departamento: departamentos[0],
      reunioes: incluiAvi ? (form.reunioes ?? 'ambos') : undefined,
      frequencia: principal?.frequencia ?? frequenciaValida(form.frequencia),
      limiteMensal: principal?.limiteMensal ?? 1,
      regrasDepartamento:
        Object.keys(regrasDepartamento).length > 0 ? regrasDepartamento : undefined,
      dias: incluiCampo ? [...form.dias].sort((a, b) => a - b) : [],
      horarios: incluiCampo ? [...form.horarios] : [],
      ajudante: incluiCampo ? form.ajudante === true : false,
      diasAjudante:
        incluiCampo && form.ajudante === true
          ? [...(form.diasAjudante ?? [])].sort((a, b) => a - b)
          : undefined,
    }

    const existe = dirigentes.some((d) => d.id === registro.id)
    aoAlterar(
      existe
        ? dirigentes.map((d) => (d.id === registro.id ? registro : d))
        : [...dirigentes, registro],
    )
    aoDefinirAptidoes?.(registro.id, incluiAvi ? aptidoesForm : [])
    fechar()
  }

  function remover(id: string) {
    aoAlterar(dirigentes.filter((d) => d.id !== id))
    fechar()
  }

  /* ------------------------------ Página de edição ------------------------------ */

  const modalExclusao = (
    <PopConfirm
      aberto={excluindo !== null}
      aoFechar={() => setExcluindo(null)}
      titulo="Excluir voluntário"
      descricao={
        excluindo
          ? `${excluindo.nome} sai da equipe e não aparece mais nas escalas.`
          : ''
      }
      aoConfirmar={() => {
        if (excluindo) remover(excluindo.id)
        setExcluindo(null)
      }}
    />
  )

  /** Modal com as opções de cadastro: escolher departamentos antes da ficha. */
  const modalOpcoes = (
    <Modal
      aberto={opcoesAbertas}
      aoFechar={() => setOpcoesAbertas(false)}
      titulo={form?.id ? 'Departamentos' : 'Novo voluntário'}
    >
      <section className="space-y-2 px-4 pb-8 pt-2">
        <p className="text-sm text-muted">
          Escolha um ou mais departamentos. As opções da ficha aparecem em seguida.
        </p>
        {DEPARTAMENTOS.map((dep) => {
          const ativo = depsEscolhidas.includes(dep.id)
          return (
            <button
              key={dep.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => alternarDepartamento(dep.id)}
              className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-all active:scale-[0.99] ${
                ativo
                  ? 'border-teal bg-teal-tint'
                  : 'border-line bg-canvas hover:border-teal'
              }`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${
                  ativo ? 'bg-superficie text-teal' : 'bg-teal-tint text-teal'
                }`}
                aria-hidden="true"
              >
                <dep.Icone className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{dep.rotulo}</span>
                <span className="block text-[13px] leading-snug text-muted">{dep.descricao}</span>
              </span>
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                  ativo ? 'border-teal-solid bg-teal-solid text-white' : 'border-line'
                }`}
                aria-hidden="true"
              >
                {ativo ? <Check className="size-3.5" strokeWidth={3} /> : null}
              </span>
            </button>
          )
        })}
        <Botao
          variante="primario"
          className="w-full py-3.5 text-base"
          disabled={!depsEscolhidas.length}
          onClick={continuarOpcoes}
        >
          Continuar
        </Botao>
        {!depsEscolhidas.length ? (
          <p className="text-center text-[13px] text-muted">
            Marque pelo menos um departamento para continuar.
          </p>
        ) : null}
      </section>
    </Modal>
  )

  if (form) {
    const novo = !form.id
    const incluiCampo = form.departamentos.includes('CAMPO')
    const incluiAvi = form.departamentos.includes('AUDIO_VIDEO')
    const avisoRodizio =
      incluiCampo && (!form.dias.length || !form.horarios.length)

    return (
      <div data-testid="ficha-voluntario" className="space-y-5 pb-4">
        <header className="flex items-center gap-2">
          <button
            type="button"
            aria-label={novo ? 'Voltar para a lista' : 'Voltar para voluntários'}
            onClick={fechar}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-canvas hover:text-ink dark:rounded-full dark:border dark:border-[#1f262b] dark:bg-[#14191d] dark:text-gray-300 dark:hover:bg-[#1f262b] dark:hover:text-white"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-ink dark:text-base dark:font-semibold dark:text-white">
              {novo ? 'Novo voluntário' : form.nome || 'Voluntário'}
            </h1>
            <p className="text-[13px] text-muted dark:text-xs dark:text-gray-400">
              {novo ? 'Preencha a ficha e salve' : 'Ficha e disponibilidade'}
            </p>
          </div>
        </header>

        <div className="space-y-5">
          {/* Os departamentos foram escolhidos no modal: aqui só confirmamos. */}
          <div className="flex items-center gap-3 rounded-xl bg-teal-tint px-3 py-2.5 dark:border dark:border-[#1f262b] dark:bg-[#14191d]">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-superficie text-teal dark:bg-[#0d5c68]/25"
              aria-hidden="true"
            >
              <IconeDepartamento className="size-5" />
            </span>
            <p className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-primary-700/70">
                {departamentosAtuais.length > 1 ? 'Departamentos' : 'Departamento'}
              </span>
              <span className="block text-sm font-bold text-primary-700 dark:text-white">
                {departamentosAtuais.map((dep) => dep.rotulo).join(' · ')}
              </span>
            </p>
            <Botao
              variante="fantasma"
              className="shrink-0 text-primary-700 dark:border dark:border-[#0d5c68]/40 dark:bg-[#0d5c68]/10 dark:text-xs dark:font-semibold dark:text-[#2b7a88] dark:hover:bg-[#0d5c68]/20 dark:hover:text-[#2b7a88]"
              onClick={() => {
                setDepsEscolhidas(form.departamentos)
                setOpcoesAbertas(true)
              }}
            >
              Trocar
            </Botao>
          </div>

          <section className="space-y-4 rounded-2xl border border-line bg-card p-4">
            <div>
              <Rotulo
                htmlFor="dir-nome"
                className="dark:text-xs dark:font-medium dark:normal-case dark:tracking-normal dark:text-gray-400"
              >
                Nome
              </Rotulo>
              <Input
                id="dir-nome"
                className="campo-ficha"
                value={form.nome}
                onChange={(e) => alternar('nome', e.target.value)}
                placeholder="Ex.: Carlos Andrade"
                autoComplete="name"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="next"
                autoFocus={novo}
              />
            </div>

            {!novo && (incluiCampo || incluiAvi) ? (
              <p className="rounded-xl bg-canvas px-3 py-2 text-[13px] text-muted dark:rounded-none dark:border-t dark:border-[#1f262b] dark:bg-transparent dark:px-0 dark:pt-2.5 dark:text-xs dark:font-medium dark:text-gray-300">
                <span className="font-semibold text-ink dark:text-[#D48806]">
                  {contagem[form.id ?? ''] ?? 0} designaç
                  {(contagem[form.id ?? ''] ?? 0) === 1 ? 'ão' : 'ões'}
                </span>{' '}
                em {mes + 1}/{String(ano).slice(2)}
              </p>
            ) : null}
          </section>

          {incluiCampo ? (
            <section
              data-departamento="CAMPO"
              className="space-y-4 rounded-2xl border border-line bg-card p-4"
            >
              <CabecalhoDepartamento id="CAMPO" descricao="Dias e horários" />

              <SubPainel titulo="Disponibilidade">
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink dark:text-xs dark:font-medium dark:text-gray-400">
                    Dias disponíveis
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {ORDEM_DIAS.map((idx) => (
                      <Chip
                        key={idx}
                        ativo={form.dias.includes(idx)}
                        onClick={() => alternarNaLista('dias', idx)}
                      >
                        {infoDia(idx).curto}
                      </Chip>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink dark:text-xs dark:font-medium dark:text-gray-400">
                    Horários disponíveis
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {horarios.map((h) => (
                      <Chip
                        key={h}
                        ativo={form.horarios.includes(h)}
                        onClick={() => alternarNaLista('horarios', h)}
                      >
                        {h}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
              </SubPainel>

              <RegrasDesignacao
                setor="CAMPO"
                regras={regrasCampo}
                aoAlterar={(patch) => alterarRegras('CAMPO', patch)}
              />

              <SubPainel titulo="Ajudante">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink dark:font-medium dark:text-white">Marcar como ajudante</p>
                    <p className="mt-0.5 text-[13px] text-muted dark:text-xs dark:text-gray-400">
                      Também serve como ajudante na designação de Campo.
                    </p>
                  </div>
                  <Toggle
                    rotulo="Marcar como ajudante"
                    checked={form.ajudante === true}
                    aoMudar={(valor) => alternar('ajudante', valor)}
                  />
                </div>
                {form.ajudante === true ? (
                  <fieldset>
                    <legend className="mb-1.5 text-[13px] font-semibold text-ink dark:text-xs dark:font-medium dark:text-gray-400">
                      Dias como ajudante
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {ORDEM_DIAS.map((idx) => (
                        <Chip
                          key={idx}
                          ativo={(form.diasAjudante ?? []).includes(idx)}
                          onClick={() => alternarNaLista('diasAjudante', idx)}
                        >
                          {infoDia(idx).curto}
                        </Chip>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[13px] text-muted dark:text-[11px] dark:leading-relaxed dark:text-gray-500">
                      Sem nenhum dia marcado, ajuda em qualquer dia. No rodízio, a
                      frequência e o limite mensal acima também valem para as vezes como
                      ajudante.
                    </p>
                  </fieldset>
                ) : null}
              </SubPainel>
            </section>
          ) : null}

          {incluiAvi ? (
            <section
              data-departamento="AUDIO_VIDEO"
              className="space-y-4 rounded-2xl border border-line bg-card p-4"
            >
              <CabecalhoDepartamento id="AUDIO_VIDEO" descricao="Funções e reuniões" />

              <SubPainel
                titulo="Designações AVI"
                descricao="Marque as funções em que o voluntário pode servir."
              >
                {aoDefinirAptidoes ? (
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Designações AVI"
                  >
                    {FUNCOES_AVI.map((f) => (
                      <Chip
                        key={f.id}
                        ativo={aptidoesForm.includes(f.id)}
                        onClick={() => alternarAptidaoForm(f.id)}
                      >
                        {f.rotulo}
                      </Chip>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl bg-teal-tint px-3 py-2 text-[13px] text-primary-700">
                    As designações AVI são definidas pelo administrador.
                  </p>
                )}
              </SubPainel>

              <SubPainel titulo="Reuniões">
                <ListaEscolha
                  rotulo="Reuniões"
                  legenda={false}
                  opcoes={REUNIOES_AVI}
                  valor={form.reunioes ?? 'ambos'}
                  aoEscolher={(valor) => alternar('reunioes', valor as ReuniaoAvi)}
                />
              </SubPainel>

              <RegrasDesignacao
                setor="AUDIO_VIDEO"
                regras={regrasAvi}
                aoAlterar={(patch) => alterarRegras('AUDIO_VIDEO', patch)}
              />
            </section>
          ) : null}

          {incluiCampo || incluiAvi ? (
            <section className="rounded-2xl border border-line bg-card p-4">
              <div className="mb-3">
                <Kicker className="block text-muted dark:text-gray-300">Disponibilidade</Kicker>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink dark:font-medium dark:text-white">Disponível</p>
                  <p className="mt-0.5 text-[13px] text-muted dark:text-xs dark:text-gray-400">
                    Inativo continua na lista, mas fica fora do rodízio.
                  </p>
                </div>
                <Toggle
                  rotulo="Disponível"
                  checked={form.ativo !== false}
                  aoMudar={(valor) => alternar('ativo', valor)}
                />
              </div>
            </section>
          ) : null}

          {erro ? (
            <p role="alert" className="text-sm font-semibold text-crimson">
              {erro}
            </p>
          ) : null}

          {avisoRodizio ? (
            <p className="rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
              Sem dias ou horários marcados este voluntário fica fora do rodízio automático.
            </p>
          ) : null}

          <div className="space-y-4">
            <Botao
              variante="primario"
              className="w-full py-3.5 text-base dark:text-sm dark:font-semibold dark:hover:border-[#2b7a88] dark:hover:bg-[#2b7a88]"
              onClick={salvar}
            >
              Salvar voluntário
            </Botao>

            {/* Ação destrutiva no fim da ficha, separada do salvar. */}
            {form.id ? (
              <div className="border-t border-line pt-4 dark:border-[#1f262b]">
                <Botao
                  variante="perigo"
                  className="w-full dark:border-red-900/50 dark:bg-red-950/30 dark:font-medium dark:text-sm dark:text-red-400 dark:hover:bg-red-950/50"
                  onClick={() => {
                    const alvo = dirigentes.find((d) => d.id === form.id)
                    if (alvo) setExcluindo(alvo)
                  }}
                >
                  <Trash className="size-4" aria-hidden="true" />
                  Excluir voluntário
                </Botao>
              </div>
            ) : null}
          </div>
        </div>
        {modalExclusao}
        {modalOpcoes}
      </div>
    )
  }

  /* -------------------------------- Lista -------------------------------- */

  return (
    <div className="space-y-6">
      {dirigentes.length ? (
        <section>
          <div className="mb-4 flex items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-semibold text-ink dark:font-bold dark:text-white">
              Quadro de voluntários
            </h2>
            <p className="text-sm text-muted dark:font-medium dark:text-[#D48806]">
              {dirigentes.length} voluntário{dirigentes.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {dirigentes.map((d) => {
              const deptos = departamentosDaFicha(d, aptidoes).map(
                (dep) => ROTULO_DEPARTAMENTO[dep],
              )
              const inativo = d.ativo === false

              return (
                <article
                  key={d.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Editar ${d.nome}`}
                  onClick={() => abrir(d)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      abrir(d)
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-3.5 rounded-2xl border border-line bg-card p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal dark:border-white/5 dark:bg-[#14191d] dark:shadow-sm ${
                    inativo ? 'opacity-85 hover:opacity-100' : ''
                  }`}
                >
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm ${
                      inativo
                        ? 'bg-line text-muted'
                        : 'bg-teal-tint text-primary-700 dark:border dark:border-[#498896]/30 dark:bg-[#0d5c68]/60 dark:font-semibold dark:text-[#498896]'
                    }`}
                    aria-hidden="true"
                  >
                    {iniciais(d.nome)}
                  </span>

                  <span className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={`truncate text-sm font-semibold dark:text-[15px] ${
                        inativo ? 'text-ink-soft' : 'text-ink dark:text-white'
                      }`}
                    >
                      {d.nome}
                    </span>
                    <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">
                      <span className="truncate font-medium text-teal dark:text-xs dark:font-normal dark:text-gray-400">
                        {deptos.join(' · ')}
                      </span>
                    </span>
                  </span>

                  <span
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${
                      inativo
                        ? 'bg-line font-bold text-ink-soft'
                        : 'bg-amber-bg font-medium text-amber dark:border dark:border-[#D48806]/30 dark:bg-[#D48806]/15 dark:text-[#D48806]'
                    }`}
                    aria-label={inativo ? 'Indisponível' : 'Disponível'}
                  >
                    <span
                      className={`size-1.5 rounded-full ${inativo ? 'bg-muted' : 'bg-amber dark:bg-[#D48806]'}`}
                      aria-hidden="true"
                    />
                    {inativo ? 'Inativo' : 'Disponível'}
                  </span>
                </article>
              )
            })}
          </div>
        </section>
      ) : (
        <Vazio
          icone={UserPlus}
          titulo="Nenhum voluntário cadastrado. Comece pela ficha: nome e departamento."
          acao={
            <Botao variante="primario" onClick={() => abrir()}>
              <UserPlus className="size-4" aria-hidden="true" />
              Cadastrar primeiro voluntário
            </Botao>
          }
        />
      )}

      {modalExclusao}

      {!campos.length && temCampo ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
          <p className="flex min-w-0 flex-1 items-start gap-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-crimson" aria-hidden="true" />
            Configure os dias de campo na tela Locais para que o rodízio comece a distribuir.
          </p>
          {aoConfigurar ? (
            <Botao variante="fantasma" className="shrink-0 text-crimson" onClick={aoConfigurar}>
              Abrir Locais
            </Botao>
          ) : null}
        </div>
      ) : null}

      {/* Barra flutuante acima da Bottom Nav: novo voluntário em largura total. */}
      <BarraFixa>
        <Botao
          variante="primario"
          aria-label="Novo voluntário"
          className="w-full py-3.5 text-base dark:border-[#498896]/30 dark:text-[15px] dark:font-semibold dark:shadow-lg dark:shadow-black/40 dark:hover:bg-[#498896] dark:hover:border-[#498896]/30"
          onClick={() => abrir()}
        >
          <UserPlus className="size-5" aria-hidden="true" />
          Novo voluntário
        </Botao>
      </BarraFixa>

      {modalOpcoes}
    </div>
  )
}
