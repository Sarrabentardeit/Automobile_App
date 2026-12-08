import React, { useEffect, useState, useCallback } from 'react'
import { Plus, Pencil, Trash2, Eye, Download, Printer, FileDown, Paperclip } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useSuivisApi } from '../../hooks/useSuivisApi'
import type { VehiculeSuivi, VehiculeSuiviInput } from '../../types'
import { resolveUploadUrl } from '@/lib/api'
import SuiviForm from './SuiviForm'
import {
  buildSuiviDocumentHtml,
  exportSuiviPdf,
  suiviFromForm,
} from './suiviTemplate'

interface Props {
  vehiculeId: number
  vehiculeModele?: string
  vehiculeImmat?: string
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function emptyInput(modele = '', immat = ''): VehiculeSuiviInput {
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

export default function VehiculeSuivis({ vehiculeId, vehiculeModele = '', vehiculeImmat = '' }: Props) {
  const { getAccessToken } = useAuth()
  const api = useSuivisApi(vehiculeId, getAccessToken)

  const apiRef = React.useRef(api)
  apiRef.current = api

  const [suivis, setSuivis] = useState<VehiculeSuivi[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)

  const [mode, setMode] = useState<Mode>('list')
  const [selected, setSelected] = useState<VehiculeSuivi | null>(null)
  const [formData, setFormData] = useState<VehiculeSuiviInput>(emptyInput(vehiculeModele, vehiculeImmat))

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await apiRef.current.list()
      setSuivis(data)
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

  const openEdit = (s: VehiculeSuivi) => {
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

  const openView = (s: VehiculeSuivi) => {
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
        setSuivis(prev => [created, ...prev])
      } else if (mode === 'edit' && selected) {
        const updated = await api.update(selected.id, formData)
        setSuivis(prev => prev.map(s => s.id === updated.id ? updated : s))
      }
      goBack()
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer cette fiche suivi ?')) return
    try {
      setDeleting(id)
      await api.remove(id)
      setSuivis(prev => prev.filter(s => s.id !== id))
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setDeleting(null)
    }
  }

  const handlePrint = (s: VehiculeSuivi) => {
    const html = buildSuiviDocumentHtml(s)
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    setTimeout(() => { win.print() }, 400)
  }

  const handleApercu = (s: VehiculeSuivi) => {
    const html = buildSuiviDocumentHtml(s)
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
  }

  const handleExcel = async (s: VehiculeSuivi) => {
    try {
      await api.downloadExcel(s.id, s.numero)
    } catch (e) {
      alert((e as Error).message)
    }
  }

  const handleExportPdf = async (data: VehiculeSuivi | VehiculeSuiviInput, numero?: string) => {
    try {
      setExporting(true)
      const saved = data as VehiculeSuivi
      const doc =
        typeof saved.id === 'number' && typeof saved.numero === 'string'
          ? saved
          : suiviFromForm(data as VehiculeSuiviInput, numero ?? selected?.numero)
      await exportSuiviPdf(doc)
    } catch (e) {
      alert((e as Error).message || 'Erreur export PDF')
    } finally {
      setExporting(false)
    }
  }

  const openImportedFile = (s: VehiculeSuivi) => {
    if (!s.fichierUrl) return
    window.open(resolveUploadUrl(s.fichierUrl), '_blank')
  }

  if (mode === 'view' && selected) {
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
              <Eye size={14} /> Aperçu
            </button>
            <button
              onClick={() => void handleExportPdf(selected)}
              disabled={exporting}
              className="flex items-center gap-1 px-3 py-1.5 bg-violet-600 text-white rounded text-sm hover:bg-violet-700 disabled:opacity-50"
            >
              <FileDown size={14} /> {exporting ? 'Export…' : 'Exporter PDF'}
            </button>
            <button
              onClick={() => handleExcel(selected)}
              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded text-sm hover:bg-emerald-700"
            >
              <Download size={14} /> Excel
            </button>
          </div>
        </div>
        <SuiviForm data={selected as unknown as VehiculeSuiviInput} setData={() => {}} readOnly numero={selected.numero} />
      </div>
    )
  }

  if (mode === 'new' || mode === 'edit') {
    return (
      <div className="p-2">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={goBack} className="text-sm text-blue-600 hover:underline">← Retour</button>
          <span className="text-gray-500 text-sm font-medium">
            {mode === 'new' ? 'Nouvelle fiche suivi' : `Modifier – ${selected?.numero}`}
          </span>
        </div>
        <SuiviForm data={formData} setData={setFormData} numero={mode === 'edit' ? selected?.numero : undefined} />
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
        <h3 className="text-base font-semibold text-gray-800">Fiches Suivi</h3>
        <button
          onClick={openNew}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
        >
          <Plus size={15} /> Nouvelle fiche
        </button>
      </div>

      {loading && <p className="text-sm text-gray-400">Chargement…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      {!loading && suivis.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-6">Aucune fiche suivi pour ce véhicule.</p>
      )}

      {suivis.length > 0 && (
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
              {suivis.map(s => (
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
                      <button onClick={() => handleExcel(s)} className="p-1.5 text-gray-500 hover:text-emerald-600" title="Excel">
                        <Download size={15} />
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
