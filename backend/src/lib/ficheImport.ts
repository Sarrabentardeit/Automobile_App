import { promises as fs } from 'fs'
import path from 'path'
import ExcelJS from 'exceljs'

const MAX_BYTES = 12 * 1024 * 1024
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads', 'fiches')

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'image/jpeg',
  'image/png',
  'image/webp',
])

export type ParsedFicheFile = {
  mimeType: string
  buffer: Buffer
  originalName: string
}

export type ParsedSuiviFields = {
  date?: string
  voiture?: string
  matricule?: string
  kilometrage?: string
  travauxEffectues?: string
  travauxProchains?: string
  produitsUtilises?: string
  technicien?: string
}

export function sanitizeOriginalName(fileName?: string): string {
  const raw = (fileName ?? '').trim()
  if (!raw) return 'fiche'
  return raw.replace(/[^\w.\- ]/g, '_').slice(0, 120)
}

export function parseFicheDataUrl(
  dataUrl?: string,
  fileName?: string
): ParsedFicheFile | { error: string } {
  if (!dataUrl || typeof dataUrl !== 'string') return { error: 'Fichier manquant' }
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)
  if (!match) return { error: 'Format de fichier invalide (data URL attendue)' }

  let mimeType = match[1].toLowerCase().trim()
  if (mimeType === 'image/jpg' || mimeType === 'image/pjpeg') mimeType = 'image/jpeg'
  if (mimeType === 'application/x-pdf') mimeType = 'application/pdf'

  // Fallback mime from extension if browser sends octet-stream
  const name = (fileName ?? '').toLowerCase()
  if (mimeType === 'application/octet-stream' || mimeType === 'binary/octet-stream') {
    if (name.endsWith('.pdf')) mimeType = 'application/pdf'
    else if (name.endsWith('.xlsx')) mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    else if (name.endsWith('.xls')) mimeType = 'application/vnd.ms-excel'
    else if (name.endsWith('.jpg') || name.endsWith('.jpeg')) mimeType = 'image/jpeg'
    else if (name.endsWith('.png')) mimeType = 'image/png'
    else if (name.endsWith('.webp')) mimeType = 'image/webp'
  }

  if (!ALLOWED_MIME.has(mimeType)) {
    return { error: 'Type non supporté. Utilisez PDF, Excel (.xlsx) ou image (JPG/PNG).' }
  }

  let buffer: Buffer
  try {
    buffer = Buffer.from(match[2], 'base64')
  } catch {
    return { error: 'Fichier illisible' }
  }
  if (!buffer.length) return { error: 'Fichier vide' }
  if (buffer.length > MAX_BYTES) return { error: 'Fichier trop lourd (max 12 Mo)' }

  return {
    mimeType,
    buffer,
    originalName: sanitizeOriginalName(fileName),
  }
}

function cellText(sheet: ExcelJS.Worksheet, ref: string): string {
  const v = sheet.getCell(ref).value
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v).trim()
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'object' && 'text' in v && typeof (v as { text?: string }).text === 'string') {
    return String((v as { text: string }).text).trim()
  }
  if (typeof v === 'object' && 'result' in v) {
    const r = (v as { result?: unknown }).result
    return r == null ? '' : String(r).trim()
  }
  return String(v).trim()
}

function normalizeDate(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const fr = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/)
  if (fr) return `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}`
  return t
}

/** Lit un Excel au format Facture-suivi (C3/E3/C4/E4 + colonnes B/D/F). */
export async function parseSuiviExcelBuffer(buffer: Buffer): Promise<ParsedSuiviFields> {
  const workbook = new ExcelJS.Workbook()
  // Cast: incompatibilité Buffer Node vs typings ExcelJS (build Docker)
  await workbook.xlsx.load(Uint8Array.from(buffer) as never)
  const sheet = workbook.worksheets[0]
  if (!sheet) return {}

  const travEff: string[] = []
  const travProch: string[] = []
  const produits: string[] = []
  for (let i = 0; i < 20; i++) {
    const row = 7 + i
    const a = cellText(sheet, `B${row}`)
    const b = cellText(sheet, `D${row}`)
    const c = cellText(sheet, `F${row}`)
    if (a) travEff.push(a)
    if (b) travProch.push(b)
    if (c) produits.push(c)
  }

  return {
    date: normalizeDate(cellText(sheet, 'C3')),
    voiture: cellText(sheet, 'E3'),
    kilometrage: cellText(sheet, 'C4'),
    matricule: cellText(sheet, 'E4'),
    travauxEffectues: travEff.join('\n'),
    travauxProchains: travProch.join('\n'),
    produitsUtilises: produits.join('\n'),
    technicien: cellText(sheet, 'B20'),
  }
}

export async function saveFicheFile(opts: {
  kind: 'suivi' | 'observation'
  vehiculeId: number
  parsed: ParsedFicheFile
}): Promise<{ url: string; mime: string; name: string }> {
  const ext =
    opts.parsed.mimeType === 'application/pdf'
      ? 'pdf'
      : opts.parsed.mimeType.includes('sheet') || opts.parsed.mimeType.includes('excel')
        ? 'xlsx'
        : opts.parsed.mimeType === 'image/png'
          ? 'png'
          : opts.parsed.mimeType === 'image/webp'
            ? 'webp'
            : 'jpg'

  const dir = path.join(UPLOADS_ROOT, opts.kind, String(opts.vehiculeId))
  await fs.mkdir(dir, { recursive: true })
  const diskName = `${Date.now()}-${Math.floor(Math.random() * 1e9)}.${ext}`
  await fs.writeFile(path.join(dir, diskName), opts.parsed.buffer)

  return {
    url: `/uploads/fiches/${opts.kind}/${opts.vehiculeId}/${diskName}`,
    mime: opts.parsed.mimeType,
    name: opts.parsed.originalName || diskName,
  }
}
