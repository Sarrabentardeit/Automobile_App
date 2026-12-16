import React, { useEffect, useState, useCallback } from 'react'
import { Plus, Pencil, Trash2, Eye, Printer, FileDown, Paperclip } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useObservationsApi } from '../../hooks/useObservationsApi'
import type { VehiculeObservation, VehiculeObservationInput } from '../../types'
import { resolveUploadUrl } from '@/lib/api'
import SuiviForm from './SuiviForm'
import {
  buildObservationDocumentHtml,
  exportObservationPdf,
  observationFromForm,
  type ObservationDocData,
} from './observationTemplate'

interface Props {
  vehiculeId: number
  vehiculeModele?: string
  vehiculeImmat?: string
  clientTelephone?: string
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function emptyInput(modele = '', immat = ''): VehiculeObservationInput {
  return {
    date: today(),
    voiture: modele,
    matricule: immat,
    kilometrage: '',
    travauxEffectues: '',
    travauxProchains: '',
    produitsUtilises: '',
    technicien: '',
    rempliPar: '',
  }
}

type Mode = 'list' | 'new' | 'edit' | 'view'

export default function VehiculeObservations({
  vehiculeId,
  vehiculeModele = '',
  vehiculeImmat = '',
  clientTelephone = '',
}: Props) {
  const enrich = (doc: ObservationDocData): ObservationDocData => ({
    ...doc,
    clientTelephone: clientTelephone || doc.clientTelephone || '',
  })

  const { getAccessToken } = useAuth()
  const api = useObservationsApi(vehiculeId, getAccessToken)
  const apiRef = React.useRef(api)
  apiRef.current = api

  const [items, setItems] = useState<VehiculeObservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)

  const [mode, setMode] = useState<Mode>('list')
  const [selected, setSelected] = useState<VehiculeObservation | null>(null)
  const [formData, setFormData] = useState<VehiculeObservationInput>(emptyInput(vehiculeModele, vehiculeImmat))

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await apiRef.current.list()
      setItems(data)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehiculeId])

  useEffect(() => { load() }, [load])

  const openNew = () => {
    setFormData(emptyInput(vehiculeModele, vehiculeImmat))
    setSelected(null)
    setMode('new')
  }

  const openEdit = (s: VehiculeObservation) => {
    setSelected(s)
    setFormData({
      date: s.date,
      voiture: s.voiture,
      matricule: s.matricule,
      kilometrage: s.kilometrage,
      travauxEffectues: s.travauxEffectues,
      travauxProchains: s.travauxProchains,
      produitsUtilises: s.produitsUtilises,
      technicien: s.technicien,
      rempliPar: s.rempliPar,
    })
    setMode('edit')
  }

  const openView = (s: VehiculeObservation) => {
    setSelected(s)
    setMode('view')
  }

  const goBack = () => {
    setMode('list')
    setSelected(null)
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      if (mode === 'new') {
        const created = await api.create(formData)
        setItems(prev => [created, ...prev])
      } else if (mode === 'edit' && selected) {
        const updated = await api.update(selected.id, formData)
        setItems(prev => prev.map(s => s.id === updated.id ? updated : s))
      }
      goBack()
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer cette fiche d\'observation ?')) return
    try {
      setDeleting(id)
      await api.remove(id)
      setItems(prev => prev.filter(s => s.id !== id))
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setDeleting(null)
    }
  }

  const handlePrint = (s: VehiculeObservation) => {
    const html = buildObservationDocumentHtml(enrich(s))
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    setTimeout(() => { win.print() }, 400)
  }

  const handleApercu = (s: VehiculeObservation) => {
    const html = buildObservationDocumentHtml(enrich(s))
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
  }

  const handleExportPdf = async (data: VehiculeObservation | VehiculeObservationInput, numero?: string) => {
    try {
      setExporting(true)
      const saved = data as VehiculeObservation
      const doc =
        typeof saved.id === 'number' && typeof saved.numero === 'string'
          ? enrich(saved)
          : enrich(observationFromForm(data as VehiculeObservationInput, numero ?? selected?.numero, {
              clientTelephone,
            }))
      await exportObservationPdf(doc)
    } catch (e) {
      alert((e as Error).message || 'Erreur export PDF')
    } finally {
      setExporting(false)
    }
  }

  const openImportedFile = (s: VehiculeObservation) => {
    if (!s.fichierUrl) return
    window.open(resolveUploadUrl(s.fichierUrl), '_blank')
  }

  if (mode === 'view' && selected) {
    const previewHtml = buildObservationDocumentHtml(enrich(selected))
    return (
      <div className="p-2">
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <button onClick={goBack} className="text-sm text-blue-600 hover:underline">← Retour</button>
          <span className="text-gray-400 text-sm">Aperçu – {selected.numero}</span>
          <div className="ml-auto flex gap-2 flex-wrap">
            <button
              onClick={() => handlePrint(selected)}
              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
            >
              <Printer size={14} /> Imprimer
            </button>
            <button
              onClick={() => handleApercu(selected)}
              className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700"
            >
              <Eye size={14} /> Nouvel onglet
            </button>
            <button
              onClick={() => void handleExportPdf(selected)}
              disabled={exporting}
              className="flex items-center gap-1 px-3 py-1.5 bg-violet-600 text-white rounded text-sm hover:bg-violet-700 disabled:opacity-50"
            >
              <FileDown size={14} /> {exporting ? 'Export…' : 'Exporter PDF'}
            </button>
          </div>
        </div>
        <div className="overflow-auto border border-gray-200 bg-gray-100 rounded max-h-[80vh]">
          <iframe
            title={`Fiche observation ${selected.numero}`}
            srcDoc={previewHtml}
            className="w-full bg-white"
            style={{ height: '1123px', minWidth: '794px', border: 0 }}
            onLoad={e => {
              const f = e.currentTarget
              const h = f.contentDocument?.documentElement?.scrollHeight
              if (h) f.style.height = `${Math.max(1123, h)}px`
            }}
          />
        </div>
      </div>
    )
  }

  if (mode === 'new' || mode === 'edit') {
    return (
      <div className="p-2">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={goBack} className="text-sm text-blue-600 hover:underline">← Retour</button>
          <span className="text-gray-500 text-sm font-medium">
            {mode === 'new' ? 'Nouvelle fiche d\'observation' : `Modifier – ${selected?.numero}`}
          </span>
        </div>
        <SuiviForm
          data={formData as import('../../types').VehiculeSuiviInput}
          setData={setFormData as React.Dispatch<React.SetStateAction<import('../../types').VehiculeSuiviInput>>}
          numero={mode === 'edit' ? selected?.numero : undefined}
        />
        <div className="flex gap-3 mt-4 flex-wrap">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 bg-blue-600 text-white rounded font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <button onClick={goBack} className="px-5 py-2 bg-gray-200 rounded hover:bg-gray-300">
            Annuler
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf(formData, mode === 'edit' ? selected?.numero : undefined)}
            disabled={exporting}
            className="px-5 py-2 bg-violet-600 text-white rounded font-medium hover:bg-violet-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            <FileDown size={16} />
            {exporting ? 'Export…' : 'Exporter PDF'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="p-2">
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
        <h3 className="text-base font-semibold text-gray-800">Fiches d&apos;observation</h3>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-700 text-white rounded text-sm hover:bg-red-800"
        >
          <Plus size={15} /> Nouvelle fiche
        </button>
      </div>

      {loading && <p className="text-sm text-gray-400">Chargement…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      {!loading && items.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-6">Aucune fiche d&apos;observation pour ce véhicule.</p>
      )}

      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b text-left text-gray-500">
                <th className="py-2 pr-3 font-medium">N°</th>
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 pr-3 font-medium">Technicien</th>
                <th className="py-2 pr-3 font-medium">Km</th>
                <th className="py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {items.map(s => (
                <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-2 pr-3 font-mono text-xs">{s.numero}</td>
                  <td className="py-2 pr-3">{s.date}</td>
                  <td className="py-2 pr-3">{s.technicien || '—'}</td>
                  <td className="py-2 pr-3">{s.kilometrage || '—'}</td>
                  <td className="py-2">
                    <div className="flex gap-1 justify-end items-center">
                      {s.fichierUrl ? (
                        <button
                          onClick={() => openImportedFile(s)}
                          className="p-1.5 text-amber-600 hover:text-amber-700"
                          title={s.fichierNom || 'Fichier importé'}
                        >
                          <Paperclip size={15} />
                        </button>
                      ) : null}
                      <button onClick={() => openView(s)} className="p-1.5 text-gray-500 hover:text-indigo-600" title="Voir">
                        <Eye size={15} />
                      </button>
                      <button onClick={() => openEdit(s)} className="p-1.5 text-gray-500 hover:text-blue-600" title="Modifier">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => handlePrint(s)} className="p-1.5 text-gray-500 hover:text-blue-600" title="Imprimer">
                        <Printer size={15} />
                      </button>
                      <button
                        onClick={() => void handleExportPdf(s)}
                        className="p-1.5 text-gray-500 hover:text-violet-600"
                        title="PDF"
                      >
                        <FileDown size={15} />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        disabled={deleting === s.id}
                        className="p-1.5 text-gray-500 hover:text-red-600 disabled:opacity-50"
                        title="Supprimer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
