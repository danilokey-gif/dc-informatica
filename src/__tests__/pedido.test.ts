import { describe, it, expect } from 'vitest'
import { lerItensDoPedido, totalDoPedido, atrasado, numeroPedido, emAndamento } from '@/lib/pedido'

const item = { productId: null, descricao: 'Fonte para notebook', quantity: 2, unitPrice: 89.9 }

describe('pedidos de clientes', () => {
  it('aceita item sem produto cadastrado e soma o total', () => {
    const r = lerItensDoPedido(JSON.stringify([item, { ...item, descricao: 'Cabo', quantity: 1, unitPrice: 15 }]))
    expect('itens' in r && r.itens).toHaveLength(2)
    expect(totalDoPedido([item])).toBe(179.8)
  })

  it('recusa pedido vazio, sem descrição, quantidade ou preço inválidos', () => {
    for (const json of ['[]', 'x', JSON.stringify([{ ...item, descricao: ' ' }]), JSON.stringify([{ ...item, quantity: 1.5 }]), JSON.stringify([{ ...item, unitPrice: -1 }])]) {
      expect(lerItensDoPedido(json)).toHaveProperty('erro')
    }
  })

  it('só marca atraso em pedido em andamento com previsão passada', () => {
    const hoje = new Date('2026-12-03T00:00:00Z')
    expect(atrasado({ status: 'COMPRADO', previsao: new Date('2026-12-02T12:00:00Z') }, hoje)).toBe(true)
    expect(atrasado({ status: 'COMPRADO', previsao: new Date('2026-12-03T12:00:00Z') }, hoje)).toBe(false)
    expect(atrasado({ status: 'ENTREGUE', previsao: new Date('2026-12-01T12:00:00Z') }, hoje)).toBe(false)
  })

  it('número e situações', () => {
    expect(numeroPedido(3)).toBe('0003')
    expect(emAndamento('CHEGOU')).toBe(true)
    expect(emAndamento('CANCELADO')).toBe(false)
  })
})
