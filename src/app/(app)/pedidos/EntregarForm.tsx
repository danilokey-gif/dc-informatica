'use client'

import { useActionState, useState } from 'react'
import type { Resultado } from './actions'

export default function EntregarForm({ action }: { action: (estado: Resultado, formData: FormData) => Promise<Resultado> }) {
  const [estado, enviar, enviando] = useActionState(action, {})
  const [forma, setForma] = useState('')
  const [parcelas, setParcelas] = useState(1)
  const [jaPago, setJaPago] = useState(true)
  const [nota, setNota] = useState('emitir')

  return (
    <form action={enviar}>
      <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
        <div className="input-group" style={{ flex: 1, minWidth: 180 }}>
          <label className="input-label" htmlFor="paymentMethod">Forma de pagamento *</label>
          <select id="paymentMethod" name="paymentMethod" className="input-field" required value={forma} onChange={e => setForma(e.target.value)}>
            <option value="" disabled>Selecione...</option>
            {['Dinheiro', 'PIX', 'Cartão de Débito', 'Cartão de Crédito', 'Boleto', 'Promissória'].map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div className="input-group" style={{ width: 120 }}>
          <label className="input-label" htmlFor="parcelas">Parcelas</label>
          <select id="parcelas" name="parcelas" className="input-field" value={parcelas} onChange={e => { const n = Number(e.target.value); setParcelas(n); if (n > 1) setJaPago(false) }}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x</option>)}
          </select>
        </div>
      </div>
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
        <input type="checkbox" name="jaPago" value="1" checked={jaPago} onChange={e => setJaPago(e.target.checked)} />
        {parcelas > 1 ? '1ª parcela recebida no ato' : 'Recebido no ato'}
      </label>
      <div className="flex gap-4" style={{ flexWrap: 'wrap', marginBottom: '1rem' }}>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <input type="radio" name="notaFiscal" value="emitir" checked={nota === 'emitir'} onChange={() => setNota('emitir')} /> Emitir nota fiscal depois
        </label>
        <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <input type="radio" name="notaFiscal" value="sem" checked={nota === 'sem'} onChange={() => setNota('sem')} /> Venda sem nota fiscal
        </label>
      </div>
      {estado.erro && <p style={{ color: 'var(--accent-red)' }}>{estado.erro}</p>}
      <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Gerando venda…' : 'Entregar e gerar a venda'}</button>
    </form>
  )
}
