import Link from 'next/link'
import PedidoForm from '../PedidoForm'
import { criarPedido } from '../actions'
import { dadosDoFormulario } from '../dados'

export const dynamic = 'force-dynamic'

export default async function NovoPedidoPage() {
  const [clientes, produtos] = await dadosDoFormulario()
  return (
    <div className="animate-fade-in" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="flex justify-between items-center mb-4">
        <h2>Novo Pedido</h2>
        <Link href="/pedidos" className="text-muted">Voltar</Link>
      </div>
      <PedidoForm action={criarPedido} clientes={clientes} produtos={produtos} rotulo="Salvar pedido" />
    </div>
  )
}
