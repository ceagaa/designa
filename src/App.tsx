import type { AbaNav, ConfigEscala, Estado, RegistroMes, Tela, Usuario } from './lib/dominio'
import { pertenceAoSetor } from './lib/dominio'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from './components/AppHeader'
import type { Notificacao } from './components/SinoNotificacoes'
import BottomNav from './components/BottomNav'
import Toast from './components/Toast'
import type { Aviso, TipoToast } from './components/Toast'
import ConfigCampos, { ConfigGeracao, ConfigRegras } from './components/ConfigCampos'
import {
  TelaAjustes,
  TelaConta,
  TelaDepartamentos,
  TelaNotificacoes,
} from './components/Configuracoes'
import EscalaCard from './components/EscalaCard'
import Locais from './components/Locais'
import ResumoDesignacao from './components/ResumoDesignacao'
import Splash from './components/Splash'
import TabelaEscala from './components/TabelaEscala'
import TelaAvi from './components/TelaAvi'
import TelaAviPublica from './components/TelaAviPublica'
import TelaConvite from './components/TelaConvite'
import TelaDesignacoes from './components/TelaDesignacoes'
import TelaEscalaPublica from './components/TelaEscalaPublica'
import TelaLegal from './components/TelaLegal'
import TelaLogin from './components/TelaLogin'
import TelaPessoas from './components/TelaPessoas'
import TelaPerfil from './components/TelaPerfil'
import TelaTpl from './components/TelaTpl'
import TelaTplPublica from './components/TelaTplPublica'
import TelaVer from './components/TelaVer'
import { compartilharPagina, lerHashVer } from './lib/compartilhamento'
import type { TipoLegal } from './lib/legais'
import { chaveMes, ocorrenciasDoMes, nomeMes } from './lib/datas'
import { estadoInicial, registroDe } from './lib/estadoInicial'
import { gerarEscalaDoMes, proximoMes } from './lib/gerador'
import { designarDia } from './lib/rodizio'
import { Erro401, carregarEstado, salvarEstado } from './lib/api'
import { atualizarCongregacao, sair as sairAuth, sessaoAtual } from './lib/authApi'
import { baixarPdf } from './lib/export'

type StatusId = 'carregando' | 'salvando' | 'sincronizado' | 'local' | 'erro'

/** Rotas públicas (não exigem sessão): convite, escala por slug e páginas legais. */
type RotaPublica =
  | { tipo: 'convite'; token: string }
  | { tipo: 'tpl'; slug: string }
  | { tipo: 'escala'; slug: string; setor: 'CAMPO' | 'AUDIO_VIDEO' }
  | { tipo: 'legal'; documento: TipoLegal }
  | null

function lerRotaPublica(): RotaPublica {
  const caminho = window.location.pathname
  if (caminho.startsWith('/aceitar-convite')) {
    const token = new URLSearchParams(window.location.search).get('token') ?? ''
    return token ? { tipo: 'convite', token } : null
  }
  // Páginas legais do consent screen do Google: endereço fixo e sem login.
  if (caminho.startsWith('/privacidade')) return { tipo: 'legal', documento: 'privacidade' }
  if (caminho.startsWith('/termos')) return { tipo: 'legal', documento: 'termos' }
  const escala = caminho.match(/^\/escala\/([^/]+)\/([^/]+)\/?$/)
  if (escala) {
    const slug = decodeURIComponent(escala[1])
    const setor = escala[2].toUpperCase()
    if (setor === 'CAMPO') return { tipo: 'escala', slug, setor: 'CAMPO' }
    if (setor === 'AVI' || setor === 'AUDIO_VIDEO' || setor === 'AUDIO-VIDEO') {
      return { tipo: 'escala', slug, setor: 'AUDIO_VIDEO' }
    }
    if (setor === 'TPL') return { tipo: 'tpl', slug }
    return null
  }
  const casamento = caminho.match(/^\/tpl\/([^/]+)\/?$/)
  if (casamento) return { tipo: 'tpl', slug: decodeURIComponent(casamento[1]) }
  return null
}

/**
 * Pode mexer no estado da congregação (voluntários e escala).
 * Todo membro com conta pode: quem entrou por convite gerencia os voluntários
 * e a configuração do próprio departamento. Espelha `podeGerenciarEstado`.
 */
function permiteEstado(usuario: Usuario | null): boolean {
  return Boolean(usuario && (usuario.papel === 'ADMIN' || usuario.setor !== null))
}

/** Pode abrir a tela e a escala do setor Campo. */
function permiteCampo(usuario: Usuario | null): boolean {
  return Boolean(usuario && (usuario.papel === 'ADMIN' || usuario.setor === 'CAMPO'))
}

function telaInicialPara(_usuario: Usuario): Tela {
  return 'designacoes'
}

/** Aba inferior ativa para cada tela. */
const ABA_DA_TELA: Record<Tela, AbaNav> = {
  designacoes: 'designacoes',
  campo: 'designacoes',
  montagem: 'designacoes',
  avi: 'designacoes',
  tpl: 'designacoes',
  pessoas: 'pessoas',
  perfil: 'ajustes',
  ajustes: 'ajustes',
  ajustesDepartamentos: 'ajustes',
  ajustesConta: 'ajustes',
  ajustesNotificacoes: 'ajustes',
  ajustesCampo: 'ajustes',
  ajustesCampoRegras: 'ajustes',
  ajustesCampoGeracao: 'ajustes',
  ajustesAvi: 'ajustes',
  ajustesTpl: 'ajustes',
  ajustesTplPontos: 'ajustes',
  ajustesTplLocais: 'ajustes',
  ajustesTplEscala: 'ajustes',
  locais: 'ajustes',
}

/** Rótulo anunciado (sr-only) na troca de aba. */
const TITULO_ABA: Record<AbaNav, string> = {
  designacoes: 'Designações',
  pessoas: 'Voluntários',
  ajustes: 'Configurações',
}

export default function App() {
  const [estado, setEstado] = useState<Estado>(estadoInicial)
  const [pronto, setPronto] = useState(false)
  const [splash, setSplash] = useState<'ativo' | 'saindo' | null>('ativo')
  const [status, setStatus] = useState<StatusId>('carregando')
  const [tela, setTela] = useState<Tela>('designacoes')
  const [ano, setAno] = useState(() => new Date().getFullYear())
  const [mes, setMes] = useState(() => new Date().getMonth())
  const [manterManuais, setManterManuais] = useState(true)
  const [tabelaAberta, setTabelaAberta] = useState(false)
  const [pdfOcupado, setPdfOcupado] = useState(false)
  const [aviso, setAviso] = useState<Aviso>(null)
  const [payloadVer, setPayloadVer] = useState<string | null>(() => lerHashVer())
  const [rota, setRota] = useState<RotaPublica>(() => lerRotaPublica())
  const [sessao, setSessao] = useState<'verificando' | 'sem' | 'ok'>('verificando')
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  /** Pilha de telas visitadas: o "voltar" do cabeçalho retorna à anterior. */
  const [pilha, setPilha] = useState<Tela[]>([])
  /** Transição empilhada: 'entra' desliza a nova tela por cima da anterior. */
  const [transicao, setTransicao] = useState<'entra' | null>(null)
  /**
   * "Fantasma" da tela que está saindo no voltar: cópia visual (sem efeitos)
   * deslizada para a direita, revelando a tela anterior por baixo.
   */
  const [fantasma, setFantasma] = useState<{ html: string; padding: string } | null>(null)
  const telasRef = useRef<HTMLDivElement>(null)
  const timerTransicao = useRef<number | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const inicioSplash = useRef(0)
  const filaDeGravacao = useRef<Promise<void>>(Promise.resolve())
  /** "Voltar" do editor "Ajustar escala" (AVI/TPL), registrado pela tela de setor. */
  const voltarAjuste = useRef<(() => void) | null>(null)
  const aoRegistrarVoltarAjuste = useCallback((aoVoltar: (() => void) | null) => {
    voltarAjuste.current = aoVoltar
  }, [])

  /** Mostra um toast (sucesso por padrão; remoção e erro nos casos da seção 9). */
  const ehHomeDesignacoes = !tabelaAberta && tela === 'designacoes'

  /**
   * Respiro interno por tela, alinhado ao `<main>` de cada print de referência
   * (as telas sem print mantêm o padrão `px-4 pt-6`). Estrutura/espacamento é
   * decisão global: vale no tema claro e no escuro.
   */
  const PADDING_POR_TELA: Partial<Record<Tela, string>> = {
    ajustes: 'px-4 pt-4 pb-28',
    ajustesDepartamentos: 'px-4 pt-4 pb-28',
    ajustesConta: 'px-4 pt-4 pb-28',
    ajustesNotificacoes: 'px-4 pt-4 pb-28',
    perfil: 'px-5 pt-0 pb-24',
    campo: 'px-4 pt-4 pb-40',
    tpl: 'px-4 pt-4 pb-40',
    pessoas: 'px-4 pt-3 pb-36',
  }

  /** Respiro corrente; também posiciona o "fantasma" da tela que sai no voltar. */
  const paddingTela = tabelaAberta
    ? 'px-4 pb-10 pt-6'
    : (PADDING_POR_TELA[tela] ??
      `${
        ['campo', 'montagem', 'pessoas', 'avi', 'tpl', 'locais', 'ajustesTplPontos', 'ajustesTplLocais', 'ajustesTplEscala'].includes(tela)
          // Telas com barra fixa acima da Bottom Nav precisam de respiro.
          ? 'pb-40'
          : 'pb-28'
      } ${ehHomeDesignacoes ? 'px-5 pt-4 dark:bg-[#0B0F12]' : 'px-4 pt-6'}`)

  function avisar(texto: string, tipo: TipoToast = 'sucesso') {
    setAviso({ texto, tipo })
  }

  const fecharAviso = useCallback(() => setAviso(null), [])

  /** Encerra a animação de navegação (evita transform "pendurado"). */
  function agendarFimTransicao() {
    if (timerTransicao.current !== null) window.clearTimeout(timerTransicao.current)
    timerTransicao.current = window.setTimeout(() => {
      setTransicao(null)
      setFantasma(null)
      timerTransicao.current = null
    }, 360)
  }

  /** Navega para uma tela nova, guardando a atual na pilha do voltar. */
  function irPara(nova: Tela) {
    setFantasma(null)
    setPilha((atual) => [...atual, tela])
    setTela(nova)
    setTransicao('entra')
    agendarFimTransicao()
  }

  /** Volta para a tela anterior (ou para a raiz da área logada). */
  function voltar() {
    // A tela atual vira um "fantasma" visual que desliza para a direita,
    // revelando a anterior por baixo (sem reexecutar os efeitos da tela).
    const html = telasRef.current?.innerHTML.replace(/\sid="[^"]*"/g, '') ?? null
    if (html !== null) {
      setFantasma({ html, padding: paddingTela })
    }
    if (pilha.length > 0) {
      setTela(pilha[pilha.length - 1])
      setPilha(pilha.slice(0, -1))
    } else {
      setTela('designacoes')
    }
    setTransicao(null)
    agendarFimTransicao()
  }

  /** Abre uma tela raiz (login, splash, troca de aba) sem pilha. */
  function iniciarEm(nova: Tela) {
    setFantasma(null)
    setPilha([])
    setTela(nova)
    setTransicao('entra')
    agendarFimTransicao()
  }

  useEffect(
    () => () => {
      if (timerTransicao.current !== null) window.clearTimeout(timerTransicao.current)
    },
    [],
  )

  function persistirEstado(estadoParaSalvar: Estado): Promise<void> {
    const gravacao = filaDeGravacao.current
      .catch(() => undefined)
      .then(() => salvarEstado(estadoParaSalvar))
      .then(() => undefined)
    filaDeGravacao.current = gravacao.catch(() => undefined)
    return gravacao
  }

  const { dirigentes, config_campos: campos, escalas } = estado
  const config = escalas._config
  const chave = chaveMes(ano, mes)
  const registro = registroDe(escalas, chave)
  const podeGerenciarCampo = permiteCampo(usuario)
  /** A escala do Campo só enxerga quem trabalha no Campo. */
  const voluntariosCampo = useMemo(
    () => dirigentes.filter((d) => pertenceAoSetor(d, 'CAMPO')),
    [dirigentes],
  )

  const todasOcorrencias = useMemo(
    () => ocorrenciasDoMes(ano, mes, campos, config),
    [ano, mes, campos, config],
  )
  const ocorrencias = useMemo(
    () => todasOcorrencias.filter((ocorrencia) => !registro.removidas?.[ocorrencia.key]),
    [todasOcorrencias, registro.removidas],
  )

  const efetivas = useMemo(() => {
    const base = { ...(registro.auto ?? {}) }
    for (const [k, v] of Object.entries(registro.manuais ?? {})) base[k] = v
    return base
  }, [registro])

  const efetivasAjudante = useMemo(() => {
    const base = { ...(registro.autoAjudante ?? {}) }
    for (const [k, v] of Object.entries(registro.manuaisAjudante ?? {})) base[k] = v
    return base
  }, [registro])

  const designados = ocorrencias.filter((o) => efetivas[o.key]).length
  const removidos = todasOcorrencias.filter((o) => registro.removidas?.[o.key]).length
  const gerado = Boolean(registro.geradoEm)
  const pronta =
    gerado &&
    todasOcorrencias.length > 0 &&
    (removidos > 0 || designados + removidos === todasOcorrencias.length)

  const proximo = useMemo(() => proximoMes(ano, mes), [ano, mes])
  const proximoPronto = registroDe(escalas, proximo.chave).geradoEm != null

  function encerrarLocal() {
    setUsuario(null)
    setSessao('sem')
    setPronto(false)
    setStatus('carregando')
    iniciarEm('designacoes')
  }

  async function tentarSincronizar() {
    setStatus('salvando')
    try {
      await persistirEstado(estado)
      setStatus('sincronizado')
    } catch (falha) {
      if (falha instanceof Erro401) {
        encerrarLocal()
        return
      }
      setStatus('erro')
    }
  }

  function montarNotificacoes(): Notificacao[] {
    const lista: Notificacao[] = []
    const pendentes = ocorrencias.length - designados

    if (status === 'erro') {
      lista.push({
        id: 'sync-erro',
        titulo: 'Sem sincronização',
        detalhe: 'Toque para tentar gravar na nuvem',
        tom: 'alerta',
        aoClicar: () => void tentarSincronizar(),
      })
    } else if (status === 'local') {
      lista.push({
        id: 'sync-local',
        titulo: 'Salvo neste aparelho',
        detalhe: 'Sem conexão com a nuvem no momento',
        tom: 'neutro',
      })
    }

    if (!voluntariosCampo.length) {
      lista.push({
        id: 'sem-dirigentes',
        titulo: 'Nenhum voluntário do Campo cadastrado',
        detalhe: 'Cadastre os voluntários do Campo para gerar a escala',
        tom: 'alerta',
        aoClicar: () => irPara('pessoas'),
      })
    } else if (!campos.length) {
      lista.push({
        id: 'sem-campos',
        titulo: 'Sem dias de campo',
        detalhe: 'Configure dia, horário e ponto de encontro',
        tom: 'alerta',
        aoClicar: () => irPara('locais'),
      })
    } else if (ocorrencias.length && pendentes > 0 && !pronta) {
      lista.push({
        id: `pend-${chave}`,
        titulo: `${pendentes} de ${ocorrencias.length} dias sem designação`,
        detalhe: `Monte a escala de ${nomeMes(mes)}`,
        tom: 'alerta',
        aoClicar: () => setTabelaAberta(true),
      })
    } else if (pronta) {
      lista.push({
        id: `pronta-${chave}`,
        titulo: `Designação de ${nomeMes(mes)} pronta`,
        detalhe: 'Todos os dias com voluntário',
        tom: 'sucesso',
        aoClicar: () => irPara('campo'),
      })
    }

    if (proximoPronto) {
      lista.push({
        id: `prox-${proximo.chave}`,
        titulo: `Escala de ${nomeMes(proximo.mes)} pronta`,
        detalhe: 'Abra para conferir o próximo mês',
        tom: 'sucesso',
        aoClicar: () => {
          setAno(proximo.ano)
          setMes(proximo.mes)
        },
      })
    }

    return lista
  }

  useEffect(() => {
    inicioSplash.current = Date.now()
    let vivo = true
    sessaoAtual()
      .then((novoUsuario) => {
        if (!vivo) return
        if (novoUsuario) {
          setUsuario(novoUsuario)
          iniciarEm(telaInicialPara(novoUsuario))
          setSessao('ok')
        } else {
          setSessao('sem')
        }
      })
      .catch(() => {
        if (vivo) setSessao('sem')
      })
    return () => {
      vivo = false
    }
  }, [])

  // Carrega o estado (voluntários + escala) com sessão válida.
  useEffect(() => {
    if (sessao !== 'ok' || !usuario || !permiteEstado(usuario)) return undefined
    let vivo = true
    carregarEstado()
      .then(({ estado: carregado, origem }) => {
        if (!vivo) return
        setEstado(carregado)
        setPronto(true)
        setStatus(origem === 'nuvem' ? 'sincronizado' : 'local')
      })
      .catch((falha: unknown) => {
        if (falha instanceof Erro401 && vivo) encerrarLocal()
      })
    return () => {
      vivo = false
    }
    // EncerrarLocal é estável por sessão.
  }, [sessao, usuario])

  const sessaoResolvida = sessao !== 'verificando'
  const prontoParaSair =
    sessaoResolvida && (sessao !== 'ok' || pronto || !permiteEstado(usuario))

  useEffect(() => {
    if (!prontoParaSair || splash !== 'ativo') return undefined
    // Splash some em ~2s no total: 1500ms de espera + 500ms de saída (600ms
    // com movimento reduzido). O timer só conta depois que a tela inicial
    // está pronta (`prontoParaSair`): se o carregamento passar de 2s, o
    // splash fica até terminar — nunca revela uma tela pela metade.
    const reduzido =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duracao = reduzido ? 600 : 1500
    const restante = Math.max(0, duracao - (Date.now() - inicioSplash.current))
    const saida = setTimeout(() => {
      setSplash('saindo')
      setTimeout(() => setSplash(null), 500)
    }, restante)
    return () => clearTimeout(saida)
  }, [prontoParaSair, splash])

  useEffect(() => {
    const aoMudarHash = () => setPayloadVer(lerHashVer())
    window.addEventListener('hashchange', aoMudarHash)
    return () => window.removeEventListener('hashchange', aoMudarHash)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [tela])

  useEffect(() => {
    if (!pronto || sessao !== 'ok' || !permiteEstado(usuario)) return undefined
    const timer = setTimeout(async () => {
      setStatus('salvando')
      try {
        await persistirEstado(estado)
        setStatus('sincronizado')
      } catch (falha) {
        if (falha instanceof Erro401) {
          encerrarLocal()
          return
        }
        setStatus('erro')
      }
    }, 800)
    return () => clearTimeout(timer)
    // EncerrarLocal é estável por sessão.
  }, [estado, pronto, sessao, usuario])

  function atualizar(fn: (estado: Estado) => Estado) {
    setEstado((atual) => fn(atual))
  }

  function alterarRegistro(chaveDoMes: string, novoRegistro: RegistroMes) {
    atualizar((e) => ({ ...e, escalas: { ...e.escalas, [chaveDoMes]: novoRegistro } as Estado['escalas'] }))
  }

  function gerar() {
    const manuais = manterManuais ? (registro.manuais ?? {}) : {}
    const manuaisAjudante = manterManuais ? (registro.manuaisAjudante ?? {}) : {}
    const atualizado: Estado = {
      ...estado,
      escalas: {
        ...estado.escalas,
        [chave]: { ...registro, manuais, manuaisAjudante },
      } as Estado['escalas'],
    }
    setEstado(gerarEscalaDoMes(atualizado, chave, { forcar: true }))
    avisar(
      ocorrencias.length
        ? `Designação de ${nomeMes(mes)} de ${ano} gerada.`
        : 'Nenhum dia de campo neste mês.',
    )
  }

  /** Aplica o mesmo valor a várias ocorrências (linha agrupada de dia fixo). */
  function alterarDesignacoesLote(chaves: string[], valor: string) {
    const auto = registro.auto ?? {}
    const manuais = { ...(registro.manuais ?? {}) }

    for (const key of chaves) {
      if (valor === '') {
        if (auto[key]) manuais[key] = ''
        else delete manuais[key]
      } else if (valor === auto[key]) {
        delete manuais[key]
      } else {
        manuais[key] = valor
      }
    }

    alterarRegistro(chave, { ...registro, manuais })
  }

  function alterarAjudantesLote(chaves: string[], valor: string) {
    const auto = registro.autoAjudante ?? {}
    const manuaisAjudante = { ...(registro.manuaisAjudante ?? {}) }

    for (const key of chaves) {
      if (valor === '') {
        if (auto[key]) manuaisAjudante[key] = ''
        else delete manuaisAjudante[key]
      } else if (valor === auto[key]) {
        delete manuaisAjudante[key]
      } else {
        manuaisAjudante[key] = valor
      }
    }

    alterarRegistro(chave, { ...registro, manuaisAjudante })
  }

  async function limparDesignacao() {
    const registroLimpo: RegistroMes = {
      auto: {},
      manuais: {},
      removidas: registro.removidas ?? {},
      autoAjudante: {},
      manuaisAjudante: {},
      limpa: true,
    }
    const novoEstado: Estado = {
      ...estado,
      escalas: { ...estado.escalas, [chave]: registroLimpo } as Estado['escalas'],
    }
    setEstado(novoEstado)
    setStatus('salvando')
    try {
      await persistirEstado(novoEstado)
      setStatus('sincronizado')
      avisar(`Designação de ${nomeMes(mes)} de ${ano} limpa.`, 'remocao')
    } catch (falha) {
      if (falha instanceof Erro401) {
        encerrarLocal()
        return
      }
      setStatus('erro')
      avisar('A escala foi limpa neste aparelho, mas não foi possível salvar na nuvem.', 'erro')
    }
  }

  function alternarRemocaoDia(chaveOcorrencia: string, remover: boolean) {
    const removidas = { ...(registro.removidas ?? {}) }
    if (remover) {
      removidas[chaveOcorrencia] = true
      alterarRegistro(chave, { ...registro, removidas })
      return
    }

    // Restaurando: o dia volta designado (não zerado/pendência).
    delete removidas[chaveOcorrencia]
    const auto = { ...(registro.auto ?? {}) }
    const autoAjudante = { ...(registro.autoAjudante ?? {}) }
    if (!efetivas[chaveOcorrencia]) {
      const ocorrencia = ocorrencias.find((o) => o.key === chaveOcorrencia)
      if (ocorrencia) {
        // Conta o que já foi designado no mês (incluindo esta, ainda não removida
        // no `efetivas`) para calibrar rodízio, folga e limite do escolhido.
        const existentes = { ...efetivas }
        delete existentes[chaveOcorrencia]
        const existentesAjudante = { ...efetivasAjudante }
        delete existentesAjudante[chaveOcorrencia]
        const resultado = designarDia({
          dirigentes: voluntariosCampo,
          ocorrencia,
          // Inclui o dia restaurado: a capacidade mensal de cada um é contada
          // sobre todos os dias de campo do mês, não só os ativos.
          todasOcorrencias,
          existentes,
          existentesAjudante,
          semente: chave,
          fixa: config.designacao_fixa === true,
          regras: {
            evitarConsecutivos: config.evitar_consecutivos,
            equilibrarFds: config.equilibrar_fds,
            limiteMensal: config.limite_mensal,
          },
        })
        if (resultado.dirigente) auto[chaveOcorrencia] = resultado.dirigente
        if (resultado.ajudante) autoAjudante[chaveOcorrencia] = resultado.ajudante
      }
    }

    // Um ajuste manual "em branco" pendente não deve sobrescrever o dia restaurado.
    const manuais = { ...(registro.manuais ?? {}) }
    if (manuais[chaveOcorrencia] === '') delete manuais[chaveOcorrencia]
    const manuaisAjudante = { ...(registro.manuaisAjudante ?? {}) }
    if (manuaisAjudante[chaveOcorrencia] === '') delete manuaisAjudante[chaveOcorrencia]

    alterarRegistro(chave, {
      ...registro,
      removidas,
      auto,
      autoAjudante,
      manuais,
      manuaisAjudante,
    })
  }

  function limparManuais() {
    alterarRegistro(chave, { ...registro, manuais: {}, manuaisAjudante: {} })
    avisar('Ajustes manuais removidos: a escala voltou ao rodízio automático.', 'remocao')
  }

  async function compartilharLink() {
    try {
      if (!ocorrencias.some((oc) => efetivas[oc.key])) {
        avisar('Designe pelo menos um voluntário antes de compartilhar o link.', 'erro')
        return
      }
      const slug = usuario?.congregacao.slug
      if (!slug) {
        avisar('Não foi possível identificar o link público do Campo.', 'erro')
        return
      }
      const url = `${window.location.origin}/escala/${encodeURIComponent(slug)}/CAMPO?mes=${encodeURIComponent(chave)}`
      const resultado = await compartilharPagina(
        url,
        `Escala de ${nomeMes(mes)} de ${ano}`,
        'Compartilhar escala de campo',
      )
      if (resultado === 'compartilhado') avisar('Escala compartilhada.')
      else if (resultado === 'copiado') avisar('Link da escala copiado.')
      else if (resultado === 'falhou') avisar('Não foi possível compartilhar o link.', 'erro')
    } catch {
      avisar('Não foi possível compartilhar o link.', 'erro')
    }
  }

  async function baixarPdfPronto() {
    if (!gerado || !cardRef.current || pdfOcupado) return
    setPdfOcupado(true)
    try {
      await baixarPdf(cardRef.current, chave)
      avisar('PDF baixado.')
    } catch {
      avisar('Não foi possível gerar o PDF.', 'erro')
    } finally {
      setPdfOcupado(false)
    }
  }

  function aoEntrar(novoUsuario: Usuario) {
    setUsuario(novoUsuario)
    iniciarEm(telaInicialPara(novoUsuario))
    setSessao('ok')
    setRota(null)
    window.history.replaceState(null, '', '/')
  }

  async function aoSair() {
    await sairAuth()
    encerrarLocal()
    avisar('Sessão encerrada.')
  }

  const ehRotaPublica = rota !== null || payloadVer !== null
  const abasDisponiveis: AbaNav[] = !usuario
    ? []
    : usuario.papel === 'ADMIN'
      ? ['designacoes', 'pessoas', 'ajustes']
      : usuario.setor
        ? // Convidado por link: vê o próprio departamento, os voluntários e a
          // configuração dele (as seções de admin continuam escondidas).
          ['designacoes', 'pessoas', 'ajustes']
        : ['designacoes']

  const abaNav: AbaNav = ABA_DA_TELA[tela] ?? 'designacoes'
  const [anuncio, setAnuncio] = useState('')
  const tituloHeader =
    tela === 'designacoes'
      ? 'Designações'
      : tela === 'campo'
        ? 'Saídas de Campo'
        : tela === 'montagem'
          ? 'Montar designação'
          : tela === 'avi'
            ? 'Áudio, Vídeo e Indicadores'
            : tela === 'tpl'
              ? 'Testemunho Público Local'
              : tela === 'pessoas'
                ? 'Voluntários'
                : tela === 'perfil'
                  ? 'Meu perfil'
                  : tela === 'ajustes'
                    ? 'Configurações'
                    : tela === 'ajustesDepartamentos'
                      ? 'Departamentos'
                      : tela === 'ajustesConta'
                        ? 'Conta'
                        : tela === 'ajustesNotificacoes'
                          ? 'Notificações'
                          : tela === 'ajustesCampo'
                            ? 'Configurações · Campo'
                            : tela === 'ajustesCampoRegras'
                              ? 'Regras do Rodízio'
                              : tela === 'ajustesCampoGeracao'
                                ? 'Geração automática'
                                : tela === 'ajustesAvi'
                                  ? 'Configurações · AVI'
                                  : tela === 'ajustesTpl'
                                    ? 'Configurações · TPL'
                                    : tela === 'ajustesTplPontos'
                                      ? 'Pontos de apoio'
                                      : tela === 'ajustesTplLocais'
                                        ? 'Locais'
                                        : tela === 'ajustesTplEscala'
                                          ? 'Escala'
                                          : tela === 'locais'
                                            ? 'Locais de campo'
                                            : 'Designações'

  const aoVoltarHeader =
    tela === 'avi' || tela === 'tpl'
      ? () => (voltarAjuste.current ? voltarAjuste.current() : voltar())
      : pilha.length > 0
        ? voltar
        : undefined

  /**
   * Gestão de voltar pela borda esquerda (iOS): arrasto iniciado na borda e
   * puxado para a direita retorna à tela anterior. O ref guarda a ação de
   * voltar vigente (fechar a tabela completa ou o voltar do cabeçalho).
   */
  const aoVoltarGesto = useRef<(() => void) | null>(null)
  useEffect(() => {
    aoVoltarGesto.current = tabelaAberta ? () => setTabelaAberta(false) : (aoVoltarHeader ?? null)
  })

  useEffect(() => {
    let inicio: { x: number; y: number } | null = null

    const aoIniciar = (evento: PointerEvent) => {
      // Só a partir da borda esquerda e sem folha/modal aberto.
      if (evento.clientX > 16 || document.querySelector('dialog[open]')) {
        inicio = null
        return
      }
      if (!aoVoltarGesto.current) return
      inicio = { x: evento.clientX, y: evento.clientY }
    }

    const aoEncerrar = (evento: PointerEvent) => {
      const comeco = inicio
      inicio = null
      if (!comeco || !aoVoltarGesto.current) return
      const deltaX = evento.clientX - comeco.x
      const deltaY = Math.abs(evento.clientY - comeco.y)
      if (deltaX >= 70 && deltaY < 60) aoVoltarGesto.current()
    }

    const aoCancelar = () => {
      inicio = null
    }

    window.addEventListener('pointerdown', aoIniciar, { passive: true })
    window.addEventListener('pointerup', aoEncerrar, { passive: true })
    window.addEventListener('pointercancel', aoCancelar, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', aoIniciar)
      window.removeEventListener('pointerup', aoEncerrar)
      window.removeEventListener('pointercancel', aoCancelar)
    }
  }, [])

  /** Atualiza um trecho da configuração da escala (páginas de config do Campo). */
  const alterarConfigCampo = (patch: Partial<ConfigEscala>) =>
    atualizar((e) => ({
      ...e,
      escalas: { ...e.escalas, _config: { ...e.escalas._config, ...patch } },
    }))

  /** Abre a tela de Locais a partir de Configurações · Campo. */
  const abrirLocaisCampo = () => {
    irPara('locais')
  }

  if (payloadVer) {
    return (
      <div className="min-h-svh">
        <TelaVer payload={payloadVer} />
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  if (rota?.tipo === 'convite') {
    return (
      <div className="min-h-svh">
        <TelaConvite token={rota.token} aoEntrar={aoEntrar} />
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  if (rota?.tipo === 'legal') {
    return (
      <div className="min-h-svh">
        <TelaLegal tipo={rota.documento} />
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  if (rota?.tipo === 'tpl') {
    return (
      <div className="min-h-svh">
        <TelaTplPublica slug={rota.slug} />
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  if (rota?.tipo === 'escala') {
    return (
      <div className="min-h-svh">
        {rota.setor === 'CAMPO' ? (
          <TelaEscalaPublica slug={rota.slug} />
        ) : (
          <TelaAviPublica slug={rota.slug} />
        )}
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  if (sessao === 'verificando') {
    return (
      <div className="min-h-svh">
        {splash ? <Splash saindo={splash === 'saindo'} /> : null}
      </div>
    )
  }

  if (sessao === 'sem' || !usuario) {
    return (
      <div className="min-h-svh">
        {splash ? <Splash saindo={splash === 'saindo'} /> : null}
        <TelaLogin aoEntrar={aoEntrar} />
        <Toast aviso={aviso} aoFechar={fecharAviso} />
      </div>
    )
  }

  return (
    <div className="min-h-svh dark:bg-[#0B0F12]">
      {splash && !ehRotaPublica ? <Splash saindo={splash === 'saindo'} /> : null}

      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>

      <AppHeader
        titulo={tabelaAberta ? 'Tabela completa' : tituloHeader}
        compacto={
          !tabelaAberta &&
          [
            'designacoes',
            'campo',
            'montagem',
            'pessoas',
            'perfil',
            'ajustesConta',
            'ajustesNotificacoes',
            'avi',
            'tpl',
          ].includes(tela)
        }
        notificacoes={
          // A leitura de ref (filaDeGravacao) só acontece no clique, em handler
          // assíncrono, nunca durante o render.
          // oxlint-disable-next-line react/refs
          !tabelaAberta && podeGerenciarCampo ? montarNotificacoes() : []
        }
        aoVoltar={tabelaAberta ? () => setTabelaAberta(false) : aoVoltarHeader}
        tituloDestaque={ehHomeDesignacoes}
        nomeUsuario={usuario?.nome ?? ''}
        aoAbrirPerfil={usuario ? () => irPara('perfil') : undefined}
        aoSair={usuario ? aoSair : undefined}
      />

      <main
        id="conteudo"
        tabIndex={-1}
        className={`mx-auto w-full bg-fundo relative overflow-hidden ${
          tabelaAberta ? 'max-w-6xl' : 'max-w-[640px]'
        } ${paddingTela}`}
      >
        <h2 className="sr-only">{tabelaAberta ? 'Tabela completa' : tituloHeader}</h2>
        {/* Anúncio sr-only da troca de aba (a11y de SPA, seção 5).
            Em <div> para não colidir com as regiões <p aria-live> das tabelas. */}
        <div aria-live="polite" className="sr-only">
          {anuncio}
        </div>
        {tabelaAberta ? (
          <TabelaEscala
            ano={ano}
            mes={mes}
            config={config}
            dirigentes={voluntariosCampo}
            campos={campos}
            ocorrencias={todasOcorrencias}
            ocorrenciasAtivas={ocorrencias}
            registro={registro}
            efetivas={efetivas}
            manterManuais={manterManuais}
            aoAlterarManter={setManterManuais}
            aoAlterarDesignacao={alterarDesignacoesLote}
            aoAlterarAjudante={alterarAjudantesLote}
            aoAlternarRemocao={alternarRemocaoDia}
            efetivasAjudante={efetivasAjudante}
            aoLimparManuais={limparManuais}
            aoConfigurar={() => {
              setTabelaAberta(false)
              irPara('locais')
            }}
            aoCadastrar={() => {
              setTabelaAberta(false)
              irPara('pessoas')
            }}
            cardRef={cardRef}
          />
        ) : (
          <div
            ref={telasRef}
            className={transicao === 'entra' ? 'tela-entra' : undefined}
            onAnimationEnd={() => setTransicao(null)}
          >
        {tela === 'designacoes' && usuario ? (
          <TelaDesignacoes
            usuario={usuario}
            estado={estado}
            ano={ano}
            mes={mes}
            aoAbrir={irPara}
          />
        ) : null}

        {tela === 'campo' && podeGerenciarCampo ? (
          <ResumoDesignacao
            ano={ano}
            mes={mes}
            aoMudarData={(novoAno, novoMes) => {
              setAno(novoAno)
              setMes(novoMes)
            }}
            ocorrencias={ocorrencias}
            efetivas={efetivas}
            efetivasAjudante={efetivasAjudante}
            dirigentes={voluntariosCampo}
            campos={campos}
            pronta={pronta}
            gerado={gerado}
            aoMontar={() => setTabelaAberta(true)}
            aoGerar={gerar}
            aoLimparDesignacao={limparDesignacao}
            aoBaixarPdf={baixarPdfPronto}
            pdfOcupado={pdfOcupado}
            aoCompartilharLink={compartilharLink}
            aoConfigurar={() => {
              irPara('locais')
            }}
            aoCadastrar={() => irPara('pessoas')}
          />
        ) : null}

        {tela === 'pessoas' && usuario ? (
          <TelaPessoas
            usuario={usuario}
            dirigentes={dirigentes}
            campos={campos}
            frequenciaPadrao={config.frequencia_padrao}
            aoAlterar={(lista) => atualizar((e) => ({ ...e, dirigentes: lista }))}
            aoConfigurar={() => {
              irPara('locais')
            }}
            aoAvisar={avisar}
          />
        ) : null}

        {tela === 'locais' ? (
          <Locais
            campos={campos}
            dirigentes={voluntariosCampo}
            aoAlterarCampos={(lista) => atualizar((e) => ({ ...e, config_campos: lista }))}
          />
        ) : null}

        {tela === 'ajustes' && usuario ? (
          <TelaAjustes
            usuario={usuario}
            config={config}
            congregacaoNumero={usuario.congregacao.numero}
            aoIrPara={irPara}
            aoSalvarCongregacao={async (nome, numero) => {
              const atualizado = await atualizarCongregacao({ nome, numero })
              setUsuario(atualizado)
              atualizar((e) => ({
                ...e,
                escalas: {
                  ...e.escalas,
                  _config: { ...e.escalas._config, congregacao: atualizado.congregacao.nome },
                },
              }))
            }}
            aoAvisar={avisar}
          />
        ) : null}

        {tela === 'ajustesDepartamentos' && usuario ? (
          <TelaDepartamentos
            usuario={usuario}
            aoIrParaSetor={(setor) =>
              irPara(
                setor === 'CAMPO'
                  ? 'ajustesCampo'
                  : setor === 'AUDIO_VIDEO'
                    ? 'ajustesAvi'
                    : 'ajustesTpl',
              )
            }
          />
        ) : null}

        {tela === 'ajustesConta' && usuario ? (
          <TelaConta usuario={usuario} aoAvisar={avisar} />
        ) : null}

        {tela === 'ajustesNotificacoes' && usuario ? (
          <TelaNotificacoes aoAvisar={avisar} />
        ) : null}

        {tela === 'perfil' && usuario ? (
          <TelaPerfil usuario={usuario} aoSair={aoSair} />
        ) : null}

        {tela === 'ajustesCampo' ? (
          <ConfigCampos
            aoIrParaLocais={abrirLocaisCampo}
            aoIrParaRegras={() => irPara('ajustesCampoRegras')}
            aoIrParaGeracao={() => irPara('ajustesCampoGeracao')}
          />
        ) : null}

        {tela === 'ajustesCampoRegras' ? (
          <ConfigRegras
            config={config}
            campos={campos}
            aoAlterarConfig={alterarConfigCampo}
            aoIrParaPessoas={() => irPara('pessoas')}
            aoIrParaLocais={abrirLocaisCampo}
          />
        ) : null}

        {tela === 'ajustesCampoGeracao' ? (
          <ConfigGeracao config={config} aoAlterarConfig={alterarConfigCampo} />
        ) : null}

        {tela === 'avi' || tela === 'ajustesAvi' ? (
          <TelaAvi
            modoConfiguracao={tela === 'ajustesAvi'}
            slug={usuario?.congregacao.slug}
            aoAvisar={avisar}
            aoIrParaPessoas={() => irPara('pessoas')}
            aoRegistrarVoltar={aoRegistrarVoltarAjuste}
          />
        ) : null}

        {(tela === 'tpl' ||
          tela === 'ajustesTpl' ||
          tela === 'ajustesTplPontos' ||
          tela === 'ajustesTplLocais' ||
          tela === 'ajustesTplEscala') &&
        usuario ? (
          <TelaTpl
            key={tela === 'tpl' ? 'tpl' : 'ajustesTpl'}
            slug={usuario.congregacao.slug}
            aoAvisar={avisar}
            aoIrParaPessoas={() => irPara('pessoas')}
            aoAbrirConfiguracao={() => irPara('ajustesTpl')}
            aoRegistrarVoltar={aoRegistrarVoltarAjuste}
            modoConfiguracao={tela !== 'tpl'}
            secaoConfig={
              tela === 'ajustesTplPontos'
                ? 'pontos'
                : tela === 'ajustesTplLocais'
                  ? 'locais'
                  : tela === 'ajustesTplEscala'
                    ? 'escala'
                    : null
            }
            aoIrParaSecaoConfig={(secao) =>
              irPara(
                secao === 'pontos'
                  ? 'ajustesTplPontos'
                  : secao === 'locais'
                    ? 'ajustesTplLocais'
                    : 'ajustesTplEscala',
              )
            }
          />
        ) : null}
          </div>
        )}

        {/* Saindo do voltar: a tela anterior desliza para a direita por cima. */}
        {fantasma !== null ? (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-20 overflow-hidden bg-fundo dark:bg-[#0B0F12] ${fantasma.padding}`}
          >
            <div
              className="tela-sai h-full"
              dangerouslySetInnerHTML={{ __html: fantasma.html }}
              onAnimationEnd={() => setFantasma(null)}
            />
          </div>
        ) : null}
      </main>

      {!tabelaAberta ? (
        <BottomNav
          itens={abasDisponiveis}
          aba={abaNav}
          aoMudar={(id) => {
            // Troca de aba volta para a raiz da nova tela (limpa a pilha).
            iniciarEm(id)
            // Troca de aba move o foco para o conteúdo e anuncia a nova tela.
            document.getElementById('conteudo')?.focus({ preventScroll: true })
            setAnuncio(`Tela ${TITULO_ABA[id]}.`)
          }}
        />
      ) : null}

      {!tabelaAberta ? (
        <div
          className="fixed left-[-10000px] top-0 w-[760px] overflow-hidden"
          aria-hidden="true"
        >
          <EscalaCard
            ref={cardRef}
            config={config}
            ocorrencias={ocorrencias}
            dirigentes={voluntariosCampo}
            designacoes={efetivas}
            manuais={registro.manuais ?? {}}
            ajudantes={efetivasAjudante}
            manuaisAjudante={registro.manuaisAjudante ?? {}}
          />
        </div>
      ) : null}

      <Toast aviso={aviso} aoFechar={fecharAviso} />
    </div>
  )
}
