'use server'

import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { emAndamento, lerItensDoPedido, numeroPedido, totalDoPedido } from '@/lib/pedido'
import { lancarParcelasDaVenda } from '@/lib/venda-parcelas'
import { mensagemDoErro } from '@/lib/mensagem-erro'

export type Resultado = { erro?: string }

function lerFormulario(formData: FormData) {
  const customerId = String(formData.get('customerId') || '')
  if (!customerId) return { erro: 'Escolha o cliente.' }
  const lidos = lerItensDoPedido(String(formData.get('itemsJson') || ''))
  if ('erro' in lidos) return lidos
  const previsao = String(formData.get('previsao') || '')
  return {
    customerId,
    itens: lidos.itens,
    previsao: previsao ? new Date(`${previsao}T12:00:00.000Z`) : null,
    observacao: String(formData.get('observacao') || '').trim() || null,
  }
}

export async function criarPedido(_: Resultado, formData: FormData): Promise<Resultado> {
  const d = lerFormulario(formData)
  if ('erro' in d) return { erro: d.erro }
  const pedido = await prisma.pedido.create({
    data: { customerId: d.customerId, previsao: d.previsao, observacao: d.observacao, total: totalDoPedido(d.itens), items: { create: d.itens } },
  })
  revalidatePath('/pedidos')
  redirect(`/pedidos/${pedido.id}`)
}

export async function atualizarPedido(id: string, _: Resultado, formData: FormData): Promise<Resultado> {
  const d = lerFormulario(formData)
  if ('erro' in d) return { erro: d.erro }
  const atual = await prisma.pedido.findUnique({ where: { id }, select: { status: true } })
  if (!atual || !emAndamento(atual.status)) return { erro: 'Este pedido já foi encerrado e não pode ser alterado.' }
  await prisma.pedido.update({
    where: { id },
    data: { customerId: d.customerId, previsao: d.previsao, observacao: d.observacao, total: totalDoPedido(d.itens), items: { deleteMany: {}, create: d.itens } },
  })
  revalidatePath('/pedidos')
  redirect(`/pedidos/${id}`)
}

/** Muda a etapa de um pedido em andamento, ou reabre um cancelado. */
export async function mudarStatus(id: string, status: 'ABERTO' | 'COMPRADO' | 'CHEGOU' | 'CANCELADO') {
  await prisma.pedido.updateMany({ where: { id, status: { not: 'ENTREGUE' } }, data: { status } })
  revalidatePath('/pedidos')
  revalidatePath(`/pedidos/${id}`)
}

export async function excluirPedido(id: string): Promise<{ ok?: boolean; erro?: string }> {
  const p = await prisma.pedido.findUnique({ where: { id }, select: { saleId: true } })
  if (p?.saleId) return { erro: 'Este pedido já virou venda. Exclua a venda antes, se for o caso.' }
  await prisma.pedido.deleteMany({ where: { id } })
  revalidatePath('/pedidos')
  return { ok: true }
}

/**
 * Entrega o pedido: gera a venda com os preços combinados e as contas a receber.
 * Item digitado à mão vira produto no cadastro (a NF-e precisa dele; o NCM é preenchido lá).
 * Se o estoque não cobre a quantidade (mercadoria comprada só para este pedido e sem entrada), a
 * falta é considerada recebida agora: o estoque não fica negativo e excluir a venda devolve os itens.
 */
export async function entregarPedido(id: string, _: Resultado, formData: FormData): Promise<Resultado> {
  const paymentMethod = String(formData.get('paymentMethod') || '')
  if (!paymentMethod) return { erro: 'Escolha a forma de pagamento.' }
  const parcelas = Math.min(12, Math.max(1, Number(formData.get('parcelas')) || 1))
  const jaPago = formData.get('jaPago') === '1'
  const semNotaFiscal = formData.get('notaFiscal') === 'sem'

  let vendaId: string
  try {
    vendaId = await prisma.$transaction(async tx => {
      // Marca primeiro: um duplo clique não gera duas vendas.
      const trava = await tx.pedido.updateMany({ where: { id, saleId: null, status: { in: ['ABERTO', 'COMPRADO', 'CHEGOU'] } }, data: { status: 'ENTREGUE' } })
      if (trava.count !== 1) throw new Error('Este pedido já foi entregue ou cancelado.')
      const pedido = await tx.pedido.findUniqueOrThrow({ where: { id }, include: { items: true } })

      const itensDaVenda: { productId: string; quantity: number; unitPrice: number }[] = []
      for (const item of pedido.items) {
        let produto = item.productId ? await tx.product.findUnique({ where: { id: item.productId } }) : null
        if (!produto) {
          produto = await tx.product.create({ data: { name: item.descricao, salePrice: item.unitPrice, description: `Criado pelo pedido ${numeroPedido(pedido.numero)}` } })
          await tx.pedidoItem.update({ where: { id: item.id }, data: { productId: produto.id } })
        }
        // Relê o estoque a cada item: o mesmo produto pode aparecer duas vezes no pedido.
        await tx.product.update({ where: { id: produto.id }, data: { stockQty: Math.max(0, produto.stockQty - item.quantity) } })
        itensDaVenda.push({ productId: produto.id, quantity: item.quantity, unitPrice: item.unitPrice })
      }

      const venda = await tx.sale.create({
        data: {
          customerId: pedido.customerId,
          paymentMethod: parcelas > 1 ? `${paymentMethod} (${parcelas}x)` : paymentMethod,
          total: totalDoPedido(pedido.items),
          semNotaFiscal,
          items: { create: itensDaVenda },
        },
      })
      await lancarParcelasDaVenda(tx, venda, { paymentMethod, parcelas, jaPago })
      await tx.pedido.update({ where: { id }, data: { saleId: venda.id } })
      return venda.id
    }, { timeout: 30000 })
  } catch (e) {
    console.error('[Pedidos] entregar:', e)
    return { erro: mensagemDoErro(e) || 'Não consegui gerar a venda.' }
  }

  revalidatePath('/pedidos')
  revalidatePath('/vendas')
  redirect(`/vendas/${vendaId}/imprimir`)
}
