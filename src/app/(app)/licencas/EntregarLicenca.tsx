'use client'

import { useActionState, useState } from 'react'
import SearchableSelect, { type SearchableOption } from '@/components/SearchableSelect'
import type { Resultado } from './actions'

export default function EntregarLicenca({ action, clientes, hoje, descricaoPadrao }: {
  action: (estado: Resultado, f: FormData) => Promise<Resultado>
  clientes: SearchableOption[]
  hoje: string
  descricaoPadrao: string
}) {
  const [estado, enviar, enviando] = useActionState(action, {})
  const [cliente, setCliente] = useState('')
  const [dia, setDia] = useState(hoje)
  const [conta, setConta] = useState('')
  const [preco, setPreco] = useState('')
  const [forma, setForma] = useState('')
  const [parcelas, setParcelas] = useState(1)
  const [jaPago, setJaPago] = useState(false)
  const [vencimento, setVencimento] = useState(hoje)
  const [nota, setNota] = useState('emitir')
  const [descricao, setDescricao] = useState(descricaoPadrao)
  return (
    <form action={enviar}>
      <div className="input-group">
        <label className="input-label" htmlFor="cliente">Cliente *</label>
        <SearchableSelect id="cliente" value={cliente} onValueChange={setCliente} required options={clientes} placeholder="Digite o código, o nome ou o CPF/CNPJ..." />
        <input type="hidden" name="customerId" value={cliente} />
      </div>
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={{ minWidth: 180 }}>
          <label className="input-label" htmlFor="entregueEm">Data da entrega *</label>
          <input id="entregueEm" name="entregueEm" type="date" className="input-field" required value={dia} onChange={e => setDia(e.target.value)} />
        </div>
        <div className="input-group" style={{ flex: 1, minWidth: 220 }}>
          <label className="input-label" htmlFor="contaAtivacao">Conta Microsoft usada na ativação (e-mail)</label>
          <input id="contaAtivacao" name="contaAtivacao" type="email" className="input-field" value={conta} onChange={e => setConta(e.target.value)} placeholder="Opcional. Não anote a senha." />
        </div>
      </div>
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={{ width: 160 }}>
          <label className="input-label" htmlFor="preco">Preço de venda (R$) *</label>
          <input id="preco" name="preco" type="number" min="0.01" step="0.01" required className="input-field" value={preco} onChange={e => setPreco(e.target.value)} />
        </div>
        <div className="input-group" style={{ flex: 1, minWidth: 180 }}>
          <label className="input-label" htmlFor="paymentMethod">Forma de pagamento *</label>
          <select id="paymentMethod" name="paymentMethod" className="input-field" required value={forma} onChange={e => setForma(e.target.value)}>
            <option value="" disabled>Selecione...</option>
            {['PIX', 'Boleto', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito', 'Promissória'].map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div className="input-group" style={{ width: 110 }}>
          <label className="input-label" htmlFor="parcelas">Parcelas</label>
          <select id="parcelas" name="parcelas" className="input-field" value={parcelas} onChange={e => setParcelas(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x</option>)}
          </select>
        </div>
        {(!jaPago || parcelas > 1) && (
          <div className="input-group" style={{ minWidth: 180 }}>
            <label className="input-label" htmlFor="primeiroVencimento">{parcelas > 1 ? '1º vencimento' : 'Vencimento'}</label>
            <input id="primeiroVencimento" name="primeiroVencimento" type="date" required className="input-field" value={vencimento} onChange={e => setVencimento(e.target.value)} />
          </div>
        )}
      </div>
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
        <input type="checkbox" name="jaPago" value="1" checked={jaPago} onChange={e => setJaPago(e.target.checked)} />
        {parcelas > 1 ? '1ª parcela já recebida' : 'Já recebi o pagamento'}
      </label>
      <div className="flex gap-4" style={{ flexWrap: 'wrap', marginBottom: '1rem' }}>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <input type="radio" name="notaFiscal" value="emitir" checked={nota === 'emitir'} onChange={() => setNota('emitir')} /> Vou emitir a NFS-e
        </label>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <input type="radio" name="notaFiscal" value="sem" checked={nota === 'sem'} onChange={() => setNota('sem')} /> Sem nota fiscal
        </label>
      </div>
      <div className="input-group">
        <label className="input-label" htmlFor="descricao">Descrição do serviço (sai na nota) *</label>
        <textarea id="descricao" name="descricao" className="input-field" rows={2} required maxLength={1000} value={descricao} onChange={e => setDescricao(e.target.value)} />
      </div>
      {estado.erro && <p style={{ color: 'var(--accent-red)' }}>{estado.erro}</p>}
      <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Salvando…' : 'Vender e entregar'}</button>
    </form>
  )
}
