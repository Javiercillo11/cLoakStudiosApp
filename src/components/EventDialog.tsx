import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import type { CalendarEvent, NoteColor } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { draftToStored, moveStart, validateEvent, type EventDraft } from '../lib/calendar'
import { Modal } from './Modal'
import { UnsavedChangesDialog, useWarnOnUnload } from './UnsavedChangesDialog'

interface Props {
  isNew: boolean
  initial: EventDraft
  onSave: (values: Partial<CalendarEvent>) => Promise<void>
  onClose: () => void
}

/** Crear o editar un evento. Se monta al abrirse: el estado inicial sale de las props. */
export function EventDialog({ isNew, initial: initialDraft, onSave, onClose }: Props) {
  const [initial] = useState(initialDraft)
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<{ field?: keyof EventDraft; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [askSave, setAskSave] = useState(false)
  const set = (v: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...v }))

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  useWarnOnUnload(dirty)
  const requestClose = () => { if (!saving) dirty ? setAskSave(true) : onClose() }

  const save = async () => {
    const bad = validateEvent(draft)
    setError(bad)
    if (bad) return document.getElementById(`e-${bad.field}`)?.focus()
    setSaving(true)
    try {
      await onSave(draftToStored(draft))
      onClose()
    } catch (err) {
      setError({ message: (err as Error).message })
      setSaving(false)
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save() }
  const invalid = (field: keyof EventDraft) => error?.field === field || undefined

  const when = (edge: 'start' | 'end', label: string) => {
    const date = `${edge}_date` as const
    const time = `${edge}_time` as const
    const change = (v: Partial<EventDraft>) => (edge === 'start' ? setDraft((d) => moveStart(d, v)) : set(v))
    return (
      <fieldset className="min-w-0">
        <legend className="label">{label}</legend>
        <div className="flex gap-2">
          <input id={`e-${date}`} type="date" aria-label={`Fecha de ${label.toLowerCase()}`} aria-invalid={invalid(date)}
            className="input min-w-0 flex-1 font-mono" value={draft[date]} min={edge === 'end' ? draft.start_date : undefined}
            onChange={(e) => change({ [date]: e.target.value })} />
          {!draft.all_day && (
            <input id={`e-${time}`} type="time" aria-label={`Hora de ${label.toLowerCase()}`} aria-invalid={invalid(time)}
              className="input w-32 shrink-0 font-mono" value={draft[time]} onChange={(e) => change({ [time]: e.target.value })} />
          )}
        </div>
      </fieldset>
    )
  }

  return (
    <Modal open title={isNew ? 'Nuevo evento' : 'Editar evento'} onClose={requestClose}>
      <form onSubmit={submit} noValidate>
        <label className="label" htmlFor="e-title">Título</label>
        <input id="e-title" className="input" maxLength={200} autoFocus={isNew} aria-invalid={invalid('title')} value={draft.title}
          onChange={(e) => set({ title: e.target.value })} />

        <label className="mt-4 inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-violet" checked={draft.all_day} onChange={(e) => set({ all_day: e.target.checked })} />
          Todo el día
        </label>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          {when('start', 'Inicio')}
          {when('end', 'Fin')}
        </div>

        <label className="label mt-4" htmlFor="e-location">Lugar <span className="text-muted">(opcional)</span></label>
        <input id="e-location" className="input" maxLength={300} value={draft.location} onChange={(e) => set({ location: e.target.value })} />

        <label className="label mt-4" htmlFor="e-description">Descripción <span className="text-muted">(opcional)</span></label>
        <textarea id="e-description" rows={5} className="input resize-y" value={draft.description}
          onChange={(e) => set({ description: e.target.value })} />

        <div className="mt-4 flex items-center gap-2">
          <span className="label mb-0">Color</span>
          <div className="flex" role="radiogroup" aria-label="Color">
            {(Object.keys(NOTE_COLORS) as NoteColor[]).map((k) => (
              <button type="button" key={k} role="radio" aria-checked={draft.color === k} aria-label={NOTE_COLORS[k].label}
                onClick={() => set({ color: k })} className="group grid h-10 w-9 place-items-center sm:h-8 sm:w-8">
                <span className={`h-5 w-5 rounded-full ${NOTE_COLORS[k].swatch} ${draft.color === k ? 'ring-2 ring-ghost ring-offset-2 ring-offset-carbon' : 'opacity-60 group-hover:opacity-100'}`} />
              </button>
            ))}
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-danger" role="alert">{error.message}</p>}
        <div className="mt-6 flex items-center justify-end gap-2">
          <button type="button" onClick={requestClose} className="btn-ghost">Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving || (!isNew && !dirty)}>
            {isNew && <Plus size={16} />} {saving ? 'Guardando…' : isNew ? 'Crear evento' : 'Guardar'}
          </button>
        </div>
      </form>

      <UnsavedChangesDialog open={askSave} saving={saving}
        onCancel={() => setAskSave(false)}
        onDiscard={onClose}
        onSave={() => { setAskSave(false); save() }} />
    </Modal>
  )
}
