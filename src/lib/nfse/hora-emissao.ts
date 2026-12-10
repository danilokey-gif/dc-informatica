/**
 * Hora informada na DPS (dhEmi) e no evento (dhEvento): 1 minuto antes de agora.
 * O relógio da Sefin Nacional anda alguns segundos atrás do nosso, e a DPS com dhEmi "no futuro"
 * do ponto de vista dela é rejeitada (E0008: data de emissão posterior à do processamento).
 */
export const MARGEM_RELOGIO_MS = 60_000

export const horaDeEmissao = (agora = new Date()) => new Date(agora.getTime() - MARGEM_RELOGIO_MS)
