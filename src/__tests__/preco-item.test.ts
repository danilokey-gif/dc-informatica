import { describe, it, expect } from 'vitest'
import { precoDoItem } from '@/lib/preco-item'

describe('preço do item na venda direta', () => {
  it('usa o preço digitado, arredondado em centavos (inclusive zero, para brinde)', () => {
    expect(precoDoItem(79.999, 'Cabo')).toBe(80)
    expect(precoDoItem(0, 'Cabo')).toBe(0)
  })

  it('recusa preço ausente, negativo ou que não é número', () => {
    for (const v of [undefined, null, -1, NaN, Infinity, '10']) expect(() => precoDoItem(v, 'Cabo')).toThrow(/Cabo/)
  })
})
