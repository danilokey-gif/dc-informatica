import Link from 'next/link'
import { hojeEmBrasilia } from '@/lib/licenca'
import LicencaForm from '../LicencaForm'
import { criarLicencas } from '../actions'

export const dynamic = 'force-dynamic'

export default function NovaLicencaPage() {
  return (
    <div className="animate-fade-in" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="flex justify-between items-center mb-4"><h2>Cadastrar Licenças</h2><Link href="/licencas" className="text-muted">Voltar</Link></div>
      <div className="card">
        <p className="text-muted" style={{ marginTop: 0, fontSize: '0.85rem' }}>As licenças entram como disponíveis, sem dono. O cliente é escolhido depois, na entrega de cada uma.</p>
        <LicencaForm nova action={criarLicencas} inicial={{ produto: '', meses: '12', custo: '', fornecedor: '', numeroPedido: '', compradaEm: hojeEmBrasilia().toISOString().slice(0, 10), observacao: '' }} />
      </div>
    </div>
  )
}
