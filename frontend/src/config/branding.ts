/** Marque de l’instance — surchargée au build Docker (VITE_BRAND_*). */

function env(key: keyof ImportMetaEnv, fallback: string): string {
  const v = import.meta.env[key]
  return typeof v === 'string' && v.trim() ? v.trim() : fallback
}

function hexToRgb(hex: string): [number, number, number] | null {
  const h = hex.replace('#', '').trim()
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)]
}

function mix(hex: string, towardWhite: number): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const t = Math.max(-1, Math.min(1, towardWhite))
  const [r, g, b] = rgb.map((c) => {
    if (t >= 0) return Math.round(c + (255 - c) * t)
    return Math.round(c * (1 + t))
  }) as [number, number, number]
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

/** Nom court (sidebar, login) */
export const BRAND_NAME = env('VITE_BRAND_NAME', 'EL MECANO')

/** Raison sociale sur factures / PDF */
export const BRAND_COMPANY = env('VITE_BRAND_COMPANY', 'EL MECANO GARAGE')

/**
 * Partenaire / enseigne affichée à côté sur les documents
 * (ex. DENSO à côté de TCI). Vide = pas de partenaire.
 */
export const BRAND_PARTNER = env('VITE_BRAND_PARTNER', '')

/** Matricule fiscale affiché sur les factures */
export const BRAND_MATRICULE = env('VITE_BRAND_MATRICULE', '1864720/M')

/** Logo public (ex. /logo.jpg) */
export const BRAND_LOGO = env('VITE_BRAND_LOGO', '/logo.jpg')

/** Couleur d’accent (#hex) — remappe le thème orange Tailwind */
export const BRAND_COLOR = env('VITE_BRAND_COLOR', '#f97316')

/** Titre document : « DENSO · TCI » si partenaire, sinon la raison sociale seule. */
export function brandDocumentTitle(): string {
  if (BRAND_PARTNER) return `${BRAND_PARTNER} · ${BRAND_COMPANY}`
  return BRAND_COMPANY
}

/** En-tête HTML documents (factures, fiche suivi) — partenaire à côté si défini. */
export function brandDocumentHeaderHtml(escapeHtml: (s: string) => string): string {
  if (!BRAND_PARTNER) {
    return `<div class="company-name">${escapeHtml(BRAND_COMPANY)}</div>`
  }
  return `<div class="company-brands">
  <span class="company-partner">${escapeHtml(BRAND_PARTNER)}</span>
  <span class="company-sep" aria-hidden="true">·</span>
  <span class="company-name">${escapeHtml(BRAND_COMPANY)}</span>
</div>`
}

/** Applique la palette marque sur les utilitaires Tailwind `orange-*`. */
export function applyBrandTheme(color = BRAND_COLOR) {
  const root = document.documentElement
  const shades: Record<string, string> = {
    '50': mix(color, 0.92),
    '100': mix(color, 0.84),
    '200': mix(color, 0.7),
    '300': mix(color, 0.5),
    '400': mix(color, 0.25),
    '500': color,
    '600': mix(color, -0.12),
    '700': mix(color, -0.28),
    '800': mix(color, -0.42),
    '900': mix(color, -0.55),
    '950': mix(color, -0.7),
  }
  for (const [step, value] of Object.entries(shades)) {
    root.style.setProperty(`--color-orange-${step}`, value)
  }
  root.style.setProperty('--brand', color)
  document.title = `${BRAND_NAME} · Atelier`
}
