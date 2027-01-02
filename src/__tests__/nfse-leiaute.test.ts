import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

import { deveTrocarLeiaute, leiauteDaDps } from '@/lib/nfse/emitir-os'

describe('NFS-e: troca automática de leiaute (Reforma Tributária)', () => {
  it('homologação sempre usa o leiaute novo; produção segue a configuração', () => {
    expect(leiauteDaDps('homologacao', 'atual')).toBe('nt009')
    expect(leiauteDaDps('producao', 'atual')).toBe('atual')
    expect(leiauteDaDps('producao', 'nt009')).toBe('nt009')
  })

  it('recusa por finNFSe troca nos dois sentidos', () => {
    expect(deveTrocarLeiaute('[RNG6110] Falha Schema Xml: finNFSe', 'atual')).toBe(true)
    expect(deveTrocarLeiaute('[RNG6110] Falha Schema Xml: finNFSe', 'nt009')).toBe(true)
  })

  it('falta do grupo IBSCBS (E0855) passa do leiaute antigo para o novo', () => {
    expect(deveTrocarLeiaute('[E0855] Grupo IBSCBS não informado', 'atual')).toBe(true)
  })

  it('erro dentro do IBSCBS de uma DPS já no leiaute novo não volta para o antigo', () => {
    expect(deveTrocarLeiaute('[E0322] cNBS obrigatório quando IBSCBS informado', 'nt009')).toBe(false)
  })

  it('outras recusas não trocam o leiaute', () => {
    expect(deveTrocarLeiaute('[E0008] A data de emissão da DPS não pode ser posterior', 'atual')).toBe(false)
  })
})
