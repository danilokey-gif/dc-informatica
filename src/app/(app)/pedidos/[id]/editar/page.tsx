import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { emAndamento, numeroPedido } from '@/lib/pedido'
import PedidoForm from '../../PedidoForm'
import { atualizarPedido } from '../../actions'
import { dadosDoFormulario } from '../../dados'

export const dynamic = 'force-dynamic'

export default async function EditarPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [pedido, [clientes, produtos]] = await Promise.all([
    prisma.pedido.findUnique({ where: { id }, include: { items: true } }),
    dadosDoFormulario(),
  ])
  if (!pedido) notFound()
  if (!emAndamento(pedido.status)) redirect(`/pedidos/${id}`)

  return (
    <div className="animate-fade-in" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="flex justify-between items-center mb-4">
        <h2>Editar pedido {numeroPedido(pedido.numero)}</h2>
        <Link href={`/pedidos/${id}`} className="text-muted">Voltar</Link>
      </div>
      <PedidoForm
        action={atualizarPedido.bind(null, id)}
        clientes={clientes}
        produtos={produtos}
        rotulo="Salvar alterações"
        inicial={{
          customerId: pedido.customerId,
          previsao: pedido.previsao?.toISOString().slice(0, 10) ?? '',
          observacao: pedido.observacao ?? '',
          itens: pedido.items.map(i => ({ productId: i.productId, descricao: i.descricao, quantity: i.quantity, unitPrice: i.unitPrice })),
        }}
      />
    </div>
  )
}
