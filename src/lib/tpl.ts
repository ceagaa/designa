import type { DadosTpl, PeriodoTpl } from './dominio'
import { MINIMO_DUPLA } from './dominio'

/** Título do cartão TPL. */
export const TITULO_TPL = 'Testemunho Público Local'

/** Slot de um período em uma data, usado apenas para identificar ocorrências. */
export function slotTpl(iso: string, periodoId: string): string {
  return `${iso}_${periodoId}`
}

/** Turno pronto do TPL: o administrador escolhe Manhã, Tarde ou Noite. */
export interface TurnoTpl {
  id: 'manha' | 'tarde' | 'noite'
  rotulo: string
  inicio: string
  fim: string
}

export const TURNOS_TPL: TurnoTpl[] = [
  { id: 'manha', rotulo: 'Manhã', inicio: '08:00', fim: '11:00' },
  { id: 'tarde', rotulo: 'Tarde', inicio: '13:00', fim: '17:00' },
  { id: 'noite', rotulo: 'Noite', inicio: '18:00', fim: '21:00' },
]

/** Turno pronto correspondente ao período (null quando é horário específico). */
export function turnoProntoDe(periodo: Pick<PeriodoTpl, 'inicio' | 'fim'>): TurnoTpl | null {
  return TURNOS_TPL.find((t) => t.inicio === periodo.inicio && t.fim === periodo.fim) ?? null
}

/** Turno legível: nome quando usa um turno pronto (ex.: "Manhã"), senão o horário. */
export function turnoTexto(periodo: PeriodoTpl): string {
  const pronto = turnoProntoDe(periodo)
  return pronto ? pronto.rotulo : `${periodo.inicio} – ${periodo.fim}`
}

/** Rótulo do dia (ex.: "Domingo"). */
export const DIAS_TPL = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const

export function diaTexto(diaSemana: number): string {
  return DIAS_TPL[diaSemana] ?? 'Dia'
}

/** Uma ocorrência futura de um período recorrente. */
export interface OcorrenciaTpl {
  key: string
  iso: string
  dia: number
  diaSemana: number
  periodo: PeriodoTpl
}

function isoLocal(data: Date): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

function dataHoraLocal(iso: string, hora: string): Date {
  return new Date(`${iso}T${hora}:00`)
}

function minutosDoDia(hora: string): number | null {
  const partes = hora.match(/^(\d{2}):(\d{2})$/)
  if (!partes) return null
  const horas = Number(partes[1])
  const minutos = Number(partes[2])
  if (horas > 23 || minutos > 59) return null
  return horas * 60 + minutos
}

/** Próximas ocorrências ativas, incluindo a de hoje enquanto ainda acontece. */
export function proximasOcorrenciasTpl(
  periodos: PeriodoTpl[],
  agora = new Date(),
  limite = 9,
): OcorrenciaTpl[] {
  if (limite <= 0) return []

  const primeiroDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  const lista: OcorrenciaTpl[] = []

  for (let deslocamento = 0; deslocamento < 370 && lista.length < limite * 2; deslocamento += 1) {
    const data = new Date(primeiroDia)
    data.setDate(primeiroDia.getDate() + deslocamento)
    const iso = isoLocal(data)
    for (const periodo of periodos) {
      if (Number(periodo.diaSemana) !== data.getDay()) continue
      const inicioMinutos = minutosDoDia(periodo.inicio)
      const fimMinutos = minutosDoDia(periodo.fim)
      if (inicioMinutos === null || fimMinutos === null || fimMinutos <= inicioMinutos) continue
      if (dataHoraLocal(iso, periodo.fim).getTime() < agora.getTime()) continue
      lista.push({
        key: slotTpl(iso, periodo.id),
        iso,
        dia: data.getDate(),
        diaSemana: data.getDay(),
        periodo,
      })
    }
  }

  return lista
    .sort(
      (a, b) =>
        dataHoraLocal(a.iso, a.periodo.inicio).getTime() -
          dataHoraLocal(b.iso, b.periodo.inicio).getTime() ||
        a.periodo.id.localeCompare(b.periodo.id),
    )
    .slice(0, limite)
}

function normalizarDupla(bruta: unknown): string[] {
  if (!Array.isArray(bruta)) return []
  const ids = bruta.filter((id): id is string => typeof id === 'string').slice(0, 2)
  return ids[0] && ids[0] === ids[1] ? [ids[0], ''] : ids
}

function duplaMaisRecentePorPeriodo(escalas: unknown, periodos: PeriodoTpl[]): Map<string, string[]> {
  const saida = new Map<string, string[]>()
  if (!escalas || typeof escalas !== 'object') return saida

  const registros = Object.values(escalas as Record<string, unknown>).filter(
    (registro): registro is Record<string, unknown> =>
      Boolean(registro) && typeof registro === 'object' && !Array.isArray(registro),
  )

  for (const periodo of periodos) {
    const candidatas: Array<{ iso: string; dupla: string[] }> = []
    for (const registro of registros) {
      const auto =
        registro.auto && typeof registro.auto === 'object'
          ? (registro.auto as Record<string, unknown>)
          : {}
      const manuais =
        registro.manuais && typeof registro.manuais === 'object'
          ? (registro.manuais as Record<string, unknown>)
          : {}
      const chaves = new Set([...Object.keys(auto), ...Object.keys(manuais)])
      for (const chave of chaves) {
        if (!chave.endsWith(`_${periodo.id}`)) continue
        const iso = chave.slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue
        const dupla = normalizarDupla(manuais[chave] ?? auto[chave])
        if (dupla.some(Boolean)) candidatas.push({ iso, dupla })
      }
    }
    candidatas.sort((a, b) => b.iso.localeCompare(a.iso))
    if (candidatas[0]) saida.set(periodo.id, candidatas[0].dupla)
  }
  return saida
}

export function tplTemMigracaoLegada(bruto: unknown): boolean {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return false
  const dados = bruto as { versao?: unknown; escalas?: unknown }
  return (
    dados.versao !== 2 &&
    Boolean(dados.escalas) &&
    typeof dados.escalas === 'object' &&
    Object.keys(dados.escalas as object).length > 0
  )
}

export function normalizarDadosTpl(bruto: unknown): DadosTpl {
  const base: DadosTpl = {
    versao: 2,
    pontos: [],
    locais: [],
    periodos: [],
    participantes: [],
  }
  if (!bruto || typeof bruto !== 'object') return base
  const dados = bruto as Partial<DadosTpl> & { escalas?: unknown }

  const pontos = Array.isArray(dados.pontos)
    ? dados.pontos
        .filter((p) => p && typeof p.id === 'string' && typeof p.nome === 'string')
        .map((p) => ({ id: p.id, nome: p.nome }))
    : []

  const pontosIds = new Set(pontos.map((p) => p.id))
  const locais = Array.isArray(dados.locais)
    ? dados.locais
        .filter((local) => local && typeof local.id === 'string' && typeof local.nome === 'string')
        .map((local) => ({ id: local.id, nome: local.nome }))
    : []
  const locaisIds = new Set(locais.map((local) => local.id))
  const periodosBrutos = Array.isArray(dados.periodos)
    ? dados.periodos
        .filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            pontosIds.has(p.pontoId) &&
            Number.isInteger(Number(p.diaSemana)) &&
            Number(p.diaSemana) >= 0 &&
            Number(p.diaSemana) <= 6 &&
            typeof p.inicio === 'string' &&
            typeof p.fim === 'string',
        )
        .map((p) => ({
          id: p.id,
          pontoId: p.pontoId,
          localId:
            typeof p.localId === 'string' && locaisIds.has(p.localId) ? p.localId : '',
          diaSemana: Number(p.diaSemana),
          inicio: p.inicio,
          fim: p.fim,
          dupla: normalizarDupla(p.dupla),
        }))
    : []
  const legadas = duplaMaisRecentePorPeriodo(dados.escalas, periodosBrutos)
  const periodos = periodosBrutos.map((periodo) => ({
    ...periodo,
    dupla: periodo.dupla.length ? periodo.dupla : (legadas.get(periodo.id) ?? []),
  }))

  const participantes = Array.isArray(dados.participantes)
    ? dados.participantes
        .filter((p) => p && typeof p.id === 'string' && typeof p.nome === 'string')
        .map((p) => ({
          id: p.id,
          nome: p.nome,
          telefone: typeof p.telefone === 'string' ? p.telefone : '',
          ativo: p.ativo !== false,
        }))
    : []

  return { versao: 2, pontos, locais, periodos, participantes }
}

/** Remove telefone e qualquer dado que não deva ir à rota pública do TPL. */
export function sanitizarParaPublico(dados: DadosTpl): DadosTpl {
  return {
    ...dados,
    participantes: dados.participantes.map((p) => ({ id: p.id, nome: p.nome, ativo: p.ativo })),
  }
}

/** Linha pronta do cartão TPL (data, ponto, turno e dupla por nome). */
export interface LinhaTpl {
  iso: string
  dia: number
  diaSemana: number
  ponto: string
  local: string
  turno: string
  dupla: string[]
  incompleta: boolean
}

export interface LinhaFixaTpl {
  id: string
  diaSemana: number
  ponto: string
  local: string
  turno: string
  dupla: string[]
  incompleta: boolean
}

/** Lista da escala fixa, uma linha por período recorrente. */
export function linhasFixasTplPara(dados: DadosTpl): LinhaFixaTpl[] {
  const porPonto = new Map(dados.pontos.map((p) => [p.id, p.nome]))
  const porLocal = new Map(dados.locais.map((local) => [local.id, local.nome]))
  const porParticipante = new Map(dados.participantes.map((p) => [p.id, p.nome]))

  return [...dados.periodos]
    .sort(
      (a, b) =>
        a.diaSemana - b.diaSemana ||
        a.inicio.localeCompare(b.inicio) ||
        a.id.localeCompare(b.id),
    )
    .map((periodo) => {
      const ids = periodo.dupla ?? []
      const dupla = ids.map((id) => porParticipante.get(id) ?? '').filter(Boolean)
      return {
        id: periodo.id,
        diaSemana: periodo.diaSemana,
        ponto: porPonto.get(periodo.pontoId) ?? 'Ponto',
        local: porLocal.get(periodo.localId ?? '') ?? '',
        turno: turnoTexto(periodo),
        dupla,
        incompleta: ids.filter(Boolean).length < MINIMO_DUPLA || dupla.length !== ids.filter(Boolean).length,
      }
    })
}
