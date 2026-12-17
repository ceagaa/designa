import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.UX_BASE ?? 'http://localhost:5173'
const BASE_API = process.env.UX_API ?? 'http://127.0.0.1:8787'
const DIR = process.env.UX_SHOTS ?? join(tmpdir(), 'opencode', 'ux')
const SUFIXO = Date.now().toString(36)
const EMAIL_TESTE = `ux-${SUFIXO}@exemplo.com`
const CONG_TESTE = `Cong UX ${SUFIXO}`
// O roteiro usa o dia de hoje para o Campo, então roda em qualquer dia da semana.
const HOJE_IDX = new Date().getDay()
const DIA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][HOJE_IDX]
mkdirSync(DIR, { recursive: true })

let ok = 0
let fal = 0
const errosConsole = []
function ck(nome, cond, extra = '') {
  if (cond) {
    ok += 1
    console.log(`OK  - ${nome}`)
  } else {
    fal += 1
    console.log(`FAL - ${nome}${extra ? ' :: ' + String(extra).slice(0, 400) : ''}`)
  }
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  acceptDownloads: true,
  permissions: ['clipboard-read', 'clipboard-write'],
})
// O Edge headless expõe navigator.share, mas não abre a folha de compartilhamento.
// Guardamos a URL compartilhada para conferir o link sem depender do sistema.
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async (dados) => {
      window.__shareDesigna = dados?.url ?? dados?.text ?? ''
    },
  })
})
const page = await context.newPage()
page.on('pageerror', (e) => errosConsole.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() !== 'error') return
  const txt = m.text()
  // O /api/auth/eu responde 401 nas páginas públicas (sem sessão); é esperado.
  if (/401/.test(txt)) return
  // Google Identity Services: origem autorizada no console do Google (configuração
  // de fora do repositório), não bug do app. A presença do botão é conferida à parte.
  const origem = m.location()?.url ?? ''
  if (/GSI_LOGGER/.test(txt) || /accounts\.google\.com/.test(origem)) return
  errosConsole.push('console: ' + txt.slice(0, 200))
})

async function shot(nome) {
  await page.screenshot({ path: `${DIR}/${nome}.png`, fullPage: true })
}

/**
 * Foto do cartão de exportação (mesmo DOM que vira PDF). Ele fica fora da tela
 * em left:-10000px; trazemos para a área visível, fotografamos e restauramos.
 */
async function shotCard(nome) {
  const achou = await page.evaluate(() => {
    for (const card of document.querySelectorAll('.escala-card')) {
      const caixa = card.closest('[class*="-10000px"]')
      if (!caixa) continue
      caixa.setAttribute('data-shot', '1')
      caixa.style.left = '0px'
      caixa.style.zIndex = '60'
      return true
    }
    return false
  })
  ck(`cartao de PDF fotografado (${nome})`, achou)
  if (!achou) return
  await page.waitForTimeout(150)
  await page
    .locator('[class*="-10000px"] .escala-card')
    .first()
    .screenshot({ path: `${DIR}/card-${nome}.png` })
  await page.evaluate(() => {
    const caixa = document.querySelector('[data-shot="1"]')
    if (caixa) {
      caixa.style.left = ''
      caixa.style.zIndex = ''
      caixa.removeAttribute('data-shot')
    }
  })
}

/**
 * Salva a ficha e aguarda o PUT de estado. Quando o voluntário tem AVI, também
 * espera o PUT do setor (aptidões) para não navegar antes da persistência.
 */
async function salvarComEspera({ setor = false } = {}) {
  const esperas = [
    page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().includes('/api/estado'),
      { timeout: 20000 },
    ),
  ]
  if (setor) {
    esperas.push(
      page.waitForResponse(
        (r) => r.request().method() === 'PUT' && r.url().includes('/api/setor/'),
        { timeout: 20000 },
      ),
    )
  }
  const puts = Promise.all(esperas)
  await page.click('button:has-text("Salvar voluntário")')
  await puts
}

/**
 * O editor "Ajustar escala" não tem PDF/Link: sai dele pelo voltar do header e
 * baixa pelo item "Baixar PDF" do menu de ações do resumo do mês.
 */
async function abrirMenuAcoes() {
  await page.locator('button[aria-label="Ações da designação"]').click()
  await page.locator('[role=menu]').waitFor({ timeout: 5000 })
}

async function validarMenuFlutuante(rotulo) {
  const alinhamento = await page.evaluate((nome) => {
    const botao = Array.from(document.querySelectorAll('button')).find(
      (item) => item.getAttribute('aria-label') === nome,
    )
    const nav = document.querySelector('nav[aria-label="Navegação principal"]')
    const ajustes = Array.from(nav?.querySelectorAll('button') ?? []).find((item) =>
      item.textContent?.includes('Ajustes'),
    )
    const circuloAjustes = ajustes?.querySelector('span')
    if (!botao || !nav || !ajustes || !circuloAjustes) return null
    const botaoRect = botao.getBoundingClientRect()
    const ajustesRect = circuloAjustes.getBoundingClientRect()
    return {
      alinhado:
        Math.abs(
          botaoRect.left + botaoRect.width / 2 - (ajustesRect.left + ajustesRect.width / 2),
        ) < 1,
      acima: botaoRect.bottom < nav.getBoundingClientRect().top,
    }
  }, rotulo)
  ck(
    `${rotulo}: botão flutuante acima de Ajustes`,
    Boolean(alinhamento?.alinhado && alinhamento.acima),
    JSON.stringify(alinhamento),
  )

  await page.locator(`button[aria-label="${rotulo}"]`).click()
  await page.locator('[role=menu]').waitFor({ timeout: 5000 })
  ck(
    `${rotulo}: opções abrem em modal inferior`,
    (await page.locator('dialog.folha[aria-labelledby="modal-titulo"]').count()) === 1,
  )
  ck(
    `${rotulo}: título oculto visualmente`,
    Boolean(
      (await page.locator('dialog.folha #modal-titulo').getAttribute('class'))?.includes('sr-only'),
    ),
  )
  await page.locator('dialog.folha[aria-labelledby="modal-titulo"]').dispatchEvent('click')
  await page.locator('[role=menu]').waitFor({ state: 'detached', timeout: 5000 })
}

async function validarSwipeMes(setor) {
  const dica = page.getByText('Deslize para trocar o mês', { exact: true })
  const chaveDica = `designa:dica-swipe-mes:${setor === 'campo' ? 'CAMPO' : 'AUDIO_VIDEO'}`
  await dica.waitFor({ timeout: 8000 })

  const superficieSwipe = page.locator('.swipe-mes-conteudo')
  await superficieSwipe.waitFor({ timeout: 5000 })
  const seletorMes = page.locator('button[aria-label="Mês anterior"]').locator('..')
  const textoMes = seletorMes.locator('p')
  const mesInicial = (await textoMes.innerText()).trim()
  await superficieSwipe.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    clientX: 240,
    clientY: 100,
  })
  await superficieSwipe.dispatchEvent('pointerup', {
    pointerType: 'touch',
    clientX: 170,
    clientY: 102,
  })
  await page.waitForFunction(
    (mesAntes) => {
      const titulo = document.querySelector('button[aria-label="Mês anterior"]')?.parentElement?.querySelector('p')
      return titulo?.textContent?.trim() !== mesAntes
    },
    mesInicial,
    { timeout: 5000 },
  )
  ck(`${setor}: gesto lateral troca o mês`, true)
  await page.locator('[data-swipe-page-overlay]').waitFor({ timeout: 1000 })
  ck(`${setor}: transição sobrepõe a página`, (await page.locator('[data-swipe-page-overlay]').count()) === 1)
  ck(
    `${setor}: primeira visita marca a dica após usar o gesto`,
    (await page.evaluate((chave) => localStorage.getItem(chave), chaveDica)) === '1',
  )
  await dica.waitFor({ state: 'detached', timeout: 5000 })

  const mesSeguinte = await textoMes.innerText()
  await superficieSwipe.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    clientX: 170,
    clientY: 100,
  })
  await superficieSwipe.dispatchEvent('pointerup', {
    pointerType: 'touch',
    clientX: 240,
    clientY: 102,
  })
  await page.waitForFunction(
    (mesAntes) => {
      const titulo = document.querySelector('button[aria-label="Mês anterior"]')?.parentElement?.querySelector('p')
      return titulo?.textContent?.trim() !== mesAntes
    },
    mesSeguinte,
    { timeout: 5000 },
  )
  ck(`${setor}: gesto na direção oposta retrocede o mês`, true)
}

async function validarApresentacaoMenuAcoes(rotulo, exigeLimpar) {
  const itens = await page.locator('[role=menuitem]').evaluateAll((elementos) =>
    elementos.map((item) => ({
      titulo: item.querySelector('span.min-w-0 > span')?.textContent?.trim() ?? '',
      textoVisivel: item.innerText.trim(),
      classeIcone: item.querySelector('span[aria-hidden="true"]')?.className ?? '',
    })),
  )
  ck(
    `${rotulo}: ações mostram somente os títulos`,
    itens.length > 0 && itens.every((item) => item.textoVisivel === item.titulo),
  )
  ck(
    `${rotulo}: ícones azuis e Limpar designação vermelho`,
    itens.length > 0 &&
      itens.every((item) =>
        item.titulo === 'Limpar designação'
          ? item.classeIcone.includes('bg-perigo-fundo') &&
            item.classeIcone.includes('text-perigo-texto')
          : item.classeIcone.includes('bg-primary-100') &&
            item.classeIcone.includes('text-primary-700'),
      ),
  )
  if (exigeLimpar) {
    ck(
      `${rotulo}: Limpar designação aparece por último`,
      itens[itens.length - 1]?.titulo === 'Limpar designação',
    )
  }
}

async function fecharMenuAcoes() {
  // Fecha as ações clicando fora da folha modal.
  await page.locator('dialog.folha[aria-labelledby="modal-titulo"]').dispatchEvent('click')
  await page.locator('[role=menu]').waitFor({ state: 'detached', timeout: 5000 })
}

/** Item do menu de ações (fecha sozinho ao clicar). */
async function acaoMenu(texto) {
  await abrirMenuAcoes()
  await page.locator(`[role=menu] button:has-text("${texto}")`).click()
  await page.locator('[role=menu]').waitFor({ state: 'detached', timeout: 5000 })
}

/**
 * O acesso à lista do mês ("Ver escala completa") vive na folha de ações:
 * clica no item (com o menu já aberto ou reabrindo) e confere o modal.
 */
async function verificarEscalaCompleta(setor, menuAberto) {
  if (menuAberto) {
    await page.locator('[role=menu] button:has-text("Ver escala completa")').click()
  } else {
    await acaoMenu('Ver escala completa')
  }
  const dialogo = page.locator('dialog.folha:has(h2:text-is("Escala completa"))')
  await dialogo.waitFor({ timeout: 10000 })
  ck(`${setor}: escala completa abre pela folha de ações`, true)
  await dialogo.locator('button[aria-label="Fechar"]').click()
  await dialogo.waitFor({ state: 'detached', timeout: 10000 })
}

async function baixarPdfDoResumo(tela, seletorEditor) {
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector(seletorEditor, { state: 'detached', timeout: 20000 })
  await page.locator('button[aria-label="Ações da designação"]').waitFor({ timeout: 20000 })
  const dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null)
  await acaoMenu('Baixar PDF')
  const arquivo = await dl
  ck(`pdf: download da tabela (${tela})`, Boolean(arquivo && arquivo.suggestedFilename().endsWith('.pdf')), arquivo ? arquivo.suggestedFilename() : 'sem download')
}

try {
  // ---------- 1) Marca na tela de login (apos splash) ----------
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 45000 })
  await page.waitForSelector('#lg-email', { state: 'visible', timeout: 20000 })
  ck('login: titulo visual e logotipo', await page.locator('h1 img[src^="/img/LOGOTIPO"]').first().isVisible())
  ck(
    'login: logotipo Designa visivel',
    await page.locator('img[src^="/img/LOGOTIPO"]').first().isVisible(),
  )
  ck('login: sem titulo Designa duplicado', (await page.locator('h1').first().innerText()).trim() === '')
  ck('login: sem referencia a Sao Joao', !(await page.content()).includes('Paraíso'))

  // Botão do Google: obrigatório só quando o Client ID está no .env (sem ele o
  // GIS nem é chamado e o login por e-mail segue normal).
  let clienteGoogle = ''
  try {
    clienteGoogle =
      readFileSync('.env', 'utf8').match(/^VITE_GOOGLE_CLIENT_ID=(.+)$/m)?.[1]?.trim() ?? ''
  } catch {
    /* sem .env: login com Google não configurado */
  }
  if (clienteGoogle) {
    await page
      .waitForSelector('iframe[src*="accounts.google.com"]', { timeout: 15000 })
      .catch(() => {})
    ck(
      'login: botão Continuar com o Google visível',
      (await page.locator('iframe[src*="accounts.google.com"]').count()) > 0,
    )
    // A ordem pedida: primeiro o botão do Google, depois o formulário.
    const googleAntes = await page.evaluate(() => {
      const botao = document.querySelector('iframe[src*="accounts.google.com"]')
      const form = document.querySelector('form')
      if (!botao || !form) return false
      return Boolean(botao.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    ck('login: botão Google antes do formulário', googleAntes)
  }
  await shot('01-login')

  // ---------- 2) Criar conta ----------
  await page.click('button:has-text("Criar conta")')
  await page.fill('#lg-nome', 'Teste UX')
  await page.fill('#lg-email', EMAIL_TESTE)
  await page.fill('#lg-senha', 'senha-teste-123')
  await page.fill('#lg-cong', CONG_TESTE)
  await page.fill('#lg-num', '132599')
  await page.click('button[type="submit"]')
  await page.waitForSelector('text=Setores', { timeout: 30000 })
  await page.waitForLoadState('networkidle')
  ck('home: card Saídas de Campo', (await page.locator('button:has-text("Saídas de Campo")').count()) > 0)
  ck('home: card AVI', (await page.locator('button:has-text("Áudio, Vídeo & Indicadores")').count()) > 0)
  ck('home: card TPL', (await page.locator('button:has-text("Testemunho Público Local")').count()) > 0)
  ck(
    'home: novos departamentos aparecem desativados Em breve',
    (await page.getByRole('button', { name: /Pregação Rural.*Em breve/ }).isDisabled()) &&
      (await page.getByRole('button', { name: /Visita Super\. Circuito.*Em breve/ }).isDisabled()),
  )
  await shot('02-home')

  // ---------- 3) Campo vazio: estado inicial de conta nova ----------
  await page.click('button:has-text("Saídas de Campo")')
  await page.waitForSelector('text=Cadastre os dias de campo', { timeout: 15000 })
  ck('campo: estado vazio explica cadastro de dias', true)
  await shot('03-campo-vazio')
  await page.click('button:has-text("Configurar dias de campo")')
  await page.waitForSelector('button:has-text("Novo dia de campo")', { timeout: 15000 })

  // ---------- 4) Adicionar o dia de hoje em Locais ----------
  await page.click('button:has-text("Novo dia de campo")')
  await page.waitForSelector('#campo-dia', { timeout: 10000 })
  const opcoes = await page.locator('#campo-dia option').allTextContents()
  ck('locais: todos os dias disponiveis', opcoes.length === 7, opcoes.join('|'))
  await page.selectOption('#campo-dia', String(HOJE_IDX))
  await page.selectOption('#campo-hora', '18:30')
  ck(
    'locais: horário 24h vem da lista pronta',
    (await page.inputValue('#campo-hora')) === '18:30' &&
      (await page.locator('input[type="time"]').count()) === 0,
  )
  // "Outro horário…" troca a lista por um campo HH:MM (24h, sem AM/PM do sistema).
  await page.selectOption('#campo-hora', { label: 'Outro horário…' })
  await page.fill('#campo-hora', '19:45')
  await page.fill('#campo-local', 'Praça UX')
  await page.click('button:has-text("Salvar dia de campo")')
  await page.waitForSelector('button:has-text("Novo dia de campo")', { timeout: 10000 })
  ck('locais: dia de hoje adicionado', (await page.locator('article:has-text("Praça UX")').count()) > 0)
  ck('locais: horário personalizado gravado em 24h', (await page.locator('article:has-text("19:45")').count()) > 0)
  // Volta para 18:30: os voluntários do teste só têm esse horário na ficha e o
  // rodízio descarta quem não cobre o horário do dia (senão a geração fica vazia).
  await page.locator('article:has-text("Praça UX")').first().click()
  await page.waitForSelector('#campo-hora', { timeout: 10000 })
  await page.selectOption('#campo-hora', '18:30')
  await page.click('button:has-text("Salvar dia de campo")')
  await page.waitForSelector('button:has-text("Novo dia de campo")', { timeout: 10000 })
  ck('locais: dia de volta no horário 18:30', (await page.locator('article:has-text("18:30")').count()) > 0)
  ck(
    'locais: botão "Novo dia de campo" fixo acima da navegação',
    (await page.locator('button[aria-label="Novo dia de campo"]').count()) === 1 &&
      (await page.locator('button[aria-label="Novo dia de campo"]').evaluate((el) => getComputedStyle(el.closest('div.fixed') ?? el).position)) === 'fixed',
  )
  const temCardComoFunciona = (await page.locator('section:has(h2:text-is("Como funciona"))').count()) > 0
  ck(
    'locais: card "Como funciona" no topo',
    temCardComoFunciona &&
      (await page.locator('section:has(h2:text-is("Como funciona"))').evaluate((el) => {
        const primeiroDia = document.querySelector('main article')
        return Boolean(primeiroDia) && (el.compareDocumentPosition(primeiroDia) & Node.DOCUMENT_POSITION_FOLLOWING) > 0
      })),
  )
  ck(
    'locais: sem contador "dias ativos na programação"',
    (await page.getByText(/dias? ativo?s? na programação/).count()) === 0,
  )
  await shot('04-locais')

  // ---------- 5) Voluntários: criar 2 do Campo ----------
  await page.getByRole('button', { name: 'Voluntários', exact: true }).click()
  await page.waitForSelector('text=/Quadro de voluntários|Nenhum voluntário cadastrado/', { timeout: 15000 })
  /** Chip (button aria-pressed) dentro da página de edição do voluntário. */
  const chip = (texto) => page.locator(`button[aria-pressed]:text-is("${texto}")`).first()
  /** Escolha única em lista de radios; `dep` limita a um departamento da ficha. */
  const radio = (texto, dep) => {
    const base = dep ? page.locator(`[data-departamento="${dep}"]`) : page
    return base.getByRole('radio', { name: texto, exact: true })
  }
  async function novaPessoa(nome, comoAjudante) {
    const fab = page.locator('button[aria-label="Novo voluntário"]')
    if (await fab.count()) await fab.click()
    else await page.click('button:has-text("Cadastrar primeiro voluntário")')
    // O cadastro abre um modal com as opções de departamento antes da ficha.
    const dialogo = page.locator('[role=dialog]')
    await dialogo.locator('button:has-text("Dirige no serviço de campo")').click()
    await dialogo.locator('button:has-text("Continuar")').click()
    await page.waitForSelector('#dir-nome', { timeout: 10000 })
    await page.fill('#dir-nome', nome)
    await radio('Semanal').check()
    await radio('Até 3x').check()
    await chip(DIA_CURTO).click()
    await chip('18:30').click()
    if (comoAjudante) {
      await page.getByRole('switch', { name: 'Marcar como ajudante' }).click()
    }
    await salvarComEspera()
    // A página só volta para a lista quando a ficha persiste.
    await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 20000 })
    await page.waitForSelector(`article:has-text("${nome}")`, { timeout: 15000 })
  }
  await novaPessoa('Carlos Teste', false)
  await novaPessoa('Marcos Teste', true)
  ck('voluntários: 2 fichas criadas', (await page.locator('article:has-text("Marcos Teste")').count()) > 0)
  ck('voluntários: quadro com 2 pessoas', (await page.locator('text=2 voluntários').count()) > 0)
  ck(
    'voluntários: quadro sem filtros por departamento',
    (await page.getByRole('group', { name: 'Filtrar voluntários por departamento' }).count()) === 0,
  )
  ck('voluntários: departamento Campo visível', (await page.locator('article:has-text("Carlos Teste"):has-text("Campo")').count()) > 0)
  ck('voluntários: lista com selo Disponível', (await page.locator('article:has-text("Carlos Teste"):has-text("Disponível")').count()) > 0)
  ck('voluntários: lista sem campos extras', (await page.locator('article:has-text("Carlos Teste") select, article:has-text("Carlos Teste") button[aria-pressed]').count()) === 0)
  ck('voluntários: ajudante fora da lista', (await page.locator('article:has-text("Marcos Teste"):has-text("Ajudante")').count()) === 0)

  // Um voluntário pode servir em mais de um departamento; o quadro mostra todos.
  await page.locator('button[aria-label="Novo voluntário"]').click()
  await page.locator('button:has-text("Dirige no serviço de campo")').click()
  await page
    .locator('button:has-text("Áudio, Vídeo & Indicadores nas reuniões")')
    .click()
  await page.locator('button:has-text("Continuar")').click()
  await page.waitForSelector('#dir-nome', { timeout: 10000 })
  await page.fill('#dir-nome', 'Paula Multi')
  await radio('Semanal', 'CAMPO').check()
  await chip(DIA_CURTO).click()
  await chip('18:30').click()
  await salvarComEspera()
  // O D1 remoto pode levar um instante para enxergar a escrita; repete a
  // leitura por até 10s antes de considerar a persistência falha.
  let regrasPersistidas = null
  for (let tentativa = 0; tentativa < 20 && !regrasPersistidas; tentativa++) {
    regrasPersistidas = await page.evaluate(async () => {
      const resposta = await fetch('/api/estado', { cache: 'no-store' })
      const corpo = await resposta.json()
      const pessoa = (corpo.estado?.dirigentes ?? []).find(
        (d) => d.nome === 'Paula Multi',
      )
      return pessoa?.regrasDepartamento ?? null
    })
    if (!regrasPersistidas) await page.waitForTimeout(500)
  }
  ck(
    'voluntários: frequências persistidas por departamento',
    regrasPersistidas?.CAMPO?.frequencia === 'semanal' &&
      regrasPersistidas?.CAMPO?.limiteMensal === 1 &&
      regrasPersistidas?.AUDIO_VIDEO?.frequencia === 'mensal' &&
      regrasPersistidas?.AUDIO_VIDEO?.limiteMensal === 3,
    JSON.stringify(regrasPersistidas),
  )
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 20000 })
  ck(
    'voluntários: multi-departamento no quadro',
    (await page.locator('article:has-text("Paula Multi"):has-text("Campo · AVI")').count()) > 0,
  )
  await page.locator('article:has-text("Paula Multi")').click()
  await page.waitForSelector('#dir-nome', { timeout: 10000 })
  ck(
    'voluntários: ficha multi mostra os dois departamentos',
    (await page.getByText('Campo · AVI').count()) > 0,
  )
  ck(
    'voluntários: cards separados por departamento',
    (await page.locator('[data-departamento="CAMPO"]').count()) === 1 &&
      (await page.locator('[data-departamento="AUDIO_VIDEO"]').count()) === 1,
  )
  const cardCampoMulti = page.locator('[data-departamento="CAMPO"]')
  const cardAviMulti = page.locator('[data-departamento="AUDIO_VIDEO"]')
  ck(
    'voluntários: Ajudante apenas no card Campo',
    (await cardCampoMulti.getByText('Ajudante', { exact: true }).count()) === 1 &&
      (await cardAviMulti.getByText('Ajudante', { exact: true }).count()) === 0,
  )
  ck(
    'voluntários: frequência própria de cada departamento',
    (await cardCampoMulti
      .getByRole('radio', { name: 'Semanal', exact: true })
      .isChecked()) &&
      (await cardCampoMulti
        .getByRole('radio', { name: '1x no mês', exact: true })
        .isChecked()) &&
      (await cardAviMulti
        .getByRole('radio', { name: 'Mensal', exact: true })
        .isChecked()) &&
      (await cardAviMulti
        .getByRole('radio', { name: 'Até 3x', exact: true })
        .isChecked()),
  )
  await page.locator('button[aria-label="Voltar para voluntários"]').click()
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 10000 })

  // Tocar num nome abre OUTRA PÁGINA (não modal) com a ficha completa em chips.
  await page.locator('article:has-text("Carlos Teste")').click()
  await page.waitForSelector('#dir-nome', { timeout: 10000 })
  ck('voluntários: edição abre como página', (await page.locator('[role=dialog]').count()) === 0)
  ck('voluntários: sem telefone na ficha', (await page.locator('#dir-telefone').count()) === 0)
  const fichaCampo = page.getByTestId('ficha-voluntario')
  ck(
    'voluntários: ficha Campo sem seções AVI',
    (await fichaCampo.getByText('Reuniões').count()) === 0 &&
      (await fichaCampo.getByText('Designações AVI').count()) === 0,
  )
  ck('voluntários: lista de frequência', (await radio('Semanal').count()) > 0)
  ck('voluntários: lista de frequência mensal', (await radio('Até 3x').count()) > 0)
  ck(
    'voluntários: interruptor de disponibilidade',
    (await page.getByRole('switch', { name: 'Disponível' }).count()) > 0,
  )
  ck('voluntários: salvar em largura total', await page.locator('button:has-text("Salvar voluntário")').evaluate((el) => el.getBoundingClientRect().width > el.parentElement.getBoundingClientRect().width - 4).catch(() => false))
  ck('voluntários: excluir no fim da ficha', await page.locator('button:has-text("Excluir voluntário")').isVisible().catch(() => false))
  await shot('05a-voluntario-edicao')
  await page.locator('button[aria-label="Voltar para voluntários"]').click()
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 10000 })

  // O formulário muda conforme os departamentos: AVI mostra reuniões e funções.
  await page.locator('button[aria-label="Novo voluntário"]').click()
  await page
    .locator('[role=dialog] button:has-text("Áudio, Vídeo & Indicadores nas reuniões")')
    .click()
  await page.locator('[role=dialog] button:has-text("Continuar")').click()
  await page.waitForSelector('#dir-nome', { timeout: 10000 })
  const fichaAvi = page.getByTestId('ficha-voluntario')
  ck(
    'voluntários: campos do AVI',
    (await fichaAvi.getByText('Reuniões').count()) > 0 &&
      (await fichaAvi.getByText('Designações AVI').count()) > 0 &&
      (await fichaAvi.getByText('Frequência de designação').count()) > 0 &&
      (await fichaAvi.getByText('Disponibilidade').count()) > 0,
  )
  ck(
    'voluntários: ficha AVI sem seções do Campo',
    (await fichaAvi.getByText('Dias disponíveis').count()) === 0 &&
      (await fichaAvi.getByText('Ajudante', { exact: true }).count()) === 0,
  )
  await page.locator('button[aria-label="Voltar para a lista"]').click()
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 10000 })
  await shot('05-voluntarios')

  // ---------- 6) Ajustes: lista unica, sem cabecalho proprio ----------
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click()
  await page.waitForSelector('text=Sobre o app', { timeout: 15000 })
  ck(
    'ajustes: sem cabecalho antigo',
    (await page.locator('text=Configurações gerais').count()) === 0 &&
      (await page.locator('text="Congregação, departamentos, conta e notificações."').count()) === 0,
  )
  ck(
    'ajustes: lista com conta, notificacoes e sobre',
    (await page.locator('button:has-text("Conta")').count()) > 0 &&
      (await page.locator('button:has-text("Notificações")').count()) > 0 &&
      (await page.locator('button:has-text("Sobre o app")').count()) > 0,
  )
  ck('ajustes: Aparência como linha da lista', (await page.locator('button:has-text("Aparência")').count()) > 0)
  ck(
    'ajustes: itens sem descricao',
    (await page.locator('text=Nome e número da congregação').count()) === 0 &&
      (await page.locator('text=Configuração de cada setor').count()) === 0 &&
      (await page.locator('text=Tema claro, escuro ou automático').count()) === 0 &&
      (await page.locator('text=Política de privacidade e versão').count()) === 0,
  )
  await shot('06-ajustes')

  // A Aparência mora na lista: abre o seletor de tema direto daqui.
  await page.locator('button:has-text("Aparência")').first().click()
  await page.locator('[role=dialog] button:has-text("Escuro")').waitFor({ timeout: 10000 })
  ck(
    'ajustes: Aparência oferece os 3 temas',
    (await page.locator('[role=dialog] button:has-text("Automático")').count()) > 0 &&
      (await page.locator('[role=dialog] button:has-text("Claro")').count()) > 0 &&
      (await page.locator('[role=dialog] button:has-text("Escuro")').count()) > 0,
  )
  await page.locator('[role=dialog] button[aria-label="Fechar"]').click()
  await page.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 10000 })

  // Sobre o app da área logada: a Aparência não está mais aqui dentro.
  await page.locator('button:has-text("Sobre o app")').first().click()
  await page.locator('[role=dialog]').waitFor({ timeout: 10000 })
  ck(
    'info logado: lista sem Aparência (mora em Ajustes)',
    (await page.locator('[role=dialog] button:has-text("Política de privacidade")').count()) > 0 &&
      (await page.locator('[role=dialog] button:has-text("Versão")').count()) > 0 &&
      (await page.locator('[role=dialog] button:has-text("Aparência")').count()) === 0,
  )
  await page.locator('[role=dialog] button[aria-label="Fechar"]').click()
  await page.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 10000 })

  // A Congregação abre em modal, igual a Aparência e Sobre o app.
  await page.locator('button:has-text("Congregação")').first().click()
  await page.locator('#cfg-cong').waitFor({ timeout: 10000 })
  ck(
    'ajustes: Congregação abre em modal',
    (await page.locator('[role=dialog] #cfg-cong').count()) === 1 &&
      (await page.locator('[role=dialog] #cfg-numero').count()) === 1 &&
      (await page.locator('[role=dialog] h2:has-text("Congregação")').count()) > 0 &&
      (await page.locator('[role=dialog] button:has-text("Salvar congregação")').count()) === 1,
  )
  await page.locator('[role=dialog] button[aria-label="Fechar"]').click()
  await page.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 10000 })

  // Conta e Notificações: só o título, sem descrição no cabeçalho.
  await page.locator('button:has-text("Conta")').first().click()
  await page.waitForSelector('h1:has-text("Conta")', { timeout: 10000 })
  ck(
    'ajustes: Conta sem descricao',
    (await page.locator('text=Sua conta, convites de acesso e a equipe.').count()) === 0,
  )
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector('text=Sobre o app', { timeout: 10000 })

  await page.locator('button:has-text("Notificações")').first().click()
  await page.waitForSelector('h1:has-text("Notificações")', { timeout: 10000 })
  ck(
    'ajustes: Notificações sem descricao',
    (await page.locator('text=Avisos no aparelho mesmo com o app fechado.').count()) === 0,
  )
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector('text=Sobre o app', { timeout: 10000 })

  await page.locator('button:has-text("Departamentos")').first().click()
  await page.waitForSelector('h1:has-text("Departamentos")', { timeout: 10000 })
  ck(
    'ajustes: Departamentos sem descricao',
    (await page.locator('text=Abra a configuração de cada setor').count()) === 0,
  )
  ck('ajustes: lista de setores em Departamentos', (await page.locator('button:has-text("Saídas de Campo")').count()) > 0)
  await page.getByRole('button', { name: /Saídas de Campo/ }).click()
  await page.waitForSelector('text=Regras do Rodízio', { timeout: 10000 })
  ck('ajustes: linha Campo abre configuracao do setor', true)
  ck(
    'ajustes: campo sem compartilhamento',
    (await page.getByText('Compartilhamento', { exact: true }).count()) === 0 &&
      (await page.getByText('Aviso por WhatsApp', { exact: true }).count()) === 0 &&
      (await page.getByText('Gerar PDF da Escala Mensal', { exact: true }).count()) === 0,
  )

  // A configuração do Campo virou lista: cada opção abre a sua página.
  ck(
    'ajustes campo: lista com Dias de campo, Regras do Rodízio e Geração automática',
    (await page.locator('button:has-text("Dias de campo")').count()) > 0 &&
      (await page.locator('button:has-text("Regras do Rodízio")').count()) > 0 &&
      (await page.locator('button:has-text("Geração automática")').count()) > 0,
  )
  await page.locator('button:has-text("Regras do Rodízio")').first().click()
  await page.waitForSelector('text=Evitar dias consecutivos', { timeout: 10000 })
  ck('ajustes campo: Regras do Rodízio abre a página com os critérios', true)
  ck(
    'ajustes campo: Feriados está em Regras do Rodízio',
    (await page.getByText('Ajustar horário nos feriados', { exact: true }).count()) > 0,
  )
  ck(
    'ajustes campo: sem subtítulo "Critérios inteligentes"',
    (await page.getByText('Critérios inteligentes para a geração automática da escala.', { exact: true }).count()) === 0,
  )
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector('button:has-text("Geração automática")', { timeout: 10000 })
  await page.locator('button:has-text("Geração automática")').first().click()
  await page.waitForSelector('text=Dia do disparo', { timeout: 10000 })
  ck('ajustes campo: Geração automática abre a página do disparo', true)
  ck(
    'ajustes campo: geração sem textos de apoio removidos',
    (await page.getByText('Quando a escala do mês seguinte é criada sozinha.', { exact: true }).count()) === 0 &&
      (await page.getByText(/Todo mês no dia \d+/).count()) === 0 &&
      (await page.getByText('A escala entra sozinha e os aparelhos inscritos recebem um aviso', { exact: true }).count()) === 0,
  )
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector('button:has-text("Regras do Rodízio")', { timeout: 10000 })

  // ---------- 7) Campo com HOJE destacado ----------
  await page.getByRole('button', { name: 'Designações', exact: true }).click()
  const cardCampo = page.locator('button:has-text("Saídas de Campo")')
  if (await cardCampo.first().isVisible().catch(() => false)) {
    await cardCampo.first().click()
  }
  await page.waitForSelector('text=Territórios', { timeout: 15000 })
  ck('campo: bloco Territórios no card grande', true)
  ck('campo: selo Em breve', (await page.locator('text=Em breve').count()) > 0)
  await page.waitForSelector('text=/Próxima designação|Primeira saída/', { timeout: 15000 })
  ck('campo: card de destaque (próxima designação ou primeira saída)', true)
  await validarSwipeMes('campo')
  if ((await page.locator('.escala-hoje-branco').count()) > 0) {
    ck('hoje: borda ao vivo no hero', true)
  }
  await shot('07-campo-hoje')

  // ---------- 8) Gerar escala do Campo ----------
  await page.click('button[aria-label="Ações da designação"]')
  await page.locator('[role=menu] button:has-text("Gerar escala")').click()
  await page.locator('[role=dialog] h2:has-text("Gerar escala de")').waitFor({ timeout: 10000 })
  await page.locator('[role=dialog] button:has-text("Gerar")').click()
  await page.waitForFunction(() => {
    const texto = document.body.innerText
    return texto.includes('Designação pronta') || /Gerada · \d+ sem designação/.test(texto)
  }, undefined, { timeout: 30000 })
  ck('campo: geração finalizada', !(await page.locator('text=Pendente de montar').count()))
  await page.waitForTimeout(500)
  await shot('08-campo-gerado')
  await shotCard('campo')

  // ---------- 9) PDF e link pelo menu ⋮ (sem barra fixa) ----------
  ck(
    'campo: sem barra fixa Gerar/PDF/Link',
    (await page.locator('button:text-is("Gerar"), button:text-is("PDF"), button:text-is("Link")').count()) === 0,
  )
  ck(
    'campo: sem botão solto Ver escala completa',
    (await page.locator('button:text-is("Ver escala completa")').count()) === 0,
  )
  await validarMenuFlutuante('Ações da designação')
  await abrirMenuAcoes()
  await validarApresentacaoMenuAcoes('campo', true)
  ck(
    'campo: menu ⋮ com ver escala, gerar, ajustar, limpar, PDF e link',
    (await page.locator('[role=menu] button:has-text("Ver escala completa")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Gerar escala")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Ajustar escala")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Limpar designação")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Baixar PDF")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Compartilhar link")').count()) > 0,
  )
  await verificarEscalaCompleta('campo', true)
  // O clique no item fecha o menu, então reabrimos para o PDF.
  await abrirMenuAcoes()
  let dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null)
  await page.locator('[role=menu] button:has-text("Baixar PDF")').click()
  let arquivo = await dl
  ck('pdf: download direto da escala (Campo)', Boolean(arquivo && arquivo.suggestedFilename().endsWith('.pdf')), arquivo ? arquivo.suggestedFilename() : 'sem download')
  await shot('09-export')

  // ---------- 10) Link público curto (/escala/:slug/CAMPO) ----------
  await acaoMenu('Compartilhar link')
  await page.waitForFunction(() => Boolean(window.__shareDesigna), undefined, { timeout: 10000 })
  const link = await page.evaluate(() => window.__shareDesigna ?? '')
  ck(
    'link: curto em /escala/:slug/CAMPO com o mês (sem #)',
    link.includes('/escala/') &&
      link.includes('/CAMPO') &&
      /[?&]mes=\d{4}-\d{1,2}/.test(link) &&
      !link.includes('#'),
    link.slice(0, 160),
  )
  if (link.includes('/escala/')) {
    await page.goto(link, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('h1:has-text("Programação para serviço de campo")', { timeout: 20000 })
    ck('ver: programação compartilhada abriu', true)
    ck('ver: card de destaque presente', (await page.locator('text=/Próxima designação|Última saída/').count()) > 0)
    if ((await page.locator('.escala-hoje-branco').count()) > 0) {
      ck('ver: hero com borda ao vivo de hoje', true)
    }
    ck('ver: lista única de próximos dias', (await page.locator('h2:has-text("Próximos dias")').count()) > 0)
    ck('ver: sem botões de grupo de dias', (await page.locator('[aria-label="Grupos de dias"]').count()) === 0)
    ck('ver: sem botão voltar para o app', (await page.locator('button:has-text("Voltar para o app")').count()) === 0)
    ck('ver: sem botão ir para o app', (await page.locator('button:has-text("Ir para o app")').count()) === 0)
    ck('ver: sem texto somente leitura', !(await page.locator('text=/somente leitura/i').count()))
    ck('ver: sem botao de exportacao', !(await page.locator('button:has-text("Baixar PDF"), button:has-text("Baixar imagem")').count()))
    await shot('10-somente-leitura')
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(800)
  }
  if (!(await page.locator('text=Setores').first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Designações', exact: true }).click()
    await page.waitForSelector('text=Setores', { timeout: 10000 })
  }

  // ---------- 10b) Campo: restaurar dia volta designado + ajudante nas listas ----------
  await page.locator('button:has-text("Saídas de Campo")').first().click()
  await page.waitForSelector('text=Territórios', { timeout: 15000 })
  await acaoMenu('Ajustar escala')
  await page.waitForSelector('h1:has-text("Tabela completa")', { timeout: 15000 })
  await shot('10b-tabela')

  // (a) Remover o único dia: vira "removido" e não conta como pendência.
  await page.locator('button[aria-label^="Remover"]').first().click()
  await page.waitForTimeout(300)
  let stats = (await page.locator('p[aria-live="polite"]').innerText()).replace(/\s+/g, ' ')
  ck('tabela: dia removido conta como removido', /1 removidos?/.test(stats), stats)
  ck('tabela: dia removido não vira pendência', /0 sem designação/.test(stats), stats)

  // (b) Restaurar: o dia volta designado (não zerado/pendência).
  await page.locator('button[aria-label^="Restaurar"]').first().click()
  await page.waitForTimeout(400)
  stats = (await page.locator('p[aria-live="polite"]').innerText()).replace(/\s+/g, ' ')
  ck('tabela: restaurado volta designado (0 pendências)', /0 sem designação/.test(stats), stats)
  const mDias = stats.match(/(\d+) dias? de campo\s+(\d+) designados?/)
  ck(
    'tabela: restaurado volta como designado (sem dia zerado)',
    Boolean(mDias) && mDias[1] === mDias[2],
    stats,
  )
  await shot('10c-tabela-restaurado')

  // (c) Ajudante manual (Marcos Teste): aplicamos em todos os dias da tabela.
  // O card de destaque mostra hoje (ou a próxima saída) e a tabela é agrupada
  // por bloco, não por data, então a posição da linha muda com o calendário.
  // Marcar todos evita que o destaque dependa do sorteio do rodízio.
  const selsAjudante = page.locator('select[aria-label^="Ajudante de"]')
  const totalAjudante = await selsAjudante.count()
  ck('tabela: select de ajudante visível', totalAjudante > 0)
  let diasComMarcos = 0
  for (let i = 0; i < totalAjudante; i += 1) {
    const selDia = selsAjudante.nth(i)
    const textoAjudante = (
      await selDia
        .locator('option', { hasText: 'Marcos Teste' })
        .first()
        .innerText()
        .catch(() => '')
    ).trim()
    if (!textoAjudante) continue
    await selDia.selectOption({ label: textoAjudante })
    diasComMarcos += 1
  }
  ck(
    'tabela: Marcos Teste disponível como ajudante',
    diasComMarcos > 0,
    `${diasComMarcos}/${totalAjudante} dias`,
  )
  await page.waitForTimeout(300)
  await page.locator('button[aria-label="Voltar"]').click()
  // O card de destaque sempre existe; a lista "Próximos dias" só com mais dias.
  await page.waitForSelector('text=/Próxima designação|Primeira saída/', { timeout: 15000 })
  ck('campo: destaque interno mostra ajudante discreto', (await page.locator('section p:has-text("Ajudante:")').count()) > 0)
  await shot('10d-campo-ajudante')

  // (d) Ajudante também na página pública do link.
  await page.evaluate(() => {
    window.__shareDesigna = ''
  })
  await acaoMenu('Compartilhar link')
  await page.waitForFunction(() => Boolean(window.__shareDesigna), undefined, { timeout: 10000 })
  const linkAj = await page.evaluate(() => window.__shareDesigna ?? '')
  if (linkAj.includes('#/ver/')) {
    await page.goto(linkAj, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('h1:has-text("Programação para serviço de campo")', { timeout: 20000 })
    ck('ver: destaque público mostra ajudante discreto', (await page.locator('section p:has-text("Ajudante:")').count()) > 0)
    if (await page.locator('article').count()) {
      ck('ver: lista pública mostra ajudante discreto', (await page.locator('article p:has-text("Marcos Teste")').count()) > 0)
    }
    await shot('10e-ver-ajudante')
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(800)
  }
  if (!(await page.locator('text=Setores').first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Designações', exact: true }).click()
    await page.waitForSelector('text=Setores', { timeout: 10000 })
  }

  // ---------- 11) AVI: resumo + ajustar + gerar + PDF ----------
  await page.click('button:has-text("Áudio, Vídeo & Indicadores")')
  await page.waitForSelector('button[aria-label="Ações da designação"]', { timeout: 15000 })
  // A tela abre na hora; espere o setor terminar de carregar (skeleton sumir) antes
  // de decidir trocar de mês, senão a ação é ignorada em silêncio.
  await page.waitForSelector('section.h-\\[15rem\\]', { state: 'hidden', timeout: 20000 })
  await validarSwipeMes('avi')
  let temHeroAvi =
    (await page.locator('text=/Próxima reunião|Primeira reunião/').count()) > 0
  if (!temHeroAvi) {
    // Sem reuniões restantes no mês corrente: o mês seguinte sempre tem destaque.
    await page.click('button[aria-label="Próximo mês"]')
    await page.waitForSelector('section.h-\\[15rem\\]', { state: 'hidden', timeout: 20000 })
    temHeroAvi =
      (await page.locator('text=/Próxima reunião|Primeira reunião/').count()) > 0
  }
  ck('avi: resumo com hero de reunião', temHeroAvi)
  if ((await page.locator('h2:has-text("Designações futuras")').count()) === 0) {
    await page.click('button[aria-label="Próximo mês"]')
    await page.waitForSelector('section.h-\\[15rem\\]', { state: 'hidden', timeout: 20000 })
  }
  const heroAvi = page
    .locator('section')
    .filter({ hasText: /Próxima reunião|Primeira reunião/ })
    .first()
  ck(
    'avi: hero sem rótulos Designação/Voluntários',
    (await heroAvi.getByText('Designação', { exact: true }).count()) === 0 &&
      (await heroAvi.getByText('Voluntários', { exact: true }).count()) === 0,
  )
  ck(
    'avi: seção Designações futuras',
    (await page.locator('h2:has-text("Designações futuras")').count()) > 0,
  )
  ck('avi: sem faixas FDS/meio de semana no resumo', (await page.locator('text=Meio de semana').count()) === 0)
  ck(
    'avi: sem barra fixa Gerar/PDF/Link',
    (await page.locator('button:text-is("Gerar"), button:text-is("PDF"), button:text-is("Link")').count()) === 0,
  )
  ck(
    'avi: sem botão solto Ver escala completa',
    (await page.locator('button:text-is("Ver escala completa")').count()) === 0,
  )
  await validarMenuFlutuante('Ações da designação')
  await abrirMenuAcoes()
  await validarApresentacaoMenuAcoes('avi', true)
  ck(
    'avi: menu ⋮ com ver escala, gerar, ajustar, limpar, PDF e link',
    (await page.locator('[role=menu] button:has-text("Ver escala completa")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Gerar escala")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Ajustar escala")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Limpar designação")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Baixar PDF")').count()) > 0 &&
      (await page.locator('[role=menu] button:has-text("Compartilhar link")').count()) > 0,
  )
  await fecharMenuAcoes()
  await verificarEscalaCompleta('avi')
  // Voluntário AVI com aptidões: o cartão do PDF precisa mostrar os nomes.
  await page.getByRole('button', { name: 'Voluntários', exact: true }).click()
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 15000 })
  // Sem os dados do AVI carregados, as aptidões escolhidas seriam descartadas.
  await page.waitForSelector('text=Carregando as designações do AVI…', {
    state: 'hidden',
    timeout: 15000,
  })
  await page.locator('button[aria-label="Novo voluntário"]').click()
  await page
    .locator('[role=dialog] button:has-text("Áudio, Vídeo & Indicadores nas reuniões")')
    .click()
  await page.locator('[role=dialog] button:has-text("Continuar")').click()
  await page.waitForSelector('#dir-nome', { timeout: 10000 })
  await page.fill('#dir-nome', 'Vitor AVI')
  for (const apto of [
    'Operador de Áudio',
    'Operador de Vídeo',
    'Palco',
    'Microfone Volante',
    'Indicador interno',
    'Indicador externo',
  ]) {
    await chip(apto).click()
  }
  await salvarComEspera({ setor: true })
  await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 20000 })
  await page.getByRole('button', { name: 'Designações', exact: true }).click()
  await page.waitForSelector('text=Setores', { timeout: 10000 })
  await page.click('button:has-text("Áudio, Vídeo & Indicadores")')
  await page.waitForSelector('button[aria-label="Ações da designação"]', { timeout: 15000 })
  await page.waitForSelector('section.h-\\[15rem\\]', { state: 'hidden', timeout: 20000 })
  // A geração acontece no menu ⋮ do resumo; o editor só ajusta os slots.
  await acaoMenu('Gerar escala')
  const dlgAvi = page.locator('[role=dialog]')
  if (await dlgAvi.isVisible().catch(() => false)) {
    await dlgAvi.locator('button:has-text("Gerar")').first().click().catch(() => {})
  }
  await page.waitForFunction(
    () => /Escala AVI de .* gerada\.|Designação pronta/.test(document.body.innerText),
    undefined,
    { timeout: 30000 },
  )
  await acaoMenu('Ajustar escala')
  await page.waitForSelector('select[id^="avi-"]', { timeout: 15000 })
  ck(
    'avi: editor sem Designações AVI/Gerar/PNG',
    (await page.locator(
      'button:has-text("Designações AVI"), button:has-text("Gerar escala"), button:has-text("Gerar novamente"), button:has-text("Baixar PNG")',
    ).count()) === 0,
  )
  ck(
    'avi: editor sem botões PDF/Link',
    (await page.locator('button:has-text("Baixar PDF"), button:has-text("Compartilhar")').count()) === 0,
  )
  await baixarPdfDoResumo('AVI', 'select[id^="avi-"]')
  const limitesAvi = await page.evaluate(async () => {
    const resposta = await fetch('/api/setor/AUDIO_VIDEO', { credentials: 'include' })
    const corpo = await resposta.json()
    const vitor = (corpo.dirigentes ?? []).find((d) => d.nome === 'Vitor AVI')
    const escalas = corpo.dados?.escalas ?? {}
    let maxMes = 0
    let maxDia = 0
    for (const registro of Object.values(escalas)) {
      const porDia = {}
      let noMes = 0
      for (const [slot, id] of Object.entries(registro.auto ?? {})) {
        if (id !== vitor?.id) continue
        noMes += 1
        const iso = String(slot).slice(0, 10)
        porDia[iso] = (porDia[iso] ?? 0) + 1
      }
      maxMes = Math.max(maxMes, noMes)
      for (const n of Object.values(porDia)) maxDia = Math.max(maxDia, n)
    }
    return { maxMes, maxDia, limite: vitor?.limiteMensal ?? null }
  })
  ck(
    'avi: teto mensal do voluntário respeitado',
    limitesAvi.maxMes <= (limitesAvi.limite ?? 3),
    JSON.stringify(limitesAvi),
  )
  ck(
    'avi: uma função por voluntário na mesma reunião',
    limitesAvi.maxDia <= 1,
    JSON.stringify(limitesAvi),
  )
  ck(
    'avi: voluntário no cartão do PDF',
    (await page.locator('[class*="-10000px"] .escala-card:has-text("Vitor AVI")').count()) > 0,
  )
  await shot('11-avi')
  await shotCard('avi')

  // ---------- 12) TPL: voluntários + estrutura fixa + migração + PDF ----------
  await page.getByRole('button', { name: 'Voluntários', exact: true }).click()
  await page.waitForSelector('text=Quadro de voluntários', { timeout: 15000 })
  async function novoVoluntarioTpl(nome, verificar = false) {
    await page.locator('button[aria-label="Novo voluntário"]').click()
    // Departamentos no modal; a ficha do TPL abre em seguida (página, não modal).
    const dialogo = page.locator('[role=dialog]')
    await dialogo.locator('button:has-text("Testemunho Público Local com o carrinho")').click()
    await dialogo.locator('button:has-text("Continuar")').click()
    await page.waitForSelector('#dir-nome', { timeout: 10000 })
    if (verificar) {
      const fichaTpl = page.getByTestId('ficha-voluntario')
      ck(
        'voluntários: ficha TPL só nome',
        (await fichaTpl.getByText('Frequência de designação').count()) === 0 &&
          (await fichaTpl.getByText('Disponibilidade').count()) === 0 &&
          (await fichaTpl.getByText('Dias disponíveis').count()) === 0 &&
          (await fichaTpl.locator('#dir-telefone').count()) === 0,
      )
    }
    await page.fill('#dir-nome', nome)
    await salvarComEspera()
    // A página só volta para a lista quando a ficha persiste.
    await page.waitForSelector('h2:has-text("Quadro de voluntários")', { timeout: 20000 })
    await page.waitForSelector(`article:has-text("${nome}")`, { timeout: 15000 })
  }
  await novoVoluntarioTpl('Ana TPL', true)
  await novoVoluntarioTpl('Beto TPL')
  ck('voluntários: TPL no quadro', (await page.locator('article:has-text("Ana TPL"):has-text("TPL")').count()) > 0)
  await shot('12-voluntarios-tpl')

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click()
  await page.waitForSelector('text=Sobre o app', { timeout: 15000 })
  await page.locator('button:has-text("Departamentos")').first().click()
  await page.waitForSelector('h1:has-text("Departamentos")', { timeout: 15000 })
  await page.getByRole('button', { name: /Testemunho Público Local/ }).click()
  // A configuração do TPL abre na lista de opções (Pontos de apoio, Locais, Escala).
  await page.waitForSelector('button:has-text("Pontos de apoio")', { timeout: 15000 })
  ck('ajustes TPL: sem abas Escala/Estrutura', (await page.getByRole('tab').count()) === 0)
  ck('tpl: sem seção Participantes', (await page.locator('h3:has-text("Participantes")').count()) === 0)
  ck('tpl: sem rótulo "movers"', (await page.locator('text=movers').count()) === 0)
  ck(
    'ajustes TPL: opções Pontos de apoio, Locais e Escala',
    (await page.getByRole('button', { name: 'Pontos de apoio', exact: true }).count()) > 0 &&
      (await page.getByRole('button', { name: 'Locais', exact: true }).count()) > 0 &&
      (await page.getByRole('button', { name: 'Escala', exact: true }).count()) > 0,
  )

  await page.getByRole('button', { name: 'Pontos de apoio', exact: true }).click()
  await page.waitForSelector('button:has-text("Adicionar ponto de apoio"):not([disabled])', {
    timeout: 15000,
  })
  await page.locator('button:has-text("Adicionar ponto de apoio")').click()
  await page.fill('#tpl-ponto-nome', 'Praça UX')
  await page.locator('[role=dialog] button:has-text("Salvar")').click()
  // O modal só fecha após a persistência; o item depende do ponto já salvo,
  // aguarde o estado real, não o texto do placeholder.
  await page.waitForSelector('[role=dialog]', { state: 'detached', timeout: 20000 })
  await page.waitForSelector('li:has-text("Praça UX")', { timeout: 15000 })
  ck(
    'tpl: ponto com menu ⋮ (editar/excluir)',
    (await page.locator('li:has-text("Praça UX") button[aria-label^="Opções de"]').count()) > 0,
  )
  await shot('13-tpl-pontos')
  await page.locator('header button[aria-label="Voltar"]').click()
  await page.waitForSelector('button:has-text("Escala")', { timeout: 15000 })
  await page.getByRole('button', { name: 'Escala', exact: true }).click()
  await page.waitForSelector(
    'button:has-text("Adicionar período"):not([disabled])',
    { timeout: 15000 },
  )

  await page.locator('button:has-text("Adicionar período")').click()
  // O modal abre com os turnos prontos; o horário manual (início/fim) só
  // aparece depois de marcar o dia e pedir "horário específico".
  await page.locator('[role=dialog] button:text-is("Sex")').click()
  await page.locator('[role=dialog] button:has-text("Adicionar horário específico")').click()
  await page.waitForSelector('#tpl-periodo-inicio', { timeout: 10000 })
  await page.selectOption('#tpl-periodo-inicio', '09:00')
  await page.selectOption('#tpl-periodo-fim', '12:00')
  await page.locator('[role=dialog] button:has-text("Salvar")').click()
  // Assim como no ponto: o modal só some quando o período persiste.
  await page.waitForSelector('[role=dialog]', { state: 'detached', timeout: 20000 })
  await page.waitForSelector('li:has-text("Sexta-Feira")', { timeout: 15000 })
  ck(
    'tpl: item cadastrado com menu ⋮ (editar/excluir)',
    (await page.locator('li:has-text("Sexta-Feira") button[aria-label^="Opções de"]').count()) > 0,
  )
  ck(
    'tpl: período com horário específico mostra o horário',
    (await page.locator('li:has-text("09:00 – 12:00")').count()) > 0,
  )
  await shot('13-tpl-estrutura')

  const migracaoTpl = await page.evaluate(async () => {
    const pin = localStorage.getItem('dirigentes:pin') ?? ''
    const headers = { 'x-app-pin': pin }
    const resposta = await fetch('/api/setor/TPL', { credentials: 'include', headers })
    if (!resposta.ok) return { ok: false, status: resposta.status }
    const { dados, dirigentes } = await resposta.json()
    const periodo = dados.periodos.find((p) => p.diaSemana === 5)
    const ana = dirigentes.find((p) => p.nome === 'Ana TPL')
    const beto = dirigentes.find((p) => p.nome === 'Beto TPL')
    if (!periodo || !ana || !beto) return { ok: false, status: 0 }
    const periodos = dados.periodos.map(({ dupla: _dupla, ...p }) => p)
    const legado = {
      ...dados,
      versao: 1,
      periodos,
      escalas: {
        '2025-1': { manuais: { [`2025-01-03_${periodo.id}`]: [ana.id, beto.id] } },
        '2025-2': { manuais: { [`2025-02-07_${periodo.id}`]: [beto.id, ana.id] } },
      },
    }
    const gravada = await fetch('/api/setor/TPL', {
      method: 'PUT',
      credentials: 'include',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ dados: legado }),
    })
    return { ok: gravada.ok, status: gravada.status }
  })
  ck('tpl: fixture de migração mensal criado', migracaoTpl.ok, String(migracaoTpl.status))

  await page.getByRole('button', { name: 'Designações', exact: true }).click()
  await page.click('button:has-text("Testemunho Público Local")')
  await page.getByRole('button', { name: 'Ações da lista fixa' }).waitFor({ timeout: 15000 })
  await page.waitForSelector('section.h-\\[15rem\\]', { state: 'hidden', timeout: 20000 })
  ck('tpl: apresenta confirmação da migração antiga', (await page.getByRole('button', { name: 'Confirmar migração' }).count()) === 1)
  ck(
    'tpl: resumo mostra designação de hoje ou próxima',
    (await page.locator('text=/Designação de hoje|Próxima designação/').count()) > 0,
  )
  ck('tpl: não há navegação mensal', (await page.locator('button[aria-label="Próximo mês"]').count()) === 0)
  ck(
    'tpl: dupla fixa aparece na ocorrência',
    (await page.locator('text=/Beto TPL.*Ana TPL/').count()) > 0,
  )
  ck('tpl: sem link público na tela', (await page.locator('text=/Link público/').count()) === 0)
  await page.getByRole('button', { name: 'Confirmar migração' }).click()
  await page.waitForSelector('text=/Confirmar migração/', { state: 'hidden', timeout: 15000 })
  await validarMenuFlutuante('Ações da lista fixa')
  await page.getByRole('button', { name: 'Ações da lista fixa' }).click()
  await validarApresentacaoMenuAcoes('tpl', false)
  ck(
    'tpl: menu de ações contém as quatro opções',
    (await page.getByRole('menuitem', { name: 'Visualizar designação' }).count()) === 1 &&
      (await page.getByRole('menuitem', { name: 'Baixar PDF' }).count()) === 1 &&
      (await page.getByRole('menuitem', { name: 'Compartilhar designação' }).count()) === 1 &&
      (await page.getByRole('menuitem', { name: 'Ajustar designação' }).count()) === 1,
  )
  await page.getByRole('menuitem', { name: 'Visualizar designação' }).click()
  const modalListaFixa = page.locator('[role=dialog]:has-text("Ana TPL"):has-text("Beto TPL")')
  await modalListaFixa.waitFor({ timeout: 10000 })
  ck(
    'tpl: lista completa exibe a dupla fixa',
    (await modalListaFixa.count()) > 0,
  )
  await modalListaFixa.locator('button[aria-label="Fechar"]').click()
  await page.getByRole('button', { name: 'Ações da lista fixa' }).click()
  await page.getByRole('menuitem', { name: 'Ajustar designação' }).click()
  const selectsTpl = page.locator('select[id^="tpl-"]')
  await selectsTpl.first().waitFor({ timeout: 15000 })
  ck('tpl: sem abas Escala/Estrutura', (await page.getByRole('tab').count()) === 0)
  const layoutAcoesTpl = await page.evaluate(() => {
    const botoes = Array.from(document.querySelectorAll('button'))
    const cancelar = botoes.find((botao) => botao.textContent?.trim() === 'Cancelar')
    const salvar = botoes.find((botao) => botao.textContent?.trim() === 'Salvar lista')
    const rodape = cancelar?.parentElement?.parentElement
    const navegacao = document.querySelector('nav[aria-label="Navegação principal"]')
    if (!cancelar || !salvar || !rodape || !navegacao) return null
    const cancelarRect = cancelar.getBoundingClientRect()
    const salvarRect = salvar.getBoundingClientRect()
    return {
      fixo: getComputedStyle(rodape).position === 'fixed',
      mesmaLinha: Math.abs(cancelarRect.top - salvarRect.top) < 1,
      largurasIguais: Math.abs(cancelarRect.width - salvarRect.width) < 1,
      acimaDaNavegacao: rodape.getBoundingClientRect().bottom <= navegacao.getBoundingClientRect().top + 1,
    }
  })
  ck(
    'tpl: cancelar e salvar ficam distribuídos no rodapé acima da navegação',
    Boolean(
      layoutAcoesTpl?.fixo &&
        layoutAcoesTpl.mesmaLinha &&
        layoutAcoesTpl.largurasIguais &&
        layoutAcoesTpl.acimaDaNavegacao,
    ),
    JSON.stringify(layoutAcoesTpl),
  )
  ck(
    'tpl: editor por período mantém a dupla fixa',
    (await selectsTpl.nth(0).locator('option:checked').innerText()) === 'Beto TPL' &&
      (await selectsTpl.nth(1).locator('option:checked').innerText()) === 'Ana TPL',
  )
  ck(
    'tpl: editor não tem ações de calendário/PDF',
    (await page.locator('button:has-text("Baixar PDF"), button:has-text("Compartilhar designação")').count()) === 0,
  )
  await selectsTpl.first().selectOption({ label: 'Sem participante' })
  await page.getByRole('button', { name: 'Salvar lista' }).click()
  await page.getByRole('button', { name: 'Ações da lista fixa' }).waitFor({ timeout: 15000 })
  const duplaAjustada = await page.evaluate(async () => {
    const pin = localStorage.getItem('dirigentes:pin') ?? ''
    const resposta = await fetch('/api/setor/TPL', {
      credentials: 'include',
      headers: { 'x-app-pin': pin },
    })
    const { dados, dirigentes } = await resposta.json()
    const periodo = dados.periodos.find((p) => p.diaSemana === 5)
    return periodo.dupla.map((id) => dirigentes.find((p) => p.id === id)?.nome ?? '')
  })
  ck('tpl: alteração do período salva na lista fixa', duplaAjustada.join('|') === '|Ana TPL')
  await page.getByRole('button', { name: 'Ações da lista fixa' }).click()
  await page.getByRole('menuitem', { name: 'Ajustar designação' }).click()
  await page.locator('select[id^="tpl-"]').first().selectOption({ label: 'Beto TPL' })
  await page.getByRole('button', { name: 'Salvar lista' }).click()
  await page.getByRole('button', { name: 'Ações da lista fixa' }).waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'Ações da lista fixa' }).click()
  const dlTpl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null)
  await page.getByRole('menuitem', { name: 'Baixar PDF' }).click()
  const arquivoTpl = await dlTpl
  ck(
    'tpl: PDF recebe nome da congregação',
    Boolean(arquivoTpl && arquivoTpl.suggestedFilename() === `TPL ${CONG_TESTE}.pdf`),
    arquivoTpl?.suggestedFilename(),
  )
  await page.evaluate(() => {
    window.__whatsappUrl = ''
    window.open = (url) => {
      window.__whatsappUrl = String(url)
      return null
    }
  })
  await page.getByRole('button', { name: 'Ações da lista fixa' }).click()
  await page.getByRole('menuitem', { name: 'Compartilhar designação' }).click()
  await page.waitForFunction(() => Boolean(window.__whatsappUrl), undefined, { timeout: 10000 })
  const whatsappUrl = await page.evaluate(() => window.__whatsappUrl)
  ck(
    'tpl: compartilhar designação abre WhatsApp com link público',
    /^https:\/\/api\.whatsapp\.com\/send\?text=/.test(whatsappUrl) &&
      decodeURIComponent(whatsappUrl).includes('/tpl/'),
  )
  await shot('14-tpl')
  await shotCard('tpl')

  // ---------- 13) Links publicos /escala/:slug/:setor ----------
  const info = await page
    .evaluate(() => fetch('/api/auth/eu', { credentials: 'include' }).then((r) => r.json()).catch(() => null))
  const slug =
    info && info.usuario && info.usuario.congregacao && info.usuario.congregacao.slug
  ck('auth/eu expoe slug da congregacao', Boolean(slug), JSON.stringify(info).slice(0, 200))
  if (slug) {
    const proximo = new Date()
    proximo.setMonth(proximo.getMonth() + 1)
    const chaveProximo = `${proximo.getFullYear()}-${proximo.getMonth() + 1}`
    const respostaMes = await page.request.get(
      `${BASE_API}/api/escala/publico/${encodeURIComponent(slug)}/CAMPO?mes=${chaveProximo}`,
    )
    const corpoMes = await respostaMes.json()
    ck(
      'publico CAMPO: link respeita o mês pedido',
      corpoMes.chave === chaveProximo,
      JSON.stringify({ pedido: chaveProximo, recebido: corpoMes.chave }),
    )

    for (const [setor, imagem] of [
      ['CAMPO', 'og-campo.png'],
      ['AVI', 'og-avi.png'],
      ['TPL', 'og-tpl.png'],
    ]) {
      const respostaOg = await page.request.get(
        `${BASE_API}/escala/${encodeURIComponent(slug)}/${setor}`,
      )
      const htmlOg = await respostaOg.text()
      ck(
        `og ${setor}: imagem configurada`,
        htmlOg.includes('property="og:image"') && htmlOg.includes(imagem),
      )
      ck(
        `og ${setor}: og:url sem hash`,
        !/<meta property="og:url"[^>]*#/.test(htmlOg),
      )
    }

    await page.goto(`${BASE}/escala/${encodeURIComponent(slug)}/CAMPO`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('h1:has-text("Programação para serviço de campo")', { timeout: 20000 })
    ck('publico CAMPO: programação abre', true)
    ck(
      'publico CAMPO: aviso Territórios Em breve',
      (await page.getByText('Territórios', { exact: true }).count()) > 0 &&
        (await page.getByText('Em breve', { exact: true }).count()) > 0,
    )
    ck('publico CAMPO: sem chamadas de somente leitura', !(await page.locator('text=/somente leitura/i').count()))
    ck('publico CAMPO: sem botões de download', !(await page.locator('button:has-text("Baixar PDF"), button:has-text("Baixar imagem")').count()))
    if ((await page.locator('.escala-hoje-branco').count()) > 0) {
      ck('publico CAMPO: borda ao vivo de hoje', true)
    }
    ck('publico CAMPO: lista única de próximos dias', (await page.locator('h2:has-text("Próximos dias")').count()) > 0)
    ck('publico CAMPO: sem botões de grupo de dias', (await page.locator('[aria-label="Grupos de dias"]').count()) === 0)
    ck('publico CAMPO: sem botão Ir para o app', (await page.locator('button:has-text("Ir para o app")').count()) === 0)
    await shot('15-publico-campo')

    // Modal de info: lista de opções, subpágina de aparência e páginas legais.
    await page.locator('button[aria-label="Sobre o app"]').first().click()
    await page.locator('[role=dialog]').waitFor({ timeout: 10000 })
    ck(
      'info: lista com as 4 opções',
      (await page.locator('[role=dialog] button:has-text("Política de Privacidade")').count()) === 1 &&
        (await page.locator('[role=dialog] button:has-text("Termos de Serviço")').count()) === 1 &&
        (await page.locator('[role=dialog] button:has-text("Aparência")').count()) > 0 &&
        (await page.locator('[role=dialog] button:has-text("Versão")').count()) > 0,
    )
    await page.locator('[role=dialog] button:has-text("Aparência")').click()
    ck(
      'info: Aparência oferece os 3 temas',
      (await page.locator('[role=dialog] button:has-text("Claro")').count()) > 0 &&
        (await page.locator('[role=dialog] button:has-text("Escuro")').count()) > 0 &&
        (await page.locator('[role=dialog] button:has-text("Automático")').count()) > 0,
    )
    await page.locator('[role=dialog] button:has-text("Escuro")').click()
    ck('info: tema escuro aplica no documento', await page.evaluate(() => document.documentElement.classList.contains('dark')))
    await page.locator('[role=dialog] button:has-text("Automático")').click()
    await shot('15b-info-aparencia')
    await page.locator('[role=dialog] button[aria-label="Fechar"]').click()
    await page.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 10000 })

    // Os botões legais saem do sheet e abrem as páginas públicas.
    const urlPublica = page.url()
    await page.locator('button[aria-label="Sobre o app"]').first().click()
    await page.locator('[role=dialog]').waitFor({ timeout: 10000 })
    ck(
      'info: ao reabrir volta para a lista',
      (await page.locator('[role=dialog] button:has-text("Política de Privacidade")').count()) > 0,
    )
    await page.locator('[role=dialog] button:has-text("Política de Privacidade")').click()
    await page.waitForURL('**/privacidade', { timeout: 20000 })
    await page.waitForSelector('h1:has-text("Política de Privacidade")', { timeout: 15000 })
    ck('info: Política abre a página pública', (await page.locator('h1:has-text("Política de Privacidade")').count()) > 0)
    ck('info: Política sem travessão', !(await page.locator('body').innerText()).includes('—'))
    await shot('15c-privacidade')

    await page.goto(urlPublica, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('button[aria-label="Sobre o app"]', { timeout: 15000 })
    await page.locator('button[aria-label="Sobre o app"]').first().click()
    await page.locator('[role=dialog]').waitFor({ timeout: 10000 })
    await page.locator('[role=dialog] button:has-text("Termos de Serviço")').click()
    await page.waitForURL('**/termos', { timeout: 20000 })
    await page.waitForSelector('h1:has-text("Termos de Serviço")', { timeout: 15000 })
    ck('info: Termos abrem a página pública', (await page.locator('h1:has-text("Termos de Serviço")').count()) > 0)
    ck('info: Termos sem travessão', !(await page.locator('body').innerText()).includes('—'))
    await shot('15d-termos')

    await page.goto(`${BASE}/escala/${encodeURIComponent(slug)}/AVI`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('text=/Próxima reunião|Primeira reunião|próximas designações|Não há mais reuniões|Nenhuma escala publicada|Não foi possível carregar/', { timeout: 20000 })
    ck('publico AVI: pagina abre', (await page.locator('h1:has-text("Audio/Vídeo & Indicadores")').count()) > 0)
    ck('publico AVI: sem botao de download', !(await page.locator('button:has-text("Baixar PDF"), button:has-text("Baixar imagem")').count()))
    ck('publico AVI: sem botao copiar link', !(await page.locator('button:has-text("Copiar link")').count()))
    ck('publico AVI: sem botao Ir para o app', (await page.locator('button:has-text("Ir para o app")').count()) === 0)
    ck('publico AVI: sem filtro Mês', (await page.locator('#avi-publico-mes').count()) === 0)
    if (await page.locator('article').count()) {
      ck(
        'publico AVI: lista com funções hierarquizadas',
        (await page.locator('article').first().getByText(/operador áudio/i).count()) > 0,
      )
    }
    ck('publico AVI: sem texto Carregando', (await page.locator('text=/Carregando/').count()) === 0)
    await shot('16-publico-avi')

    await page.goto(`${BASE}/escala/${encodeURIComponent(slug)}/TPL`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForSelector('text=/Próxima designação|Primeira designação|próximas designações|Ainda não há uma escala|Não há mais saídas|Não foi possível carregar/', { timeout: 20000 })
    ck('publico TPL: pagina abre', (await page.locator('h1:has-text("Testemunho Público Local")').count()) > 0)
    ck('publico TPL: mostra dupla fixa', (await page.locator('text=/Beto TPL.*Ana TPL/').count()) > 0)
    ck('publico TPL: sem filtro Mês', (await page.locator('#tpl-publico-mes').count()) === 0)
    ck('publico TPL: sem texto Carregando', (await page.locator('text=/Carregando/').count()) === 0)
    ck('publico TPL: sem botao de download', !(await page.locator('button:has-text("Baixar PDF"), button:has-text("Baixar imagem")').count()))
    ck('publico TPL: sem botao copiar link', !(await page.locator('button:has-text("Copiar link")').count()))
    ck('publico TPL: sem botao Ir para o app', (await page.locator('button:has-text("Ir para o app")').count()) === 0)
    await shot('17-publico-tpl')
  }

  // ---------- 14) Voluntários: TPL no quadro ----------
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 })
  await page.waitForSelector('text=Setores', { timeout: 20000 })
  await page.getByRole('button', { name: 'Voluntários', exact: true }).click()
  await page.waitForSelector('text=Quadro de voluntários', { timeout: 15000 })
  await page.waitForTimeout(500)
  ck('voluntários: TPL no quadro', (await page.locator('article:has-text("Ana TPL"):has-text("TPL")').count()) > 0)
  await shot('18-voluntarios-final')

  // ---------- 15) Home: status pos-geracao ----------
  await page.getByRole('button', { name: 'Designações', exact: true }).click()
  await page.waitForTimeout(700)
  ck('home: cards de setores sem status', (await page.locator('text=Escala pronta').count()) === 0)
  await shot('19-home-final')
} catch (erro) {
  fal += 1
  console.log('FAL - excecao no roteiro :: ' + (erro && erro.message ? erro.message : erro))
  await shot('99-erro').catch(() => {})
}

ck('console sem erros JS', errosConsole.length === 0, errosConsole.slice(0, 5).join(' | '))

console.log(`=== TEST_UX ok=${ok} fal=${fal} ===`)
await browser.close()
process.exit(fal ? 1 : 0)
