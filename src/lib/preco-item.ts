/** Preço unitário recebido da tela de venda: obrigatório, não negativo, em centavos. */
export function precoDoItem(valor: unknown, produto: string): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) throw new Error(`Preço unitário inválido em "${produto}".`)
  return Math.round(valor * 100) / 100
}
