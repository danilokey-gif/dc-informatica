'use client'

import { useActionState, useState } from 'react'
import SearchableSelect, { type SearchableOption } from '@/components/SearchableSelect'
import type { Resultado } from './actions'

export default function EntregarLicenca({ action, clientes, hoje }: {
  action: (estado: Resultado, f: FormData) => Promise<Resultado>
  clientes: SearchableOption[]
  hoje: string
}) {
  const [estado, enviar, enviando] = useActionState(action, {})
  const [cliente, setCliente] = useState('')
  const [dia, setDia] = useState(hoje)
  const [conta, setConta] = useState('')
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
      {estado.erro && <p style={{ color: 'var(--accent-red)' }}>{estado.erro}</p>}
      <button type="submit" className="btn btn-primary" disabled={enviando}>{enviando ? 'Salvando…' : 'Entregar ao cliente'}</button>
    </form>
  )
}
