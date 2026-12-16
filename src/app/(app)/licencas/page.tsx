import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { formatarDataUTC } from '@/lib/dates'
import { SITUACOES, hojeEmBrasilia, situacaoDaLicenca, type Situacao } from '@/lib/licenca'

export const dynamic = 'force-dynamic'

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default async function LicencasPage({ searchParams }: { searchParams: Promise<{ situacao?: string; q?: string }> }) {
  const { situacao, q = '' } = await searchParams
  const escolhida = situacao && situacao in SITUACOES ? situacao as Situacao : null
  const hoje = hojeEmBrasilia()
  // A chave não é carregada aqui: a lista só conhece os 5 últimos caracteres.
  const todas = (await prisma.licenca.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, produto: true, chaveFinal: true, status: true, validade: true, entregueEm: true, fornecedor: true, numeroPedido: true, customer: { select: { name: true } } },
  })).map(l => ({ ...l, situacao: situacaoDaLicenca(l, hoje) }))
  const conta = (s: Situacao) => todas.filter(l => l.situacao === s).length
  const palavras = semAcento(q).split(/\s+/).filter(Boolean)
  const lista = todas.filter(l => {
    const alvo = semAcento([l.produto, l.chaveFinal, l.fornecedor, l.numeroPedido, l.customer?.name].filter(Boolean).join(' '))
    return (!escolhida || l.situacao === escolhida) && palavras.every(p => alvo.includes(p))
  })
  const filtro = (s: Situacao | null) => `/licencas?${new URLSearchParams({ ...(s ? { situacao: s } : {}), ...(q ? { q } : {}) })}`

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <h2>Licenças</h2>
        <Link href="/licencas/nova" className="btn btn-primary">Cadastrar Licenças</Link>
      </div>
      <form className="flex" style={{ marginBottom: '1rem', gap: '0.5rem' }}>
        {escolhida && <input type="hidden" name="situacao" value={escolhida} />}
        <input name="q" defaultValue={q} className="input-field" aria-label="Buscar licença" placeholder="Buscar por cliente, produto, pedido ou final da chave" />
        <button className="btn btn-outline">Buscar</button>
      </form>
      <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        {[null, ...Object.keys(SITUACOES) as Situacao[]].map(s => (
          <Link key={s ?? 'todas'} href={filtro(s)} className={`btn ${s === escolhida ? 'btn-primary' : 'btn-outline'}`} style={{ padding: '0.35rem 0.8rem', fontSize: '0.85rem' }}>
            {s ? `${SITUACOES[s].rotulo} (${conta(s)})` : `Todas (${todas.length})`}
          </Link>
        ))}
      </div>
      <div className="table-container">
        <table className="table">
          <thead><tr><th>Produto</th><th>Final da chave</th><th>Cliente</th><th>Entregue em</th><th>Vence em</th><th>Situação</th></tr></thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={6} className="text-center text-muted" style={{ padding: '2rem' }}>Nenhuma licença aqui.</td></tr>}
            {lista.map(l => (
              <tr key={l.id}>
                <td><Link href={`/licencas/${l.id}`} className="text-primary" style={{ fontWeight: 600 }}>{l.produto}</Link></td>
                <td style={{ fontFamily: 'monospace' }}>{l.chaveFinal}</td>
                <td>{l.customer?.name ?? <span className="text-muted">sem dono</span>}</td>
                <td>{l.entregueEm ? formatarDataUTC(l.entregueEm) : '-'}</td>
                <td>{l.validade ? formatarDataUTC(l.validade) : '-'}</td>
                <td><span className={`badge ${SITUACOES[l.situacao].badge}`} style={{ padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.75rem', fontWeight: 600 }}>{SITUACOES[l.situacao].rotulo}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
