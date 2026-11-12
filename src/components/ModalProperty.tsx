/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  Building2, 
  Check, 
  X, 
  ShieldAlert, 
  Zap, 
  Droplets, 
  Flame, 
  Trash2, 
  FileText, 
  MapPin, 
  User, 
  Layers, 
  Upload, 
  Paperclip, 
  Eye, 
  Image as ImageIcon,
  Download,
  Clock,
  CheckCircle2,
  Camera
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, Immobile, Inquilino, Proprietario, StatoImmobile } from '../types';
import { calcolaStatoDinamicoImmobile } from '../utils/dateCalculations';
import { InfoButton } from './InfoButton';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { validateAndPreserveAttachments, rehydrateAttachment, sanitizeEntityDeep } from '../utils/attachmentIntegrity';

interface ModalPropertyProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (immobile: Immobile) => void;
  editingProperty?: Immobile | null;
  proprietari?: Proprietario[];
  inquilini?: Inquilino[];
  contratti?: ContrattoFitto[];
}

export const ModalProperty: React.FC<ModalPropertyProps> = ({
  isOpen,
  onClose,
  onSave,
  editingProperty,
  proprietari = [],
  inquilini = [],
  contratti = [],
}) => {
  const [codice, setCodice] = useState('');
  const [nome, setNome] = useState('');
  const [indirizzo, setIndirizzo] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [stato, setStato] = useState<StatoImmobile>('sfitto');
  const [proprietarioId, setProprietarioId] = useState('');

  // Codici Utenze e Forniture
  const [podLuce, setPodLuce] = useState('');
  const [matricolaAcqua, setMatricolaAcqua] = useState('');
  const [pdrGas, setPdrGas] = useState('');
  const [codiceTari, setCodiceTari] = useState('');

  // Dati Catastali
  const [foglio, setFoglio] = useState('');
  const [particella, setParticella] = useState('');
  const [subalterno, setSubalterno] = useState('');
  const [categoriaCatastale, setCategoriaCatastale] = useState('A/2');
  const [renditaCatastale, setRenditaCatastale] = useState<number | ''>('');

  // Allegati specifici per l'immobile (visure catastali, planimetrie, ecc.)
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);
  const [anteprimaSingola, setAnteprimaSingola] = useState<ContrattoAllegato | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [note, setNote] = useState('');

  // CALCOLO DINAMICO AUTOMATICO STATO IMMOBILE RIGOROSO (v3.6)
  // Scansione array inquilini: dataUscita >= DATA_OGGI -> Affittato, altrimenti Libero / Sfitto
  const currentCode = codice.trim();
  const computedStatoInfo = React.useMemo(() => {
    if (!currentCode) {
      return { 
        stato: 'sfitto' as StatoImmobile, 
        isAffittato: false,
        motivo: 'Inserisci il codice immobile per calcolare lo stato da anagrafica inquilini e contratti.' 
      };
    }
    return calcolaStatoDinamicoImmobile(currentCode, inquilini, new Date(), contratti);
  }, [currentCode, inquilini, contratti]);

  useEffect(() => {
    if (editingProperty) {
      setCodice(editingProperty.codice);
      setNome(editingProperty.nome);
      setIndirizzo(editingProperty.indirizzo);
      setDescrizione(editingProperty.descrizione || '');
      setStato(editingProperty.stato);
      setProprietarioId(editingProperty.proprietarioId || '');

      setPodLuce(editingProperty.podLuce || '');
      setMatricolaAcqua(editingProperty.matricolaAcqua || '');
      setPdrGas(editingProperty.pdrGas || '');
      setCodiceTari(editingProperty.codiceTari || '');

      setFoglio(editingProperty.foglio || '');
      setParticella(editingProperty.particella || '');
      setSubalterno(editingProperty.subalterno || '');
      setCategoriaCatastale(editingProperty.categoriaCatastale || 'A/2');
      setRenditaCatastale(editingProperty.renditaCatastale ?? '');

      const origAllegati = editingProperty.allegati || [];
      setAllegati(origAllegati);
      setNote(editingProperty.note || '');

      if (origAllegati.length > 0) {
        Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
          setAllegati(rehydrated);
        });
      }
    } else {
      setCodice('');
      setNome('');
      setIndirizzo('');
      setDescrizione('');
      setStato('sfitto');
      setProprietarioId('');

      setPodLuce('');
      setMatricolaAcqua('');
      setPdrGas('');
      setCodiceTari('');

      setFoglio('');
      setParticella('');
      setSubalterno('');
      setCategoriaCatastale('A/2');
      setRenditaCatastale('');

      setAllegati([]);
      setNote('');
    }
  }, [editingProperty, proprietari, isOpen]);

  if (!isOpen) return null;

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const isPdf = file.type.includes('pdf') || file.name.toLowerCase().endsWith('.pdf');
      const isImg = file.type.startsWith('image/');
      const sizeStr = file.size > 1024 * 1024 
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
        : `${Math.round(file.size / 1024)} KB`;

      const reader = new FileReader();
      reader.onload = () => {
        const item: ContrattoAllegato = {
          id: `all-imm-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          nome: file.name,
          tipo: isPdf ? 'pdf' : (isImg ? 'image' : 'file'),
          dimensione: sizeStr,
          dataCaricamento: new Date().toLocaleDateString('it-IT'),
          dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        };
        setAllegati(prev => [...prev, item]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveAllegato = (id: string) => {
    setAllegati(prev => prev.filter(a => a.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codice.trim() || !nome.trim()) {
      alert('Inserisci almeno Codice Immobile e Denominazione.');
      return;
    }

    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingProperty?.allegati);

    const payload: Immobile = {
      id: editingProperty ? editingProperty.id : `imm-${Date.now()}`,
      codice: codice.trim().toUpperCase(),
      nome: nome.trim(),
      indirizzo: indirizzo.trim(),
      descrizione: descrizione.trim(),
      stato: computedStatoInfo.stato,
      proprietarioId: proprietarioId || undefined,

      // Codici Utenze e Forniture
      podLuce: podLuce.trim().toUpperCase() || undefined,
      matricolaAcqua: matricolaAcqua.trim().toUpperCase() || undefined,
      pdrGas: pdrGas.trim().toUpperCase() || undefined,
      codiceTari: codiceTari.trim().toUpperCase() || undefined,

      // Dati Catastali
      foglio: foglio.trim() || undefined,
      particella: particella.trim() || undefined,
      subalterno: subalterno.trim() || undefined,
      categoriaCatastale: categoriaCatastale.trim() || undefined,
      renditaCatastale: renditaCatastale !== '' ? Number(renditaCatastale) : undefined,

      // Allegati (visure, planimetrie)
      allegati: preservedAllegati,

      note: note.trim(),
    };

    onSave(sanitizeEntityDeep(payload));
    onClose();
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span>{editingProperty ? `Modifica Immobile: ${editingProperty.codice}` : 'Nuova Unità Immobiliare'}</span>
                <InfoButton 
                  title={editingProperty ? 'Modifica Immobile' : 'Nuova Proprietà'}
                  text={editingProperty 
                    ? 'Configura utenze, dati catastali, stato e documenti allegati.' 
                    : 'Aggiungi una nuova proprietà al portafoglio immobiliare.'}
                />
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex-1 overflow-y-auto pr-1 text-xs space-y-4">
          <div className="grid-responsive-2col">
            <div className="space-y-4">
          
          {/* Codice & Nome */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Codice Immobile *
              </label>
              <input
                type="text"
                placeholder="es. CASA MIA-PT, PICCOLO..."
                value={codice}
                onChange={(e) => setCodice(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-indigo-700 dark:text-indigo-300 font-bold uppercase font-mono focus:outline-none focus:border-indigo-500"
                required
              />
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Identificativo unico per filtri e ripartizioni
              </span>
            </div>

            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Denominazione / Nome *
              </label>
              <input
                type="text"
                placeholder="es. Casa Mia - Piano Terra"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-semibold"
                required
              />
            </div>
          </div>

          {/* Indirizzo & Proprietario */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                Indirizzo di Fornitura
              </label>
              <input
                type="text"
                placeholder="es. Via Garibaldi 10, Catanzaro"
                value={indirizzo}
                onChange={(e) => setIndirizzo(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                Proprietario Assegnato
              </label>
              <select
                value={proprietarioId}
                onChange={(e) => setProprietarioId(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="">-- Nessun proprietario specifico --</option>
                {proprietari.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nome} ({p.codiceFiscale || 'CF N/D'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Stato Immobile Calcolato Dinamicamente dai Contratti (PARTE 2.1) */}
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs">
                Stato dell'Unità Immobiliare *
              </label>
              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono font-bold bg-indigo-50/90 dark:bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-300 dark:border-indigo-800/40">
                Calcolo Automatico da Contratti
              </span>
            </div>

            {computedStatoInfo.stato === 'affittato' ? (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-xs block">Affittato</span>
                  <span className="text-[11px] text-slate-700 dark:text-slate-300 block mt-0.5">{computedStatoInfo.motivo}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-xs block">Libero / Sfitto</span>
                  <span className="text-[11px] text-slate-700 dark:text-slate-300 block mt-0.5">{computedStatoInfo.motivo}</span>
                </div>
              </div>
            )}
          </div>
          </div>

          {/* COLONNA DESTRA: UTENZE, CATASTO & DOCUMENTI */}
          <div className="space-y-4">
            {/* SEZIONE 1: CODICI UTENZE E FORNITURE (PUNTO 2) */}
            <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Codici Utenze & Forniture
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  POD Luce (Energia Elettrica)
                </label>
                <input
                  type="text"
                  placeholder="es. IT001E12345678"
                  value={podLuce}
                  onChange={(e) => setPodLuce(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Matricola Acqua (Contatore Idrico)
                </label>
                <input
                  type="text"
                  placeholder="es. MAT-987654"
                  value={matricolaAcqua}
                  onChange={(e) => setMatricolaAcqua(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  PDR Gas (Metano)
                </label>
                <input
                  type="text"
                  placeholder="es. 01234567891234"
                  value={pdrGas}
                  onChange={(e) => setPdrGas(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Codice TARI (Tassa Rifiuti)
                </label>
                <input
                  type="text"
                  placeholder="es. TAR-CZ-2024-001"
                  value={codiceTari}
                  onChange={(e) => setCodiceTari(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* SEZIONE 2: DATI CATASTALI COMPLETI (PUNTO 2) */}
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Dati Catastali dell'Immobile
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Foglio</label>
                <input
                  type="text"
                  placeholder="es. 12"
                  value={foglio}
                  onChange={(e) => setFoglio(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 text-center"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Particella</label>
                <input
                  type="text"
                  placeholder="es. 340"
                  value={particella}
                  onChange={(e) => setParticella(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 text-center"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Subalterno</label>
                <input
                  type="text"
                  placeholder="es. 5"
                  value={subalterno}
                  onChange={(e) => setSubalterno(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 text-center"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Categoria</label>
                <input
                  type="text"
                  placeholder="es. A/2"
                  value={categoriaCatastale}
                  onChange={(e) => setCategoriaCatastale(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-500 text-center"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Rendita (€)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="es. 450.50"
                  value={renditaCatastale}
                  onChange={(e) => setRenditaCatastale(e.target.value ? parseFloat(e.target.value) : '')}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 text-center"
                />
              </div>
            </div>
          </div>

          {/* SEZIONE 3: ALLEGATI MULTIPLI DELL'IMMOBILE (Visure Catastali, Planimetrie) */}
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <UnifiedFileUploader
              allegati={allegati}
              onAllegatiChange={setAllegati}
              label="Visure Catastali, Planimetrie & APE (PDF, Word, Excel, Immagini)"
              subtitle="Scegli liberamente tra Fotocamera, Galleria o Documenti"
              entityPrefix="imm"
            />
          </div>

            {/* Descrizione & Note */}
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Descrizione & Note Interne</label>
              <textarea
                rows={2}
                placeholder="es. Piano terra con cortile, contatori autonomi..."
                value={descrizione}
                onChange={(e) => setDescrizione(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
          </div>
          </div>

          {/* Submit */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md shadow-indigo-600/30 transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingProperty ? 'Salva Modifiche Immobile' : 'Aggiungi Immobile'}</span>
            </button>
          </div>

        </form>

        {/* Modal Anteprima Singola */}
        {anteprimaSingola && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/90 p-4">
            <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex flex-col max-h-[85vh]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-white text-sm truncate">{anteprimaSingola.nome}</span>
                <div className="flex items-center gap-2">
                  {anteprimaSingola.dataUrl && (
                    <a
                      href={anteprimaSingola.dataUrl}
                      download={anteprimaSingola.nome}
                      className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg transition"
                      title="Scarica File"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    onClick={() => setAnteprimaSingola(null)}
                    className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
                {anteprimaSingola.tipo === 'image' && anteprimaSingola.dataUrl ? (
                  <img src={anteprimaSingola.dataUrl} alt={anteprimaSingola.nome} className="max-w-full max-h-[60vh] object-contain rounded-xl" />
                ) : (
                  <iframe src={anteprimaSingola.dataUrl} className="w-full h-[60vh] rounded-xl" title={anteprimaSingola.nome} />
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
