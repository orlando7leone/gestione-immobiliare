/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Wrench, X, User } from 'lucide-react';
import { 
  CausaGuastoManutenzione, 
  ContrattoAllegato, 
  Immobile, 
  Inquilino, 
  MacroInterventoManutenzione, 
  SpesaManutenzione
} from '../types';
import { InfoButton } from './InfoButton';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { showToast } from './ToastNotification';
import { validateAndPreserveAttachments, rehydrateAttachment } from '../utils/attachmentIntegrity';

export const getSuggestedAssignment = (
  macro: MacroInterventoManutenzione,
  causa: CausaGuastoManutenzione
): 'inquilino' | 'proprietario' | 'ripartito' => {
  if (macro === 'servizi_consumo') return 'ripartito';
  if (macro === 'condominio') return 'inquilino';
  if (causa === 'danno_accidentale') return 'inquilino';
  if (macro === 'ordinaria' && causa === 'normale_usura') return 'inquilino';
  if (macro === 'straordinaria' || causa === 'rottura_improvvisa') return 'proprietario';
  if (causa === 'controllo_periodico') return 'inquilino';
  return 'proprietario';
};

export interface ModalManutenzioneProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (m: SpesaManutenzione) => void;
  editingManut?: SpesaManutenzione | null;
  immobili: Immobile[];
  inquilini?: Inquilino[];
  selectedImmobile?: string;
  totalManutenzioniCount?: number;
}

export const ModalManutenzione: React.FC<ModalManutenzioneProps> = ({
  isOpen,
  onClose,
  onSave,
  editingManut,
  immobili,
  inquilini = [],
  selectedImmobile,
  totalManutenzioniCount = 0,
}) => {
  const [numeroIntervento, setNumeroIntervento] = useState('');
  const [immobile, setImmobile] = useState('');
  const [tipoIntervento, setTipoIntervento] = useState<'ordinaria' | 'straordinaria' | 'urgente'>('ordinaria');
  const [macroIntervento, setMacroIntervento] = useState<MacroInterventoManutenzione>('ordinaria');
  const [macroInterventoAltro, setMacroInterventoAltro] = useState('');
  const [causaGuasto, setCausaGuasto] = useState<CausaGuastoManutenzione>('normale_usura');
  const [causaGuastoAltro, setCausaGuastoAltro] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [fornitore, setFornitore] = useState('');
  const [data, setData] = useState('');
  const [importo, setImporto] = useState<number>(100);
  const [aCaricoDi, setACaricoDi] = useState<'proprietario' | 'inquilino' | 'ripartito'>('proprietario');
  const [pagata, setPagata] = useState(true);
  const [fatturaRif, setFatturaRif] = useState('');
  const [note, setNote] = useState('');
  const [inquilinoId, setInquilinoId] = useState<string>('');
  const [inquilinoNome, setInquilinoNome] = useState<string>('');
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);

  useEffect(() => {
    if (isOpen) {
      if (editingManut) {
        setNumeroIntervento(editingManut.numeroIntervento);
        setImmobile(editingManut.immobile);
        setTipoIntervento((editingManut.tipoIntervento as any) || 'ordinaria');
        setMacroIntervento(editingManut.macroIntervento || 'ordinaria');
        setMacroInterventoAltro(editingManut.macroInterventoAltro || '');
        setCausaGuasto(editingManut.causaGuasto || 'normale_usura');
        setCausaGuastoAltro(editingManut.causaGuastoAltro || '');
        setDescrizione(editingManut.descrizione);
        setFornitore(editingManut.fornitore);
        setData(editingManut.data);
        setImporto(editingManut.importo);
        setACaricoDi(editingManut.aCaricoDi);
        setPagata(editingManut.pagata);
        setFatturaRif(editingManut.fatturaRif || '');
        setNote(editingManut.note || '');
        setInquilinoId(editingManut.inquilinoId || '');
        setInquilinoNome(editingManut.inquilinoNome || '');
        const origAllegati = editingManut.allegati || [];
        setAllegati(origAllegati);

        if (origAllegati.length > 0) {
          Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
            setAllegati(rehydrated);
          });
        }
      } else {
        const nextNum = `MAN-${new Date().getFullYear()}-${String(totalManutenzioniCount + 1).padStart(3, '0')}`;
        setNumeroIntervento(nextNum);
        setImmobile(selectedImmobile && selectedImmobile !== 'TUTTI' ? selectedImmobile : (immobili[0]?.codice || 'CASA MIA-PT'));
        setTipoIntervento('ordinaria');
        setMacroIntervento('ordinaria');
        setMacroInterventoAltro('');
        setCausaGuasto('normale_usura');
        setCausaGuastoAltro('');
        setDescrizione('');
        setFornitore('');
        setData(new Date().toLocaleDateString('it-IT'));
        setImporto(120);
        const suggested = getSuggestedAssignment('ordinaria', 'normale_usura');
        setACaricoDi(suggested);
        setPagata(true);
        setFatturaRif('');
        setNote('');
        setInquilinoId('');
        setInquilinoNome('');
        setAllegati([]);
      }
    }
  }, [isOpen, editingManut, totalManutenzioniCount, selectedImmobile, immobili]);

  if (!isOpen) return null;

  const handleMacroChange = (newMacro: MacroInterventoManutenzione) => {
    setMacroIntervento(newMacro);
    if (newMacro === 'straordinaria') {
      setTipoIntervento('straordinaria');
    } else if (newMacro === 'ordinaria') {
      setTipoIntervento('ordinaria');
    }
    const suggested = getSuggestedAssignment(newMacro, causaGuasto);
    setACaricoDi(suggested);
  };

  const handleCausaChange = (newCausa: CausaGuastoManutenzione) => {
    setCausaGuasto(newCausa);
    const suggested = getSuggestedAssignment(macroIntervento, newCausa);
    setACaricoDi(suggested);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descrizione || !importo) return;

    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingManut?.allegati);

    const payload: SpesaManutenzione = {
      id: editingManut?.id || `manut-${Date.now()}`,
      numeroIntervento: numeroIntervento || `MAN-${Date.now()}`,
      immobile,
      tipoIntervento,
      macroIntervento,
      macroInterventoAltro: macroIntervento === 'altro' ? macroInterventoAltro.trim() : undefined,
      causaGuasto,
      causaGuastoAltro: causaGuasto === 'altro' ? causaGuastoAltro.trim() : undefined,
      descrizione: descrizione.trim(),
      fornitore: fornitore.trim(),
      data: data.trim(),
      importo: Number(importo),
      aCaricoDi,
      pagata,
      fatturaRif: fatturaRif.trim(),
      allegati: preservedAllegati,
      note: note.trim(),
      inquilinoId: inquilinoId || undefined,
      inquilinoNome: inquilinoNome || undefined,
    };

    onSave(payload);
    showToast('Intervento salvato correttamente', 'success');
    onClose();
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span>{editingManut ? 'Modifica Intervento Manutenzione' : 'Registra Nuovo Intervento'}</span>
                <InfoButton 
                  title={editingManut ? 'Modifica Intervento' : 'Nuovo Intervento'}
                  text="Registra spese di manutenzione ordinaria, straordinaria o urgente con fatture e foto prima/dopo."
                />
              </h3>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex-1 overflow-y-auto pr-1 text-xs space-y-4">
          <div className="grid-responsive-2col">
            <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Wrench className="w-4 h-4" />
                1. Modulo Guidato a 3 Livelli & Costi
              </h4>

              {/* Immobile */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Immobile *</label>
                <select
                  value={immobile}
                  onChange={(e) => setImmobile(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-indigo-700 dark:text-indigo-300 font-mono font-bold focus:outline-none focus:border-indigo-500"
                >
                  {immobili.map(imm => (
                    <option key={imm.id} value={imm.codice}>{imm.codice} - {imm.nome}</option>
                  ))}
                </select>
              </div>

              {/* LIVELLO 1: Tipo Macro-Intervento */}
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-indigo-300 dark:border-indigo-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <span>Livello 1: Tipo Macro-Intervento *</span>
                  </label>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">Flessibile</span>
                </div>
                <select
                  value={macroIntervento}
                  onChange={(e) => handleMacroChange(e.target.value as MacroInterventoManutenzione)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                >
                  <option value="ordinaria">🔧 Manutenzione Ordinaria / Piccole Riparazioni</option>
                  <option value="straordinaria">🏗️ Manutenzione Straordinaria / Innovazioni</option>
                  <option value="condominio">🏢 Spese Condominiali / Oneri Accessori</option>
                  <option value="servizi_consumo">🌐 Servizi a Consumo e Parti Comuni</option>
                  <option value="altro">✏️ Altro / Personalizzato...</option>
                </select>

                {macroIntervento === 'altro' && (
                  <div className="pt-1">
                    <label className="block text-[11px] text-amber-700 dark:text-amber-300 font-medium mb-1">
                      ✏️ Specifica Categoria / Macro-Intervento Personalizzato:
                    </label>
                    <input
                      type="text"
                      placeholder="es. Intervento giardinaggio speciale, sanificazione..."
                      value={macroInterventoAltro}
                      onChange={(e) => setMacroInterventoAltro(e.target.value)}
                      className="w-full bg-slate-100 dark:bg-slate-950 border border-amber-600/50 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 text-xs"
                      required={macroIntervento === 'altro'}
                    />
                  </div>
                )}
              </div>

              {/* LIVELLO 2: Stato e Causa del Guasto */}
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-amber-300 dark:border-amber-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <span>Livello 2: Stato e Causa del Guasto *</span>
                  </label>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">Diagnostica</span>
                </div>
                <select
                  value={causaGuasto}
                  onChange={(e) => handleCausaChange(e.target.value as CausaGuastoManutenzione)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-amber-500"
                >
                  <option value="normale_usura">⏳ Normale usura del tempo / Fine vita utile</option>
                  <option value="controllo_periodico">🧹 Manutenzione / Controllo periodico obbligatorio</option>
                  <option value="rottura_improvvisa">🚨 Rottura improvvisa / Difetto strutturale</option>
                  <option value="danno_accidentale">💥 Danno accidentale, uso improprio o incuria</option>
                  <option value="altro">✏️ Altro motivo / Causa specifica...</option>
                </select>

                {causaGuasto === 'altro' && (
                  <div className="pt-1">
                    <label className="block text-[11px] text-amber-700 dark:text-amber-300 font-medium mb-1">
                      ✏️ Specifica Causa del Guasto / Motivo Dettagliato:
                    </label>
                    <input
                      type="text"
                      placeholder="es. Infiltrazione da terrazzo condominiale, fulmine..."
                      value={causaGuastoAltro}
                      onChange={(e) => setCausaGuastoAltro(e.target.value)}
                      className="w-full bg-slate-100 dark:bg-slate-950 border border-amber-600/50 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400 text-xs"
                      required={causaGuasto === 'altro'}
                    />
                  </div>
                )}
              </div>

              {/* LIVELLO 3: Assegnazione Dinamica della Spesa */}
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-300 dark:border-emerald-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <span>Livello 3: Assegnazione Dinamica della Spesa *</span>
                  </label>
                  <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/50 px-2 py-0.5 rounded-full font-mono">
                    Suggerito: {getSuggestedAssignment(macroIntervento, causaGuasto) === 'inquilino' ? '100% Inquilino' : getSuggestedAssignment(macroIntervento, causaGuasto) === 'proprietario' ? '100% Proprietario' : 'Spesa Ripartita'}
                  </span>
                </div>

                <select
                  value={aCaricoDi}
                  onChange={(e) => setACaricoDi(e.target.value as any)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                >
                  <option value="inquilino">100% Inquilino</option>
                  <option value="proprietario">100% Proprietario</option>
                  <option value="ripartito">Spesa Ripartita</option>
                </select>
                <p className="text-[10px] text-slate-600 dark:text-slate-400 italic">
                  La competenza è calcolata automaticamente in base a Macro-intervento e Causa, ma resta sempre modificabile manualmente.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Descrizione Lavori Eseguiti *</label>
                <input
                  type="text"
                  placeholder="es. Riparazione perdita scarico, sostituzione rubinetto..."
                  value={descrizione}
                  onChange={(e) => setDescrizione(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Ditta / Tecnico</label>
                  <input
                    type="text"
                    placeholder="es. Termoidraulica Rossi"
                    value={fornitore}
                    onChange={(e) => setFornitore(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Data (DD/MM/YYYY) *</label>
                  <input
                    type="text"
                    placeholder="15/03/2024"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Importo Spesa (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={importo}
                    onChange={(e) => setImporto(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">N° Fattura / Ricevuta</label>
                  <input
                    type="text"
                    placeholder="es. FT-2024/098"
                    value={fatturaRif}
                    onChange={(e) => setFatturaRif(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  Inquilino / Conduttore Collegato (Opzionale)
                </label>
                <select
                  value={inquilinoId}
                  onChange={(e) => {
                    const selInq = inquilini.find(i => i.id === e.target.value);
                    setInquilinoId(e.target.value);
                    setInquilinoNome(selInq ? selInq.nome : '');
                  }}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-xs"
                >
                  <option value="">-- Nessun Inquilino Specifico (Intervento Generale) --</option>
                  {inquilini.map(inq => (
                    <option key={inq.id} value={inq.id}>
                      {inq.nome.replace(/\s*\([^)]*\)/g, '').trim()} {inq.attivo ? '• Attivo' : '• Cessato'}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Collega l'intervento di manutenzione direttamente alla scheda dell'inquilino
                </span>
              </div>
            </div>

            {/* COLONNA 2: ALLEGATI DOCUMENTALI & FOTO INTERVENTO (UNIFIED UPLOADER) */}
            <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3.5 flex flex-col">
              <UnifiedFileUploader
                allegati={allegati}
                onAllegatiChange={setAllegati}
                label="Fatture, Ricevute & Foto Intervento (PDF, Word, Excel, Immagini)"
                subtitle="Scegli liberamente tra Fotocamera, Galleria o Documenti"
                entityPrefix="manut"
              />
            </div>
          </div>

          {/* Footer Azioni */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl active:scale-95 transition cursor-pointer"
            >
              Salva Intervento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
