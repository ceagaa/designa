import type { CSSProperties, Ref } from 'react'
import type { LinhaFixaTpl } from '../lib/tpl'
import { forwardRef } from 'react'
import { CITACAO, CORES, CORES_PLANILHA } from '../lib/constants'
import { TITULO_TPL, diaTexto } from '../lib/tpl'
import CabecalhoEscala from './CabecalhoEscala'

const borda: CSSProperties = { borderColor: CORES_PLANILHA.linha }

/**
 * Cartão do TPL para impressão/PDF: uma linha por período recorrente fixo.
 */
const TplCard = forwardRef(function TplCard(
  { congregacao, linhas, vazio }: {
    congregacao: string
    linhas: LinhaFixaTpl[]
    vazio?: string
  },
  ref: Ref<HTMLDivElement>,
) {
  return (
    <div ref={ref} className="escala-card mx-auto w-[760px] bg-white">
      <CabecalhoEscala
        titulo={TITULO_TPL}
        congregacao={congregacao}
        mesRotulo="Lista fixa"
      />

      {!linhas.length ? (
        <div className="flex h-[120px] items-center justify-center px-6">
          <span className="text-center text-[16px] font-semibold">
            {vazio ?? 'Nenhum período cadastrado.'}
          </span>
        </div>
      ) : (
        <table
          className="mt-2 w-full table-fixed border-collapse text-center text-[16px]"
          style={{ color: CORES_PLANILHA.texto }}
        >
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '28%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '24%' }} />
          </colgroup>
          <tbody>
            <tr>
              <th scope="col" className="h-[44px] px-2 text-[15px] font-bold text-white" style={{ backgroundColor: CORES_PLANILHA.mes, ...borda }}>
                Período
              </th>
              <th scope="col" className="h-[44px] px-2 text-[15px] font-bold text-white" style={{ backgroundColor: CORES_PLANILHA.mes, ...borda }}>
                Retirada
              </th>
              <th scope="col" className="h-[44px] px-2 text-[15px] font-bold text-white" style={{ backgroundColor: CORES_PLANILHA.mes, ...borda }}>
                Local
              </th>
              <th scope="col" className="h-[44px] px-2 text-[15px] font-bold text-white" style={{ backgroundColor: CORES_PLANILHA.mes, ...borda }}>
                Dupla
              </th>
            </tr>

            {linhas.map((linha, i) => (
              <tr
                key={linha.id}
                style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F9FBFD' }}
              >
                <td className="h-[50px] px-2 font-bold" style={borda}>
                  {diaTexto(linha.diaSemana)} · {linha.turno}
                </td>
                <td className="h-[50px] px-2" style={borda}>
                  <span className="block font-semibold">{linha.ponto}</span>
                </td>
                <td className="h-[50px] px-2" style={borda}>
                  {linha.local || 'A definir'}
                </td>
                <td className="h-[50px] px-2 font-semibold" style={borda}>
                  {linha.dupla.length ? (
                    <span className="block break-words leading-snug">
                      {linha.dupla.join(' · ')}
                    </span>
                  ) : (
                    <span style={{ color: CORES_PLANILHA.mes }}>Sem dupla</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="flex h-[30px] items-center justify-end px-6">
        <p className="text-[12px] font-semibold" style={{ color: CORES_PLANILHA.texto }}>
          {congregacao}
        </p>
      </div>

      <div className="flex h-[35px] items-center justify-center px-6 pb-2">
        <p className="text-center text-[15px] font-bold" style={{ color: CORES.vinho }}>
          {CITACAO}
        </p>
      </div>
    </div>
  )
})

export default TplCard
