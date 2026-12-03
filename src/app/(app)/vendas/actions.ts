'use server'

import { prisma } from "@/lib/prisma"
import { lancarParcelasDaVenda } from "@/lib/venda-parcelas"
import { precoDoItem } from "@/lib/preco-item"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

interface CartItem {
  productId: string
  quantity: number
  unitPrice: number
}

export async function createSale(formData: FormData) {
  const customerId = (formData.get('customerId') as string) || null
  const paymentMethod = formData.get('paymentMethod') as string
  const parcelas = parseInt(formData.get('parcelas') as string) || 1
  const jaPago = formData.get('jaPago') === '1'
  const semNotaFiscal = formData.get('notaFiscal') === 'sem'
  const itemsJson = formData.get('itemsJson') as string
  const items: CartItem[] = JSON.parse(itemsJson || '[]')

  if (items.length === 0) {
    throw new Error('Adicione ao menos um produto à venda.')
  }

  const sale = await prisma.$transaction(async (tx) => {
    let total = 0
    const saleItemsData = []

    for (const item of items) {
      const product = await tx.product.findUnique({ where: { id: item.productId } })
      if (!product) {
        throw new Error('Produto não encontrado.')
      }
      if (product.stockQty < item.quantity) {
        throw new Error(`Estoque insuficiente para "${product.name}". Disponível: ${product.stockQty}`)
      }

      await tx.product.update({
        where: { id: item.productId },
        data: { stockQty: { decrement: item.quantity } }
      })

      // Vale o preço combinado na tela (desconto, acréscimo), não o do cadastro do produto.
      const unitPrice = precoDoItem(item.unitPrice, product.name)
      total += unitPrice * item.quantity
      saleItemsData.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice
      })
    }

    total = Math.round(total * 100) / 100

    const novaVenda = await tx.sale.create({
      data: {
        customerId: customerId || undefined,
        paymentMethod: parcelas > 1 ? `${paymentMethod} (${parcelas}x)` : paymentMethod,
        total,
        semNotaFiscal,
        items: { create: saleItemsData }
      }
    })

    await lancarParcelasDaVenda(tx, novaVenda, { paymentMethod, parcelas, jaPago })

    return novaVenda
  })

  redirect(`/vendas/${sale.id}/imprimir`)
}

export async function updateSaleInvoice(id: string, formData: FormData) {
  const invoiceType = (formData.get('invoiceType') as string) || null
  const invoiceNumber = (formData.get('invoiceNumber') as string) || null

  await prisma.sale.update({
    where: { id },
    data: { invoiceType, invoiceNumber }
  })

  redirect(`/vendas/${id}/imprimir`)
}

export async function deleteSale(id: string) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: { items: true, nfeEmissoes: true }
  })

  if (!sale) throw new Error('Venda não encontrada.')

  // Se houver NFe autorizada que não foi cancelada, não podemos excluir simplesmente.
  const nfeAutorizada = sale.nfeEmissoes.find(e => e.status === 'AUTORIZADA')
  if (nfeAutorizada) {
    throw new Error('Esta venda possui uma NF-e autorizada. Cancele a NF-e primeiro antes de excluir a venda.')
  }

  await prisma.$transaction(async (tx) => {
    // 1. Restaurar estoque
    for (const item of sale.items) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stockQty: { increment: item.quantity } }
      })
    }

    // 2. Excluir lançamentos financeiros associados
    await tx.financeTransaction.deleteMany({
      where: { saleId: id }
    })

    // 3. Excluir tentativas de emissões NFe
    await tx.nfeEmissao.deleteMany({
      where: { saleId: id }
    })

    // Se a venda veio de um pedido, ele volta a ficar pronto para entregar.
    await tx.pedido.updateMany({ where: { saleId: id }, data: { saleId: null, status: 'CHEGOU' } })

    // 4. Excluir os itens e a própria venda (cascade costuma cuidar dos itens, mas podemos garantir)
    await tx.saleItem.deleteMany({
      where: { saleId: id }
    })
    
    await tx.sale.delete({
      where: { id }
    })
  })

  revalidatePath('/vendas')
}
