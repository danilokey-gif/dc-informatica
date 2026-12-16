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
import { acharChaves, finalDaChave, mensagemDaLicenca, normalizarChave, somarMeses } from '@/lib/licenca'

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
  if (!chaves.length) return { erro: 'Não encontrei nenhuma chave no texto. Ela costuma ter 5 blocos de 5 letras e números: XXXXX-XXXXX-XXXXX-XXXXX-XXXXX.' }

  const repetidas = await prisma.licenca.findMany({ where: { chaveHash: { in: chaves.map(impressao) } }, select: { chaveFinal: true } })
  if (repetidas.length) return { erro: `Já cadastrada(s): chave com final ${repetidas.map(r => r.chaveFinal).join(', ')}. Nada foi gravado.` }

  try {
    await prisma.licenca.createMany({
      data: chaves.map(c => ({ ...d, chaveCripto: encryptSecret(c), chaveHash: impressao(c), chaveFinal: finalDaChave(c) })),
    })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { erro: 'Uma dessas chaves já está cadastrada. Nada foi gravado.' }
    throw e
  }
  revalidatePath('/licencas')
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

/** Liga a licença a um cliente. A validade conta a partir da entrega. */
export async function entregarLicenca(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  if (!await ehAdmin()) return { erro: SEM_PERMISSAO }
  const customerId = texto(f, 'customerId')
  const entregueEm = data(f, 'entregueEm')
  if (!customerId) return { erro: 'Escolha o cliente.' }
  if (!entregueEm) return { erro: 'Informe a data da entrega.' }
  const l = await prisma.licenca.findUnique({ where: { id }, select: { meses: true } })
  if (!l) return { erro: 'Licença não encontrada.' }
  // A condição de status impede que a mesma chave seja entregue a dois clientes.
  const r = await prisma.licenca.updateMany({
    where: { id, status: 'DISPONIVEL' },
    data: { status: 'ENTREGUE', customerId, entregueEm, contaAtivacao: texto(f, 'contaAtivacao'), validade: l.meses ? somarMeses(entregueEm, l.meses) : null },
  })
  if (!r.count) return { erro: 'Esta licença não está mais disponível. Atualize a página.' }
  revalidatePath('/licencas')
  revalidatePath(`/licencas/${id}`)
  return {}
}

/** Marca como "com problema" ou devolve para disponível (desfazendo a entrega). */
export async function mudarSituacao(id: string, status: 'DISPONIVEL' | 'PROBLEMA') {
  if (!await ehAdmin()) return
  await prisma.licenca.updateMany({
    where: { id },
    data: status === 'DISPONIVEL' ? { status, customerId: null, entregueEm: null, contaAtivacao: null, validade: null } : { status: 'PROBLEMA' },
  })
  revalidatePath('/licencas')
  revalidatePath(`/licencas/${id}`)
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
