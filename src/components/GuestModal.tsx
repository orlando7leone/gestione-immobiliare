/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { X, UserPlus, Save, Phone, Mail, FileText, MapPin, Image as ImageIcon } from 'lucide-react';
import { AttachmentItem, UnifiedAttachmentRow } from './common/UnifiedAttachmentRow';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { ContrattoAllegato } from '../types';

export interface GuestData {
  id?: string;
  nome: string;
  cognome?: string;
  codiceFiscale?: string;
  telefono?: string;
  email?: string;
  residenza?: string;
  allegati: AttachmentItem[];
  foto: AttachmentItem[];
  [key: string]: any;
}

const INITIAL_GUEST_STATE: GuestData = {
  nome: '',
  cognome: '',
  codiceFiscale: '',
  telefono: '',
  email: '',
  residenza: '',
  allegati: [],
  foto: [],
};

interface GuestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (guest: GuestData) => void;
  editingGuest?: GuestData | null;
}

export const GuestModal: React.FC<GuestModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingGuest = null,
}) => {
  const [formData, setFormData] = useState<GuestData>(INITIAL_GUEST_STATE);

  useEffect(() => {
    if (isOpen) {
      if (editingGuest) {
        // Se sto modificando un ospite esistente
        setFormData({ 
          ...INITIAL_GUEST_STATE, 
          ...editingGuest, 
          allegati: editingGuest.allegati || [], 
          foto: editingGuest.foto || [] 
        });
      } else {
        // HARD RESET: azzera categoricamente dati e allegati per evitare eredità
        setFormData({ ...INITIAL_GUEST_STATE, allegati: [], foto: [] });
      }
    }
  }, [isOpen, editingGuest]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome.trim()) return;
    onSave(formData);
    onClose();
  };

  const handleDeleteAllegato = (item: AttachmentItem) => {
    setFormData(prev => ({
      ...prev,
      allegati: prev.allegati.filter(a => a.id !== item.id && a.fileId !== item.fileId)
    }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              {editingGuest ? 'Modifica Ospite / Conduttore' : 'Nuovo Ospite / Affitto Breve'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Nome *</label>
              <input
                type="text"
                required
                placeholder="Nome"
                value={formData.nome}
                onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Cognome</label>
              <input
                type="text"
                placeholder="Cognome"
                value={formData.cognome || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, cognome: e.target.value }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Codice Fiscale</label>
              <input
                type="text"
                placeholder="Codice Fiscale"
                value={formData.codiceFiscale || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, codiceFiscale: e.target.value.toUpperCase() }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Telefono</label>
              <input
                type="tel"
                placeholder="Cellulare"
                value={formData.telefono || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, telefono: e.target.value }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Email</label>
              <input
                type="email"
                placeholder="Indirizzo email"
                value={formData.email || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Residenza</label>
              <input
                type="text"
                placeholder="Città / Indirizzo residenza"
                value={formData.residenza || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, residenza: e.target.value }))}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Allegati e Documenti con reset garantito */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <UnifiedFileUploader
              label="Documenti e Documento Identità"
              allegati={(formData.allegati as unknown as ContrattoAllegato[]) || []}
              onAllegatiChange={(items) => {
                setFormData(prev => ({
                  ...prev,
                  allegati: items.map(all => {
                    const anyAll = all as any;
                    return {
                      id: anyAll.id,
                      fileId: anyAll.fileId || anyAll.id,
                      name: anyAll.nome || anyAll.name || 'Documento',
                      webViewLink: anyAll.webViewLink,
                      mimeType: anyAll.tipo || anyAll.mimeType,
                      size: typeof anyAll.dimensione === 'number' ? anyAll.dimensione : undefined,
                      uploadedAt: anyAll.dataCaricamento || anyAll.uploadedAt,
                    };
                  })
                }));
              }}
              multiple={true}
              entityPrefix="guest"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              <span>Salva Ospite</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
