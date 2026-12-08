import nodemailer from 'nodemailer'

/**
 * Envoi d'e-mails (SMTP). Configuration uniquement par variables d'environnement :
 * SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM, DEMO_NOTIFY_TO.
 * Sans configuration, l'envoi est simplement ignoré (la demande reste enregistrée en base).
 */

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
}

export type DemandeDemoMail = {
  nom: string
  garage: string
  telephone: string
  message: string | null
}

export async function sendDemandeDemoMail(demande: DemandeDemoMail) {
  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  if (!host || !user || !pass) {
    console.warn('[mailer] SMTP non configuré : e-mail de demande de démo non envoyé.')
    return
  }

  const port = Number(process.env.SMTP_PORT ?? 465)
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465
  const to = process.env.DEMO_NOTIFY_TO || user
  const from = process.env.SMTP_FROM || `ATELIO <${user}>`

  const transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } })

  const lignes: Array<[string, string]> = [
    ['Nom', demande.nom],
    ['Garage', demande.garage],
    ['Téléphone', demande.telephone],
    ['Message', demande.message || '—'],
  ]

  await transporter.sendMail({
    from,
    to,
    subject: `Nouvelle demande de démo — ${demande.garage}`,
    text: lignes.map(([k, v]) => `${k} : ${v}`).join('\n'),
    html: `<div style="font-family:Arial,sans-serif;color:#1b1b1f">
  <h2 style="margin:0 0 12px;color:#E30613">Nouvelle demande de démonstration</h2>
  <table style="border-collapse:collapse">
    ${lignes
      .map(
        ([k, v]) =>
          `<tr><td style="padding:6px 16px 6px 0;color:#6b7280">${escapeHtml(k)}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(v)}</td></tr>`
      )
      .join('')}
  </table>
</div>`,
  })
}
