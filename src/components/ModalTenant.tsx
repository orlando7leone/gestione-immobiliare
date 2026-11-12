/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { 
  User, 
  MapPin, 
  Paperclip, 
  X, 
  Check, 
  Calendar, 
  Phone, 
  Mail, 
  ShieldCheck,
  FileText
} from 'lucide-react';
import { ContrattoAllegato, Immobile, Inquilino } from '../types';
import { fromInputDateFormat, toInputDateFormat } from '../utils/dateCalculations';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { InfoButton } from './InfoButton';
import { showToast } from './ToastNotification';
import { validateAndPreserveAttachments, rehydrateAttachment, sanitizeEntityDeep } from '../utils/attachmentIntegrity';

interface ModalTenantProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (inquilino: Inquilino) => void;
  editingInquilino?: Inquilino | null;
  immobili?: Immobile[];
  defaultImmobile?: string;
}

export const ModalTenant: React.FC<ModalTenantProps> = ({
  isOpen,
  onClose,
  onSave,
  editingInquilino,
}) => {
  const [nome, setNome] = useState('');
  const [natoIl, setNatoIl] = useState('');
  const [natoA, setNatoA] = useState('');
  const [residenteIn, setResidenteIn] = useState('');
  const [citta, setCitta] = useState('');
  const [codiceFiscale, setCodiceFiscale] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);

  useEffect(() => {
    if (editingInquilino) {
      setNome(editingInquilino.nome || '');
      setNatoIl(editingInquilino.natoIl || '');
      setNatoA(editingInquilino.natoA || '');
      setResidenteIn(editingInquilino.residenteIn || '');
      setCitta(editingInquilino.citta || '');
      setCodiceFiscale(editingInquilino.codiceFiscale || '');
      setTelefono(editingInquilino.telefono || '');
      setEmail(editingInquilino.email || '');
      setNote(editingInquilino.note || '');
      const origAllegati = editingInquilino.allegati || [];
      setAllegati(origAllegati);

      // Re-idratazione asincrona allegati da IndexedDB/cache
      if (origAllegati.length > 0) {
        Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
          setAllegati(rehydrated);
        });
      }
    } else {
      setNome('');
      setNatoIl('');
      setNatoA('');
      setResidenteIn('');
      setCitta('');
      setCodiceFiscale('');
      setTelefono('');
      setEmail('');
      setNote('');
      setAllegati([]);
    }
  }, [editingInquilino, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      showToast('Inserisci almeno Nome e Cognome del conduttore/inquilino.', 'warning');
      return;
    }

    console.log('[ModalTenant:submit] START -> Invio form inquilino:', {
      nome: nome.trim(),
      id: editingInquilino?.id,
      isEditing: Boolean(editingInquilino),
      allegatiRawCount: allegati.length,
      allegati: allegati.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome, hasDataUrl: Boolean(a.dataUrl && a.dataUrl.length > 50) }))
    });

    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingInquilino?.allegati);
    console.log('[ModalTenant:submit] Allegati validati e preservati:', {
      count: preservedAllegati.length,
      items: preservedAllegati.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome }))
    });

    const payload: Inquilino = {
      // ID preservato in modifica o generato nuovo
      id: editingInquilino?.id || `inq-${Date.now()}`,
      nome: nome.trim(),
      // Dati Anagrafici
      natoIl: natoIl.trim() || undefined,
      natoA: natoA.trim() || undefined,
      residenteIn: residenteIn.trim() || undefined,
      citta: citta.trim() || undefined,
      codiceFiscale: codiceFiscale.trim().toUpperCase() || undefined,
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      allegati: preservedAllegati,
      note: note.trim() || undefined,

      // Campi contrattuali preservati se già presenti nel record per non rompere compatibilità
      immobile: editingInquilino?.immobile,
      dataEntrata: editingInquilino?.dataEntrata,
      dataUscita: editingInquilino?.dataUscita,
      canoneMensile: editingInquilino?.canoneMensile,
      depositoCauzionale: editingInquilino?.depositoCauzionale,
      consumiAcquaInquilino: editingInquilino?.consumiAcquaInquilino,
      quotaTariFissa: editingInquilino?.quotaTariFissa,
      attivo: editingInquilino?.attivo ?? true,
    };

    console.log('[ModalTenant:submit] Invocazione onSave con payload:', {
      id: payload.id,
      nome: payload.nome,
      allegatiCount: payload.allegati?.length
    });

    onSave(sanitizeEntityDeep(payload));
    showToast('Documento salvato correttamente', 'success');
    onClose();
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive overflow-x-hidden">
        
        {/* Header Modal - Solo Anagrafica */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span>
                  {editingInquilino 
                    ? 'Modifica Inquilino (Dati Anagrafici)' 
                    : 'Nuovo Inquilino (Dati Anagrafici)'}
                </span>
                <InfoButton 
                  title={editingInquilino ? 'Modifica Inquilino' : 'Nuovo Inquilino'}
                  text="Anagrafica conduttore, recapiti, documento di identità e codice fiscale."
                />
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body: ESCLUSIVAMENTE DATI ANAGRAFICI E CONTATTI */}
        <form onSubmit={handleSubmit} className="mt-4 flex-1 overflow-y-auto pr-1 text-xs space-y-4">
          
          {/* 1. Nome e Cognome */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-1">
            <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Nome e Cognome Inquilino *
              </span>
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-normal">Obbligatorio</span>
            </label>
            <input
              type="text"
              placeholder="es. Mario Rossi"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-medium text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              required
              autoFocus
            />
          </div>

          {/* 2. Nascita (Data & Comune/Stato) */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Luogo e Data di Nascita
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Data di Nascita (DD/MM/YYYY)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="15/05/1988"
                    value={natoIl}
                    onChange={(e) => setNatoIl(e.target.value)}
                    className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="date"
                    value={toInputDateFormat(natoIl)}
                    onChange={(e) => setNatoIl(fromInputDateFormat(e.target.value))}
                    className="w-10 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                    title="Seleziona data di nascita dal calendario"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Luogo di Nascita (Comune o Stato)</label>
                <input
                  type="text"
                  placeholder="es. Catanzaro (CZ) o Roma"
                  value={natoA}
                  onChange={(e) => setNatoA(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* 3. Indirizzo di Residenza & Città */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Residenza Anagrafica
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Indirizzo di Residenza</label>
                <input
                  type="text"
                  placeholder="es. Via Garibaldi 12"
                  value={residenteIn}
                  onChange={(e) => setResidenteIn(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Città di Residenza</label>
                <input
                  type="text"
                  placeholder="es. Catanzaro (CZ)"
                  value={citta}
                  onChange={(e) => setCitta(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* 4. Codice Fiscale, Telefono, Email */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Codice Fiscale & Contatti
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Codice Fiscale</label>
                <input
                  type="text"
                  placeholder="RSSMRA80A01C352D"
                  value={codiceFiscale}
                  onChange={(e) => setCodiceFiscale(e.target.value.toUpperCase())}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  Telefono / Cellulare
                </label>
                <input
                  type="tel"
                  placeholder="es. +39 347 1234567"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                  Email
                </label>
                <input
                  type="email"
                  placeholder="es. mario.rossi@email.it"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* 5. Allegati Inquilino (Documento di Identità, PDF o Multi Foto) */}
          {/* 5. Allegati Inquilino (Fotocamera / Galleria / Documenti Multi-formato) */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <UnifiedFileUploader
              allegati={allegati}
              onAllegatiChange={setAllegati}
              label="Allegati Inquilino (Documento di Identità)"
              subtitle="Carta d'identità, patente, codice fiscale (PDF, Word, Excel, Foto fronte/retro)"
              entityPrefix="inq"
            />
          </div>

          {/* 6. Note e Annotazioni generali */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#080d1a] border border-slate-200 dark:border-slate-800 space-y-1.5">
            <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs">
              Note e Annotazioni Generali
            </label>
            <textarea
              rows={2}
              placeholder="es. Preferisce comunicazioni via WhatsApp, garante firmatario..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Footer Submit */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 flex-shrink-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Dati anagrafici memorizzati in sicurezza</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-semibold transition cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition flex items-center gap-2 active:scale-95 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{editingInquilino ? 'Salva Dati Anagrafici' : 'Crea Inquilino'}</span>
              </button>
            </div>
          </div>

        </form>

      </div>
    </div>
  );
};
