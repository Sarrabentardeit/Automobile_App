import type { VehiculeObservation, VehiculeObservationInput } from '../../types'
import { BRAND_COMPANY, BRAND_NAME } from '@/config/branding'

/** Données minimales pour générer la fiche / PDF */
export type ObservationDocData = Pick<
  VehiculeObservation,
  | 'numero'
  | 'date'
  | 'voiture'
  | 'matricule'
  | 'kilometrage'
  | 'travauxEffectues'
  | 'travauxProchains'
  | 'produitsUtilises'
  | 'technicien'
  | 'rempliPar'
> & {
  numero?: string
  clientNom?: string
  clientTelephone?: string
  motorisation?: string
  vin?: string
}

export function observationFromForm(
  form: VehiculeObservationInput,
  numero?: string,
  extra?: Pick<ObservationDocData, 'clientNom' | 'clientTelephone' | 'motorisation' | 'vin'>
): ObservationDocData {
  return {
    numero: numero ?? '',
    date: form.date ?? '',
    voiture: form.voiture ?? '',
    matricule: form.matricule ?? '',
    kilometrage: form.kilometrage ?? '',
    travauxEffectues: form.travauxEffectues ?? '',
    travauxProchains: form.travauxProchains ?? '',
    produitsUtilises: form.produitsUtilises ?? '',
    technicien: form.technicien ?? '',
    rempliPar: form.rempliPar ?? '',
    ...extra,
  }
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function nonEmptyLines(value: string | undefined): string[] {
  return (value ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

function formatDateFr(iso: string): string {
  const raw = (iso || '').trim()
  if (!raw) return ''
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return raw
}

function formatKm(km: string): string {
  const t = (km || '').trim()
  if (!t) return ''
  if (/km/i.test(t)) return t
  return `${t} km`
}

const TRAVAUX_LEFT: { label: string; keys: string[] }[] = [
  { label: 'Vidange huile moteur', keys: ['vidange', 'huile moteur'] },
  { label: 'Filtre à huile', keys: ['filtre à huile', 'filtre huile'] },
  { label: 'Filtre à air', keys: ['filtre à air', 'filtre air'] },
  { label: "Filtre d'habitacle", keys: ['habitacle', 'filtre habitacle', 'filtre pollen'] },
  { label: 'Filtre à carburant', keys: ['filtre à carburant', 'filtre gasoil', 'filtre essence'] },
  { label: 'Bougies (allumage / préch.)', keys: ['bougie'] },
  { label: 'Huile de boîte', keys: ['huile de boîte', 'huile boite', 'boîte', 'boite'] },
]

const TRAVAUX_RIGHT: { label: string; keys: string[] }[] = [
  { label: 'Plaquettes avant', keys: ['plaquette avant', 'plaquettes avant'] },
  { label: 'Disques avant', keys: ['disque avant', 'disques avant'] },
  { label: 'Plaquettes arrière', keys: ['plaquette arrière', 'plaquettes arrière', 'plaquette arriere'] },
  { label: 'Disques arrière', keys: ['disque arrière', 'disques arrière', 'disque arriere'] },
  { label: 'Liquide de frein', keys: ['liquide de frein', 'liquide frein'] },
  { label: 'Liquide de refroid.', keys: ['liquide de refroid', 'refroidissement', 'antigel'] },
  { label: 'Batterie', keys: ['batterie'] },
]

const ALL_TRAVAUX = [...TRAVAUX_LEFT, ...TRAVAUX_RIGHT]

const POINTS_CONTROLE = [
  "Niveau d'huile moteur",
  'Liquide de refroidissement',
  'Liquide de frein',
  'Liquide lave-glace',
  'Freins avant',
  'Freins arrière',
  'Pneumatiques (usure / pression)',
  "Courroie d'accessoires",
  "Balais d'essuie-glace",
  'Éclairage et signalisation',
  'Batterie / charge',
  'Suspension / amortisseurs',
  'Fuites (moteur / boîte)',
  'Lecture des défauts (diagnostic)',
]

function textMatches(haystack: string, keys: string[]): boolean {
  const h = haystack.toLowerCase()
  return keys.some((k) => h.includes(k.toLowerCase()))
}

function box(checked: boolean): string {
  // SVG centré (le caractère ✓ se décale souvent dans html2canvas / PDF)
  const mark = checked
    ? `<svg class="tick" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.2 L4.8 9 L10 3.2" fill="none" stroke="#C62828" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : ''
  return `<span class="box${checked ? ' checked' : ''}">${mark}</span>`
}

function parseProduits(lines: string[]): { produit: string; ref: string; qte: string }[] {
  return lines.map((line) => {
    const parts = line.split('|').map((p) => p.trim())
    if (parts.length >= 3) return { produit: parts[0], ref: parts[1], qte: parts[2] }
    const m = line.match(/^(.*?)(?:\s+[x×]\s*(\d+))?$/i)
    return { produit: m?.[1]?.trim() || line, ref: '', qte: m?.[2] || '' }
  })
}

function field(label: string, value: string): string {
  return `<div class="field">
    <div class="flbl">${esc(label)}</div>
    <div class="fline">${value ? esc(value) : '&nbsp;'}</div>
  </div>`
}

/**
 * Affichage fidèle au PDF référence :
 * cadre rouge 10pt, bande rose en-tête, TRAVAUX | PRODUITS, POINTS | droite…
 */
export function buildObservationAfficheHtml(suivi: ObservationDocData): string {
  const travEffText = (suivi.travauxEffectues || '').trim()
  const travEffLines = nonEmptyLines(suivi.travauxEffectues)
  const travProch = nonEmptyLines(suivi.travauxProchains)
  const produits = parseProduits(nonEmptyLines(suivi.produitsUtilises))

  const numero = (suivi.numero || '').trim()
  const date = formatDateFr(suivi.date ?? '')
  const voiture = (suivi.voiture || '').trim()
  const matricule = (suivi.matricule || '').trim()
  const km = formatKm(suivi.kilometrage ?? '')
  const tech = (suivi.technicien || '').trim()
  const rempli = (suivi.rempliPar || '').trim()
  const client = (suivi.clientNom || '').trim()
  const tel = (suivi.clientTelephone || '').trim()
  const motor = (suivi.motorisation || '').trim()
  const vin = (suivi.vin || '').trim()
  const brand = (BRAND_COMPANY || 'EL MECANO GARAGE').toUpperCase()
  const handle = `@${(BRAND_NAME || 'EL_MECANO').replace(/\s+/g, '_').toUpperCase()}_GARAGE`

  const matched = new Set(
    ALL_TRAVAUX.filter((t) => textMatches(travEffText, t.keys)).map((t) => t.label)
  )
  const autres = travEffLines.filter(
    (l) => !ALL_TRAVAUX.some((t) => textMatches(l, t.keys))
  )

  const chk = (item: { label: string }) =>
    `<div class="chk">${box(matched.has(item.label))}<span>${esc(item.label)}</span></div>`

  const autresHtml = [0, 1]
    .map((i) => {
      const v = autres[i] || ''
      return `<div class="chk">${box(!!v)}<span class="autre-wrap"><span class="autre-lbl">Autre :</span><span class="autre-line">${esc(v)}</span></span></div>`
    })
    .join('')

  const pointsHtml = POINTS_CONTROLE.map(
    (p, i) => `<tr class="${i % 2 ? 'alt' : ''}">
      <td class="pt-lab">${esc(p)}</td>
      <td class="pt-c">${box(false)}</td>
      <td class="pt-c">${box(false)}</td>
      <td class="pt-c">${box(false)}</td>
    </tr>`
  ).join('')

  const prodRows = Array.from({ length: Math.max(5, produits.length) }, (_, i) => {
    const p = produits[i]
    return `<tr class="${i % 2 ? 'alt' : ''}">
      <td>${p ? esc(p.produit) : '&nbsp;'}</td>
      <td>${p ? esc(p.ref) : '&nbsp;'}</td>
      <td class="c">${p ? esc(p.qte) : '&nbsp;'}</td>
    </tr>`
  }).join('')

  const prevRows = Array.from({ length: Math.max(5, travProch.length) }, (_, i) => {
    const line = travProch[i] || ''
    return `<tr class="${i % 2 ? 'alt' : ''}">
      <td>${line ? esc(line) : '&nbsp;'}</td>
      <td class="pt-c">${box(false)}</td>
      <td class="pt-c">${box(false)}</td>
      <td class="pt-c">${box(false)}</td>
    </tr>`
  }).join('')

  const compact =
    (travProch.length > 5 || produits.length > 5 ? ' compact' : '') +
    (travProch.length > 11 || produits.length > 9 ? ' compact2' : '') +
    (travProch.length > 18 || produits.length > 14 ? ' compact3' : '')

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8"/>
  <title>Fiche d'observation – ${esc(numero || 'vierge')}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 210mm; min-height: 297mm; margin: 0; padding: 0;
      background: #fff;
      font-family: Arial, Helvetica, sans-serif;
      color: #222;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    /* Cadre rouge page = fond rouge + feuille blanche inset ; hauteur extensible (beaucoup de lignes) */
    .page {
      width: 210mm; min-height: 297mm; height: auto;
      background: #C62828;
      padding: 3.5mm;
    }
    .sheet {
      width: 100%; min-height: calc(297mm - 7mm); height: auto;
      background: #fff;
      padding: 4.5mm 5.5mm 3.5mm;
      display: flex; flex-direction: column;
    }
    table.t tr { page-break-inside: avoid; break-inside: avoid; }
    .panel, .thanks { page-break-inside: avoid; break-inside: avoid; }
    /* Mode compact : beaucoup de lignes à remplir (travaux à prévoir / produits) */
    .compact table.t td { font-size: 8.5px; padding: 2px 4px; height: 15px; word-break: break-word; }
    .compact table.t th { padding: 3px 4px; }
    .compact .box { width: 11px; height: 11px; }
    .compact .col { gap: 5px; }
    .compact .panel { padding: 5px 8px; }
    .compact .stitle { margin-bottom: 3px; padding-bottom: 3px; }
    .compact .obs-line { height: 12px; margin-top: 2px; }
    .compact .visa { min-height: 26px; }
    .compact .signs { gap: 5px 10px; }
    .compact .legend, .compact .vidange-note { margin-top: 3px; }
    .compact2 table.t td { font-size: 8px; padding: 1px 4px; height: 13px; line-height: 1.15; }
    .compact2 .box { width: 10px; height: 10px; }
    .compact2 .obs-line { height: 10px; }
    .compact2 .visa { min-height: 20px; }
    .compact3 table.t td { font-size: 7.5px; padding: 1px 3px; height: 11px; line-height: 1.1; }
    .compact3 .box { width: 9px; height: 9px; }
    .banner {
      background: #C62828; color: #fff; text-align: center;
      padding: 9px 8px 8px; margin-bottom: 5px;
      flex-shrink: 0;
    }
    .banner h1 {
      font-size: 20px; font-weight: 800; letter-spacing: 1px;
      text-transform: uppercase; line-height: 1.05;
    }
    .banner h2 {
      font-size: 10.5px; font-weight: 500; margin-top: 3px;
      letter-spacing: 0.7px; text-transform: uppercase;
    }

    /* Bande rose + champs N° / DATE / VÉHICULE… */
    .meta {
      background: #FCE8E6;
      border-left: 4px solid #C62828;
      padding: 9px 10px 10px;
      margin-bottom: 8px;
      flex-shrink: 0;
    }
    .meta-row { display: grid; gap: 10px; }
    .meta-row + .meta-row { margin-top: 10px; }
    .meta-row.r5 { grid-template-columns: 0.85fr 0.9fr 1.55fr 1.15fr 0.95fr; }
    .meta-row.r4 { grid-template-columns: 1.25fr 1fr 1.3fr 1.4fr; }
    .field { min-width: 0; }
    .flbl {
      font-size: 7.5px; font-weight: 700; color: #C62828;
      text-transform: uppercase; letter-spacing: 0.3px;
      margin-bottom: 3px; line-height: 1.15;
    }
    .fline {
      border-bottom: 1.6px solid #C62828;
      min-height: 20px; font-size: 11px; font-weight: 700;
      color: #111; padding: 1px 1px 6px; line-height: 1.25;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }

    /* Occupe tout l’espace restant jusqu’au footer */
    .body {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      align-items: stretch;
    }
    .col {
      display: flex; flex-direction: column; gap: 8px;
      min-height: 0;
    }

    .stitle {
      color: #C62828; font-size: 11px; font-weight: 800;
      text-transform: uppercase; letter-spacing: 0.45px;
      padding-bottom: 4px; border-bottom: 2px solid #C62828;
      margin-bottom: 6px;
    }

    .panel {
      border: 1px solid #BDBDBD; border-radius: 6px;
      padding: 8px 9px; background: #fff;
      flex-shrink: 0;
    }
    .panel.grow {
      flex: 1 1 auto;
      min-height: 0;
      display: flex; flex-direction: column;
    }
    .panel.grow table.t { flex: 1; }

    .trav-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 2px 10px;
    }
    .chk {
      display: flex; align-items: flex-start; gap: 5px;
      font-size: 9.5px; line-height: 1.35; padding: 2.5px 0; color: #222;
    }
    .box {
      width: 13px; height: 13px; margin-top: 1px;
      border: 1.5px solid #C62828;
      display: inline-flex; align-items: center; justify-content: center;
      flex-shrink: 0; background: #fff; line-height: 0;
      vertical-align: middle;
    }
    .box.checked { background: #FFEBEE; }
    .box .tick { width: 9px; height: 9px; display: block; }
    .autre-wrap {
      display: flex; align-items: flex-end; gap: 4px;
      flex: 1; min-width: 0;
    }
    .autre-lbl { flex-shrink: 0; white-space: nowrap; }
    .autre-line {
      flex: 1; min-width: 48px;
      border-bottom: 1.5px solid #C62828;
      padding: 0 2px 4px; line-height: 1.2;
      font-weight: 700; color: #111;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    table.t td.pt-c .box { margin: 0 auto; }

    table.t { width: 100%; border-collapse: collapse; table-layout: fixed; }
    table.t th {
      background: #C62828; color: #fff;
      font-size: 7.5px; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.2px; padding: 5px 4px; text-align: left;
    }
    table.t th.c, table.t td.c { text-align: center; }
    table.t th.c { padding-left: 1px; padding-right: 1px; font-size: 6.5px; letter-spacing: 0; white-space: normal; word-break: keep-all; overflow: visible; line-height: 1.1; }
    table.t td {
      font-size: 9px; padding: 5px 4px;
      border-bottom: 1px solid #E8E8E8; vertical-align: middle;
      height: 22px; color: #222;
    }
    table.t tr.alt td { background: #FAFAFA; }
    table.t td.pt-lab { font-weight: 600; }
    table.t td.pt-c { text-align: center; width: 52px; }
    table.t col.cw { width: 52px; }

    .legend { font-size: 7.5px; color: #666; margin-top: 6px; line-height: 1.35; }

    .thanks {
      background: #FDECEA; border: 1px solid #F5B7B1; border-radius: 4px;
      padding: 8px 9px;
      border-left: 3px solid #C62828;
      flex-shrink: 0;
    }
    .thanks h3 {
      color: #C62828; font-size: 10px; font-weight: 800;
      letter-spacing: 0.35px; text-transform: uppercase; margin-bottom: 4px;
    }
    .thanks p { font-size: 8px; line-height: 1.4; color: #444; }

    .vidange-b {
      display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
      margin-top: 6px;
    }
    .vidange-note {
      font-size: 7.5px; color: #666; margin-top: 6px; font-style: italic;
    }

    .obs-line {
      border-bottom: 1px solid #CFCFCF; height: 18px; margin-top: 4px;
    }

    .signs {
      display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px;
      margin-top: auto;
      flex-shrink: 0;
    }
    .signs .slbl {
      font-size: 8.5px; font-weight: 700; color: #333; margin-bottom: 3px;
    }
    .signs .sline {
      border-bottom: 1px solid #999; min-height: 18px;
      font-size: 10px; font-weight: 700; padding-bottom: 3px;
    }
    .visa {
      border: 1.5px dashed #C62828; min-height: 48px;
      border-radius: 2px; margin-top: 2px;
    }
    .signs .full { grid-column: 1 / -1; }

    .foot {
      display: flex; justify-content: space-between; align-items: center;
      gap: 10px; margin-top: 8px; padding-top: 6px;
      border-top: 1px solid #E0E0E0;
      flex-shrink: 0;
    }
    .foot .tag { font-size: 8px; color: #555; }
    .foot .contact { font-size: 8px; color: #C62828; font-weight: 700; margin-top: 1px; }
    .foot .handle {
      background: #C62828; color: #fff; font-weight: 800; font-size: 9.5px;
      padding: 5px 12px; border-radius: 999px; white-space: nowrap;
    }
  </style>
</head>
<body>
  <div class="page${compact}">
    <div class="sheet">
      <div class="banner">
        <h1>${esc(brand)}</h1>
        <h2>Fiche d'observation</h2>
      </div>

      <div class="meta">
        <div class="meta-row r5">
          ${field('N° de fiche', numero)}
          ${field('Date', date)}
          ${field('Véhicule (marque / modèle)', voiture)}
          ${field('Immatriculation', matricule)}
          ${field('Kilométrage', km)}
        </div>
        <div class="meta-row r4">
          ${field('Client', client)}
          ${field('Téléphone', tel)}
          ${field('Motorisation / code moteur', motor)}
          ${field('N° VIN (châssis)', vin)}
        </div>
      </div>

      <div class="body">
        <div class="col">
          <div class="panel">
            <div class="stitle">Travaux effectués</div>
            <div class="trav-grid">
              <div>${TRAVAUX_LEFT.map(chk).join('')}</div>
              <div>${TRAVAUX_RIGHT.map(chk).join('')}</div>
            </div>
            <div style="margin-top:4px">${autresHtml}</div>
          </div>

          <div class="panel grow">
            <div class="stitle">Points contrôlés</div>
            <table class="t">
              <colgroup>
                <col/>
                <col class="cw"/><col class="cw"/><col class="cw"/>
              </colgroup>
              <thead>
                <tr>
                  <th>Point de contrôle</th>
                  <th class="c">OK</th>
                  <th class="c">À surv.</th>
                  <th class="c">À prév.</th>
                </tr>
              </thead>
              <tbody>${pointsHtml}</tbody>
            </table>
            <div class="legend">OK : conforme &nbsp;·&nbsp; À SURV. : à surveiller &nbsp;·&nbsp; À PRÉV. : intervention à prévoir</div>
          </div>

          <div class="thanks">
            <h3>Merci pour votre confiance</h3>
            <p>Chaque intervention est réalisée avec rigueur et en toute transparence. Les points signalés sur cette fiche vous aident à anticiper l'entretien de votre véhicule et à rouler en toute sécurité. Notre équipe reste à votre écoute pour toute question.</p>
          </div>
        </div>

        <div class="col">
          <div class="panel">
            <div class="stitle">Produits utilisés</div>
            <table class="t">
              <thead>
                <tr>
                  <th style="width:48%">Produit</th>
                  <th style="width:32%">Référence</th>
                  <th class="c" style="width:20%">Qté</th>
                </tr>
              </thead>
              <tbody>${prodRows}</tbody>
            </table>
          </div>

          <div class="panel grow">
            <div class="stitle">Travaux à prévoir</div>
            <table class="t">
              <colgroup>
                <col/>
                <col class="cw"/><col class="cw"/><col class="cw"/>
              </colgroup>
              <thead>
                <tr>
                  <th>Intervention</th>
                  <th class="c">Urgent</th>
                  <th class="c">&lt; 3 mois</th>
                  <th class="c">Prochain</th>
                </tr>
              </thead>
              <tbody>${prevRows}</tbody>
            </table>
          </div>

          <div class="panel">
            <div class="stitle">Prochain entretien</div>
            <div class="vidange-b">
              <div>
                <div class="flbl">Vidange à</div>
                <div class="fline">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; km</div>
              </div>
              <div>
                <div class="flbl">Ou le</div>
                <div class="fline">&nbsp;&nbsp;/&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;</div>
              </div>
            </div>
            <div class="vidange-note">Au premier des deux termes atteint.</div>
          </div>

          <div class="panel">
            <div class="stitle">Observations</div>
            <div class="obs-line"></div>
            <div class="obs-line"></div>
            <div class="obs-line"></div>
          </div>

          <div class="signs">
            <div>
              <div class="slbl">Technicien :</div>
              <div class="sline">${esc(tech)}</div>
            </div>
            <div class="full">
              <div class="slbl">Visa client :</div>
              <div class="visa"></div>
            </div>
            <div>
              <div class="slbl">Rempli par :</div>
              <div class="sline">${esc(rempli)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="foot">
        <div>
          <div class="tag">Service de qualité et pièces d'origine garanties.</div>
          <div class="contact">Tél. 52 351 490 / 58 084 001 &nbsp;·&nbsp; E-mail autoservicerad@gmail.com</div>
        </div>
        <div class="handle">${esc(handle)}</div>
      </div>
    </div>
  </div>
  <script>
  /* Beaucoup de lignes : on réduit légèrement la feuille pour garder 1 seule page A4. */
  (function () {
    var page = document.querySelector('.page'), sheet = document.querySelector('.sheet');
    if (!page || !sheet) return;
    var A4 = 297 * 96 / 25.4, PAD = 7 * 96 / 25.4, avail = A4 - PAD;
    function reset() {
      sheet.style.transform = ''; sheet.style.width = ''; sheet.style.minHeight = '';
      page.style.height = ''; page.style.overflow = '';
    }
    function fit() {
      reset();
      if (page.scrollHeight <= A4 + 1) return;
      for (var z = 0.98; z >= 0.68; z -= 0.02) {
        sheet.style.transformOrigin = '0 0';
        sheet.style.width = (100 / z) + '%';
        sheet.style.minHeight = '0';
        if (sheet.offsetHeight * z <= avail) {
          sheet.style.transform = 'scale(' + z + ')';
          sheet.style.minHeight = (avail / z) + 'px';
          page.style.height = '297mm'; page.style.overflow = 'hidden';
          return;
        }
      }
      reset(); /* trop long : l'impression continue sur une 2e page */
    }
    fit();
    window.addEventListener('load', fit);
  })();
  </script>
</body>
</html>`
}

export function buildObservationDocumentHtml(suivi: VehiculeObservation | ObservationDocData): string {
  return buildObservationAfficheHtml(suivi)
}

/** Exporte la fiche d'observation en PDF (modèle remerciement). */
export async function exportObservationPdf(suivi: ObservationDocData): Promise<void> {
  const [html2canvas, jspdfModule] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])
  const jsPDF = jspdfModule.default

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.left = '0'
  iframe.style.top = '0'
  iframe.style.width = '794px'
  iframe.style.height = '1123px'
  iframe.style.border = '0'
  iframe.style.opacity = '0'
  iframe.style.pointerEvents = 'none'
  iframe.style.zIndex = '-1'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  if (!doc) {
    document.body.removeChild(iframe)
    throw new Error('Impossible de créer le document PDF')
  }

  doc.open()
  doc.write(buildObservationAfficheHtml(suivi))
  doc.close()

  await new Promise<void>((resolve) => setTimeout(resolve, 350))

  try {
    const target = doc.querySelector('.page') as HTMLElement | null
    const PAGE_W = 794
    const PAGE_H = 1123
    // Hauteur réelle (beaucoup de lignes => plus d'une page)
    const contentH = Math.max(PAGE_H, Math.ceil(target?.scrollHeight ?? PAGE_H))
    iframe.style.height = `${contentH}px`

    const canvas = await html2canvas.default(target ?? doc.body, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#C62828',
      width: PAGE_W,
      height: contentH,
      windowWidth: PAGE_W,
      windowHeight: contentH,
    })

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
    const pdfW = pdf.internal.pageSize.getWidth()
    const pdfH = pdf.internal.pageSize.getHeight()

    const pxPerPage = PAGE_H * 2 // scale 2
    const pageCount = Math.max(1, Math.ceil(canvas.height / pxPerPage))
    for (let p = 0; p < pageCount; p++) {
      const sliceH = Math.min(pxPerPage, canvas.height - p * pxPerPage)
      const slice = document.createElement('canvas')
      slice.width = canvas.width
      slice.height = pxPerPage
      const ctx = slice.getContext('2d')
      if (!ctx) continue
      ctx.fillStyle = '#C62828'
      ctx.fillRect(0, 0, slice.width, slice.height)
      ctx.drawImage(canvas, 0, p * pxPerPage, canvas.width, sliceH, 0, 0, canvas.width, sliceH)
      if (p > 0) pdf.addPage()
      pdf.addImage(slice.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, pdfW, pdfH)
    }

    const safe = (suivi.numero || 'observation').replace(/[/\\?%*:|"<>]/g, '-')
    pdf.save(`Fiche-observation-${safe}.pdf`)
  } finally {
    document.body.removeChild(iframe)
  }
}
