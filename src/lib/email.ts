import nodemailer from 'nodemailer'

function getTransporter() {
  const user = process.env.GMAIL_USER
  const pass = process.env.GMAIL_APP_PASSWORD
  if (!user || !pass) {
    throw new Error('Envio de e-mail não configurado (GMAIL_USER/GMAIL_APP_PASSWORD ausentes).')
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  })
}

interface AnexoArquivo {
  filename: string
  content: string | Buffer
  contentType?: string
  /** Com cid, a imagem pode ser exibida no corpo do e-mail via <img src="cid:...">. */
  cid?: string
}

export async function enviarEmail(params: { to: string; bcc?: string; subject: string; html: string; logoDataUrl?: string | null; arquivos?: AnexoArquivo[] }) {
  const transporter = getTransporter()

  const attachments: Array<{ filename: string; content: string | Buffer; cid?: string; contentType?: string }> = (params.arquivos || []).map(a => ({
    filename: a.filename,
    content: a.content,
    contentType: a.contentType,
    ...(a.cid ? { cid: a.cid } : {}),
  }))
  let htmlComLogo = params.html
  if (params.logoDataUrl) {
    const match = params.logoDataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/)
    if (match) {
      attachments.push({
        filename: 'logo.png',
        content: Buffer.from(match[2], 'base64'),
        cid: 'logo-empresa',
      })
      htmlComLogo = `<img src="cid:logo-empresa" alt="Logo" style="height:60px;width:60px;object-fit:contain;margin-bottom:1rem;" />${params.html}`
    }
  }

  try {
    await transporter.sendMail({
    from: `"${process.env.EMAIL_REMETENTE_NOME || 'Dc Informática'}" <${process.env.GMAIL_USER}>`,
    to: params.to,
    ...(params.bcc ? { bcc: params.bcc } : {}),
    subject: params.subject,
    html: htmlComLogo,
    attachments,
    })
  } catch (e) {
    // O Gmail recusa a senha de app quando ela foi apagada ou a senha da conta Google mudou.
    if ((e as { code?: string }).code === 'EAUTH') {
      throw new Error(`O Gmail recusou a senha de app de ${process.env.GMAIL_USER}. Crie uma senha de app nova na conta Google e troque GMAIL_APP_PASSWORD na Vercel.`)
    }
    throw e
  }
}
