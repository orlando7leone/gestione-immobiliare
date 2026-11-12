/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  User, 
  X, 
  Check, 
  Building2, 
  Phone, 
  Mail, 
  Paperclip,
  Plus
} from 'lucide-react';
import { Immobile, OspiteSoggiorno, ContrattoAllegato } from '../types';
import { processFileForIndexedDB } from '../utils/imageCompression';
import { UnifiedAttachmentRow } from './UnifiedAttachmentRow';

interface ModalOspiteSoggiornoProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (ospite: OspiteSoggiorno) => void;
  editingOspite?: OspiteSoggiorno | null;
  immobili: Immobile[];
  initialImmobileCodice?: string;
}

export const ModalOspiteSoggiorno: React.FC<ModalOspiteSoggiornoProps> = ({
  isOpen,
  onClose,
  onSave,
  editingOspite,
  immobili,
  initialImmobileCodice = '',
}) => {
  const [nome, setNome] = useState('');
  const [codiceFiscale, setCodiceFiscale] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [documentoIdentita, setDocumentoIdentita] = useState('');
  const [immobileCodice, setImmobileCodice] = useState(initialImmobileCodice);
  const [note, setNote] = useState('');
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);

  useEffect(() => {
    if (isOpen) {
      if (editingOspite) {
        setNome(editingOspite.nome || '');
        setCodiceFiscale(editingOspite.codiceFiscale || '');
        setTelefono(editingOspite.telefono || '');
        setEmail(editingOspite.email || '');
        setDocumentoIdentita(editingOspite.documentoIdentita || '');
        setImmobileCodice(editingOspite.immobileCodice || initialImmobileCodice || '');
        setNote(editingOspite.note || '');
        setAllegati(editingOspite.allegati || []);
      } else {
        // Reset completo da nuovo inserimento (Regola Ferrea)
        setNome('');
        setCodiceFiscale('');
        setTelefono('');
        setEmail('');
        setDocumentoIdentita('');
        setImmobileCodice(initialImmobileCodice || '');
        setNote('');
        setAllegati([]);
      }
    }
  }, [isOpen, editingOspite, initialImmobileCodice]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const meta = await processFileForIndexedDB(file);
        setAllegati(prev => [
          ...prev,
          {
            id: meta.id,
            nome: meta.nome,
            tipo: meta.tipo,
            dimensione: meta.dimensione,
            fileId: meta.id,
            dataCaricamento: meta.dataCaricamento || new Date().toLocaleDateString('it-IT')
          }
        ]);
      } catch (err) {
        console.error("Errore elaborazione file allegato:", err);
      }
    }
    e.target.value = '';
  };

  const handleRemoveAllegato = (id: string) => {
    setAllegati(prev => prev.filter(a => a.id !== id && a.fileId !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const saved: OspiteSoggiorno = {
      id: editingOspite?.id || `ospite-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      nome: nome.trim(),
      codiceFiscale: codiceFiscale.trim().toUpperCase() || undefined,
      telefono: telefono.trim() || undefined,
      email: email.trim().toLowerCase() || undefined,
      documentoIdentita: documentoIdentita.trim() || undefined,
      immobileCodice: immobileCodice.trim() || undefined,
      note: note.trim() || undefined,
      allegati: allegati.length > 0 ? allegati : undefined,
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] rounded-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-fuchsia-50/90 dark:bg-fuchsia-950/80 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-300 dark:border-fuchsia-800/60">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                {editingOspite ? 'Modifica Ospite Dedicato' : 'Nuovo Ospite Soggiorni Brevi'}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Anagrafica isolata dedicata esclusivamente ai soggiorni e affitti brevi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs sm:text-sm">
          
          {/* Nome e Cognome */}
          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Nome e Cognome Ospite *
            </label>
            <input
              type="text"
              required
              placeholder="es. Mario Rossi"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Codice Fiscale */}
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Codice Fiscale
              </label>
              <input
                type="text"
                placeholder="RSSMRA80A01H501U"
                value={codiceFiscale}
                onChange={(e) => setCodiceFiscale(e.target.value.toUpperCase())}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none"
              />
            </div>

            {/* Documento Identità */}
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Documento Identità / Passaporto
              </label>
              <input
                type="text"
                placeholder="es. C.I. CA123456"
                value={documentoIdentita}
                onChange={(e) => setDocumentoIdentita(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Telefono */}
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Telefono / WhatsApp</span>
              </label>
              <input
                type="tel"
                placeholder="+39 333 1234567"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Email</span>
              </label>
              <input
                type="email"
                placeholder="ospite@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {/* Immobile Assegnato / Preferito */}
          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-fuchsia-600 dark:text-fuchsia-400" />
              <span>Immobile Preferito / Assegnato</span>
            </label>
            <select
              value={immobileCodice}
              onChange={(e) => setImmobileCodice(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value="">-- Nessun Immobile Predefinito --</option>
              {immobili.map(imm => (
                <option key={imm.id} value={imm.codice}>
                  {imm.codice} - {imm.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Note */}
          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Note & Preferenze
            </label>
            <textarea
              rows={2}
              placeholder="Preferenze orari check-in, richieste particolari, ecc."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none resize-none"
            />
          </div>

          {/* Documenti d'Identità & Allegati (Modello a 2 pulsanti / IndexedDB) */}
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-300 text-xs flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Documenti Identità & Allegati ({allegati.length})</span>
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-sky-700 dark:text-sky-300 border border-slate-300 dark:border-slate-750 text-xs font-semibold cursor-pointer transition">
                <Plus className="w-3.5 h-3.5" />
                <span>Carica Documento</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {allegati.length === 0 ? (
              <p className="text-[11px] text-slate-500 italic">
                Nessun documento caricato per questo ospite.
              </p>
            ) : (
              <div className="space-y-1.5">
                {allegati.map(att => (
                  <UnifiedAttachmentRow
                    key={att.id || att.fileId}
                    allegato={att}
                    onDelete={() => handleRemoveAllegato(att.id || att.fileId || '')}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer buttons */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-semibold text-xs transition cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-fuchsia-500/15 dark:shadow-fuchsia-950/40 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingOspite ? 'Salva Modifiche' : 'Registra Ospite'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
