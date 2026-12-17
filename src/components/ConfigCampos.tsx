import type { Campo, ConfigEscala } from '../lib/dominio'
import { CalendarClock, MapPin, RefreshCw } from 'lucide-react'
import { DIAS_DISPARO, HORARIOS_DISPARO } from '../lib/constants'
import { Botao, LinhaNav, Select, Toggle } from './ui'

/** Horários oferecidos para o feriado: 05:00 às 21:30, de 30 em 30 minutos. */
const HORARIOS_FERIADO: string[] = Array.from({ length: 34 }, (_, i) => {
  const minutos = 5 * 60 + i * 30
  const hora = Math.floor(minutos / 60)
  const resto = minutos % 60
  return `${String(hora).padStart(2, '0')}:${String(resto).padStart(2, '0')}`
})

function Linha({
  rotulo,
  descricao,
  children,
  acao,
}: {
  rotulo: string
  descricao?: string
  children?: React.ReactNode
  acao?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-1 py-4">
      <div className="min-w-0 pr-1">
        <p className="text-sm font-semibold text-ink">{rotulo}</p>
        {descricao ? <p className="mt-0.5 text-[13px] text-muted">{descricao}</p> : null}
        {children ? <div className="mt-1.5">{children}</div> : null}
      </div>
      {acao}
    </div>
  )
}

interface ConfigCamposProps {
  /** Abre a tela Locais (dias, horários e locais de campo). */
  aoIrParaLocais?: () => void
  /** Abre a página de regras do rodízio. */
  aoIrParaRegras: () => void
  /** Abre a página de geração automática. */
  aoIrParaGeracao: () => void
}

/**
 * Configuração do Campo: lista de opções (Dias de campo, Regras do Rodízio e
 * Geração automática). Cada linha abre a página com as configurações daquele bloco.
 */
export default function ConfigCampos({
  aoIrParaLocais,
  aoIrParaRegras,
  aoIrParaGeracao,
}: ConfigCamposProps) {
  return (
    <ul className="space-y-3">
      {aoIrParaLocais ? (
        <LinhaNav Icone={MapPin} rotulo="Dias de campo" onClick={aoIrParaLocais} />
      ) : null}
      <LinhaNav Icone={RefreshCw} rotulo="Regras do Rodízio" onClick={aoIrParaRegras} />
      <LinhaNav Icone={CalendarClock} rotulo="Geração automática" onClick={aoIrParaGeracao} />
    </ul>
  )
}

interface RegrasProps {
  config: ConfigEscala
  campos: Campo[]
  aoAlterarConfig: (patch: Partial<ConfigEscala>) => void
  aoIrParaPessoas?: () => void
  aoIrParaLocais?: () => void
}

/** Página "Regras do Rodízio": critérios usados na geração automática da escala. */
export function ConfigRegras({
  config,
  campos,
  aoAlterarConfig,
  aoIrParaPessoas,
  aoIrParaLocais,
}: RegrasProps) {
  const fixaLigada = config.designacao_fixa === true

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-2xl border border-line bg-card p-4">
        <div className="divide-y divide-line">
          <Linha
            rotulo="Frequência mensal"
            descricao="Limite 1x, 2x ou 3x definido na ficha de cada voluntário."
            acao={
              aoIrParaPessoas ? (
                <Botao variante="secundario" onClick={aoIrParaPessoas}>
                  Editar fichas
                </Botao>
              ) : null
            }
          />
          <Linha
            rotulo="Evitar dias consecutivos"
            descricao="Garante intervalo de descanso para o mesmo voluntário"
            acao={
              <Toggle
                rotulo="Evitar dias consecutivos"
                checked={config.evitar_consecutivos !== false}
                aoMudar={(valor) => aoAlterarConfig({ evitar_consecutivos: valor })}
              />
            }
          />
          <Linha
            rotulo="Equilibrar fins de semana"
            descricao="Distribui saídas de sábado e domingo de forma equitativa"
            acao={
              <Toggle
                rotulo="Equilibrar fins de semana"
                checked={config.equilibrar_fds !== false}
                aoMudar={(valor) => aoAlterarConfig({ equilibrar_fds: valor })}
              />
            }
          />
          <Linha
            rotulo="Designação fixa"
            descricao={
              fixaLigada
                ? 'Cada dia usa o voluntário fixo cadastrado nele.'
                : 'Distribui conforme a frequência de cada ficha.'
            }
            acao={
              <Toggle
                rotulo="Designação fixa"
                checked={fixaLigada}
                aoMudar={(valor) => aoAlterarConfig({ designacao_fixa: valor })}
              />
            }
          />
        </div>
        {fixaLigada && !campos.some((c) => c.fixo) ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-crimson-bg px-3 py-2 text-[13px] text-ink">
            <p className="min-w-0 flex-1">
              Nenhum dia tem “Quem dirige” definido: informe o voluntário fixo de cada dia na tela
              Locais.
            </p>
            {aoIrParaLocais ? (
              <Botao variante="fantasma" className="shrink-0 text-crimson" onClick={aoIrParaLocais}>
                Abrir Locais
              </Botao>
            ) : null}
          </div>
        ) : null}
      </section>

      <SecaoFeriados config={config} aoAlterarConfig={aoAlterarConfig} />
    </div>
  )
}

interface GeracaoProps {
  config: ConfigEscala
  aoAlterarConfig: (patch: Partial<ConfigEscala>) => void
}

/** Página "Geração automática": quando a escala do mês seguinte é criada sozinha. */
export function ConfigGeracao({ config, aoAlterarConfig }: GeracaoProps) {
  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-2xl border border-line bg-card p-4">
        <div className="divide-y divide-line">
          <Linha
            rotulo="Dia do disparo"
            acao={
              <Select
                aria-label="Dia do disparo"
                className="w-24"
                value={String(config.disparo_dia)}
                onChange={(e) => aoAlterarConfig({ disparo_dia: Number(e.target.value) })}
              >
                {DIAS_DISPARO.map((dia) => (
                  <option key={dia} value={dia}>
                    {dia}
                  </option>
                ))}
              </Select>
            }
          />
          <Linha
            rotulo="Horário do disparo"
            acao={
              <Select
                aria-label="Horário do disparo"
                className="w-28"
                value={config.disparo_hora}
                onChange={(e) => aoAlterarConfig({ disparo_hora: e.target.value })}
              >
                {HORARIOS_DISPARO.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
            }
          />
        </div>
      </section>
    </div>
  )
}

interface FeriadosProps {
  config: ConfigEscala
  aoAlterarConfig: (patch: Partial<ConfigEscala>) => void
}

/**
 * Seção "Feriados": horário especial nos dias de campo que caem em feriado.
 * Morou na antiga configuração do Campo e passou para a página Regras do Rodízio.
 */
export function SecaoFeriados({ config, aoAlterarConfig }: FeriadosProps) {
  const feriadoLigado = config.ajustar_feriados === true

  return (
    <section className="space-y-2 rounded-2xl border border-line bg-card p-4">
      <div className="px-1">
        <h2 className="text-lg font-semibold text-ink">Feriados</h2>
        <p className="mt-0.5 text-sm text-muted">
          Horário especial nos dias de campo que caem em feriado
        </p>
      </div>
      <div className="divide-y divide-line">
        <Linha
          rotulo="Ajustar horário nos feriados"
          descricao={
            feriadoLigado
              ? `Os feriados passam a sair às ${config.horario_feriado}.`
              : 'Mantém o horário regular do dia.'
          }
          acao={
            <Toggle
              rotulo="Ajustar horário nos feriados"
              checked={feriadoLigado}
              aoMudar={(valor) => aoAlterarConfig({ ajustar_feriados: valor })}
            />
          }
        />
        {feriadoLigado ? (
          <Linha
            rotulo="Horário dos feriados"
            descricao="Passa a valer em todos os feriados da escala"
            acao={
              <Select
                aria-label="Horário dos feriados"
                className="w-28"
                value={config.horario_feriado}
                onChange={(e) => aoAlterarConfig({ horario_feriado: e.target.value })}
              >
                {HORARIOS_FERIADO.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
            }
          />
        ) : null}
      </div>
    </section>
  )
}
