'use client'

import { useActionState, useState } from 'react'
import { acharChaves } from '@/lib/licenca'
import type { Resultado } from './actions'

export interface DadosLicenca {
  produto: string; meses: string; custo: string; fornecedor: string; numeroPedido: string; compradaEm: string; observacao: string; validade?: string
}

const PRODUTOS = ['Microsoft 365 Personal', 'Microsoft 365 Family', 'Microsoft 365 Business Basic', 'Microsoft 365 Business Standard', 'Office Home', 'Office Home & Business', 'Windows 11 Home', 'Windows 11 Pro']

/** Cadastro (com a caixa para colar o e-mail) e edição. Campos controlados: um erro não apaga o que foi digitado. */
export default function LicencaForm({ action, inicial, nova, entregue }: {
  action: (estado: Resultado, f: FormData) => Promise<Resultado>
  inicial: DadosLicenca
  nova?: boolean
  entregue?: boolean
}) {
  const [estado, enviar, enviando] = useActionState(action, {})
  const [v, setV] = useState(inicial)
  const [chaves, setChaves] = useState('')
  const [compra, setCompra] = useState('')
  const [vencimento, setVencimento] = useState('')
  const achadas = nova ? acharChaves(chaves) : []
  const campo = (nome: keyof DadosLicenca) => ({
    id: nome, name: nome, className: 'input-field', value: v[nome] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [nome]: e.target.value }),
  })
  const totalCompra = achadas.length * (Number(v.custo) || 0)
  const meio = { flex: 1, minWidth: 200 }

  return (
    <form action={enviar}>
      {nova && (
        <div className="input-group">
          <label className="input-label" htmlFor="chaves">Chaves das licenças *</label>
          <textarea id="chaves" name="chaves" className="input-field" rows={7} required autoComplete="off" value={chaves} onChange={e => setChaves(e.target.value)}
            placeholder="Cole aqui o texto inteiro do e-mail do distribuidor. O sistema encontra todas as chaves sozinho." />
          {chaves.trim() && (
            achadas.length ? (
              <div style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>
                <strong>{achadas.length} chave{achadas.length > 1 ? 's encontradas' : ' encontrada'}</strong> (confira com o e-mail):
                <ol style={{ fontFamily: 'monospace', margin: '0.35rem 0 0', paddingLeft: '2rem' }}>{achadas.map(c => <li key={c}>{c}</li>)}</ol>
              </div>
            ) : <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>Nenhuma chave no formato XXXXX-XXXXX-XXXXX-XXXXX-XXXXX até agora.</p>
          )}
        </div>
      )}
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={meio}>
          <label className="input-label" htmlFor="produto">Produto *</label>
          <input {...campo('produto')} required list="produtos-licenca" placeholder="Ex.: Microsoft 365 Personal" />
          <datalist id="produtos-licenca">{PRODUTOS.map(p => <option key={p} value={p} />)}</datalist>
        </div>
        <div className="input-group" style={meio}>
          <label className="input-label" htmlFor="meses">Duração (conta a partir da entrega)</label>
          <select {...campo('meses')}>
            {[...new Set(['12', '15', '24', '36', '1', '0', v.meses])].map(m => <option key={m} value={m}>{m === '0' ? 'Permanente (não vence)' : m === '1' ? '1 mês' : `${m} meses`}</option>)}
          </select>
        </div>
      </div>
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={meio}><label className="input-label" htmlFor="fornecedor">Distribuidor</label><input {...campo('fornecedor')} /></div>
        <div className="input-group" style={meio}><label className="input-label" htmlFor="numeroPedido">Nº do pedido / nota</label><input {...campo('numeroPedido')} /></div>
      </div>
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={meio}><label className="input-label" htmlFor="compradaEm">Data da compra</label><input {...campo('compradaEm')} type="date" /></div>
        <div className="input-group" style={meio}><label className="input-label" htmlFor="custo">Custo de cada licença (R$)</label><input {...campo('custo')} type="number" min={0} step="0.01" /></div>
        {entregue && <div className="input-group" style={meio}><label className="input-label" htmlFor="validade">Vence em</label><input {...campo('validade')} type="date" /></div>}
      </div>
      {nova && (
        <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
          <div className="input-group" style={meio}>
            <label className="input-label" htmlFor="compra">Lançar a compra como despesa? *</label>
            <select id="compra" name="compra" className="input-field" required value={compra} onChange={e => setCompra(e.target.value)}>
              <option value="" disabled>Selecione...</option>
              <option value="paga">Sim, já paguei</option>
              <option value="pendente">Sim, ainda vou pagar</option>
              <option value="nao">Não, já está no Financeiro</option>
            </select>
            {compra && compra !== 'nao' && totalCompra > 0 && (
              <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>Despesa única de <strong>{totalCompra.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong> ({achadas.length} licenças).</p>
            )}
          </div>
          {compra === 'pendente' && (
            <div className="input-group" style={meio}>
              <label className="input-label" htmlFor="vencimentoCompra">Vencimento da compra *</label>
              <input id="vencimentoCompra" name="vencimentoCompra" type="date" required className="input-field" value={vencimento} onChange={e => setVencimento(e.target.value)} />
            </div>
          )}
        </div>
      )}
      <div className="input-group"><label className="input-label" htmlFor="observacao">Observações</label><textarea {...campo('observacao')} rows={2} /></div>
      {estado.erro && <p style={{ color: 'var(--accent-red)' }}>{estado.erro}</p>}
      {estado.ok && <p style={{ color: 'var(--accent-green)' }}>{estado.ok}</p>}
      <button type="submit" className="btn btn-primary" disabled={enviando}>
        {enviando ? 'Salvando…' : !nova ? 'Salvar alterações' : achadas.length > 1 ? `Cadastrar ${achadas.length} licenças` : 'Cadastrar licença'}
      </button>
    </form>
  )
}
