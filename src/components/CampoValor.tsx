'use client'

import { useState } from 'react'
import { formatarValor, lerValor } from '@/lib/valor'

/**
 * Campo de dinheiro no padrão brasileiro: aceita "360", "360,5" ou "1.234,56" e, ao sair do campo,
 * mostra sempre com duas casas ("360,00"). O formulário recebe o número com ponto ("360.00").
 * Com `valor`, o campo é controlado: quando a tela troca o valor (ex.: escolheu o produto), ele acompanha.
 */
export default function CampoValor({ id, name, defaultValue, valor: externo, required, min = 0, placeholder = '0,00', onValor }: {
  id: string
  name?: string
  defaultValue?: number | null
  valor?: number | null
  required?: boolean
  min?: number
  placeholder?: string
  onValor?: (valor: number | null) => void
}) {
  const textoDe = (v: number | null | undefined) => v != null && !Number.isNaN(v) ? formatarValor(v) : ''
  const [texto, setTexto] = useState(textoDe(externo !== undefined ? externo : defaultValue))
  // Último valor combinado com a tela: se ela mandar outro, o texto muda; se for o que foi digitado aqui, não mexe.
  const [combinado, setCombinado] = useState(externo)
  if (externo !== undefined && externo !== combinado) {
    setCombinado(externo)
    setTexto(textoDe(externo))
  }
  const valor = lerValor(texto)
  const valido = !Number.isNaN(valor) && valor >= min

  return (
    <div style={{ position: 'relative' }}>
      <span style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }}>R$</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="input-field"
        style={{ paddingLeft: '2.4rem' }}
        placeholder={placeholder}
        value={texto}
        required={required}
        onChange={e => {
          const t = e.target.value.replace(/[^\d.,]/g, '')
          setTexto(t)
          const lido = lerValor(t)
          const v = Number.isNaN(lido) ? null : Math.round(lido * 100) / 100
          if (externo !== undefined) setCombinado(v)
          onValor?.(v)
        }}
        onBlur={() => { if (valido) setTexto(formatarValor(valor)) }}
        onInvalid={e => (e.target as HTMLInputElement).setCustomValidity(texto && !valido ? 'Digite um valor válido, ex.: 360,00' : '')}
        onInput={e => (e.target as HTMLInputElement).setCustomValidity('')}
        pattern={required ? '[\\d.,]*\\d[\\d.,]*' : undefined}
      />
      {name && <input type="hidden" name={name} value={valido ? valor.toFixed(2) : ''} />}
    </div>
  )
}
