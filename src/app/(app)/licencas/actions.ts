'use server'

import { createHmac } from 'crypto'
import { Prisma } from '@prisma/client'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { encryptSecret, decryptSecret } from '@/lib/crypto'
import { telefoneWhatsApp } from '@/lib/nota-whatsapp'
import { formatarDataUTC } from '@/lib/dates'
import { mensagemDoErro } from '@/lib/mensagem-erro'
import { acharChaves, finalDaChave, mensagemDaLicenca, normalizarChave, parcelasDaLicenca, somarMeses } from '@/lib/licenca'

export type Resultado = { erro?: string; ok?: string }

const SEM_PERMISSAO = 'Só o administrador pode mexer nas licenças.'
const ehAdmin = async () => (await getCurrentUser())?.role === 'ADMIN'

/** Impressão da chave para impedir cadastro repetido sem guardar a chave aberta no banco. */
function impressao(chave: string) {
  const segredo = process.env.AUTH_SECRET
  if (!segredo) throw new Error('AUTH_SECRET não configurado')
  return createHmac('sha256', segredo).update(`licenca:${normalizarChave(chave)}`).digest('hex')
}

const texto = (f: FormData, campo: string) => String(f.get(campo) || '').trim() || null
function data(f: FormData, campo: string) {
  const v = texto(f, campo)
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00.000Z`) : null
}

function dadosComuns(f: FormData) {
  const produto = texto(f, 'produto')
  if (!produto) return { erro: 'Informe o produto (ex.: Microsoft 365 Personal).' }
  const custo = texto(f, 'custo') === null ? null : Number(texto(f, 'custo'))
  if (custo !== null && (!Number.isFinite(custo) || custo < 0)) return { erro: 'Custo inválido.' }
  const meses = Number(texto(f, 'meses') ?? 0)
  if (!Number.isInteger(meses) || meses < 0 || meses > 120) return { erro: 'Duração inválida.' }
  return {
    produto, custo, meses: meses || null, fornecedor: texto(f, 'fornecedor'), numeroPedido: texto(f, 'numeroPedido'),
    compradaEm: data(f, 'compradaEm'), observacao: texto(f, 'observacao'),
  }
}

/** Cadastra uma licença, sem dono, para cada chave encontrada no texto colado. */
export async function criarLicencas(_: Resultado, f: FormData): Promise<Resultado> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const d = dadosComuns(f)
  if ('erro' in d) return { erro: d.erro }

  const colado = String(f.get('chaves') || '').trim()
  let chaves = acharChaves(colado)
  // Chave em outro formato: aceita se for uma única "palavra", para não gravar um e-mail inteiro como chave.
  if (!chaves.length && /^[A-Za-z0-9-]{8,60}$/.test(colado)) chaves = [colado.toUpperCase()]
  if (!chaves.length) return { erro: 'Não encontrei nenhuma chave no texto. Ela costuma ter blocos separados por traço, como XXXXX-XXXXX-XXXXX-XXXXX-XXXXX. Se não tiver traços, cole uma chave por vez, sem mais nada.' }

  // Compra do lote no Financeiro: uma despesa só, com o custo de todas.
  const compra = texto(f, 'compra')
  if (!compra || !['nao', 'paga', 'pendente'].includes(compra)) return { erro: 'Diga se a compra deve entrar no Financeiro.' }
  const dataCompra = compra === 'pendente' ? data(f, 'vencimentoCompra') : d.compradaEm
  if (compra !== 'nao' && !(d.custo && d.custo > 0)) return { erro: 'Para lançar a compra no Financeiro, informe o custo de cada licença.' }
  if (compra !== 'nao' && !dataCompra) return { erro: compra === 'pendente' ? 'Informe o vencimento da compra.' : 'Informe a data da compra.' }

  const repetidas = await prisma.licenca.findMany({ where: { chaveHash: { in: chaves.map(impressao) } }, select: { chaveFinal: true } })
  if (repetidas.length) return { erro: `Já cadastrada(s): chave com final ${repetidas.map(r => r.chaveFinal).join(', ')}. Nada foi gravado.` }

  try {
    await prisma.$transaction(async tx => {
      await tx.licenca.createMany({
        data: chaves.map(c => ({ ...d, chaveCripto: encryptSecret(c), chaveHash: impressao(c), chaveFinal: finalDaChave(c) })),
      })
      if (compra === 'nao') return
      const categoria = await tx.financeCategory.findFirst({ where: { name: 'Compras de mercadorias e peças' }, select: { id: true } })
      await tx.financeTransaction.create({
        data: {
          type: 'DESPESA',
          description: `Compra de ${chaves.length} licença(s) ${d.produto}${d.fornecedor ? ` — ${d.fornecedor}` : ''}`,
          amount: Math.round(d.custo! * chaves.length * 100) / 100,
          dueDate: dataCompra!, paidDate: compra === 'paga' ? dataCompra! : null, status: compra === 'paga' ? 'PAGO' : 'PENDENTE',
          categoryId: categoria?.id, notes: d.numeroPedido ? `Pedido/nota ${d.numeroPedido}` : null,
        },
      })
    }, { timeout: 20000 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { erro: 'Uma dessas chaves já está cadastrada. Nada foi gravado.' }
    throw e
  }
  revalidatePath('/licencas')
  revalidatePath('/financeiro')
  redirect('/licencas')
}

export async function atualizarLicenca(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const d = dadosComuns(f)
  if ('erro' in d) return { erro: d.erro }
  await prisma.licenca.update({ where: { id }, data: { ...d, validade: data(f, 'validade') } })
  revalidatePath('/licencas')
  revalidatePath(`/licencas/${id}`)
  return { ok: 'Alterações salvas.' }
}

/**
 * Vende e entrega a licença: liga ao cliente, cria a OS concluída (de onde sai a NFS-e) e as contas
 * a receber. A validade conta a partir da entrega. A nota não é emitida aqui: quem emite é o usuário.
 */
export async function entregarLicenca(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const customerId = texto(f, 'customerId')
  const entregueEm = data(f, 'entregueEm')
  const preco = Math.round(Number(texto(f, 'preco')) * 100) / 100
  const paymentMethod = texto(f, 'paymentMethod')
  const parcelas = Math.min(12, Math.max(1, Math.trunc(Number(f.get('parcelas'))) || 1))
  const jaPago = f.get('jaPago') === '1'
  const primeiroVencimento = data(f, 'primeiroVencimento') ?? entregueEm
  if (!customerId) return { erro: 'Escolha o cliente.' }
  if (!entregueEm || !primeiroVencimento) return { erro: 'Informe a data da entrega.' }
  if (!Number.isFinite(preco) || preco <= 0) return { erro: 'Informe o preço de venda.' }
  const descricao = texto(f, 'descricao')
  if (!descricao || descricao.length > 1000) return { erro: 'Informe a descrição do serviço (até 1000 letras).' }
  if (acharChaves(descricao).length) return { erro: 'Tire a chave de ativação da descrição: ela sairia impressa na nota.' }
  if (!paymentMethod) return { erro: 'Escolha a forma de pagamento.' }

  try {
    await prisma.$transaction(async tx => {
      const l = await tx.licenca.findUniqueOrThrow({ where: { id }, select: { produto: true, meses: true } })
      // A condição de status impede que a mesma chave seja vendida duas vezes (dois cliques, duas abas).
      const trava = await tx.licenca.updateMany({
        where: { id, status: 'DISPONIVEL' },
        data: { status: 'ENTREGUE', customerId, entregueEm, contaAtivacao: texto(f, 'contaAtivacao'), validade: l.meses ? somarMeses(entregueEm, l.meses) : null },
      })
      if (!trava.count) throw new Error('Esta licença não está mais disponível. Atualize a página.')

      const os = await tx.serviceOrder.create({
        data: { customerId, device: '', issue: descricao, price: preco, status: 'COMPLETED', semNotaFiscal: f.get('notaFiscal') === 'sem' },
        include: { customer: { select: { name: true } } },
      })
      await tx.licenca.update({ where: { id }, data: { serviceOrderId: os.id } })

      const categoria = await tx.financeCategory.findFirst({ where: { name: 'Serviços' }, select: { id: true } })
      await tx.financeTransaction.createMany({
        data: parcelasDaLicenca({ preco, parcelas, primeiroVencimento, jaPago, pagoEm: entregueEm }).map((p, i) => ({
          type: 'RECEITA',
          description: `Licença ${l.produto} — ${os.customer.name}${parcelas > 1 ? ` (Parc. ${i + 1}/${parcelas})` : ''}`,
          amount: p.valor, dueDate: p.vencimento, paidDate: p.pagoEm, status: p.pagoEm ? 'PAGO' : 'PENDENTE',
          paymentMethod: parcelas > 1 ? `${paymentMethod} (${parcelas}x)` : paymentMethod,
          customerId, serviceOrderId: os.id, categoryId: categoria?.id,
        })),
      })
    }, { timeout: 20000 })
  } catch (e) {
    console.error('[Licenças] entregar:', e)
    return { erro: mensagemDoErro(e) || 'Não consegui registrar a venda. Nada foi gravado.' }
  }
  for (const c of ['/licencas', `/licencas/${id}`, '/os', '/financeiro']) revalidatePath(c)
  return {}
}

/** Chave que não ativou: sai do estoque, mas a venda (se houver) continua registrada. */
export async function marcarProblema(id: string) {
  if (!await ehAdmin()) return
  await prisma.licenca.updateMany({ where: { id }, data: { status: 'PROBLEMA' } })
  revalidatePath('/licencas')
  revalidatePath(`/licencas/${id}`)
}

/**
 * Devolve a licença ao estoque. Se houve venda, desfaz a OS e as contas a receber pendentes; com nota
 * válida ou dinheiro já recebido, recusa, porque isso precisa ser resolvido antes pelo usuário.
 */
export async function voltarParaDisponivel(id: string): Promise<{ ok?: boolean; erro?: string }> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  try {
    await prisma.$transaction(async tx => {
      const l = await tx.licenca.findUniqueOrThrow({
        where: { id },
        select: { serviceOrderId: true, serviceOrder: { select: { nfseEmissoes: { select: { status: true, ambiente: true } }, transactions: { select: { status: true } }, _count: { select: { anexos: true } } } } },
      })
      const os = l.serviceOrder
      if (os?.nfseEmissoes.some(n => n.status === 'AUTORIZADA' || n.status === 'PROCESSANDO')) throw new Error('Esta venda tem NFS-e emitida. Cancele a nota antes de desfazer a entrega.')
      if (os?.transactions.some(t => t.status === 'PAGO')) throw new Error('Esta venda tem pagamento recebido. Resolva o lançamento no Financeiro antes de desfazer a entrega.')
      await tx.licenca.update({ where: { id }, data: { status: 'DISPONIVEL', customerId: null, entregueEm: null, contaAtivacao: null, validade: null, serviceOrderId: null } })
      if (!os || !l.serviceOrderId) return
      const serviceOrderId = l.serviceOrderId
      // Nota cancelada em produção ou anexos precisam continuar na OS: aí só as contas são canceladas.
      if (os._count.anexos || os.nfseEmissoes.some(n => n.status === 'CANCELADA' && n.ambiente === 'producao')) {
        await tx.financeTransaction.updateMany({ where: { serviceOrderId, status: 'PENDENTE' }, data: { status: 'CANCELADO' } })
        return
      }
      await tx.financeTransaction.deleteMany({ where: { serviceOrderId } })
      await tx.nfseEmissao.updateMany({ where: { serviceOrderId }, data: { serviceOrderId: null } })
      await tx.serviceOrder.delete({ where: { id: serviceOrderId } })
    }, { timeout: 20000 })
  } catch (e) {
    return { erro: mensagemDoErro(e) || 'Não consegui desfazer a entrega. Nada foi alterado.' }
  }
  for (const c of ['/licencas', `/licencas/${id}`, '/os', '/financeiro']) revalidatePath(c)
  return { ok: true }
}

export async function excluirLicenca(id: string): Promise<{ ok?: boolean; erro?: string }> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const l = await prisma.licenca.findUnique({ where: { id }, select: { customerId: true } })
  if (l?.customerId) return { erro: 'Esta licença foi entregue a um cliente. Desfaça a entrega antes de excluir.' }
  await prisma.licenca.deleteMany({ where: { id, customerId: null } })
  revalidatePath('/licencas')
  return { ok: true }
}

/** Abre a chave (só quando o administrador pede) e monta a mensagem do WhatsApp, se já foi entregue. */
export async function verChave(id: string): Promise<{ erro: string } | { chave: string; whatsapp: string | null }> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const [l, empresa] = await Promise.all([
    prisma.licenca.findUnique({ where: { id }, include: { customer: { select: { name: true, phone: true } } } }),
    prisma.companySettings.findUnique({ where: { id: 'main' }, select: { name: true, nomeFantasia: true } }),
  ])
  if (!l) return { erro: 'Licença não encontrada.' }
  let chave: string
  try { chave = decryptSecret(l.chaveCripto) } catch { return { erro: 'Não consegui abrir a chave: o AUTH_SECRET do servidor mudou desde o cadastro.' } }
  if (l.status !== 'ENTREGUE' || !l.customer) return { chave, whatsapp: null }
  const msg = mensagemDaLicenca({
    produto: l.produto, chave, cliente: l.customer.name, empresa: empresa?.nomeFantasia || empresa?.name || 'Dc Informática',
    validade: l.validade ? formatarDataUTC(l.validade) : null,
  })
  return { chave, whatsapp: `https://wa.me/${telefoneWhatsApp(l.customer.phone) ?? ''}?text=${encodeURIComponent(msg)}` }
}
