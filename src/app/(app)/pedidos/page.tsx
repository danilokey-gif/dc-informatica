import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { inicioDoDiaUTC, formatarDataUTC } from '@/lib/dates'
import { EM_ANDAMENTO, STATUS_PEDIDO, atrasado, numeroPedido, type StatusPedido } from '@/lib/pedido'
import { codigoCliente } from '@/lib/cliente'

export const dynamic = 'force-dynamic'

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default async function PedidosPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  const escolhido = status && (status in STATUS_PEDIDO || status === 'TODOS') ? status : 'ANDAMENTO'
  const pedidos = await prisma.pedido.findMany({
    where: escolhido === 'TODOS' ? {} : { status: escolhido === 'ANDAMENTO' ? { in: EM_ANDAMENTO } : escolhido },
    orderBy: { createdAt: 'desc' },
    include: { customer: { select: { name: true, codigo: true } }, items: { select: { descricao: true, quantity: true } } },
  })
  const hoje = inicioDoDiaUTC()
  const abas = [['ANDAMENTO', 'Em andamento'], ...Object.entries(STATUS_PEDIDO).map(([k, v]) => [k, v.rotulo]), ['TODOS', 'Todos']]

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <h2>Pedidos</h2>
        <Link href="/pedidos/novo" className="btn btn-primary">Novo Pedido</Link>
      </div>

      <div className="flex gap-4" style={{ flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        {abas.map(([chave, rotulo]) => (
          <Link key={chave} href={`/pedidos?status=${chave}`} className={`btn ${chave === escolhido ? 'btn-primary' : 'btn-outline'}`} style={{ padding: '0.35rem 0.8rem', fontSize: '0.85rem' }}>{rotulo}</Link>
        ))}
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Nº</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Previsão</th><th>Situação</th></tr></thead>
          <tbody>
            {pedidos.length === 0 && <tr><td colSpan={6} className="text-center text-muted" style={{ padding: '2rem' }}>Nenhum pedido aqui.</td></tr>}
            {pedidos.map(p => {
              const s = STATUS_PEDIDO[p.status as StatusPedido]
              return (
                <tr key={p.id}>
                  <td><Link href={`/pedidos/${p.id}`} className="text-primary" style={{ fontWeight: 600 }}>{numeroPedido(p.numero)}</Link></td>
                  <td><Link href={`/pedidos/${p.id}`}>{codigoCliente(p.customer.codigo)} · {p.customer.name}</Link></td>
                  <td>{p.items.map(i => `${i.quantity}x ${i.descricao}`).join(', ')}</td>
                  <td>{moeda(p.total)}</td>
                  <td style={atrasado(p, hoje) ? { color: 'var(--accent-red)', fontWeight: 600 } : undefined}>
                    {p.previsao ? formatarDataUTC(p.previsao) : '-'}{atrasado(p, hoje) ? ' (atrasado)' : ''}
                  </td>
                  <td><span className={`badge ${s?.badge}`} style={{ padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.75rem', fontWeight: 600 }}>{s?.rotulo ?? p.status}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
