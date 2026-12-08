import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { authenticate, type AuthRequest } from '../middleware/auth'
import {
  parseFicheDataUrl,
  parseSuiviExcelBuffer,
  saveFicheFile,
} from '../lib/ficheImport'

const router = Router({ mergeParams: true })
const db = prisma as any

function toObservation(s: {
  id: number
  vehiculeId: number
  numero: string
  date: string
  voiture: string
  matricule: string
  kilometrage: string
  travauxEffectues: string
  travauxProchains: string
  produitsUtilises: string
  technicien: string
  rempliPar: string
  fichierUrl?: string
  fichierNom?: string
  fichierMime?: string
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: s.id,
    vehiculeId: s.vehiculeId,
    numero: s.numero,
    date: s.date,
    voiture: s.voiture,
    matricule: s.matricule,
    kilometrage: s.kilometrage,
    travauxEffectues: s.travauxEffectues,
    travauxProchains: s.travauxProchains,
    produitsUtilises: s.produitsUtilises,
    technicien: s.technicien,
    rempliPar: s.rempliPar,
    fichierUrl: s.fichierUrl ?? '',
    fichierNom: s.fichierNom ?? '',
    fichierMime: s.fichierMime ?? '',
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }
}

/** GET /vehicules/:id/observations */
router.get('/:id/observations', authenticate(), async (req, res) => {
  try {
    if (typeof db.vehiculeObservation === 'undefined')
      return res.status(500).json({ error: 'Modèle VehiculeObservation absent. Exécutez `npx prisma migrate deploy` puis `npx prisma generate`.' })
    const id = Number(req.params.id)
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' })
    const list = await db.vehiculeObservation.findMany({
      where: { vehiculeId: id },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    })
    return res.json((list as any[]).map(toObservation))
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** POST /vehicules/:id/observations/import */
router.post('/:id/observations/import', authenticate(), async (req: AuthRequest, res) => {
  try {
    if (typeof db.vehiculeObservation === 'undefined')
      return res.status(500).json({ error: 'Modèle VehiculeObservation absent.' })
    const vehiculeId = Number(req.params.id)
    if (isNaN(vehiculeId)) return res.status(400).json({ error: 'ID invalide' })
    const v = await db.vehicule.findUnique({ where: { id: vehiculeId } })
    if (!v) return res.status(404).json({ error: 'Véhicule introuvable' })

    const body = req.body as Record<string, unknown>
    const parsed = parseFicheDataUrl(
      typeof body.dataUrl === 'string' ? body.dataUrl : undefined,
      typeof body.fileName === 'string' ? body.fileName : undefined
    )
    if ('error' in parsed) return res.status(400).json({ error: parsed.error })

    let excelFields: Awaited<ReturnType<typeof parseSuiviExcelBuffer>> = {}
    if (parsed.mimeType.includes('sheet') || parsed.mimeType.includes('excel')) {
      try {
        excelFields = await parseSuiviExcelBuffer(parsed.buffer)
      } catch (e) {
        console.error('[observation-import-excel]', e)
      }
    }

    const saved = await saveFicheFile({ kind: 'observation', vehiculeId, parsed })
    const today = new Date().toISOString().slice(0, 10)
    const rempliPar =
      typeof body.rempliPar === 'string' && body.rempliPar.trim()
        ? body.rempliPar.trim()
        : (req.user?.fullName ?? '')

    const created = await db.$transaction(async (tx: any) => {
      const s = await tx.vehiculeObservation.create({
        data: {
          vehiculeId,
          numero: '',
          date:
            (typeof body.date === 'string' && body.date.trim()) ||
            excelFields.date ||
            today,
          voiture: excelFields.voiture || v.modele,
          matricule: excelFields.matricule || v.immatriculation,
          kilometrage: excelFields.kilometrage || '',
          travauxEffectues: excelFields.travauxEffectues || '',
          travauxProchains: excelFields.travauxProchains || '',
          produitsUtilises: excelFields.produitsUtilises || '',
          technicien: excelFields.technicien || '',
          rempliPar,
          fichierUrl: saved.url,
          fichierNom: saved.name,
          fichierMime: saved.mime,
        },
      })
      const year = new Date().getFullYear()
      const numero = `FO-${year}-${String(s.id).padStart(5, '0')}`
      return tx.vehiculeObservation.update({ where: { id: s.id }, data: { numero } })
    })
    return res.status(201).json(toObservation(created as any))
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** POST /vehicules/:id/observations */
router.post('/:id/observations', authenticate(), async (req: AuthRequest, res) => {
  try {
    const vehiculeId = Number(req.params.id)
    if (isNaN(vehiculeId)) return res.status(400).json({ error: 'ID invalide' })
    const v = await db.vehicule.findUnique({ where: { id: vehiculeId } })
    if (!v) return res.status(404).json({ error: 'Véhicule introuvable' })

    const body = req.body as Record<string, unknown>
    const today = new Date().toISOString().slice(0, 10)
    const date = typeof body.date === 'string' && body.date.trim() ? body.date.trim() : today
    const rempliPar = typeof body.rempliPar === 'string' && body.rempliPar.trim()
      ? body.rempliPar.trim()
      : (req.user?.fullName ?? '')

    const created = await db.$transaction(async (tx: any) => {
      const s = await tx.vehiculeObservation.create({
        data: {
          vehiculeId,
          numero: '',
          date,
          voiture: typeof body.voiture === 'string' ? body.voiture : v.modele,
          matricule: typeof body.matricule === 'string' ? body.matricule : v.immatriculation,
          kilometrage: typeof body.kilometrage === 'string' ? body.kilometrage : '',
          travauxEffectues: typeof body.travauxEffectues === 'string' ? body.travauxEffectues : '',
          travauxProchains: typeof body.travauxProchains === 'string' ? body.travauxProchains : '',
          produitsUtilises: typeof body.produitsUtilises === 'string' ? body.produitsUtilises : '',
          technicien: typeof body.technicien === 'string' ? body.technicien : '',
          rempliPar,
        },
      })
      const year = new Date().getFullYear()
      const numero = `FO-${year}-${String(s.id).padStart(5, '0')}`
      return tx.vehiculeObservation.update({ where: { id: s.id }, data: { numero } })
    })
    return res.status(201).json(toObservation(created as any))
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** PUT /vehicules/:id/observations/:observationId */
router.put('/:id/observations/:observationId', authenticate(), async (req, res) => {
  try {
    const vehiculeId = Number(req.params.id)
    const observationId = Number(req.params.observationId)
    if (isNaN(vehiculeId) || isNaN(observationId)) return res.status(400).json({ error: 'ID invalide' })
    const existing = await db.vehiculeObservation.findFirst({ where: { id: observationId, vehiculeId } })
    if (!existing) return res.status(404).json({ error: 'Observation introuvable' })

    const body = req.body as Record<string, unknown>
    const data: Record<string, unknown> = {}
    if (typeof body.date === 'string' && body.date.trim()) data.date = body.date.trim()
    if (typeof body.voiture === 'string') data.voiture = body.voiture
    if (typeof body.matricule === 'string') data.matricule = body.matricule
    if (typeof body.kilometrage === 'string') data.kilometrage = body.kilometrage
    if (typeof body.travauxEffectues === 'string') data.travauxEffectues = body.travauxEffectues
    if (typeof body.travauxProchains === 'string') data.travauxProchains = body.travauxProchains
    if (typeof body.produitsUtilises === 'string') data.produitsUtilises = body.produitsUtilises
    if (typeof body.technicien === 'string') data.technicien = body.technicien
    if (typeof body.rempliPar === 'string') data.rempliPar = body.rempliPar

    const updated = await db.vehiculeObservation.update({ where: { id: observationId }, data })
    return res.json(toObservation(updated as any))
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

/** DELETE /vehicules/:id/observations/:observationId */
router.delete('/:id/observations/:observationId', authenticate(), async (req, res) => {
  try {
    const vehiculeId = Number(req.params.id)
    const observationId = Number(req.params.observationId)
    if (isNaN(vehiculeId) || isNaN(observationId)) return res.status(400).json({ error: 'ID invalide' })
    const existing = await db.vehiculeObservation.findFirst({ where: { id: observationId, vehiculeId } })
    if (!existing) return res.status(404).json({ error: 'Observation introuvable' })
    await db.vehiculeObservation.delete({ where: { id: observationId } })
    return res.status(204).send()
  } catch (err) {
    console.error(err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})

export default router
