import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import BotaoExcluir from '@/components/BotaoExcluir'
import { formatarDataUTC } from '@/lib/dates'
import { STATUS_PEDIDO, emAndamento, numeroPedido, type StatusPedido } from '@/lib/pedido'
import { codigoCliente } from '@/lib/cliente'
import { entregarPedido, excluirPedido, mudarStatus } from '../actions'
import EntregarForm from '../EntregarForm'

export const dynamic = 'force-dynamic'

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const pedido = await prisma.pedido.findUnique({
    where: { id },
    include: { customer: { select: { id: true, codigo: true, name: true, phone: true } }, items: true },
  })
  if (!pedido) notFound()

  const andamento = emAndamento(pedido.status)
  const s = STATUS_PEDIDO[pedido.status as StatusPedido]
  const etapas = ['ABERTO', 'COMPRADO', 'CHEGOU'] as const

  return (
    <div className="animate-fade-in" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.25rem' }}>Pedido {numeroPedido(pedido.numero)}</h2>
          <span className={`badge ${s?.badge}`} style={{ padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600 }}>{s?.rotulo ?? pedido.status}</span>
        </div>
        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          {andamento && <Link href={`/pedidos/${pedido.id}/editar`} className="btn btn-outline">Editar</Link>}
          {!pedido.saleId && <BotaoExcluir action={excluirPedido.bind(null, pedido.id)} confirmar={`Excluir o pedido ${numeroPedido(pedido.numero)}?`} depois="/pedidos" estilo="botao" />}
          <Link href="/pedidos" className="text-muted">Voltar</Link>
        </div>
      </div>

      <div className="card mb-4">
        <p style={{ marginTop: 0 }}>
          <strong>Cliente:</strong> <Link href={`/clientes/${pedido.customer.id}`} className="text-primary">{codigoCliente(pedido.customer.codigo)} · {pedido.customer.name}</Link>
          {pedido.customer.phone ? ` · ${pedido.customer.phone}` : ''}
        </p>
        <p><strong>Feito em:</strong> {pedido.createdAt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
          {pedido.previsao ? <> · <strong>Previsão:</strong> {formatarDataUTC(pedido.previsao)}</> : null}</p>
        {pedido.observacao && <p style={{ whiteSpace: 'pre-wrap' }}><strong>Observações:</strong> {pedido.observacao}</p>}
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Item</th><th>Qtd.</th><th>Preço</th><th>Subtotal</th></tr></thead>
            <tbody>
              {pedido.items.map(i => <tr key={i.id}><td>{i.descricao}</td><td>{i.quantity}</td><td>{moeda(i.unitPrice)}</td><td>{moeda(i.quantity * i.unitPrice)}</td></tr>)}
            </tbody>
          </table>
        </div>
        <p style={{ textAlign: 'right', fontWeight: 700, marginBottom: 0 }}>Total: {moeda(pedido.total)}</p>
      </div>

      {andamento && (
        <>
          <div className="card mb-4">
            <h3 style={{ marginTop: 0 }}>Andamento</h3>
            <div className="flex gap-4" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              {etapas.map(e => (
                <form key={e} action={mudarStatus.bind(null, pedido.id, e)}>
                  <button className={`btn ${pedido.status === e ? 'btn-primary' : 'btn-outline'}`} disabled={pedido.status === e}>{STATUS_PEDIDO[e].rotulo}</button>
                </form>
              ))}
              <form action={mudarStatus.bind(null, pedido.id, 'CANCELADO')}>
                <button className="btn btn-outline" style={{ color: 'var(--accent-red)', borderColor: 'var(--accent-red)' }}>Cancelar pedido</button>
              </form>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Entregar ao cliente</h3>
            <p className="text-muted" style={{ fontSize: '0.85rem' }}>
              Gera a venda com os preços deste pedido e as contas a receber. Item que não está no cadastro de produtos é cadastrado
              automaticamente; antes de emitir a NF-e, complete o NCM dele em Produtos.
            </p>
            <EntregarForm action={entregarPedido.bind(null, pedido.id)} />
          </div>
        </>
      )}

      {pedido.status === 'CANCELADO' && (
        <form action={mudarStatus.bind(null, pedido.id, 'ABERTO')}><button className="btn btn-outline">Reabrir pedido</button></form>
      )}
      {pedido.saleId && <Link href={`/vendas/${pedido.saleId}/imprimir`} className="btn btn-primary">Ver a venda deste pedido</Link>}
    </div>
  )
}
