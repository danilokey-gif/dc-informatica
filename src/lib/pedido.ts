/** Pedidos = encomendas de clientes: acompanhadas até a entrega, quando viram venda. */
export const STATUS_PEDIDO = {
  ABERTO: { rotulo: 'A comprar', badge: 'badge-warning' },
  COMPRADO: { rotulo: 'Aguardando chegar', badge: 'badge-neutral' },
  CHEGOU: { rotulo: 'Pronto para entregar', badge: 'badge-success' },
  ENTREGUE: { rotulo: 'Entregue', badge: 'badge-neutral' },
  CANCELADO: { rotulo: 'Cancelado', badge: 'badge-danger' },
} as const

export type StatusPedido = keyof typeof STATUS_PEDIDO

/** Situações em que o pedido ainda está em andamento (e pode ser editado, entregue ou cancelado). */
export const EM_ANDAMENTO: StatusPedido[] = ['ABERTO', 'COMPRADO', 'CHEGOU']
export const emAndamento = (status: string) => (EM_ANDAMENTO as string[]).includes(status)

export const numeroPedido = (n: number) => String(n).padStart(4, '0')

export interface ItemPedido {
  productId: string | null
  descricao: string
  quantity: number
  unitPrice: number
}

export const totalDoPedido = (itens: { quantity: number; unitPrice: number }[]) =>
  Math.round(itens.reduce((s, i) => s + i.quantity * i.unitPrice, 0) * 100) / 100

/** Confere os itens enviados pelo formulário; devolve os itens limpos ou o motivo da recusa. */
export function lerItensDoPedido(json: string): { itens: ItemPedido[] } | { erro: string } {
  let brutos: unknown
  try { brutos = JSON.parse(json || '[]') } catch { return { erro: 'Itens do pedido ilegíveis.' } }
  if (!Array.isArray(brutos) || brutos.length === 0) return { erro: 'Adicione ao menos um item ao pedido.' }

  const itens: ItemPedido[] = []
  for (const b of brutos as Partial<ItemPedido>[]) {
    const descricao = String(b?.descricao ?? '').trim()
    const quantity = Number(b?.quantity)
    const unitPrice = Number(b?.unitPrice)
    if (!descricao) return { erro: 'Todo item precisa de uma descrição.' }
    if (!Number.isInteger(quantity) || quantity < 1) return { erro: `Quantidade inválida em "${descricao}".` }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return { erro: `Preço inválido em "${descricao}".` }
    itens.push({ productId: b.productId || null, descricao, quantity, unitPrice })
  }
  return { itens }
}

/** Previsão vencida: pedido ainda em andamento com a data prevista anterior a hoje. */
export const atrasado = (p: { status: string; previsao: Date | null }, hoje: Date) =>
  emAndamento(p.status) && !!p.previsao && p.previsao.toISOString().slice(0, 10) < hoje.toISOString().slice(0, 10)
