import { describe, it, expect } from 'vitest'
import { horaDeEmissao } from '@/lib/nfse/hora-emissao'
import { montarXmlDps } from '@/lib/nfse/dps'

describe('hora de emissão da NFS-e (rejeição E0008)', () => {
  it('fica 1 minuto antes de agora', () => {
    expect(horaDeEmissao(new Date('2026-12-10T15:26:18Z')).toISOString()).toBe('2026-12-10T15:25:18.000Z')
  })

  it('a DPS sai com dhEmi pelo menos 1 minuto no passado', () => {
    const antes = Date.now()
    const { xml } = montarXmlDps({
      ambiente: 'producao', codigoMunicipio: '3529005', serie: '1', numero: 1,
      dataCompetencia: new Date(), prestador: { documento: '11222333000181' },
      tomador: { documento: '12345678909', nome: 'Cliente de Teste' },
      servico: { codigoTributacaoNacional: '140101', descricao: 'Teste', valor: 10 },
      aliquotaIss: 0, regimeTributario: 'MEI',
    })
    const dhEmi = new Date(xml.match(/<dhEmi>([^<]*)<\/dhEmi>/)![1]).getTime()
    expect(dhEmi).toBeLessThanOrEqual(antes - 59_000)
  })
})
