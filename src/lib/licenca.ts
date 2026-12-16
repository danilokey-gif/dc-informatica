import { dividirEmParcelas } from './dates'

/** Licenças digitais (ESD): chaves recebidas por e-mail, em estoque até a entrega ao cliente. */
export const SITUACOES = {
  DISPONIVEL: { rotulo: 'Disponível', badge: 'badge-success' },
  ENTREGUE: { rotulo: 'Entregue', badge: 'badge-neutral' },
  VENCENDO: { rotulo: 'Vence em até 30 dias', badge: 'badge-warning' },
  VENCIDA: { rotulo: 'Vencida', badge: 'badge-danger' },
  PROBLEMA: { rotulo: 'Com problema', badge: 'badge-danger' },
} as const
export type Situacao = keyof typeof SITUACOES

const dia = (d: Date) => d.toISOString().slice(0, 10)

/** Situação mostrada na tela. O vencimento só é acompanhado depois da entrega. */
export function situacaoDaLicenca(l: { status: string; validade: Date | null }, hoje: Date): Situacao {
  if (l.status === 'PROBLEMA') return 'PROBLEMA'
  if (l.status !== 'ENTREGUE') return 'DISPONIVEL'
  if (!l.validade) return 'ENTREGUE'
  if (dia(l.validade) < dia(hoje)) return 'VENCIDA'
  return dia(l.validade) <= dia(new Date(hoje.getTime() + 30 * 86400000)) ? 'VENCENDO' : 'ENTREGUE'
}

/** Só letras e números, em maiúsculas: é como as chaves são comparadas entre si. */
export const normalizarChave = (chave: string) => chave.toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Acha as chaves no formato da Microsoft (5 blocos de 5) dentro do texto do e-mail colado.
 * Não repete a mesma chave, que costuma aparecer mais de uma vez na mensagem. Alguns programas de
 * e-mail trocam o hífen por um traço parecido; todos são aceitos.
 */
export function acharChaves(texto: string): string[] {
  const t = texto.toUpperCase().replace(/[‐-―−]/g, '-')
  return [...new Set(t.match(/(?<![A-Z0-9-])[A-Z0-9]{5}(?:-[A-Z0-9]{5}){4}(?![A-Z0-9-])/g) || [])]
}

/** Fim da chave, para reconhecer a licença na lista sem expor a chave inteira. */
export const finalDaChave = (chave: string) => normalizarChave(chave).slice(-5)

/** Soma meses sem pular de mês (31/01 + 1 mês = 28/02). */
export function somarMeses(data: Date, meses: number): Date {
  const alvo = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + meses, 1, 12))
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()
  alvo.setUTCDate(Math.min(data.getUTCDate(), ultimo))
  return alvo
}

export function mensagemDaLicenca(l: { produto: string; chave: string; validade: string | null; empresa: string; cliente: string }) {
  return `Olá, ${l.cliente}! Segue a sua licença ${l.produto}, adquirida na ${l.empresa}.\n\nChave de ativação: ${l.chave}` +
    (l.validade ? `\nVálida até: ${l.validade}` : '') +
    `\n\nGuarde esta mensagem. Qualquer dúvida na ativação, é só chamar.`
}

/** Hoje no horário de Brasília (à noite, em UTC já é amanhã). */
export const hojeEmBrasilia = () => new Date(new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10))

/**
 * Texto sugerido para a NFS-e (dá para editar na venda). Cita a mão de obra porque é ela que enquadra a
 * venda no código 14.01.01, conforme o contador. A chave nunca vai na nota.
 */
export const descricaoNaNota = (l: { produto: string; meses: number | null }) =>
  `Serviço de instalação, ativação e configuração de ${l.produto}, com licença digital ${l.meses ? `de ${l.meses} ${l.meses === 1 ? 'mês' : 'meses'}` : 'permanente'}`

/** Parcelas da venda: valores em centavos exatos, uma por mês; só a primeira pode já estar paga. */
export function parcelasDaLicenca(d: { preco: number; parcelas: number; primeiroVencimento: Date; jaPago: boolean; pagoEm: Date }) {
  return dividirEmParcelas(d.preco, d.parcelas).map((valor, i) => {
    const pago = i === 0 && d.jaPago
    return { valor, vencimento: pago ? d.pagoEm : somarMeses(d.primeiroVencimento, i), pagoEm: pago ? d.pagoEm : null }
  })
}
