/**
 * Lê um valor em reais digitado: "1.234,5", "1234.50", "360" ou "1.234" → número (NaN se não for).
 * Com vírgula, o ponto é separador de milhar. Sem vírgula, o ponto também é milhar quando há
 * exatamente três algarismos depois dele: "1.200" é mil e duzentos, não um e vinte.
 */
export function lerValor(texto: string): number {
  const t = texto.replace(/[R$\s]/g, '')
  if (!t) return NaN
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'))
  return Number(/^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)
}

/** 369 → "369,00"; 1234.5 → "1.234,50". */
export const formatarValor = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
