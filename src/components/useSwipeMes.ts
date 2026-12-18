import { useCallback, useEffect, useRef, useState } from 'react'

type SetorComMes = 'CAMPO' | 'AUDIO_VIDEO'
type DirecaoMes = 'anterior' | 'proximo'

export function useSwipeMes({
  ano,
  mes,
  setor,
  habilitado = true,
  aoMudarData,
}: {
  ano: number
  mes: number
  setor: SetorComMes
  habilitado?: boolean
  aoMudarData: (ano: number, mes: number) => void
}) {
  const [mostrarDica, setMostrarDica] = useState(false)
  const [direcaoTransicao, setDirecaoTransicao] = useState<DirecaoMes | null>(null)
  const toqueInicial = useRef<{ x: number; y: number } | null>(null)
  const timerTransicao = useRef<number | null>(null)

  useEffect(() => {
    if (!habilitado || localStorage.getItem(`designa:dica-swipe-mes:${setor}`)) {
      return undefined
    }

    const frame = requestAnimationFrame(() => setMostrarDica(true))
    return () => cancelAnimationFrame(frame)
  }, [habilitado, setor])

  useEffect(
    () => () => {
      if (timerTransicao.current !== null) window.clearTimeout(timerTransicao.current)
    },
    [],
  )

  const mudarData = useCallback(
    (novoAno: number, novoMes: number) => {
      const atual = ano * 12 + mes
      const nova = novoAno * 12 + novoMes
      if (nova === atual) return

      localStorage.setItem(`designa:dica-swipe-mes:${setor}`, '1')
      setMostrarDica(false)
      setDirecaoTransicao(nova > atual ? 'proximo' : 'anterior')
      if (timerTransicao.current !== null) window.clearTimeout(timerTransicao.current)
      timerTransicao.current = window.setTimeout(() => {
        setDirecaoTransicao(null)
        timerTransicao.current = null
      }, 420)
      aoMudarData(novoAno, novoMes)
    },
    [ano, aoMudarData, mes, setor],
  )

  const aoIniciarGesto = useCallback(
    (evento: React.PointerEvent<HTMLDivElement>) => {
      if (!habilitado || evento.pointerType === 'mouse') return
      // Borda esquerda reservada ao gesto de voltar (arrasto para a direita).
      if (evento.clientX < 24) return
      if (
        evento.target instanceof Element &&
        evento.target.closest('button, a, input, select, textarea, [role="button"], [data-no-month-swipe]')
      ) {
        return
      }
      toqueInicial.current = { x: evento.clientX, y: evento.clientY }
    },
    [habilitado],
  )

  const aoFinalizarGesto = useCallback(
    (evento: React.PointerEvent<HTMLDivElement>) => {
      const inicio = toqueInicial.current
      toqueInicial.current = null
      if (!habilitado || !inicio) return

      const deltaX = evento.clientX - inicio.x
      const deltaY = evento.clientY - inicio.y
      if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return

      const novoMes = mes + (deltaX < 0 ? 1 : -1)
      if (novoMes < 0) mudarData(ano - 1, 11)
      else if (novoMes > 11) mudarData(ano + 1, 0)
      else mudarData(ano, novoMes)
    },
    [ano, habilitado, mes, mudarData],
  )

  const aoCancelarGesto = useCallback(() => {
    toqueInicial.current = null
  }, [])

  return {
    aoIniciarGesto,
    aoFinalizarGesto,
    aoCancelarGesto,
    mudarData,
    mostrarDica,
    direcaoTransicao,
  }
}
