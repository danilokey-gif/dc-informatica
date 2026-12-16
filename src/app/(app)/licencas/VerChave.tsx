'use client'

import { useState } from 'react'
import { verChave } from './actions'

export default function VerChave({ id, final }: { id: string; final: string }) {
  const [aberta, setAberta] = useState<{ chave: string; whatsapp: string | null } | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function mostrar() {
    setOcupado(true)
    setAviso('')
    try {
      const r = await verChave(id)
      if ('erro' in r) setAviso(r.erro)
      else setAberta(r)
    } catch { setAviso('Não consegui buscar a chave. Tente de novo.') } finally { setOcupado(false) }
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(aberta!.chave); setAviso('Chave copiada.') } catch { setAviso('Não consegui copiar; selecione a chave e copie.') }
  }

  return (
    <div>
      <p style={{ fontFamily: 'monospace', fontSize: '1.15rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{aberta ? aberta.chave : `••••• ${final}`}</p>
      <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        {!aberta && <button type="button" className="btn btn-outline" onClick={mostrar} disabled={ocupado}>{ocupado ? 'Abrindo…' : 'Mostrar chave'}</button>}
        {aberta && <button type="button" className="btn btn-outline" onClick={copiar}>Copiar</button>}
        {aberta?.whatsapp && <a className="btn btn-primary" href={aberta.whatsapp} target="_blank" rel="noopener noreferrer">Enviar no WhatsApp</a>}
        {aberta && <button type="button" className="btn btn-outline" onClick={() => { setAberta(null); setAviso('') }}>Ocultar</button>}
      </div>
      {aviso && <p className="text-muted" style={{ fontSize: '0.85rem' }}>{aviso}</p>}
    </div>
  )
}
