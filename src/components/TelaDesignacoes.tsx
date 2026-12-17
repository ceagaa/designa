import type { Estado, SetorId, Usuario } from '../lib/dominio'
import type { LucideIcon } from 'lucide-react'
import { BookOpen, Briefcase, CalendarDays, ChevronRight, MapPin, Radio } from 'lucide-react'
import { ROTULO_SETOR } from '../lib/dominio'
import { JANELA_DESTAQUE_MS, chaveMes, inicioDe, ocorrenciasDoMes } from '../lib/datas'
import { registroDe } from '../lib/estadoInicial'
import { nomeDiaCurto } from '../lib/constants'

interface CardSetor {
  setor: SetorId
  icone: LucideIcon
}

const CARDS: Record<SetorId, CardSetor> = {
  CAMPO: { setor: 'CAMPO', icone: MapPin },
  AUDIO_VIDEO: { setor: 'AUDIO_VIDEO', icone: Radio },
  TPL: { setor: 'TPL', icone: BookOpen },
}

/** Rótulo do card do Campo com a próxima saída (ex.: "Próxima: Hoje, 19:30"). */
function rotuloProximoCampo(estado: Estado): string {
  const campos = estado.config_campos
  if (!campos.length) return 'Próxima Escala'

  const config = estado.escalas._config
  const agora = new Date()
  const agoraMs = agora.getTime()
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  const mesAtual = agora.getMonth()
  const meses = [
    { ano: agora.getFullYear(), mes: mesAtual },
    mesAtual === 11
      ? { ano: agora.getFullYear() + 1, mes: 0 }
      : { ano: agora.getFullYear(), mes: mesAtual + 1 },
  ]

  for (const { ano, mes } of meses) {
    const registro = registroDe(estado.escalas, chaveMes(ano, mes))
    for (const ocorrencia of ocorrenciasDoMes(ano, mes, campos, config)) {
      if (registro.removidas?.[ocorrencia.key]) continue
      if (inicioDe(ocorrencia).getTime() + JANELA_DESTAQUE_MS <= agoraMs) continue

      const dia = new Date(
        ocorrencia.data.getFullYear(),
        ocorrencia.data.getMonth(),
        ocorrencia.data.getDate(),
      )
      const diferenca = Math.round((dia.getTime() - hoje.getTime()) / 86400000)
      const quando =
        diferenca === 0 ? 'Hoje' : diferenca === 1 ? 'Amanhã' : nomeDiaCurto(ocorrencia.diaSemana)
      return `Próxima: ${quando}, ${ocorrencia.campo.horario}`
    }
  }

  return 'Próxima Escala'
}

/**
 * Home de Designações: cards ativos dos setores e, abaixo, os recursos que
 * ainda chegam ("Em breve"). Ajudante vê apenas o card do próprio setor.
 */
export default function TelaDesignacoes({
  usuario,
  estado,
  aoAbrir,
}: {
  usuario: Usuario
  estado: Estado
  ano: number
  mes: number
  aoAbrir: (tela: 'campo' | 'avi' | 'tpl') => void
}) {
  const setoresAtivos: SetorId[] =
    usuario.papel === 'ADMIN'
      ? ['CAMPO', 'TPL']
      : usuario.setor
        ? [usuario.setor]
        : []

  const emBreve: Array<{ titulo: string; icone: LucideIcon }> = [
    { titulo: 'Pregação Rural', icone: CalendarDays },
    ...(setoresAtivos.includes('AUDIO_VIDEO')
      ? []
      : [{ titulo: 'Áudio, Vídeo & Indicadores', icone: Radio }]),
    { titulo: 'Visita do Superintendente', icone: Briefcase },
  ]

  function abrir(setor: SetorId) {
    aoAbrir(setor === 'CAMPO' ? 'campo' : setor === 'AUDIO_VIDEO' ? 'avi' : 'tpl')
  }

  return (
    <div className="space-y-6">
      <section aria-label="Setores">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-teal dark:text-[#2A7B88]">
            Setores
          </span>
        </div>
      </section>

      <section aria-label="Setores ativos" className="space-y-3">
        {setoresAtivos.map((setor) => {
          const { icone: Icone } = CARDS[setor]
          return (
            <button
              key={setor}
              type="button"
              onClick={() => abrir(setor)}
              className="group flex w-full items-center justify-between gap-3.5 rounded-2xl border border-line bg-card p-4 text-left transition-all hover:bg-canvas active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-teal dark:border-white/[0.06] dark:bg-[#151B20] dark:hover:bg-[#1B232A]"
            >
              <span className="flex min-w-0 items-center gap-3.5">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal dark:border dark:border-[#2A7B88]/20 dark:bg-[#133037]/70 dark:text-[#2A7B88]"
                  aria-hidden="true"
                >
                  <Icone className="size-5" strokeWidth={1.9} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold tracking-normal text-ink dark:text-white">
                    {ROTULO_SETOR[setor]}
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-medium text-amber dark:text-[#D48806]">
                    {setor === 'CAMPO' ? rotuloProximoCampo(estado) : 'Próxima Escala'}
                  </span>
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-faint transition-colors group-hover:text-ink-soft dark:text-gray-500 dark:group-hover:text-gray-300"
                aria-hidden="true"
              />
            </button>
          )
        })}
      </section>

      <section aria-label="Próximos recursos" className="space-y-2.5 pt-1">
        <div className="flex items-center gap-3 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted dark:text-gray-500">
            Próximos recursos
          </span>
          <div className="h-px flex-1 bg-line dark:bg-white/[0.06]" />
        </div>

        {emBreve.map(({ titulo, icone: Icone }) => (
          <button
            key={titulo}
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-between gap-3 rounded-xl border border-line bg-card/60 px-3.5 py-3 text-left opacity-60 dark:border-white/[0.04] dark:bg-[#151B20]/60"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-muted dark:bg-white/[0.04] dark:text-gray-400"
                aria-hidden="true"
              >
                <Icone className="size-4" strokeWidth={1.8} />
              </span>
              <span className="truncate text-sm font-medium text-ink-soft dark:text-gray-300">
                {titulo}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-primary-100 px-2.5 py-0.5 text-[11px] font-medium text-primary-700 dark:border dark:border-[#2A7B88]/20 dark:bg-[#133037]/60 dark:text-[#2A7B88]/90">
              Em breve
            </span>
          </button>
        ))}
      </section>
    </div>
  )
}
