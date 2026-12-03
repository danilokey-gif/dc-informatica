import type { Prisma } from '@prisma/client'
import { dividirEmParcelas } from './dates'

/** Contas a receber de uma venda (usado na venda direta e na entrega de um pedido). */
export async function lancarParcelasDaVenda(
  tx: Prisma.TransactionClient,
  venda: { id: string; createdAt: Date; total: number; customerId: string | null },
  pagamento: { paymentMethod: string; parcelas: number; jaPago: boolean },
) {
  const { paymentMethod, parcelas, jaPago } = pagamento
  const valores = dividirEmParcelas(venda.total, parcelas)
  const codigo = venda.id.slice(-6).toUpperCase()

  for (let i = 0; i < parcelas; i++) {
    const dataVencimento = new Date(venda.createdAt)
    if (i > 0) dataVencimento.setDate(dataVencimento.getDate() + (30 * i))

    // A primeira parcela pode ser recebida no ato, as demais são pendentes
    const parcelaPaga = i === 0 ? jaPago : false

    await tx.financeTransaction.create({
      data: {
        type: 'RECEITA',
        description: parcelas > 1 ? `Venda #${codigo} (Parc. ${i + 1}/${parcelas})` : `Venda #${codigo}`,
        amount: valores[i],
        dueDate: dataVencimento,
        paidDate: parcelaPaga ? venda.createdAt : null,
        status: parcelaPaga ? 'PAGO' : 'PENDENTE',
        paymentMethod,
        customerId: venda.customerId || undefined,
        saleId: venda.id,
      }
    })
  }
}
