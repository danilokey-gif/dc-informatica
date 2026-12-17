import { describe, it, expect } from 'vitest'
import { formatarValor, lerValor } from '@/lib/valor'

describe('valores em reais', () => {
  it('lê os jeitos comuns de digitar', () => {
    expect(['369', '369,00', '369,9', '1234.50', '1.234,56', 'R$ 1.234,56', '1.200', '1.234.567', '0.500'].map(lerValor))
      .toEqual([369, 369, 369.9, 1234.5, 1234.56, 1234.56, 1200, 1234567, 0.5])
    expect(lerValor('')).toBeNaN()
    expect(lerValor(',')).toBeNaN()
    expect(lerValor('1,2,3')).toBeNaN()
  })
  it('mostra sempre os centavos', () => {
    expect([369, 1234.5, 0].map(formatarValor)).toEqual(['369,00', '1.234,50', '0,00'])
  })
})
