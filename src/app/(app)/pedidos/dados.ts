import { prisma } from '@/lib/prisma'

/** Listas usadas no formulário de pedido. */
export function dadosDoFormulario() {
  return Promise.all([
    prisma.customer.findMany({ orderBy: { name: 'asc' }, select: { id: true, codigo: true, name: true, document: true } }),
    prisma.product.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, salePrice: true, stockQty: true } }),
  ])
}
