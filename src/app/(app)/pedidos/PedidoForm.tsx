'use client'

import { useActionState, useState } from 'react'
import SearchableSelect from '@/components/SearchableSelect'
import QuickCustomerModal, { QuickCustomerData } from '@/components/QuickCustomerModal'
import { createCustomerQuick } from '../clientes/actions'
import { opcaoCliente } from '@/lib/cliente'
import { totalDoPedido, type ItemPedido } from '@/lib/pedido'
import type { Resultado } from './actions'

interface Cliente { id: string; codigo: number; name: string; document?: string | null }
interface Produto { id: string; name: string; salePrice: number; stockQty: number }

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function PedidoForm({ action, clientes, produtos, inicial, rotulo }: {
  action: (estado: Resultado, formData: FormData) => Promise<Resultado>
  clientes: Cliente[]
  produtos: Produto[]
  inicial?: { customerId: string; previsao: string; observacao: string; itens: ItemPedido[] }
  rotulo: string
}) {
  const [estado, enviar, enviando] = useActionState(action, {})
  const [lista, setLista] = useState(clientes)
  const [customerId, setCustomerId] = useState(inicial?.customerId || '')
  const [novoNome, setNovoNome] = useState<string | null>(null)
  const [itens, setItens] = useState<ItemPedido[]>(inicial?.itens || [])
  // Campos controlados: o React limpa formulários após uma Server Action, e um erro não pode apagar o que foi digitado.
  const [previsao, setPrevisao] = useState(inicial?.previsao || '')
  const [observacao, setObservacao] = useState(inicial?.observacao || '')

  const [productId, setProductId] = useState('')
  const [descricao, setDescricao] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  const [preco, setPreco] = useState('')
  const [erroItem, setErroItem] = useState('')

  async function salvarCliente(data: QuickCustomerData) {
    const novo = await createCustomerQuick(data)
    setLista(l => [...l, novo])
    setCustomerId(novo.id)
  }

  function adicionar() {
    const nome = descricao.trim()
    if (!nome) return setErroItem('Escolha um produto ou digite o que o cliente pediu.')
    if (quantidade < 1) return setErroItem('Quantidade inválida.')
    if (preco === '' || Number(preco) < 0) return setErroItem('Informe o preço combinado (pode ser 0 se ainda não souber).')
    setErroItem('')
    setItens([...itens, { productId: productId || null, descricao: nome, quantity: quantidade, unitPrice: Number(preco) }])
    setProductId(''); setDescricao(''); setQuantidade(1); setPreco('')
  }

  return (
    <form action={enviar}>
      <div className="card mb-4">
        <div className="input-group">
          <label className="input-label" htmlFor="cliente">Cliente *</label>
          <SearchableSelect
            id="cliente"
            value={customerId}
            onValueChange={setCustomerId}
            required
            placeholder="Digite o código, o nome ou o CPF/CNPJ..."
            options={lista.map(c => opcaoCliente(c, true))}
            onCreateNew={setNovoNome}
          />
          <input type="hidden" name="customerId" value={customerId} />
        </div>
      </div>

      <div className="card mb-4">
        <h3 className="mb-4">Itens pedidos</h3>
        <div className="input-group">
          <label className="input-label" htmlFor="produto">Produto do cadastro (opcional)</label>
          <SearchableSelect
            id="produto"
            value={productId}
            onValueChange={val => {
              setProductId(val)
              const p = produtos.find(x => x.id === val)
              if (p) { setDescricao(p.name); setPreco(String(p.salePrice)) }
            }}
            placeholder="Deixe em branco se o item ainda não está cadastrado"
            options={produtos.map(p => ({ value: p.id, label: `${p.name} (estoque: ${p.stockQty})` }))}
          />
        </div>
        <div className="flex gap-4" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="input-group" style={{ flex: 1, minWidth: 220, marginBottom: 0 }}>
            <label className="input-label" htmlFor="descricao">O que o cliente pediu</label>
            <input id="descricao" className="input-field" value={descricao} onChange={e => setDescricao(e.target.value)} />
          </div>
          <div className="input-group" style={{ width: 100, marginBottom: 0 }}>
            <label className="input-label" htmlFor="qtd">Qtd.</label>
            <input id="qtd" type="number" min={1} className="input-field" value={quantidade} onChange={e => setQuantidade(parseInt(e.target.value) || 1)} />
          </div>
          <div className="input-group" style={{ width: 150, marginBottom: 0 }}>
            <label className="input-label" htmlFor="preco">Preço unit.</label>
            <input id="preco" type="number" min={0} step="0.01" className="input-field" value={preco} onChange={e => setPreco(e.target.value)} />
          </div>
          <button type="button" className="btn btn-outline" onClick={adicionar}>Adicionar</button>
        </div>
        {erroItem && <p style={{ color: 'var(--accent-red)', fontSize: '0.85rem' }}>{erroItem}</p>}

        {itens.length > 0 && (
          <div className="table-container" style={{ marginTop: '1rem' }}>
            <table className="table">
              <thead><tr><th>Item</th><th>Qtd.</th><th>Preço</th><th>Subtotal</th><th></th></tr></thead>
              <tbody>
                {itens.map((i, n) => (
                  <tr key={n}>
                    <td>{i.descricao}</td><td>{i.quantity}</td><td>{moeda(i.unitPrice)}</td><td>{moeda(i.quantity * i.unitPrice)}</td>
                    <td><button type="button" className="btn btn-outline" style={{ padding: '0.15rem 0.5rem' }} onClick={() => setItens(itens.filter((_, j) => j !== n))}>Remover</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ textAlign: 'right', fontWeight: 700 }}>Total: {moeda(totalDoPedido(itens))}</p>
          </div>
        )}
      </div>

      <div className="card">
        <div className="input-group">
          <label className="input-label" htmlFor="previsao">Previsão de entrega</label>
          <input id="previsao" name="previsao" type="date" className="input-field" style={{ maxWidth: 200 }} value={previsao} onChange={e => setPrevisao(e.target.value)} />
        </div>
        <div className="input-group">
          <label className="input-label" htmlFor="observacao">Observações</label>
          <textarea id="observacao" name="observacao" className="input-field" rows={3} value={observacao} onChange={e => setObservacao(e.target.value)} />
        </div>
        <input type="hidden" name="itemsJson" value={JSON.stringify(itens)} />
        {estado.erro && <p style={{ color: 'var(--accent-red)' }}>{estado.erro}</p>}
        <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.75rem' }} disabled={enviando || itens.length === 0}>
          {enviando ? 'Salvando…' : rotulo}
        </button>
      </div>

      {novoNome !== null && <QuickCustomerModal initialName={novoNome} onClose={() => setNovoNome(null)} onSave={salvarCliente} />}
    </form>
  )
}
