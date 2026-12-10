import { SignedXml } from 'xml-crypto'
import type { CertMaterial } from './certificate'
import { horaDeEmissao } from './hora-emissao'

export interface DpsPrestador {
  documento: string // CNPJ (14 dígitos) ou CPF (11 dígitos), só números
  inscricaoMunicipal?: string
  razaoSocial?: string
}

/** Endereço nacional do tomador (grupo toma/end/endNac do leiaute). Todos obrigatórios, menos o complemento. */
export interface DpsEnderecoTomador {
  codigoMunicipio: string // IBGE, 7 dígitos
  cep: string // 8 dígitos
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
}

export interface DpsTomador {
  documento?: string
  nome: string
  endereco?: DpsEnderecoTomador
  telefone?: string // DDD + número, só dígitos (6 a 20)
  email?: string
}

export interface DpsServico {
  codigoTributacaoNacional: string // 6 dígitos: item(2) + subitem(2) + desdobro nacional(2)
  descricao: string
  valor: number
}

export interface DpsInput {
  ambiente: 'producao' | 'homologacao'
  codigoMunicipio: string // IBGE, 7 dígitos
  serie: string
  numero: number
  dataCompetencia: Date
  prestador: DpsPrestador
  tomador?: DpsTomador
  servico: DpsServico
  aliquotaIss: number // percentual, ex: 5 para 5%
  regimeTributario: 'MEI' | 'SIMPLES' | 'NORMAL'
  /**
   * Leiaute da DPS. 'atual' = o que está em produção desde 09/02/2026 (sem IBS/CBS).
   * 'nt009' = Reforma Tributária (NT 009/2026, esquemas de produção restrita de 20/10/2026):
   * finNFSe na raiz do infDPS e grupo IBSCBS com cIndOp, indDest, CST e cClassTrib.
   */
  leiaute?: LeiauteDps
  rtc?: DpsRtc
}

export type LeiauteDps = 'atual' | 'nt009'

/** NBS usada quando a configuração não tem outra: manutenção e reparação de computadores e periféricos.
 * Com IBS/CBS na DPS, a NBS é obrigatória (regra E0322). */
export const NBS_PADRAO = '120012000'

/** Dados da Reforma Tributária (IBS/CBS) usados no leiaute 'nt009'. */
export interface DpsRtc {
  /** Indicador da operação (Anexo VII). Item 14.01: 050101 = no estabelecimento do prestador; 050102 = fora dele. */
  cIndOp: string
  /** NBS (9 dígitos, sem pontos). Obrigatória com IBS/CBS (E0322); sem ela vai a NBS_PADRAO. */
  cNbs?: string | null
  /** CST do IBS/CBS. 000 = tributação integral (Anexo VIII para o item 14.01). */
  cst?: string
  /** Classificação tributária do IBS/CBS. 000001 = situações tributadas integralmente. */
  cClassTrib?: string
}

/** Mapeia o regime tributário do prestador para os códigos exigidos pelo grupo regTrib da DPS. */
function montarRegTrib(regime: DpsInput['regimeTributario']) {
  // opSimpNac: 1=Não optante pelo Simples Nacional, 2=MEI, 3=ME/EPP optante pelo Simples Nacional
  const opSimpNac = regime === 'MEI' ? '2' : regime === 'SIMPLES' ? '3' : '1'
  // regApTribSN (regime de apuração) só se aplica quando opSimpNac=3 (ME/EPP) — MEI e Não optante não usam esse campo.
  const regApTribSN = regime === 'SIMPLES' ? `<regApTribSN>1</regApTribSN>` : ''
  return `<opSimpNac>${opSimpNac}</opSimpNac>${regApTribSN}<regEspTrib>0</regEspTrib>`
}

function esc(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function soNumeros(value: string) {
  return value.replace(/\D/g, '')
}

function formatarDecimal(valor: number) {
  return valor.toFixed(2)
}

/** Converte para o horário de Brasília (UTC-3, sem horário de verão) no formato exigido pela DPS. */
function formatarDataHoraUTC(data: Date) {
  const local = new Date(data.getTime() - 3 * 60 * 60 * 1000)
  return local.toISOString().replace(/\.\d{3}Z$/, '-03:00')
}

function formatarData(data: Date) {
  const local = new Date(data.getTime() - 3 * 60 * 60 * 1000)
  return local.toISOString().slice(0, 10)
}

/**
 * Monta o identificador da DPS conforme TSIdDPS: "DPS" + município(7) + tipoInscricao(1) + inscricao(14) + série(5) + número(15).
 * Convenção tipoInscricao (1=CPF, 2=CNPJ) inferida por analogia com o padrão NF-e/CT-e —
 * confirmar contra o manual de regras de negócio do Sistema Nacional antes da emissão em produção.
 */
function montarIdDps(codigoMunicipio: string, documentoPrestador: string, serie: string, numero: number) {
  const doc = soNumeros(documentoPrestador)
  const tipoInscricao = doc.length === 11 ? '1' : '2'
  const inscricao = doc.padStart(14, '0')
  const serieFmt = serie.padStart(5, '0')
  const numeroFmt = String(numero).padStart(15, '0')
  return `DPS${codigoMunicipio}${tipoInscricao}${inscricao}${serieFmt}${numeroFmt}`
}

/** Monta o XML da DPS (Declaração de Prestação de Serviços) ainda sem assinatura. */
export function montarXmlDps(input: DpsInput): { xml: string; id: string } {
  const id = montarIdDps(input.codigoMunicipio, input.prestador.documento, input.serie, input.numero)
  const tpAmb = input.ambiente === 'producao' ? '1' : '2'
  const docPrestador = soNumeros(input.prestador.documento)
  const tagDocPrestador = docPrestador.length === 11
    ? `<CPF>${docPrestador}</CPF>`
    : `<CNPJ>${docPrestador}</CNPJ>`

  const tomadorXml = input.tomador ? (() => {
    const docTomador = input.tomador!.documento ? soNumeros(input.tomador!.documento!) : ''
    const tagDocTomador = docTomador
      ? (docTomador.length === 11 ? `<CPF>${docTomador}</CPF>` : `<CNPJ>${docTomador}</CNPJ>`)
      : `<cNaoNIF>0</cNaoNIF>`
    // Ordem do leiaute (Anexo I, grupo toma): documento, xNome, end, fone, email.
    const t = input.tomador!
    const endXml = t.endereco
      ? `<end>` +
          `<endNac><cMun>${t.endereco.codigoMunicipio}</cMun><CEP>${t.endereco.cep}</CEP></endNac>` +
          `<xLgr>${esc(t.endereco.logradouro.slice(0, 255))}</xLgr>` +
          `<nro>${esc(t.endereco.numero.slice(0, 60))}</nro>` +
          (t.endereco.complemento ? `<xCpl>${esc(t.endereco.complemento.slice(0, 156))}</xCpl>` : '') +
          `<xBairro>${esc(t.endereco.bairro.slice(0, 60))}</xBairro>` +
        `</end>`
      : ''
    const foneXml = t.telefone ? `<fone>${t.telefone}</fone>` : ''
    const emailXml = t.email ? `<email>${esc(t.email)}</email>` : ''
    return `<toma>${tagDocTomador}<xNome>${esc(t.nome)}</xNome>${endXml}${foneXml}${emailXml}</toma>`
  })() : ''

  const nt009 = input.leiaute === 'nt009'
  const rtc = input.rtc
  // Grupo IBSCBS. Ordem do esquema: indFinal, cIndOp, tpOper, gRefNFSe, tpEnteGov, indDest, dest,
  // imovel, bensMoveis, valores. Destinatário = o próprio tomador (indDest 0).
  const ibscbsXml = nt009 && rtc
    ? `<IBSCBS>` +
        `<cIndOp>${soNumeros(rtc.cIndOp)}</cIndOp>` +
        `<indDest>0</indDest>` +
        `<valores><trib>` +
          `<CST>${rtc.cst ?? '000'}</CST>` +
          `<cClassTrib>${rtc.cClassTrib ?? '000001'}</cClassTrib>` +
        `</trib></valores>` +
      `</IBSCBS>`
    : ''

  // A competência não pode ser depois da emissão (o recuo de 1 minuto pode cruzar a meia-noite).
  const emissao = horaDeEmissao()
  const competencia = input.dataCompetencia > emissao ? emissao : input.dataCompetencia

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01">` +
      `<infDPS Id="${id}">` +
        `<tpAmb>${tpAmb}</tpAmb>` +
        `<dhEmi>${formatarDataHoraUTC(emissao)}</dhEmi>` +
        `<verAplic>1.0.0</verAplic>` +
        `<serie>${esc(input.serie)}</serie>` +
        `<nDPS>${input.numero}</nDPS>` +
        `<dCompet>${formatarData(competencia)}</dCompet>` +
        `<tpEmit>1</tpEmit>` +
        // NT 009: finalidade da emissão passou para a raiz do infDPS (0 = NFS-e regular).
        (nt009 ? `<finNFSe>0</finNFSe>` : '') +
        `<cLocEmi>${input.codigoMunicipio}</cLocEmi>` +
        `<prest>` +
          tagDocPrestador +
          (input.prestador.inscricaoMunicipal ? `<IM>${esc(input.prestador.inscricaoMunicipal)}</IM>` : '') +
          // xNome do prestador não é informado: tpEmit=1 (emitente é o próprio prestador), o
          // sistema já identifica o nome pelo CNPJ e rejeita a DPS se vier repetido aqui.
          `<regTrib>${montarRegTrib(input.regimeTributario)}</regTrib>` +
        `</prest>` +
        tomadorXml +
        `<serv>` +
          `<locPrest><cLocPrestacao>${input.codigoMunicipio}</cLocPrestacao></locPrest>` +
          `<cServ>` +
            `<cTribNac>${input.servico.codigoTributacaoNacional}</cTribNac>` +
            (nt009 && rtc ? `<cNBS>${soNumeros(rtc.cNbs || NBS_PADRAO)}</cNBS>` : '') +
            `<xDescServ>${esc(input.servico.descricao)}</xDescServ>` +
          `</cServ>` +
        `</serv>` +
        `<valores>` +
          `<vServPrest><vServ>${formatarDecimal(input.servico.valor)}</vServ></vServPrest>` +
          `<trib>` +
            `<tribMun>` +
              `<tribISSQN>1</tribISSQN>` +
              `<tpRetISSQN>1</tpRetISSQN>` +
              // MEI não informa alíquota: o ISS é um valor fixo mensal (DAS-MEI), não calculado por nota.
              (input.regimeTributario === 'MEI' ? '' : `<pAliq>${formatarDecimal(input.aliquotaIss)}</pAliq>`) +
            `</tribMun>` +
            `<totTrib><indTotTrib>0</indTotTrib></totTrib>` +
          `</trib>` +
        `</valores>` +
        ibscbsXml +
      `</infDPS>` +
    `</DPS>`

  return { xml, id }
}

/**
 * Assina o XML da DPS (assinatura envelopada, padrão da família NF-e/CT-e).
 * Algoritmos (SHA-256 / RSA-SHA256 / C14N exclusivo) assumidos por serem os mais usados
 * atualmente nesta família de documentos fiscais — confirmar contra o manual de regras de
 * negócio do Sistema Nacional NFS-e antes da primeira emissão real, e ajustar se necessário.
 */
export function assinarDps(xml: string, id: string, cert: CertMaterial): string {
  const sig = new SignedXml({
    privateKey: cert.privateKeyPem,
    publicCert: cert.certificatePem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
  })

  sig.addReference({
    xpath: `//*[local-name(.)='infDPS']`,
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/2001/10/xml-exc-c14n#',
    ],
    uri: `#${id}`,
  })

  sig.getKeyInfoContent = () => `<X509Data><X509Certificate>${cert.certificatePem.replace(/-----[^-]+-----|\n/g, '')}</X509Certificate></X509Data>`

  sig.computeSignature(xml, {
    location: { reference: `//*[local-name(.)='infDPS']`, action: 'after' },
  })

  return sig.getSignedXml()
}
