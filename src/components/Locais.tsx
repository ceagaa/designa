import type { Campo, Dirigente } from '../lib/dominio'
import { useState } from 'react'
import { Check, MapPin, Plus, Trash } from 'lucide-react'
import { DIAS_SEMANA, HORARIOS_PADRAO, infoDia } from '../lib/constants'
import { Botao, Input, ItemArrastavel, Modal, PopConfirm, Rotulo, Select, SelectHora, Vazio } from './ui'
import { BarraFixa } from './CabecalhoDesignacao'
import { novoId } from '../lib/utilitarios'

/** Valor do select "Quem ajuda" para marcar o dia sem ajudante. */
const SEM_AJUDANTE = '__sem_ajudante__'

type FormCampo = Partial<Campo> & {
  diaSemana: number
  horario: string
  local: string
  fixo: string | null
  ajudanteFixo: string | null
  semAjudante: boolean
}

function vazio(): FormCampo {
  return {
    diaSemana: 3,
    horario: '19:30',
    local: '',
    fixo: null,
    ajudanteFixo: null,
    semAjudante: false,
  }
}

interface LocaisProps {
  campos: Campo[]
  dirigentes: Dirigente[]
  aoAlterarCampos: (lista: Campo[]) => void
}

/** Página "Dias de campo": cadastro de dias, horários e pontos de encontro. */
export default function Locais({ campos, dirigentes, aoAlterarCampos }: LocaisProps) {
  const [form, setForm] = useState<FormCampo | null>(null)
  const [erro, setErro] = useState('')
  const [excluindo, setExcluindo] = useState<Campo | null>(null)

  const horarios = [...new Set([...HORARIOS_PADRAO, ...campos.map((c) => c.horario)])].sort()
  const ativos = dirigentes.filter((d) => d.ativo !== false && d.nome)

  function abrir(novo: FormCampo) {
    setErro('')
    setForm(novo)
  }

  function fechar() {
    setForm(null)
    setErro('')
  }

  function salvar() {
    if (!form?.local.trim()) {
      setErro('Informe o ponto de encontro.')
      return
    }

    const registro: Campo = {
      ...form,
      local: form.local.trim(),
      diaSemana: Number(form.diaSemana),
      fixo: form.fixo || null,
      ajudanteFixo: form.semAjudante ? null : form.ajudanteFixo || null,
      semAjudante: form.semAjudante === true,
      id: form.id ?? novoId('campo'),
    }

    const existe = campos.some((c) => c.id === registro.id)
    aoAlterarCampos(
      existe ? campos.map((c) => (c.id === registro.id ? registro : c)) : [...campos, registro],
    )
    fechar()
  }

  function remover(id: string) {
    aoAlterarCampos(campos.filter((x) => x.id !== id))
    fechar()
  }

  function pedirExclusao() {
    if (!form?.id) return
    const alvo = campos.find((c) => c.id === form.id)
    setForm(null)
    setErro('')
    if (alvo) setExcluindo(alvo)
  }

  function abrirCampo(c: Campo) {
    abrir({
      ...c,
      diaSemana: Number(c.diaSemana),
      fixo: c.fixo ?? null,
      ajudanteFixo: c.ajudanteFixo ?? null,
      semAjudante: c.semAjudante === true,
    })
  }

  const ordenados = [...campos].sort((a, b) => {
    if (a.diaSemana !== b.diaSemana) return a.diaSemana - b.diaSemana
    return String(a.horario).localeCompare(String(b.horario))
  })

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-card p-4">
        <h2 className="text-lg font-semibold text-ink">Como funciona</h2>
        <p className="mt-1 text-sm text-muted">
          Cada linha daqui vira uma data na escala do mês. Com a designação fixa em Configurações,
          o voluntário de “Quem dirige” sai em todas as datas deste dia e o de “Quem ajuda”
          acompanha como ajudante; com “Rodízio automático”, o rodízio escolhe um ajudante elegível
          a cada data. Em “Sem ajudante”, o dia fica só com o voluntário. Sem a designação fixa,
          voluntário e ajudante continuam em rodízio.
        </p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-2">
          {ordenados.map((c) => {
            const fixo = ativos.find((d) => d.id === c.fixo)
            const ajuda = c.semAjudante ? null : ativos.find((d) => d.id === c.ajudanteFixo)
            return (
              <ItemArrastavel
                key={c.id}
                rotulo={`${c.local}, ${infoDia(c.diaSemana).nome}`}
                aoEditar={() => abrirCampo(c)}
                aoExcluir={() => setExcluindo(c)}
                className="rounded-xl"
              >
                <article
                  role="button"
                  tabIndex={0}
                  aria-label={`Editar ${c.local}, ${infoDia(c.diaSemana).nome}`}
                  onClick={() => abrirCampo(c)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      abrirCampo(c)
                    }
                  }}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-card p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-tint text-teal">
                    <MapPin className="size-5" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-ink">{c.local}</span>
                    <span className="mt-0.5 text-[13px] text-ink-soft">
                      {infoDia(c.diaSemana).nome} ({c.horario})
                    </span>
                    {fixo ? (
                      <span className="mt-0.5 text-[13px] font-semibold text-teal">
                        Fixo: {fixo.nome}
                      </span>
                    ) : null}
                    {ajuda ? (
                      <span className="mt-0.5 text-[13px] font-semibold text-teal">
                        Ajuda: {ajuda.nome}
                      </span>
                    ) : null}
                    {c.semAjudante ? (
                      <span className="mt-0.5 text-[13px] font-semibold text-muted">
                        Sem ajudante
                      </span>
                    ) : null}
                  </div>
                </div>
                </article>
              </ItemArrastavel>
            )
          })}

        </div>

        {!ordenados.length ? (
          <Vazio
            icone={MapPin}
            titulo="Nenhum dia de campo configurado. Cadastre ao menos um dia da semana com horário e ponto de encontro."
            acao={
              <Botao variante="primario" onClick={() => abrir(vazio())}>
                <Plus className="size-4" aria-hidden="true" />
                Cadastrar dia de campo
              </Botao>
            }
          />
        ) : null}
      </section>

      <Modal
        aberto={form !== null}
        aoFechar={fechar}
        titulo={form?.id ? 'Editar dia de campo' : 'Novo dia de campo'}
      >
        {form ? (
          <div className="space-y-4 px-4 py-4">
            <div>
              <Rotulo htmlFor="campo-dia">Dia da semana</Rotulo>
              <Select
                id="campo-dia"
                value={form.diaSemana}
                onChange={(e) => setForm({ ...form, diaSemana: Number(e.target.value) })}
              >
                {DIAS_SEMANA.map((d) => (
                  <option key={d.idx} value={d.idx}>
                    {d.nome}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Rotulo htmlFor="campo-hora">Horário</Rotulo>
              <SelectHora
                id="campo-hora"
                value={form.horario}
                sugestoes={horarios}
                aoMudar={(hora) => setForm({ ...form, horario: hora })}
              />
            </div>

            <div>
              <Rotulo htmlFor="campo-local">Ponto de encontro</Rotulo>
              <Input
                id="campo-local"
                value={form.local}
                onChange={(e) => setForm({ ...form, local: e.target.value })}
                placeholder="Ex: Salão do Reino, Casa da irmã Maria."
                autoCapitalize="words"
                enterKeyHint="done"
              />
            </div>

            <div>
              <Rotulo htmlFor="campo-fixo">Quem dirige</Rotulo>
              <Select
                id="campo-fixo"
                value={form.fixo ?? ''}
                onChange={(e) => setForm({ ...form, fixo: e.target.value || null })}
              >
                <option value="">Rodízio automático</option>
                {ativos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </Select>
              {form.fixo ? (
                <p className="mt-1.5 text-[13px] text-muted">
                  Com a designação fixa, este voluntário sai em todas as datas deste dia.
                </p>
              ) : null}
            </div>

            <div>
              <Rotulo htmlFor="campo-ajudante">Quem ajuda</Rotulo>
              <Select
                id="campo-ajudante"
                value={form.semAjudante ? SEM_AJUDANTE : form.ajudanteFixo ?? ''}
                onChange={(e) => {
                  const valor = e.target.value
                  if (valor === SEM_AJUDANTE) {
                    setForm({ ...form, semAjudante: true, ajudanteFixo: null })
                    return
                  }
                  setForm({ ...form, semAjudante: false, ajudanteFixo: valor || null })
                }}
              >
                <option value="">Rodízio automático</option>
                <option value={SEM_AJUDANTE}>Sem ajudante</option>
                {ativos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </Select>
              {form.semAjudante || form.ajudanteFixo ? (
                <p className="mt-1.5 text-[13px] text-muted">
                  {form.semAjudante
                    ? 'Este dia não recebe ajudante: a escala sai só com o voluntário.'
                    : 'Com a designação fixa, este voluntário ajuda em todas as datas deste dia.'}
                </p>
              ) : null}
            </div>

            {erro ? (
              <p role="alert" className="text-sm font-semibold text-crimson">
                {erro}
              </p>
            ) : null}

            <Botao variante="primario" className="w-full py-3.5 text-base" onClick={salvar}>
              <Check className="size-5" aria-hidden="true" />
              Salvar dia de campo
            </Botao>

            {/* Ação destrutiva no fim da folha, separada do salvar. */}
            {form.id ? (
              <div className="border-t border-line pt-4 dark:border-[#1f262b]">
                <Botao variante="perigo" className="w-full py-3.5 text-base" onClick={pedirExclusao}>
                  <Trash className="size-5" aria-hidden="true" />
                  Excluir dia de campo
                </Botao>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <PopConfirm
        aberto={excluindo !== null}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir dia de campo"
        descricao={
          excluindo
            ? `${excluindo.local} sai da programação e não aparece mais na escala.`
            : ''
        }
        aoConfirmar={() => {
          if (excluindo) remover(excluindo.id)
          setExcluindo(null)
        }}
      />

      {/* Barra fixa acima da Bottom Nav: novo dia de campo em largura total. */}
      <BarraFixa>
        <Botao
          variante="primario"
          aria-label="Novo dia de campo"
          className="w-full py-3.5 text-base"
          onClick={() => abrir(vazio())}
        >
          <Plus className="size-5" aria-hidden="true" />
          Novo dia de campo
        </Botao>
      </BarraFixa>
    </div>
  )
}
