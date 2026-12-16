import { describe, it, expect } from 'vitest'
import { acharChaves, descricaoNaNota, parcelasDaLicenca, finalDaChave, normalizarChave, situacaoDaLicenca, somarMeses } from '@/lib/licenca'

// Chaves fictícias.
const A = 'AAAAA-BBBBB-CCCCC-DDDDD-11111', B = 'FFFFF-GGGGG-HHHHH-JJJJJ-22222'
const d = (s: string) => new Date(`${s}T12:00:00Z`)

describe('licenças digitais', () => {
  it('acha as chaves no texto do e-mail, sem repetir', () => {
    expect(acharChaves(`Obrigado! Chave: ${A}.\nOutra: ${B.toLowerCase()}\nRepetindo ${A}`)).toEqual([A, B])
    expect(acharChaves(A.replace(/-/g, '–'))).toEqual([A])
    expect(acharChaves('Pedido 12345-67890, sem chave')).toEqual([])
    expect(acharChaves(`${A}-99999`)).toEqual([])
  })

  it('acha as 15 chaves de um pedido do distribuidor', () => {
    const lista = Array.from({ length: 15 }, (_, i) => `AAAAA-BBBBB-CCCCC-DDDDD-${String(i).padStart(5, '0')}`)
    expect(acharChaves(lista.map((c, i) => `${i + 1}) Microsoft 365\t${c}`).join('\r\n'))).toEqual(lista)
  })

  it('compara chaves sem ligar para traço e maiúsculas', () => {
    expect(normalizarChave(A.toLowerCase())).toBe(normalizarChave(A.replace(/-/g, ' ')))
    expect(finalDaChave(A)).toBe('11111')
  })

  it('situação segue o vencimento só depois da entrega', () => {
    const hoje = d('2026-12-16')
    expect(situacaoDaLicenca({ status: 'DISPONIVEL', validade: d('2026-01-01') }, hoje)).toBe('DISPONIVEL')
    expect(situacaoDaLicenca({ status: 'ENTREGUE', validade: null }, hoje)).toBe('ENTREGUE')
    expect(situacaoDaLicenca({ status: 'ENTREGUE', validade: d('2026-12-15') }, hoje)).toBe('VENCIDA')
    expect(situacaoDaLicenca({ status: 'ENTREGUE', validade: d('2026-12-16') }, hoje)).toBe('VENCENDO')
    expect(situacaoDaLicenca({ status: 'ENTREGUE', validade: d('2027-12-16') }, hoje)).toBe('ENTREGUE')
  })

  it('parcelas somam o preço exato e só a primeira pode estar paga', () => {
    const p = parcelasDaLicenca({ preco: 100, parcelas: 3, primeiroVencimento: d('2026-12-31'), jaPago: true, pagoEm: d('2026-12-16') })
    expect(p.reduce((s, x) => s + Math.round(x.valor * 100), 0)).toBe(10000)
    expect(p.map(x => x.vencimento.toISOString().slice(0, 10))).toEqual(['2026-12-16', '2027-01-31', '2027-02-28'])
    expect(p.map(x => !!x.pagoEm)).toEqual([true, false, false])
  })

  it('descrição da nota não leva a chave', () => {
    expect(descricaoNaNota({ produto: 'Microsoft 365 Personal', meses: 12 })).toBe('Serviço de instalação, ativação e configuração de Microsoft 365 Personal, com licença digital de 12 meses')
    expect(descricaoNaNota({ produto: 'Office Home', meses: null })).toBe('Serviço de instalação, ativação e configuração de Office Home, com licença digital permanente')
  })

  it('soma meses sem pular de mês', () => {
    expect(somarMeses(d('2026-12-16'), 12).toISOString().slice(0, 10)).toBe('2027-12-16')
    expect(somarMeses(d('2027-01-31'), 1).toISOString().slice(0, 10)).toBe('2027-02-28')
  })
})
