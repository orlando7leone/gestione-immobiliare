/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { UserCheck, X, User, MapPin } from 'lucide-react';
import { ContrattoAllegato, Immobile, Proprietario } from '../types';
import { InfoButton } from './InfoButton';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { validateAndPreserveAttachments, rehydrateAttachment, sanitizeEntityDeep } from '../utils/attachmentIntegrity';

interface ModalProprietarioProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (prop: Proprietario) => void;
  editingProprietario?: Proprietario | null;
  immobili: Immobile[];
}

export const ModalProprietario: React.FC<ModalProprietarioProps> = ({
  isOpen,
  onClose,
  onSave,
  editingProprietario,
  immobili,
}) => {
  const [nome, setNome] = useState('');
  const [codiceFiscale, setCodiceFiscale] = useState('');
  const [indirizzo, setIndirizzo] = useState('');
  const [citta, setCitta] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [iban, setIban] = useState('');
  const [immobiliAssegnati, setImmobiliAssegnati] = useState<string[]>([]);
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (editingProprietario) {
      setNome(editingProprietario.nome || '');
      setCodiceFiscale(editingProprietario.codiceFiscale || '');
      setIndirizzo(editingProprietario.indirizzo || '');
      setCitta(editingProprietario.citta || '');
      setTelefono(editingProprietario.telefono || '');
      setEmail(editingProprietario.email || '');
      setIban(editingProprietario.iban || '');
      setImmobiliAssegnati(editingProprietario.immobiliAssegnati || []);
      const origAllegati = editingProprietario.allegati || [];
      setAllegati(origAllegati);
      setNote(editingProprietario.note || '');

      // Re-idratazione asincrona degli allegati per garantire che dataUrl sia presente in memoria
      if (origAllegati.length > 0) {
        Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
          setAllegati(rehydrated);
        });
      }
    } else {
      setNome('');
      setCodiceFiscale('');
      setIndirizzo('');
      setCitta('');
      setTelefono('');
      setEmail('');
      setIban('');
      setImmobiliAssegnati([]);
      setAllegati([]);
      setNote('');
    }
  }, [editingProprietario, isOpen, immobili]);

  if (!isOpen) return null;

  const toggleImmobile = (codice: string) => {
    setImmobiliAssegnati(prev =>
      prev.includes(codice) ? prev.filter(c => c !== codice) : [...prev, codice]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingProprietario?.allegati);

    const payload: Proprietario = {
      id: editingProprietario?.id || `prop-${Date.now()}`,
      nome: nome.trim(),
      codiceFiscale: codiceFiscale.trim().toUpperCase(),
      indirizzo: indirizzo.trim(),
      citta: citta.trim(),
      telefono: telefono.trim(),
      email: email.trim(),
      iban: iban.trim().toUpperCase(),
      immobiliAssegnati,
      allegati: preservedAllegati,
      note: note.trim(),
    };

    onSave(sanitizeEntityDeep(payload));
    onClose();
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        {/* Header con InfoButton affiancato al titolo e NESSUN badge di versione */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30">
              <UserCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <span>{editingProprietario ? 'Modifica Scheda Proprietario / Locatore' : 'Nuovo Proprietario / Locatore'}</span>
              <InfoButton 
                title={editingProprietario ? 'Modifica Proprietario' : 'Nuovo Proprietario'}
                text="Dati anagrafici, fiscali, bancari e gestione documenti d'identità / visure."
              />
            </h3>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          <div className="grid-responsive-3col">
            {/* COLONNA 1: ANAGRAFICA & FISCALE */}
            <div className="space-y-3.5 p-4 rounded-2xl bg-slate-100/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-4 h-4" />
                1. Dati Anagrafici & Contatti
              </h4>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Nome Completo / Denominazione *</label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="es. Mario Rossi o Studio Immobiliare"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Codice Fiscale / P.IVA</label>
                  <input
                    type="text"
                    value={codiceFiscale}
                    onChange={(e) => setCodiceFiscale(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Telefono</label>
                  <input
                    type="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Codice IBAN Accredito Canoni</label>
                <input
                  type="text"
                  value={iban}
                  onChange={(e) => setIban(e.target.value)}
                  placeholder="IT..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* COLONNA 2: RESIDENZA, IMMOBILI & NOTE */}
            <div className="space-y-3.5 p-4 rounded-2xl bg-slate-100/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                2. Residenza & Immobili Assegnati
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Indirizzo di Residenza</label>
                  <input
                    type="text"
                    value={indirizzo}
                    onChange={(e) => setIndirizzo(e.target.value)}
                    placeholder="es. Via Roma 45"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Città</label>
                  <input
                    type="text"
                    value={citta}
                    onChange={(e) => setCitta(e.target.value)}
                    placeholder="es. Catanzaro (CZ)"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Immobili di Proprietà Assegnati</label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-850">
                  {immobili.map(imm => (
                    <label key={imm.id} className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-1 rounded hover:bg-slate-200/50 dark:hover:bg-slate-800/50">
                      <input
                        type="checkbox"
                        checked={immobiliAssegnati.includes(imm.codice)}
                        onChange={() => toggleImmobile(imm.codice)}
                        className="w-3.5 h-3.5 accent-indigo-500"
                      />
                      <span className="font-mono text-[11px] truncate">{imm.codice}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Note / Annotazioni</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Note contrattuali o bancarie..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </div>

            {/* COLONNA 3: DOCUMENTI & ALLEGATI (UNIFIED UPLOADER CON MODAL UNIVERSALE) */}
            <div className="space-y-3.5 p-4 rounded-2xl bg-slate-100/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <UnifiedFileUploader
                allegati={allegati}
                onAllegatiChange={setAllegati}
                label="Documenti d'Identità & Visure (PDF, Word, Excel, Immagini)"
                subtitle="Scegli liberamente tra Fotocamera, Galleria o Documenti"
                entityPrefix="prop"
              />
            </div>
          </div>

          {/* Footer Azioni Modale */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 rounded-xl font-medium cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md shadow-indigo-600/30 cursor-pointer active:scale-95"
            >
              Salva Proprietario
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
