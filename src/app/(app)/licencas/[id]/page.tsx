import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import BotaoExcluir from '@/components/BotaoExcluir'
import { formatarDataUTC } from '@/lib/dates'
import { opcaoCliente } from '@/lib/cliente'
import { SITUACOES, descricaoNaNota, hojeEmBrasilia, situacaoDaLicenca } from '@/lib/licenca'
import { atualizarLicenca, entregarLicenca, excluirLicenca, marcarProblema, voltarParaDisponivel } from '../actions'
import LicencaForm from '../LicencaForm'
import EntregarLicenca from '../EntregarLicenca'
import VerChave from '../VerChave'

export const dynamic = 'force-dynamic'

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? ''

export default async function LicencaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const l = await prisma.licenca.findUnique({ where: { id }, omit: { chaveCripto: true, chaveHash: true }, include: { customer: { select: { id: true, name: true, phone: true } },
    serviceOrder: { select: { id: true, price: true, semNotaFiscal: true, nfseEmissoes: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, numeroNfse: true } } } } } })
  if (!l) notFound()
  const clientes = l.status === 'DISPONIVEL'
    ? await prisma.customer.findMany({ orderBy: { name: 'asc' }, select: { id: true, codigo: true, name: true, document: true } }) : []
  const hoje = hojeEmBrasilia()
  const s = SITUACOES[situacaoDaLicenca(l, hoje)]

  const venda = l.serviceOrder
  const nfse = venda?.nfseEmissoes[0]

  return (
    <div className="animate-fade-in" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="flex justify-between items-center mb-4" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.25rem' }}>{l.produto}</h2>
          <span className={`badge ${s.badge}`} style={{ padding: '0.2rem 0.5rem', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600 }}>{s.rotulo}</span>
        </div>
        <div className="flex gap-4" style={{ alignItems: 'center' }}>
          {!l.customer && <BotaoExcluir action={excluirLicenca.bind(null, l.id)} confirmar={`Excluir a licença ${l.produto} (final ${l.chaveFinal})? A chave será apagada do sistema.`} depois="/licencas" estilo="botao" />}
          <Link href="/licencas" className="text-muted">Voltar</Link>
        </div>
      </div>

      <div className="card mb-4">
        <h3 style={{ marginTop: 0 }}>Chave de ativação</h3>
        {/* A key recria o componente quando a situação muda, para a mensagem do WhatsApp não ficar velha. */}
        <VerChave key={`${l.status}-${l.customerId}-${iso(l.validade)}-${l.produto}`} id={l.id} final={l.chaveFinal} />
      </div>

      {l.status === 'DISPONIVEL' && (
        <div className="card mb-4">
          <h3 style={{ marginTop: 0 }}>Vender e entregar</h3>
          <p className="text-muted" style={{ fontSize: '0.85rem' }}>Registra a venda como serviço (OS) e a conta a receber. A NFS-e é emitida depois, por você.</p>
          <EntregarLicenca key={`${l.produto}-${l.meses}`} action={entregarLicenca.bind(null, l.id)} clientes={clientes.map(c => opcaoCliente(c, true))} hoje={iso(hoje)} descricaoPadrao={descricaoNaNota(l)} />
        </div>
      )}
      {l.customer && (
        <div className="card mb-4">
          <h3 style={{ marginTop: 0 }}>Venda e entrega</h3>
          <p><strong>Cliente:</strong> <Link href={`/clientes/${l.customer.id}`} className="text-primary">{l.customer.name}</Link>{l.customer.phone ? ` · ${l.customer.phone}` : ''}</p>
          <p><strong>Entregue em:</strong> {l.entregueEm ? formatarDataUTC(l.entregueEm) : '-'} · <strong>Vence em:</strong> {l.validade ? formatarDataUTC(l.validade) : 'não vence'}</p>
          {l.contaAtivacao && <p><strong>Conta de ativação:</strong> {l.contaAtivacao}</p>}
          {venda ? (
            <>
              <p>
                <strong>Vendida por:</strong> {moeda(venda.price ?? 0)}
                {l.custo != null && <> · <strong>Custo:</strong> {moeda(l.custo)} · <strong>Sobra (antes de impostos):</strong> {moeda((venda.price ?? 0) - l.custo)}</>}
              </p>
              <p>
                <strong>Nota fiscal:</strong> {nfse?.status === 'AUTORIZADA' ? `NFS-e nº ${nfse.numeroNfse ?? ''} autorizada` : nfse?.status === 'CANCELADA' ? 'NFS-e cancelada' : nfse?.status === 'REJEITADA' ? 'NFS-e rejeitada, veja o motivo na OS' : venda.semNotaFiscal ? 'sem nota fiscal' : 'ainda não emitida'}
              </p>
              <Link href={`/os/${venda.id}/imprimir`} className={`btn ${nfse?.status === 'AUTORIZADA' || venda.semNotaFiscal ? 'btn-outline' : 'btn-primary'}`}>{nfse?.status === 'AUTORIZADA' || venda.semNotaFiscal ? 'Ver a OS desta venda' : 'Abrir a OS para emitir a NFS-e'}</Link>
            </>
          ) : <p className="text-muted">Entregue sem venda registrada. Para registrar, desfaça a entrega e entregue de novo informando o preço.</p>}
        </div>
      )}

      <div className="card mb-4">
        <h3 style={{ marginTop: 0 }}>Dados da compra</h3>
        <LicencaForm key={`${l.status}-${l.customerId}`} action={atualizarLicenca.bind(null, l.id)} entregue={!!l.customer} inicial={{
          produto: l.produto, meses: String(l.meses ?? 0), custo: l.custo == null ? '' : String(l.custo), fornecedor: l.fornecedor ?? '',
          numeroPedido: l.numeroPedido ?? '', compradaEm: iso(l.compradaEm), observacao: l.observacao ?? '', validade: iso(l.validade),
        }} />
      </div>

      <div className="flex" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        {l.status !== 'PROBLEMA' && <form action={marcarProblema.bind(null, l.id)}><button className="btn btn-outline">Marcar com problema (chave não ativou)</button></form>}
        {l.status !== 'DISPONIVEL' && <BotaoExcluir action={voltarParaDisponivel.bind(null, l.id)} estilo="botao" rotulo={l.customer ? 'Desfazer entrega' : 'Voltar para disponível'} confirmar={venda ? 'Desfazer a entrega? A OS e as contas a receber pendentes desta venda serão excluídas, e a licença volta ao estoque.' : 'Devolver esta licença ao estoque?'} />}
      </div>
    </div>
  )
}
