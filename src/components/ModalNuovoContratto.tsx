import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Calendar, 
  Euro, 
  FileCheck, 
  Check, 
  RotateCcw, 
  X,
  ShieldCheck 
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, Immobile, Inquilino, StatoContratto } from '../types';
import { fromInputDateFormat, toInputDateFormat, generateContractId } from '../utils/dateCalculations';
import { validateAndPreserveAttachments, rehydrateAttachment, sanitizeEntityDeep } from '../utils/attachmentIntegrity';
import { InfoButton } from './InfoButton';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { showToast } from './ToastNotification';

interface ModalNuovoContrattoProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (contratto: ContrattoFitto) => void;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti?: ContrattoFitto[];
  defaultImmobile?: string;
  editingContratto?: ContrattoFitto | null;
}

export const ModalNuovoContratto: React.FC<ModalNuovoContrattoProps> = ({
  isOpen,
  onClose,
  onSave,
  immobili,
  inquilini,
  contratti = [],
  defaultImmobile = '',
  editingContratto,
}) => {
  const [immobile, setImmobile] = useState('');
  const [inquilinoNome, setInquilinoNome] = useState('');
  const [stato, setStato] = useState<StatoContratto>('attivo');
  const [tipologia, setTipologia] = useState('Canone libero (4+4)');
  const [dataInizio, setDataInizio] = useState('');
  const [dataFineIniziale, setDataFineIniziale] = useState('');
  const [canoneMensile, setCanoneMensile] = useState<number>(0);
  const [canoneStr, setCanoneStr] = useState<string>('');
  const [deposito, setDeposito] = useState<number>(0);
  const [depositoStr, setDepositoStr] = useState<string>('');
  const [scomputoCauzione, setScomputoCauzione] = useState<boolean>(false);
  const [mesiScomputo, setMesiScomputo] = useState<number>(1);
  const [giornoScadenzaPagamento, setGiornoScadenzaPagamento] = useState<number>(5);
  const [contractId, setContractId] = useState<string>('');
  const [note, setNote] = useState('');
  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);

  useEffect(() => {
    if (editingContratto) {
      setContractId(editingContratto.contract_id || editingContratto.id);
      setImmobile(editingContratto.immobile || '');
      setInquilinoNome(editingContratto.inquilinoNome || '');
      setStato(editingContratto.stato || 'attivo');
      setTipologia(editingContratto.tipologia || 'Canone libero (4+4)');
      setDataInizio(editingContratto.dataInizio || '');
      setDataFineIniziale(editingContratto.dataFineIniziale || '');
      setCanoneMensile(editingContratto.canoneMensile || 0);
      setCanoneStr(editingContratto.canoneMensile ? String(editingContratto.canoneMensile).replace('.', ',') : '');
      setDeposito(editingContratto.deposito || 0);
      setDepositoStr(editingContratto.deposito ? String(editingContratto.deposito).replace('.', ',') : '');
      const defMesi = editingContratto.canoneMensile && editingContratto.deposito 
        ? Math.max(1, Math.floor(editingContratto.deposito / editingContratto.canoneMensile)) 
        : 1;
      setScomputoCauzione(Boolean(editingContratto.scomputoCauzioneFineLocazione));
      setMesiScomputo(editingContratto.mesiScomputoCauzione || defMesi);
      setGiornoScadenzaPagamento(editingContratto.giornoScadenzaPagamento || 5);
      setNote(editingContratto.note || '');
      const origAllegati = editingContratto.allegati || [];
      setAllegati(origAllegati);

      // Re-idratazione asincrona degli allegati per garantire che dataUrl sia presente in memoria
      if (origAllegati.length > 0) {
        Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
          setAllegati(rehydrated);
        });
      }
    } else {
      // Reset totale e pulizia per Nuovo Contratto (Zero valori residui o fittizi)
      setContractId('');
      setImmobile('');
      setInquilinoNome('');
      setStato('attivo');
      setTipologia('Canone libero (4+4)');
      setDataInizio('');
      setDataFineIniziale('');
      setCanoneMensile(0);
      setCanoneStr('');
      setDeposito(0);
      setDepositoStr('');
      setScomputoCauzione(false);
      setMesiScomputo(1);
      setGiornoScadenzaPagamento(5);
      setNote('');
      setAllegati([]);
    }
  }, [editingContratto, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!immobile.trim() || !inquilinoNome.trim() || !dataInizio.trim()) {
      showToast('Seleziona Immobile, Inquilino Conduttore e Data Inizio.', 'warning');
      return;
    }

    const inqObj = inquilini.find(i => i.nome.trim().toLowerCase() === inquilinoNome.trim().toLowerCase());

    const finalContractId = (contractId && contractId.trim())
      ? contractId.trim()
      : (editingContratto?.contract_id || generateContractId(immobile, dataInizio, contratti));

    console.log('[ModalNuovoContratto:submit] START -> Invio form contratto:', {
      id: editingContratto?.id,
      isEditing: Boolean(editingContratto),
      contractId: finalContractId,
      immobile: immobile.trim(),
      inquilinoNome: inquilinoNome.trim(),
      allegatiRawCount: allegati.length,
      allegati: allegati.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome, hasDataUrl: Boolean(a.dataUrl && a.dataUrl.length > 50) }))
    });

    // Controllo di Integrità e salvataggio Base64/IndexedDB (Modello identico a Proprietari)
    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingContratto?.allegati);
    console.log('[ModalNuovoContratto:submit] Allegati validati e preservati:', {
      count: preservedAllegati.length,
      items: preservedAllegati.map(a => ({ id: a.id, fileId: a.fileId, nome: a.nome }))
    });

    const payload: ContrattoFitto = {
      id: editingContratto?.id || `contratto-${Date.now()}`,
      contract_id: finalContractId,
      immobile: immobile.trim(),
      inquilinoId: inqObj?.id || editingContratto?.inquilinoId || `inq-${Date.now()}`,
      tenant_id: inqObj?.id || editingContratto?.tenant_id || `inq-${Date.now()}`,
      inquilinoNome: inquilinoNome.trim(),
      stato,
      tipologia,
      dataInizio: dataInizio.trim(),
      dataFineIniziale: dataFineIniziale.trim(),
      dataFineEffettiva: editingContratto?.dataFineEffettiva,
      canoneMensile: Number(canoneMensile) || 0,
      deposito: Number(deposito) || 0,
      scomputoCauzioneFineLocazione: scomputoCauzione,
      mesiScomputoCauzione: scomputoCauzione ? Number(mesiScomputo) || 1 : undefined,
      importoScomputatoCauzione: scomputoCauzione ? Math.min(Number(deposito) || 0, (Number(canoneMensile) || 0) * (Number(mesiScomputo) || 1)) : undefined,
      giornoScadenzaPagamento: Number(giornoScadenzaPagamento) || 5,
      allegati: preservedAllegati,
      note: note.trim(),
    };

    console.log('[ModalNuovoContratto:submit] Invocazione onSave con payload:', {
      id: payload.id,
      contract_id: payload.contract_id,
      immobile: payload.immobile,
      allegatiCount: payload.allegati?.length
    });

    onSave(sanitizeEntityDeep(payload));
    showToast('Contratto salvato con successo', 'success');
    onClose();
  };

  const handleRegenerateStandardId = () => {
    const stdId = generateContractId(immobile, dataInizio, contratti);
    setContractId(stdId);
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <FileText className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {editingContratto ? 'Modifica Contratto di Fitto' : 'Nuovo Contratto di Fitto'}
              </h3>
              <InfoButton 
                title={editingContratto ? 'Modifica Contratto' : 'Nuovo Contratto'}
                text="Registrazione contratto di locazione con codice univoco contract_id e gestione documenti allegati."
              />
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Box Modifica Codice Univoco contract_id (v5.01) */}
        <div className="mt-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Codice Contratto (contract_id) *</span>
            </label>
            <span className="text-[11px] text-slate-900 dark:text-white font-mono font-bold">
              Liberamente editabile dall&apos;utente
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={contractId}
              onChange={(e) => setContractId(e.target.value)}
              placeholder="es. CTR-2024-CASA_MIA_PT-001"
              className="flex-1 bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] focus:border-[#06b6d4] rounded-xl px-3 py-2 text-amber-700 dark:text-amber-300 font-mono font-bold text-xs focus:outline-none"
              required
            />
            <button
              type="button"
              onClick={handleRegenerateStandardId}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border-2 border-slate-300 dark:border-[#334155] text-slate-900 dark:text-white font-bold text-xs transition shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
              title="Rigenera il codice automatico standard CTR-[ANNO]-[PROP_ID]-[PROGRESSIVO]"
            >
              <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>🔄 Rigenera ID Standard</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 flex-1 overflow-y-auto pr-1 text-xs space-y-4">
          <div className="grid-responsive-2col">
            
            {/* COLONNA 1: CONTRATTO, STATO, PERIODO & CANONE */}
            <div className="space-y-4">
              
              {/* Riga 1: Immobile & Inquilino Conduttore */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-900 dark:text-white font-bold mb-1.5 text-xs">
                    Immobile *
                  </label>
                  <select
                    value={immobile}
                    onChange={(e) => setImmobile(e.target.value)}
                    className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-cyan-700 dark:text-cyan-300 font-bold focus:outline-none focus:border-[#06b6d4] font-mono text-xs"
                    required
                  >
                    <option value="">-- Seleziona Immobile --</option>
                    {immobili.map(imm => (
                      <option key={imm.id} value={imm.codice}>
                        {imm.codice} - {imm.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-900 dark:text-white font-bold mb-1.5 text-xs">
                    Inquilino Conduttore *
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={inquilinoNome}
                      onChange={(e) => setInquilinoNome(e.target.value)}
                      className="flex-1 bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-[#06b6d4] text-xs"
                      required
                    >
                      <option value="">-- Seleziona Inquilino --</option>
                      {inquilini.map(inq => (
                        <option key={inq.id} value={inq.nome.replace(/\s*\([^)]*\)/g, '').trim()}>
                          {inq.nome.replace(/\s*\([^)]*\)/g, '').trim()}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Riga 2: Stato del Contratto di Fitto */}
              <div>
                <label className="block text-slate-900 dark:text-white font-bold mb-1.5 text-xs">
                  Stato del Contratto di Fitto *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStato('attivo')}
                    className={`py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      stato === 'attivo'
                        ? 'bg-emerald-600 text-white shadow-md border-2 border-emerald-400 ring-2 ring-emerald-500/40'
                        : 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white border-2 border-slate-300 dark:border-[#334155] hover:border-emerald-500'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>Attivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStato('rinnovato')}
                    className={`py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      stato === 'rinnovato'
                        ? 'bg-sky-600 text-white shadow-md border-2 border-sky-400 ring-2 ring-sky-500/40'
                        : 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white border-2 border-slate-300 dark:border-[#334155] hover:border-sky-500'
                    }`}
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>Rinnovato</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStato('cessato')}
                    className={`py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      stato === 'cessato'
                        ? 'bg-rose-600 text-white shadow-md border-2 border-rose-400 ring-2 ring-rose-500/40'
                        : 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white border-2 border-slate-300 dark:border-[#334155] hover:border-rose-500'
                    }`}
                  >
                    <X className="w-4 h-4" />
                    <span>Cessato</span>
                  </button>
                </div>
              </div>

              {/* Riga 3: Tipologia Contratto */}
              <div>
                <label className="block text-slate-900 dark:text-white font-bold mb-1.5 text-xs">
                  Tipologia Contratto *
                </label>
                <select
                  value={tipologia}
                  onChange={(e) => setTipologia(e.target.value)}
                  className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-[#06b6d4] font-bold text-xs"
                >
                  <option value="Canone libero (4+4)">Canone libero (4+4)</option>
                  <option value="Canone concordato (3+2)">Canone concordato (3+2)</option>
                  <option value="Transitorio">Transitorio</option>
                  <option value="Studenti fuori sede">Studenti fuori sede</option>
                  <option value="Affitti brevi / Turistici">Affitti brevi / Turistici</option>
                </select>
              </div>

              {/* Riga 4: Date Inizio & Fine (Formato DD/MM/YYYY) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-2.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Periodo di Validità Contratto (DD/MM/YYYY)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs">Data Inizio *</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="01/01/2024"
                        value={dataInizio}
                        onChange={(e) => setDataInizio(e.target.value)}
                        className="flex-1 bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-[#06b6d4]"
                        required
                      />
                      <input
                        type="date"
                        value={toInputDateFormat(dataInizio)}
                        onChange={(e) => setDataInizio(fromInputDateFormat(e.target.value))}
                        className="w-10 bg-slate-100 dark:bg-slate-800 border-2 border-slate-300 dark:border-[#334155] rounded-xl px-1 py-1 text-slate-900 dark:text-white cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs">Data Fine Iniziale</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="31/12/2027"
                        value={dataFineIniziale}
                        onChange={(e) => setDataFineIniziale(e.target.value)}
                        className="flex-1 bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-[#06b6d4]"
                      />
                      <input
                        type="date"
                        value={toInputDateFormat(dataFineIniziale)}
                        onChange={(e) => setDataFineIniziale(fromInputDateFormat(e.target.value))}
                        className="w-10 bg-slate-100 dark:bg-slate-800 border-2 border-slate-300 dark:border-[#334155] rounded-xl px-1 py-1 text-slate-900 dark:text-white cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Riga 5: Canone, Deposito, Giorno Scadenza Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Euro className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Canone Mensile (€) *
                    </span>
                    <span className="text-[10px] text-slate-700 dark:text-white/80 font-bold">virgola o punto</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={canoneStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      let clean = e.target.value.replace(/[^0-9.,]/g, '');
                      const firstSepIndex = clean.search(/[,.]/);
                      if (firstSepIndex !== -1) {
                        const sep = clean[firstSepIndex];
                        const before = clean.substring(0, firstSepIndex);
                        const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
                        clean = before + sep + after;
                      }
                      setCanoneStr(clean);
                      const num = parseFloat(clean.replace(',', '.'));
                      setCanoneMensile(isNaN(num) ? 0 : num);
                    }}
                    className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-[#06b6d4]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs flex items-center justify-between">
                    <span>Deposito (€)</span>
                    <span className="text-[10px] text-slate-700 dark:text-white/80 font-bold">virgola o punto</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={depositoStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      let clean = e.target.value.replace(/[^0-9.,]/g, '');
                      const firstSepIndex = clean.search(/[,.]/);
                      if (firstSepIndex !== -1) {
                        const sep = clean[firstSepIndex];
                        const before = clean.substring(0, firstSepIndex);
                        const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
                        clean = before + sep + after;
                      }
                      setDepositoStr(clean);
                      const num = parseFloat(clean.replace(',', '.'));
                      setDeposito(isNaN(num) ? 0 : num);
                    }}
                    className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-[#06b6d4]"
                  />
                </div>

                <div>
                  <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs">
                    Giorno Scadenza Mese
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={giornoScadenzaPagamento}
                    onChange={(e) => setGiornoScadenzaPagamento(parseInt(e.target.value, 10) || 5)}
                    className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-[#06b6d4]"
                  />
                </div>
              </div>

              {/* Scomputo Deposito Cauzionale a Fine Locazione */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0b1329] border-2 border-emerald-300 dark:border-emerald-900/60 shadow-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Scomputo Deposito Cauzionale a Fine Locazione
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scomputoCauzione}
                      onChange={(e) => setScomputoCauzione(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-100 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Permette di utilizzare il deposito cauzionale versato per coprire e saldare l'ultimo o gli ultimi mesi di locazione in fase di chiusura o recesso. I mesi coperti non generano insoluti nella sezione [SCADUTI & INSOLUTI].
                </p>

                {scomputoCauzione && (
                  <div className="pt-2 border-t border-slate-300 dark:border-[#334155]/60 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                        Numero di Mesi Coperti da Cauzione:
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={mesiScomputo}
                        onChange={(e) => setMesiScomputo(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full bg-white dark:bg-[#0f172a] border-2 border-emerald-600/70 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-[11px] text-emerald-800 dark:text-emerald-200">
                      <div>Deposito disponibile: <strong className="font-mono text-slate-900 dark:text-white">€ {deposito.toFixed(2)}</strong></div>
                      <div>Totale scomputato: <strong className="font-mono text-emerald-700 dark:text-emerald-300">€ {Math.min(deposito, (canoneMensile * mesiScomputo)).toFixed(2)}</strong></div>
                    </div>
                  </div>
                )}
              </div>

              {/* Note e Clausole */}
              <div>
                <label className="block text-slate-900 dark:text-white font-bold mb-1 text-xs">
                  Note e Clausole Speciali
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="es. Registrazione telematica RLI, opzione cedolare secca 10%..."
                  className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-[#06b6d4] text-xs resize-none"
                />
              </div>
            </div>

            {/* COLONNA 2: ALLEGATI DEL CONTRATTO */}
            <div className="space-y-4">

              {/* SEZIONE 6: ALLEGATI DEL CONTRATTO (PDF O MULTI-FOTO) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] space-y-3">
                <UnifiedFileUploader
                  allegati={allegati}
              onAllegatiChange={setAllegati}
              label="Documenti e Allegati del Contratto (PDF, Word, Excel, Immagini)"
              subtitle="Carica contratto firmato, allegati o scansioni fotografiche con fotocamera/galleria"
              entityPrefix="ctr"
            />
          </div>

          </div>
          </div>

          {/* Footer Submit */}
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
              <span>{editingContratto ? 'Salva Modifiche' : 'Crea Contratto'}</span>
            </button>
          </div>

        </form>


      </div>
    </div>
  );
};
