import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { sendDemandeDemoMail } from '../lib/mailer'

const router = Router()
const db = prisma as any

router.post('/', async (req, res) => {
  try {
    const body = req.body as {
      nom?: string
      garage?: string
      telephone?: string
      message?: string
    }
    const nom = (body.nom ?? '').trim()
    const garage = (body.garage ?? '').trim()
    const telephone = (body.telephone ?? '').trim()
    if (!nom || !garage || !telephone) {
      return res.status(400).json({ error: 'Le nom, le garage et le téléphone sont requis.' })
    }
    const created = await db.demandeDemo.create({
      data: {
        nom,
        garage,
        telephone,
        message: (body.message ?? '').trim() || null,
      },
    })
    // Notification par e-mail : ne bloque jamais la réponse et n'annule pas l'enregistrement.
    sendDemandeDemoMail({ nom, garage, telephone, message: created.message ?? null }).catch((err) =>
      console.error('[mailer] Échec de l’envoi de la demande de démo :', err)
    )
    return res.status(201).json({ id: created.id })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'La demande n’a pas pu être envoyée.' })
  }
})

export default router
