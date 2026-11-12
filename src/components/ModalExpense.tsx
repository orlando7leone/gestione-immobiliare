/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  Receipt, 
  Calendar, 
  Euro, 
  Droplets, 
  Zap, 
  Flame, 
  Building, 
  Trash2, 
  Check, 
  X, 
  Upload, 
  FileText, 
  Image as ImageIcon, 
  Eye, 
  Download,
  Camera,
  Gauge
} from 'lucide-react';
import { ContrattoAllegato, ContrattoFitto, DestinazioneSpesaBolletta, Immobile, Inquilino, LetturaFasciaDettaglio, LettureContatoriFasce, SpesaBolletta, TipoUtenza } from '../types';
import { fromInputDateFormat, toInputDateFormat, normalizeImmobile, parseDateFlexible, parseDateDDMMYYYY, matchesImmobile } from '../utils/dateCalculations';
import { processFileWithCompression, processFileForIndexedDB } from '../utils/imageCompression';
import { createAttachmentViewUrl, downloadAttachmentFile, deleteFileFromIndexedDB, openAttachmentNative, getFileBlobFromIndexedDB } from '../utils/indexedDBStorage';
import { blobToDataURL } from '../utils/googleDriveSync';
import { generateUUID } from '../utils/uuid';
import { InfoButton } from './InfoButton';
import { UnifiedFileUploader } from './UnifiedFileUploader';
import { ModalUniversalMediaChooser } from './ModalUniversalMediaChooser';
import { showToast } from './ToastNotification';
import { AuthenticatedImage } from './AuthenticatedImage';
import { validateAndPreserveAttachments, rehydrateAttachment, sanitizeEntityDeep } from '../utils/attachmentIntegrity';

interface ModalExpenseProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (spesa: SpesaBolletta) => void;
  editingSpesa?: SpesaBolletta | null;
  immobili: Immobile[];
  contratti?: ContrattoFitto[];
  inquilini?: Inquilino[];
  defaultImmobile?: string;
}

export const ModalExpense: React.FC<ModalExpenseProps> = ({
  isOpen,
  onClose,
  onSave,
  editingSpesa,
  immobili,
  contratti = [],
  inquilini = [],
  defaultImmobile = 'CASA MIA-PT',
}) => {
  // Fallback autoritativo su localStorage se le liste passate dal componente padre sono vuote
  const effectiveContratti: ContrattoFitto[] = React.useMemo(() => {
    if (contratti && contratti.length > 0) return contratti;
    try {
      const raw = localStorage.getItem('app_contratti_v1');
      return raw ? (JSON.parse(raw) as ContrattoFitto[]) : [];
    } catch { return []; }
  }, [contratti]);

  const effectiveInquilini: Inquilino[] = React.useMemo(() => {
    if (inquilini && inquilini.length > 0) return inquilini;
    try {
      const raw = localStorage.getItem('app_inquilini_v1');
      return raw ? (JSON.parse(raw) as Inquilino[]) : [];
    } catch { return []; }
  }, [inquilini]);

  const [formData, setFormData] = useState<Partial<SpesaBolletta>>({
    numeroBolletta: '',
    immobile: defaultImmobile === 'TUTTI' ? (immobili[0]?.codice || '') : defaultImmobile,
    tipoUtenza: 'LUCE',
    fornitore: '',
    emessa: new Date().toLocaleDateString('it-IT'),
    periodoDa: '',
    periodoA: '',
    importoTotale: 0,
    note: '',
    dataScadenza: '',
    pagata: true,
  });

  // Supporto permanente per decimali con virgola ',' e punto '.' senza disabilitare i tasti
  const [importoStr, setImportoStr] = useState<string>('');
  const [consumoStr, setConsumoStr] = useState<string>('');

  // Ripartizione Acqua & Gas (v5.01)
  const [metodoRipartizione, setMetodoRipartizione] = useState<'giorni' | 'consumi'>('giorni');
  const [letturaInizialeStr, setLetturaInizialeStr] = useState<string>('');
  const [letturaFinaleStr, setLetturaFinaleStr] = useState<string>('');
  const [costoUnitarioStr, setCostoUnitarioStr] = useState<string>('');
  const [isManualCostoUnitario, setIsManualCostoUnitario] = useState<boolean>(false);

  // Letture fasce A1, A2, A3 con foto
  const [lettureFasce, setLettureFasce] = useState<LettureContatoriFasce>({
    inizialeA1: {},
    inizialeA2: {},
    inizialeA3: {},
    finaleA1: {},
    finaleA2: {},
    finaleA3: {},
  });

  const [allegati, setAllegati] = useState<ContrattoAllegato[]>([]);
  const [anteprimaAllegato, setAnteprimaAllegato] = useState<ContrattoAllegato | null>(null);
  const [anteprimaFotoContatore, setAnteprimaFotoContatore] = useState<{ url: string; nome: string; titolo: string } | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Hidden refs for 6 meter reading photos
  const photoInputRefs = {
    inizialeA1: useRef<HTMLInputElement>(null),
    inizialeA2: useRef<HTMLInputElement>(null),
    inizialeA3: useRef<HTMLInputElement>(null),
    finaleA1: useRef<HTMLInputElement>(null),
    finaleA2: useRef<HTMLInputElement>(null),
    finaleA3: useRef<HTMLInputElement>(null),
  };

  // Scelta esplicita Fotocamera vs Galleria per Cellulari (Requisito 2)
  const [activePhotoChooser, setActivePhotoChooser] = useState<{ key: keyof LettureContatoriFasce; label: string } | null>(null);
  const cameraMeterInputRef = useRef<HTMLInputElement>(null);
  const galleryMeterInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingSpesa) {
      const dest = editingSpesa.destinazioneSpesa || (editingSpesa.nonRipartibile ? 'proprietario_non_ripartibile' : 'inquilino');
      const isOwner = dest === 'proprietario_non_ripartibile';
      setFormData({
        ...editingSpesa,
        destinazioneSpesa: dest,
        nonRipartibile: isOwner,
        inquilinoNome: isOwner ? 'PROPRIETARIO' : (editingSpesa.inquilinoNome === 'PROPRIETARIO' ? undefined : editingSpesa.inquilinoNome),
      });
      setImportoStr(editingSpesa.importoTotale !== undefined ? String(editingSpesa.importoTotale).replace('.', ',') : '0');
      setConsumoStr(editingSpesa.consumoAcquaLuce !== undefined ? String(editingSpesa.consumoAcquaLuce) : '');
      const origAllegati = editingSpesa.allegati || [];
      setAllegati(origAllegati);
      if (origAllegati.length > 0) {
        Promise.all(origAllegati.map(rehydrateAttachment)).then(rehydrated => {
          setAllegati(rehydrated);
        });
      }
      const initialFasce: LettureContatoriFasce = editingSpesa.lettureFasce || {
        inizialeA1: {},
        inizialeA2: {},
        inizialeA3: {},
        finaleA1: {},
        finaleA2: {},
        finaleA3: {},
      };
      setLettureFasce(initialFasce);

      // Re-idratazione asincrona foto contatori se fotoUrl è mancante o è un vecchio blob: URL
      const fasceKeys: (keyof LettureContatoriFasce)[] = ['inizialeA1', 'finaleA1', 'inizialeA2', 'finaleA2', 'inizialeA3', 'finaleA3'];
      fasceKeys.forEach(async (fKey) => {
        const item = initialFasce[fKey];
        if (item && item.fotoId && (!item.fotoUrl || item.fotoUrl.startsWith('blob:'))) {
          try {
            const blob = await getFileBlobFromIndexedDB(item.fotoId);
            if (blob && blob.size > 0) {
              const dUrl = await blobToDataURL(blob);
              setLettureFasce(prev => {
                if (prev[fKey]?.fotoUrl?.startsWith('data:')) return prev;
                return {
                  ...prev,
                  [fKey]: {
                    ...prev[fKey],
                    fotoUrl: dUrl,
                  }
                };
              });
            }
          } catch {}
        }
      });
      setMetodoRipartizione(editingSpesa.metodoRipartizione || 'giorni');
      
      const inVal = editingSpesa.letturaIniziale !== undefined 
        ? String(editingSpesa.letturaIniziale).replace('.', ',') 
        : (editingSpesa.lettureFasce?.inizialeA1?.valore !== undefined ? String(editingSpesa.lettureFasce.inizialeA1.valore).replace('.', ',') : '');
      setLetturaInizialeStr(inVal);

      const finVal = editingSpesa.letturaFinale !== undefined 
        ? String(editingSpesa.letturaFinale).replace('.', ',') 
        : (editingSpesa.lettureFasce?.finaleA1?.valore !== undefined ? String(editingSpesa.lettureFasce.finaleA1.valore).replace('.', ',') : '');
      setLetturaFinaleStr(finVal);

      const defaultUnit = editingSpesa.tipoUtenza === 'GAS' ? '1,05' : '2,20';
      setCostoUnitarioStr(editingSpesa.costoUnitario !== undefined ? String(editingSpesa.costoUnitario).replace('.', ',') : defaultUnit);
      setIsManualCostoUnitario(editingSpesa.costoUnitario !== undefined);
    } else {
      setFormData({
        id: generateUUID(),
        numeroBolletta: '',
        immobile: defaultImmobile && defaultImmobile !== 'TUTTI' ? defaultImmobile : '',
        tipoUtenza: '' as TipoUtenza,
        destinazioneSpesa: 'inquilino',
        nonRipartibile: false,
        fornitore: '',
        emessa: '',
        periodoDa: '',
        periodoA: '',
        importoTotale: 0,
        note: '',
        dataScadenza: '',
        pagata: true,
      });
      setImportoStr('');
      setConsumoStr('');
      setAllegati([]);
      setLettureFasce({
        inizialeA1: {},
        inizialeA2: {},
        inizialeA3: {},
        finaleA1: {},
        finaleA2: {},
        finaleA3: {},
      });
      setMetodoRipartizione('giorni');
      setLetturaInizialeStr('');
      setLetturaFinaleStr('');
      setCostoUnitarioStr('');
      setIsManualCostoUnitario(false);
    }
  }, [editingSpesa, defaultImmobile, immobili, isOpen]);

  if (!isOpen) return null;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const fileId = generateUUID();
        const processed = await processFileForIndexedDB(file, fileId);
        const isPdf = processed.tipo === 'pdf' || processed.tipo === 'application/pdf';
        const isImg = processed.tipo === 'image' || processed.tipo.startsWith('image/');

        const item: ContrattoAllegato = {
          id: fileId,
          fileId: fileId,
          nome: processed.nome,
          tipo: isPdf ? 'pdf' : (isImg ? 'image' : 'file'),
          dimensione: processed.dimensione,
          dataCaricamento: processed.dataCaricamento || new Date().toLocaleDateString('it-IT'),
          syncStatus: 'synced',
        };
        setAllegati(prev => [...prev, item]);
      } catch (err: any) {
        alert(err.message || 'Errore durante l\'elaborazione dell\'allegato.');
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePhotoChooserFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activePhotoChooser) return;
    handleMeterPhotoSelected(activePhotoChooser.key, e);
    setActivePhotoChooser(null);
  };

  const handleProcessMeterFile = async (
    key: keyof LettureContatoriFasce,
    file: File
  ) => {
    try {
      const processed = await processFileForIndexedDB(file);
      // Salva persistentemente la stringa Base64 dataUrl direttamente nel record per renderla immune a riavvii e sync
      setLettureFasce(prev => ({
        ...prev,
        [key]: {
          ...prev[key],
          fotoUrl: processed.dataUrl,
          fotoId: processed.id,
          fotoNome: processed.nome,
        }
      }));
    } catch (err: any) {
      alert(err.message || 'Errore elaborazione foto contatore.');
    }
  };

  const handleMeterPhotoSelected = async (
    key: keyof LettureContatoriFasce,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleProcessMeterFile(key, file);

    if (e.target) {
      e.target.value = '';
    }
  };

  const handleRemoveMeterPhoto = (key: keyof LettureContatoriFasce) => {
    setLettureFasce(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        fotoUrl: undefined,
        fotoNome: undefined,
      }
    }));
  };

  // Calcolo automatico Prezzo Unitario (€/m³ o €/Smc) = Importo Totale / Consumo Fattura
  const calculateAutoCostoUnitario = (
    currentImpStr: string,
    currentConsStr: string,
    curLetturaIniz: string,
    curLetturaFin: string,
    force = false
  ) => {
    if (formData.tipoUtenza !== 'ACQUA' && formData.tipoUtenza !== 'GAS') return;
    if (isManualCostoUnitario && !force) return;

    const imp = parseFloat(currentImpStr.replace(',', '.'));
    if (isNaN(imp) || imp <= 0) return;

    let con = parseFloat(currentConsStr.replace(',', '.').replace(/[^0-9.]/g, ''));
    if (isNaN(con) || con <= 0) {
      const inNum = parseFloat(curLetturaIniz.replace(',', '.'));
      const finNum = parseFloat(curLetturaFin.replace(',', '.'));
      if (!isNaN(inNum) && !isNaN(finNum) && finNum > inNum) {
        con = Math.round((finNum - inNum) * 100) / 100;
      }
    }

    if (!isNaN(con) && con > 0) {
      const unit = imp / con;
      const rounded = Math.round(unit * 10000) / 10000;
      setCostoUnitarioStr(String(rounded).replace('.', ','));
    }
  };

  const handleImportoChange = (valStr: string) => {
    let clean = valStr.replace(/[^0-9.,]/g, '');
    const firstSepIndex = clean.search(/[,.]/);
    if (firstSepIndex !== -1) {
      const sep = clean[firstSepIndex];
      const before = clean.substring(0, firstSepIndex);
      const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
      clean = before + sep + after;
    }
    setImportoStr(clean);
    const num = parseFloat(clean.replace(',', '.'));
    setFormData(prev => ({
      ...prev,
      importoTotale: isNaN(num) ? 0 : num,
    }));
    calculateAutoCostoUnitario(clean, consumoStr, letturaInizialeStr, letturaFinaleStr);
  };

  const handleConsumoChange = (valStr: string) => {
    setConsumoStr(valStr);
    setFormData(prev => ({
      ...prev,
      consumoAcquaLuce: valStr,
    }));
    calculateAutoCostoUnitario(importoStr, valStr, letturaInizialeStr, letturaFinaleStr);
  };

  const handleMeterValoreChange = (key: keyof LettureContatoriFasce, valStr: string) => {
    let clean = valStr.replace(/[^0-9.,]/g, '');
    const firstSepIndex = clean.search(/[,.]/);
    if (firstSepIndex !== -1) {
      const sep = clean[firstSepIndex];
      const before = clean.substring(0, firstSepIndex);
      const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
      clean = before + sep + after;
    }
    const num = clean === '' ? undefined : parseFloat(clean.replace(',', '.'));
    setLettureFasce(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        valore: isNaN(num as number) ? undefined : num,
        valoreStr: clean,
      }
    }));
  };

  const handleVolumetricChange = (tipo: 'iniziale' | 'finale', valStr: string) => {
    let clean = valStr.replace(/[^0-9.,]/g, '');
    const firstSepIndex = clean.search(/[,.]/);
    if (firstSepIndex !== -1) {
      const sep = clean[firstSepIndex];
      const before = clean.substring(0, firstSepIndex);
      const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
      clean = before + sep + after;
    }
    const num = clean === '' ? undefined : parseFloat(clean.replace(',', '.'));
    if (tipo === 'iniziale') {
      setLetturaInizialeStr(clean);
      setLettureFasce(prev => ({
        ...prev,
        inizialeA1: {
          ...prev.inizialeA1,
          valore: isNaN(num as number) ? undefined : num,
          valoreStr: clean,
        }
      }));
      calculateAutoCostoUnitario(importoStr, consumoStr, clean, letturaFinaleStr);
    } else {
      setLetturaFinaleStr(clean);
      setLettureFasce(prev => ({
        ...prev,
        finaleA1: {
          ...prev.finaleA1,
          valore: isNaN(num as number) ? undefined : num,
          valoreStr: clean,
        }
      }));
      calculateAutoCostoUnitario(importoStr, consumoStr, letturaInizialeStr, clean);
    }
  };

  const handleCostoUnitarioChange = (valStr: string) => {
    let clean = valStr.replace(/[^0-9.,]/g, '');
    const firstSepIndex = clean.search(/[,.]/);
    if (firstSepIndex !== -1) {
      const sep = clean[firstSepIndex];
      const before = clean.substring(0, firstSepIndex);
      const after = clean.substring(firstSepIndex + 1).replace(/[,.]/g, '');
      clean = before + sep + after;
    }
    setCostoUnitarioStr(clean);
    setIsManualCostoUnitario(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalImporto = parseFloat(importoStr.replace(',', '.')) || Number(formData.importoTotale) || 0;
    if (!formData.numeroBolletta || !formData.immobile || !formData.periodoDa || !formData.periodoA) {
      showToast('Compila tutti i campi obbligatori contrassegnati con *.', 'warning');
      return;
    }
    const emissioneValue = formData.emessa?.trim() || formData.dataEmissione?.trim() || formData.periodoA?.trim();

    const letInizNum = letturaInizialeStr !== '' ? parseFloat(letturaInizialeStr.replace(',', '.')) : undefined;
    const letFinNum = letturaFinaleStr !== '' ? parseFloat(letturaFinaleStr.replace(',', '.')) : undefined;
    const costoUnitNum = costoUnitarioStr !== '' ? parseFloat(costoUnitarioStr.replace(',', '.')) : undefined;

    let calcConsumo: number | undefined = undefined;
    if (letInizNum !== undefined && letFinNum !== undefined && !isNaN(letInizNum) && !isNaN(letFinNum)) {
      calcConsumo = Math.max(0, Math.round((letFinNum - letInizNum) * 100) / 100);
    }

    const updatedLettureFasce: LettureContatoriFasce = {
      ...lettureFasce,
    };
    if (formData.tipoUtenza === 'ACQUA' || formData.tipoUtenza === 'GAS') {
      if (letInizNum !== undefined && !isNaN(letInizNum)) {
        updatedLettureFasce.inizialeA1 = {
          ...updatedLettureFasce.inizialeA1,
          valore: letInizNum,
        };
      }
      if (letFinNum !== undefined && !isNaN(letFinNum)) {
        updatedLettureFasce.finaleA1 = {
          ...updatedLettureFasce.finaleA1,
          valore: letFinNum,
        };
      }
    }

    // Preservazione foto contatori pre-esistenti se non esplicitamente sostituite
    if (editingSpesa?.lettureFasce) {
      const fasceKeys: (keyof LettureContatoriFasce)[] = ['inizialeA1', 'finaleA1', 'inizialeA2', 'finaleA2', 'inizialeA3', 'finaleA3'];
      fasceKeys.forEach((fKey) => {
        const prevItem = editingSpesa.lettureFasce?.[fKey];
        const currentItem = updatedLettureFasce[fKey];
        if (prevItem?.fotoUrl && (!currentItem?.fotoUrl || currentItem.fotoUrl === '')) {
          updatedLettureFasce[fKey] = {
            ...currentItem,
            fotoUrl: prevItem.fotoUrl,
            fotoNome: prevItem.fotoNome,
            fotoId: prevItem.fotoId,
          };
        }
      });
    }

    const immObj = immobili.find(i => matchesImmobile(i.codice, formData.immobile || ''));
    const isPropNonRipartibile = formData.destinazioneSpesa === 'proprietario_non_ripartibile';

    const preservedAllegati = await validateAndPreserveAttachments(allegati, editingSpesa?.allegati);

    const payload: SpesaBolletta = {
      id: formData.id || generateUUID(),
      numeroBolletta: formData.numeroBolletta.trim(),
      immobile: formData.immobile.trim(),
      tipoUtenza: (formData.tipoUtenza || 'LUCE') as TipoUtenza,
      destinazioneSpesa: isPropNonRipartibile ? 'proprietario_non_ripartibile' : 'inquilino',
      nonRipartibile: isPropNonRipartibile,
      proprietarioId: isPropNonRipartibile ? (formData.proprietarioId || immObj?.proprietarioId) : formData.proprietarioId,
      fornitore: (formData.fornitore || 'Fornitore Utenza').trim(),
      emessa: emissioneValue,
      dataEmissione: emissioneValue,
      periodoDa: formData.periodoDa.trim(),
      periodoA: formData.periodoA.trim(),
      importoTotale: finalImporto,
      consumoAcquaLuce: (calcConsumo !== undefined && (formData.tipoUtenza === 'ACQUA' || formData.tipoUtenza === 'GAS') ? String(calcConsumo) : consumoStr.trim()) || undefined,
      contrattoId: formData.contrattoId,
      contract_id: formData.contrattoId,
      inquilinoId: formData.inquilinoId,
      tenant_id: formData.inquilinoId,
      inquilinoNome: formData.inquilinoNome,
      lettureFasce: updatedLettureFasce,
      allegati: preservedAllegati,
      note: formData.note?.trim(),
      dataScadenza: formData.dataScadenza?.trim(),
      pagata: formData.pagata ?? true,
      metodoRipartizione: (formData.tipoUtenza === 'ACQUA' || formData.tipoUtenza === 'GAS') ? metodoRipartizione : 'giorni',
      costoUnitario: costoUnitNum,
      letturaIniziale: letInizNum,
      letturaFinale: letFinNum,
      consumoCalcolato: calcConsumo,
    };

    const cleanPayload = sanitizeEntityDeep(payload);
    onSave(cleanPayload);
    showToast('Bolletta salvata correttamente', 'success');
    onClose();
  };

  // Helper render for single meter reading field + photo button
  const renderFasciaInput = (
    key: keyof LettureContatoriFasce,
    label: string,
    placeholder: string
  ) => {
    const item: LetturaFasciaDettaglio = lettureFasce[key] || {};
    return (
      <div className="space-y-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
        <label className="block text-slate-900 dark:text-white font-bold text-[11px]">
          Fascia {label}
        </label>
        <input
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={(item as any).valoreStr !== undefined ? (item as any).valoreStr : (item.valore !== undefined ? String(item.valore) : '')}
          onChange={(e) => handleMeterValoreChange(key, e.target.value)}
          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-[#06b6d4]"
        />

        {/* Input File nascosto per la foto (libera scelta tra Fotocamera e Galleria) */}
        <input
          ref={photoInputRefs[key]}
          type="file"
          accept="image/*"
          onChange={(e) => handleMeterPhotoSelected(key, e)}
          className="hidden"
        />

        {/* Pulsante / Anteprima Foto Contatore con Scelta Fotocamera vs Galleria */}
        {!item.fotoUrl ? (
          <button
            type="button"
            onClick={() => setActivePhotoChooser({ key, label })}
            className="w-full py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
          >
            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Foto {label}</span>
          </button>
        ) : (
          <div className="flex items-center justify-between p-1.5 rounded-lg bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
            <div 
              onClick={() => setAnteprimaFotoContatore({ url: item.fotoUrl!, nome: item.fotoNome || `Contatore ${label}`, titolo: `Lettura ${label}` })}
              className="flex items-center gap-1.5 cursor-pointer min-w-0"
              title="Clicca per ingrandire foto"
            >
              <img src={item.fotoUrl} alt={label} className="w-5 h-5 rounded object-cover border border-cyan-400" />
              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[70px]">Foto OK</span>
            </div>
            <button
              type="button"
              onClick={() => handleRemoveMeterPhoto(key)}
              className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400 cursor-pointer"
              title="Rimuovi foto"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="modal-overlay-responsive">
      <div className="modal-container-responsive">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {editingSpesa ? 'Modifica Spesa / Bolletta' : 'Registra Nuova Bolletta'}
              </h3>
              <InfoButton 
                title={editingSpesa ? 'Modifica Bolletta' : 'Registra Bolletta'}
                text="Letture contatori fasce A1, A2, A3 con foto, ripartizione e allegati fattura."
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

        <form onSubmit={handleSubmit} className="mt-4 flex-1 overflow-y-auto pr-1 text-xs space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            
            {/* COLONNA SINISTRA: DATI PRINCIPALI & ECONOMICI */}
            <div className="space-y-4">
              
              {/* 1. N° Fattura & Fornitore */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    N° Fattura / Bolletta *
                  </label>
                  <input
                    type="text"
                    placeholder="es. 40, 39, BOL-2024-001"
                    value={formData.numeroBolletta || ''}
                    onChange={(e) => setFormData({ ...formData, numeroBolletta: e.target.value })}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Fornitore / Gestore *
                  </label>
                  <input
                    type="text"
                    placeholder="es. Enel, Sorical, Comune..."
                    value={formData.fornitore || ''}
                    onChange={(e) => setFormData({ ...formData, fornitore: e.target.value })}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              {/* 1-BIS: Destinazione Spesa: INQUILINO (STANDARD) vs PROPRIETARIO / NON RIPARTIBILE */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-900 dark:text-white font-bold text-xs flex items-center gap-1.5">
                    <span>Destinazione della Spesa *</span>
                    <InfoButton 
                      title="Destinazione Spesa" 
                      text="Inquilino: la bolletta viene ripartita secondo i criteri contrattuali e inserita nell'estratto conto/ricevute. Proprietario / Non Ripartibile: spesa a carico esclusivo della proprietà senza addebito agli inquilini." 
                    />
                  </label>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg border ${
                    formData.destinazioneSpesa === 'proprietario_non_ripartibile'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/50'
                      : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/50'
                  }`}>
                    {formData.destinazioneSpesa === 'proprietario_non_ripartibile' ? 'Proprietario (Non Ripartibile)' : 'Inquilino (Ripartibile)'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(prev => {
                        const imm = prev.immobile;
                        const targetImm = immobili.find(i => imm && (i.codice === imm || matchesImmobile(i.codice, imm) || matchesImmobile(i.nome, imm)));
                        const matched = effectiveContratti.find(c => imm && (matchesImmobile(c.immobile, imm) || (targetImm && (matchesImmobile(c.immobile, targetImm.codice) || matchesImmobile(c.immobile, targetImm.nome)))));
                        const matchedInq = effectiveInquilini.find(i => imm && (matchesImmobile(i.immobile, imm) || (targetImm && (matchesImmobile(i.immobile, targetImm.codice) || matchesImmobile(i.immobile, targetImm.nome)))));
                        const cleanInq = (prev.inquilinoNome && prev.inquilinoNome !== 'PROPRIETARIO') 
                          ? prev.inquilinoNome 
                          : (matched?.inquilinoNome || matchedInq?.nome || undefined);
                        return {
                          ...prev,
                          destinazioneSpesa: 'inquilino',
                          nonRipartibile: false,
                          proprietarioId: undefined,
                          inquilinoNome: cleanInq,
                          contrattoId: (prev.contrattoId && prev.contrattoId !== 'PROPRIETARIO') ? prev.contrattoId : (matched?.id || undefined),
                          contract_id: (prev.contract_id && prev.contract_id !== 'PROPRIETARIO') ? prev.contract_id : (matched?.contract_id || matched?.id || undefined),
                          inquilinoId: (prev.inquilinoId && prev.inquilinoId !== 'PROPRIETARIO') ? prev.inquilinoId : (matched?.inquilinoId || matchedInq?.id || undefined),
                          tenant_id: (prev.tenant_id && prev.tenant_id !== 'PROPRIETARIO') ? prev.tenant_id : (matched?.inquilinoId || matchedInq?.id || undefined),
                        };
                      });
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      formData.destinazioneSpesa !== 'proprietario_non_ripartibile'
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/40 border-2 border-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-2 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span>👤 Inquilino</span>
                    <span className="text-[10px] opacity-80">(Standard)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const immObj = immobili.find(i => matchesImmobile(i.codice, formData.immobile || ''));
                      setFormData(prev => ({
                        ...prev,
                        destinazioneSpesa: 'proprietario_non_ripartibile',
                        nonRipartibile: true,
                        proprietarioId: immObj?.proprietarioId || prev.proprietarioId,
                        inquilinoNome: 'PROPRIETARIO',
                        contract_id: undefined,
                        contrattoId: undefined,
                        inquilinoId: undefined,
                        tenant_id: undefined,
                      }));
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      formData.destinazioneSpesa === 'proprietario_non_ripartibile'
                        ? 'bg-amber-600 text-white shadow-md shadow-amber-500/15 dark:shadow-amber-950/40 border-2 border-amber-400'
                        : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border-2 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span>🏛️ Proprietario</span>
                    <span className="text-[10px] opacity-80">(Non Ripartibile)</span>
                  </button>
                </div>

                {formData.destinazioneSpesa === 'proprietario_non_ripartibile' && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-200/90 leading-tight bg-amber-50/90 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-300 dark:border-amber-800/50 mt-1">
                    ℹ️ Questa spesa viene registrata nell'archivio dedicato del proprietario e <strong>non influenza</strong> né addebita alcuna quota agli inquilini o nelle ricevute di fitto.
                  </p>
                )}
              </div>

              {/* 2. Immobile & Tipo Spesa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Immobile di Riferimento *
                  </label>
                  <select
                    value={formData.immobile}
                    onChange={(e) => {
                      const imm = e.target.value;
                      const targetImm = immobili.find(i => imm && (i.codice === imm || matchesImmobile(i.codice, imm) || matchesImmobile(i.nome, imm)));
                      const matched = effectiveContratti.find(c => imm && (matchesImmobile(c.immobile, imm) || (targetImm && (matchesImmobile(c.immobile, targetImm.codice) || matchesImmobile(c.immobile, targetImm.nome)))));
                      const matchedInq = effectiveInquilini.find(i => imm && (matchesImmobile(i.immobile, imm) || (targetImm && (matchesImmobile(i.immobile, targetImm.codice) || matchesImmobile(i.immobile, targetImm.nome)))));
                      setFormData(prev => {
                        const isOwner = prev.destinazioneSpesa === 'proprietario_non_ripartibile';
                        return {
                          ...prev,
                          immobile: imm,
                          contrattoId: isOwner ? undefined : (matched?.id || undefined),
                          contract_id: isOwner ? undefined : (matched?.contract_id || matched?.id || undefined),
                          inquilinoId: isOwner ? undefined : (matched?.inquilinoId || matchedInq?.id || undefined),
                          tenant_id: isOwner ? undefined : (matched?.inquilinoId || matchedInq?.id || undefined),
                          inquilinoNome: isOwner 
                            ? 'PROPRIETARIO' 
                            : (matched?.inquilinoNome || matchedInq?.nome || (prev.inquilinoNome !== 'PROPRIETARIO' ? prev.inquilinoNome : undefined)),
                        };
                      });
                    }}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-indigo-700 dark:text-indigo-300 font-bold focus:outline-none focus:border-indigo-500 font-mono"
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
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Tipo Spesa / Utenza *
                  </label>
                  <select
                    value={formData.tipoUtenza}
                    onChange={(e) => {
                      const nu = e.target.value as TipoUtenza;
                      setFormData({ ...formData, tipoUtenza: nu });
                      if (nu === 'ACQUA' || nu === 'GAS') {
                        calculateAutoCostoUnitario(importoStr, consumoStr, letturaInizialeStr, letturaFinaleStr);
                      }
                    }}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-indigo-500"
                    required
                  >
                    <option value="">-- Seleziona Tipo Utenza --</option>
                    <option value="LUCE">LUCE (Energia Elettrica)</option>
                    <option value="ACQUA">ACQUA (Servizio Idrico)</option>
                    <option value="GAS">GAS / Metano</option>
                    <option value="TARI">TARI (Tassa Rifiuti)</option>
                  </select>
                </div>
              </div>

              {/* 3. Contratto Associato & Inquilino (Sblocco Reale & Auto-Matching con Anagrafica Inquilini) */}
              {(() => {
                const targetImmObj = immobili.find(i => 
                  formData.immobile && (
                    i.codice === formData.immobile || 
                    i.id === formData.immobile || 
                    matchesImmobile(i.codice, formData.immobile) || 
                    matchesImmobile(i.nome, formData.immobile)
                  )
                );

                let availableContratti = effectiveContratti.filter(c => {
                  if (!formData.immobile) return true;
                  if (matchesImmobile(c.immobile, formData.immobile)) return true;
                  if (targetImmObj) {
                    if (matchesImmobile(c.immobile, targetImmObj.codice) || matchesImmobile(c.immobile, targetImmObj.nome)) return true;
                    if (c.immobile === targetImmObj.id || (c as any).immobileId === targetImmObj.id) return true;
                  }
                  return false;
                });

                let availableInquilini = effectiveInquilini.filter(i => {
                  if (!formData.immobile) return true;
                  if (matchesImmobile(i.immobile, formData.immobile)) return true;
                  if (targetImmObj) {
                    if (matchesImmobile(i.immobile, targetImmObj.codice) || matchesImmobile(i.immobile, targetImmObj.nome)) return true;
                    if (i.immobile === targetImmObj.id) return true;
                  }
                  if (availableContratti.some(c => c.inquilinoId === i.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === i.nome.trim().toLowerCase()))) {
                    return true;
                  }
                  return false;
                });

                // Fallback totale se nessun record risponde al codice esatto dell'immobile, per garantire che l'elenco non sia mai vuoto
                if (availableContratti.length === 0 && effectiveContratti.length > 0) {
                  availableContratti = effectiveContratti;
                }
                if (availableInquilini.length === 0 && effectiveInquilini.length > 0) {
                  availableInquilini = effectiveInquilini;
                }

                // Cerca corrispondenza su contratti
                const selectedContract = availableContratti.find(c => 
                  (formData.contrattoId && (c.id === formData.contrattoId || c.contract_id === formData.contrattoId)) ||
                  (formData.contract_id && (c.contract_id === formData.contract_id || c.id === formData.contract_id)) ||
                  (formData.inquilinoId && c.inquilinoId === formData.inquilinoId) ||
                  (formData.inquilinoNome && formData.inquilinoNome !== 'PROPRIETARIO' && c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === formData.inquilinoNome.trim().toLowerCase())
                );

                // Cerca corrispondenza su inquilini
                const selectedInq = availableInquilini.find(i => 
                  (formData.inquilinoId && i.id === formData.inquilinoId) ||
                  (formData.inquilinoNome && formData.inquilinoNome !== 'PROPRIETARIO' && i.nome && i.nome.trim().toLowerCase() === formData.inquilinoNome.trim().toLowerCase())
                );

                const currentSelectValue = formData.destinazioneSpesa === 'proprietario_non_ripartibile'
                  ? ''
                  : (selectedContract?.id || selectedInq?.id || formData.contrattoId || formData.contract_id || formData.inquilinoId || '');

                const isLocked = formData.destinazioneSpesa === 'proprietario_non_ripartibile';

                return (
                  <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800/80 space-y-1.5">
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-between">
                      <span>Contratto Associato & Ripartizione Conduttore</span>
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">
                        {isLocked ? 'Spesa Proprietario (Disattivato)' : `Disponibili: ${availableContratti.length} Contratti / ${availableInquilini.length} Inquilini`}
                      </span>
                    </label>
                    <select
                      disabled={isLocked}
                      value={currentSelectValue}
                      onChange={(e) => {
                        const selectedVal = e.target.value;
                        if (!selectedVal) {
                          setFormData(prev => ({
                            ...prev,
                            destinazioneSpesa: 'inquilino',
                            nonRipartibile: false,
                            contrattoId: undefined,
                            contract_id: undefined,
                            inquilinoId: undefined,
                            tenant_id: undefined,
                            inquilinoNome: undefined,
                          }));
                          return;
                        }

                        // Corrispondenza con contratto
                        const matched = effectiveContratti.find(c => c.id === selectedVal || c.contract_id === selectedVal);
                        if (matched) {
                          setFormData(prev => ({
                            ...prev,
                            destinazioneSpesa: 'inquilino',
                            nonRipartibile: false,
                            contrattoId: matched.id,
                            contract_id: matched.contract_id || matched.id,
                            inquilinoId: matched.inquilinoId,
                            tenant_id: matched.inquilinoId,
                            inquilinoNome: matched.inquilinoNome,
                          }));
                          return;
                        }

                        // Corrispondenza con inquilino diretto
                        const matchedInq = effectiveInquilini.find(i => i.id === selectedVal || i.nome.trim().toLowerCase() === selectedVal.trim().toLowerCase());
                        if (matchedInq) {
                          const relatedContract = effectiveContratti.find(c => 
                            (c.inquilinoId === matchedInq.id || (c.inquilinoNome && c.inquilinoNome.trim().toLowerCase() === matchedInq.nome.trim().toLowerCase())) &&
                            (!formData.immobile || matchesImmobile(c.immobile, formData.immobile))
                          );
                          setFormData(prev => ({
                            ...prev,
                            destinazioneSpesa: 'inquilino',
                            nonRipartibile: false,
                            contrattoId: relatedContract?.id || undefined,
                            contract_id: relatedContract?.contract_id || relatedContract?.id || undefined,
                            inquilinoId: matchedInq.id,
                            tenant_id: matchedInq.id,
                            inquilinoNome: matchedInq.nome,
                          }));
                        }
                      }}
                      className={`w-full border rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500 transition ${
                        isLocked
                          ? 'bg-white/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-850 text-slate-500 cursor-not-allowed opacity-60'
                          : 'bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700/60 text-indigo-800 dark:text-indigo-200 cursor-pointer shadow-inner'
                      }`}
                    >
                      <option value="">
                        {isLocked 
                          ? '-- Non applicabile: spesa a carico del Proprietario --' 
                          : '-- Seleziona Contratto o Conduttore dell\'Immobile --'}
                      </option>

                      {/* 1. Contratti di Locazione */}
                      {availableContratti.length > 0 && (
                        <optgroup label="📋 Contratti di Locazione dell'Immobile">
                          {availableContratti.map(c => {
                            const isTechId = Boolean((c.contract_id && c.contract_id.startsWith('contratto-')) || (c.id && c.id.startsWith('contratto-')));
                            const displayLabel = (!isTechId && c.contract_id) 
                              ? c.contract_id 
                              : `Contratto Locazione (${c.tipologia || 'Standard'})`;
                            return (
                              <option key={c.id} value={c.id}>
                                [{displayLabel}] [{c.immobile || 'Immobile'}] - {c.inquilinoNome} ({c.dataInizio || '—'} - {c.dataFineEffettiva || c.dataFineIniziale || 'in corso'})
                              </option>
                            );
                          })}
                        </optgroup>
                      )}

                      {/* 2. Anagrafica Inquilini Associati all'Immobile */}
                      {availableInquilini.length > 0 && (
                        <optgroup label="👤 Inquilini / Conduttori Associati">
                          {availableInquilini.map(i => (
                            <option key={i.id} value={i.id}>
                              👤 {i.nome} ({i.dataEntrata || '—'} - {i.dataUscita || 'in corso'}) [{i.immobile || 'Immobile'}]
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>

                    {isLocked ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-bold pt-0.5">
                        <span>🏛️ Conduttore associato: <strong>PROPRIETARIO (Non Ripartibile)</strong></span>
                      </p>
                    ) : (formData.inquilinoNome && formData.inquilinoNome !== 'PROPRIETARIO') ? (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-bold pt-0.5">
                        <span>✓ Conduttore associato: <strong>{formData.inquilinoNome}</strong></span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 italic pt-0.5">
                        Nessun conduttore associato: seleziona un inquilino o contratto dal menu per imputare la spesa.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* 4. Periodo di Fatturazione Da - A */}
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-850 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Periodo di Fatturazione (DD/MM/YYYY)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">Da (Inizio Periodo) *</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="01/01/2024"
                        value={formData.periodoDa || ''}
                        onChange={(e) => setFormData({ ...formData, periodoDa: e.target.value })}
                        className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                        required
                      />
                      <input
                        type="date"
                        value={toInputDateFormat(formData.periodoDa || '')}
                        onChange={(e) => setFormData({ ...formData, periodoDa: fromInputDateFormat(e.target.value) })}
                        className="w-10 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">A (Fine Periodo) *</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="29/02/2024"
                        value={formData.periodoA || ''}
                        onChange={(e) => setFormData({ ...formData, periodoA: e.target.value })}
                        className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                        required
                      />
                      <input
                        type="date"
                        value={toInputDateFormat(formData.periodoA || '')}
                        onChange={(e) => setFormData({ ...formData, periodoA: fromInputDateFormat(e.target.value) })}
                        className="w-10 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. IMPORTO TOTALE FATTURA (€) SUBITO SOTTO IL PERIODO */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 dark:from-emerald-950/40 via-slate-50 dark:via-slate-950 to-slate-100 dark:to-slate-950 border border-emerald-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 uppercase tracking-wide">
                    <Euro className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Importo Totale Fattura (€) *
                  </span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">virgola o punto</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="150,00"
                      value={importoStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => handleImportoChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border-2 border-emerald-500/50 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-mono font-black text-base focus:outline-none focus:border-emerald-400 shadow-inner"
                      required
                    />
                    <span className="absolute right-3 top-2.5 text-emerald-600 dark:text-emerald-400 font-bold text-base">€</span>
                  </div>

                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">
                      Consumo Fattura (opzionale)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="es. 380 kWh o 42,5 m³"
                      value={consumoStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => handleConsumoChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* 6. Data Emissione Bolletta / Fattura */}
              <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-amber-500/30 space-y-1.5">
                <label className="block text-amber-700 dark:text-amber-300 font-semibold mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    Data Emissione Bolletta / Fattura (DD/MM/YYYY) *
                  </span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 font-normal">Matching Ricevute</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="15/02/2024"
                    value={formData.emessa || ''}
                    onChange={(e) => setFormData({ ...formData, emessa: e.target.value })}
                    className="flex-1 bg-white dark:bg-slate-900 border border-amber-500/40 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-amber-400"
                    required
                  />
                  <input
                    type="date"
                    value={toInputDateFormat(formData.emessa || '')}
                    onChange={(e) => setFormData({ ...formData, emessa: fromInputDateFormat(e.target.value) })}
                    className="w-10 bg-slate-100 dark:bg-slate-800 border border-amber-500/40 rounded-xl px-1 py-1 text-amber-700 dark:text-amber-300 cursor-pointer"
                    title="Seleziona data di emissione dal calendario"
                  />
                </div>
              </div>

              {/* 7. Data Scadenza & Bolletta già Pagata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-850">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 text-[11px]">
                    Data Scadenza Pagamento
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="20/03/2024"
                      value={formData.dataScadenza || ''}
                      onChange={(e) => setFormData({ ...formData, dataScadenza: e.target.value })}
                      className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-indigo-500"
                    />
                    <input
                      type="date"
                      value={toInputDateFormat(formData.dataScadenza || '')}
                      onChange={(e) => setFormData({ ...formData, dataScadenza: fromInputDateFormat(e.target.value) })}
                      className="w-8 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center pt-4">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-800 dark:text-slate-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={formData.pagata ?? true}
                      onChange={(e) => setFormData({ ...formData, pagata: e.target.checked })}
                      className="w-4 h-4 accent-emerald-500 cursor-pointer"
                    />
                    <span>Bolletta già Pagata</span>
                  </label>
                </div>
              </div>

              {/* 8. Note e Causale */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 text-[11px]">Note e Causale</label>
                <input
                  type="text"
                  placeholder="es. Bimestre Gen-Feb 2024, conguaglio..."
                  value={formData.note || ''}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                />
              </div>

              {/* 9. ALLEGATI (Fotocamera / Galleria / Documenti Multi-formato) NELLA COLONNA SINISTRA */}
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <UnifiedFileUploader
                  allegati={allegati}
                  onAllegatiChange={setAllegati}
                  label="Allegati Bolletta / Fattura (PDF, Word, Excel, Immagini)"
                  subtitle="Carica fattura PDF o scansioni fotografiche con fotocamera/galleria"
                  entityPrefix="spesa"
                />
              </div>

            </div>

            {/* COLONNA DESTRA: RILEVAZIONI SPECIFICHE PER TIPOLOGIA */}
            <div className="space-y-4">

              {/* SEZIONE LUCE: Box fasce A1, A2, A3 con Foto */}
              {formData.tipoUtenza === 'LUCE' && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-100 dark:from-slate-950 via-white dark:via-slate-900 to-indigo-50/80 dark:to-indigo-950/40 border border-indigo-300 dark:border-indigo-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Rilevazione Fasce Contatore Elettrico (A1, A2, A3) con Foto
                    </span>
                    <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-mono">Energia Elettrica</span>
                  </div>

                  {/* 1. LETTURA INIZIALE */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 block">
                      1. Lettura Iniziale (Inizio periodo):
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {renderFasciaInput('inizialeA1', 'A1', 'es. 1450')}
                      {renderFasciaInput('inizialeA2', 'A2', 'es. 920')}
                      {renderFasciaInput('inizialeA3', 'A3', 'es. 610')}
                    </div>
                  </div>

                  {/* 2. LETTURA FINALE */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 block">
                      2. Lettura Finale (Fine periodo):
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {renderFasciaInput('finaleA1', 'A1', 'es. 1650')}
                      {renderFasciaInput('finaleA2', 'A2', 'es. 1040')}
                      {renderFasciaInput('finaleA3', 'A3', 'es. 730')}
                    </div>
                  </div>
                </div>
              )}

              {/* SEZIONE ACQUA O GAS: Box contatore volumetrico + Toggle Scelta Ripartizione */}
              {(formData.tipoUtenza === 'ACQUA' || formData.tipoUtenza === 'GAS') && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-b from-slate-100 dark:from-slate-950 via-white dark:via-slate-900 to-slate-100 dark:to-slate-950 border border-sky-300 dark:border-sky-900/50 space-y-4 shadow-lg">
                  {/* Intestazione */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      {formData.tipoUtenza === 'ACQUA' ? <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400" /> : <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
                      <span>Rilevazione Contatore {formData.tipoUtenza === 'ACQUA' ? 'Idrico (Acqua)' : 'Gas Metano'} & Modalità</span>
                    </span>
                    <span className="text-[10px] text-sky-700 dark:text-sky-300 font-mono font-semibold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950 border border-sky-300 dark:border-sky-800/50">
                      {formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'}
                    </span>
                  </div>

                  {/* TOGGLE / SELETTORE SCELTA RIPARTIZIONE (GIORNI VS CONSUMI) */}
                  <div className="space-y-2">
                    <label className="block text-slate-800 dark:text-slate-200 font-bold text-xs">
                      Modalità di Ripartizione Spesa al Conduttore:
                    </label>

                    <div className="grid grid-cols-1 gap-2">
                      {/* Opzione 1: Giorni effettivi [DEFAULT] */}
                      <label 
                        onClick={() => setMetodoRipartizione('giorni')}
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                          metodoRipartizione === 'giorni'
                            ? 'bg-indigo-50/90 dark:bg-indigo-950/70 border-indigo-500 ring-1 ring-indigo-500/50 shadow-sm'
                            : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="metodoRipartizione"
                          value="giorni"
                          checked={metodoRipartizione === 'giorni'}
                          onChange={() => setMetodoRipartizione('giorni')}
                          className="mt-0.5 accent-indigo-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 dark:text-white text-xs">
                              Opzione 1 [DEFAULT]: Ripartizione Proporzionale per Periodo (Giorni effettivi)
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100/80 dark:bg-indigo-900/80 text-indigo-800 dark:text-indigo-200 uppercase font-mono">
                              Default
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1">
                            Formula: <code className="text-indigo-700 dark:text-indigo-300 font-mono">(Totale Fattura / Giorni Totali Bolletta) × Giorni Locazione</code>
                          </p>
                          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Identica alla regola TARI. Le letture contatore sottostanti vengono registrate per monitoraggio e storico.
                          </p>
                        </div>
                      </label>

                      {/* Opzione 2: Consumi Effettivi (Letture Contatore) */}
                      <label 
                        onClick={() => setMetodoRipartizione('consumi')}
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition ${
                          metodoRipartizione === 'consumi'
                            ? 'bg-sky-50/90 dark:bg-sky-950/70 border-sky-500 ring-1 ring-sky-500/50 shadow-sm'
                            : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="metodoRipartizione"
                          value="consumi"
                          checked={metodoRipartizione === 'consumi'}
                          onChange={() => setMetodoRipartizione('consumi')}
                          className="mt-0.5 accent-sky-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 dark:text-white text-xs">
                              Opzione 2: Ripartizione basata su Consumi Effettivi (Letture Contatore)
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100/80 dark:bg-sky-900/80 text-sky-800 dark:text-sky-200 uppercase font-mono">
                              Contatore
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1">
                            Formula: <code className="text-sky-700 dark:text-sky-300 font-mono">(Lettura Uscita - Lettura Ingresso) × Costo Unitario (€/{formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'})</code>
                          </p>
                          <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Ignora i giorni e addebita i metri cubi o Smc effettivamente consumati rilevati dal contatore.
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* BOX CONTATORE VOLUMETRICO: Lettura Iniziale, Lettura Finale, Consumo Calcolato, Prezzo Unitario */}
                  <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-3">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Rilevazioni Contatore Volumetrico & Tariffa
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Lettura Iniziale */}
                      <div className="space-y-1">
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                          Lettura Iniziale ({formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'})
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="es. 120"
                          value={letturaInizialeStr}
                          onChange={(e) => handleVolumetricChange('iniziale', e.target.value)}
                          className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-sky-500"
                        />
                        <input
                          ref={photoInputRefs.inizialeA1}
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleMeterPhotoSelected('inizialeA1', e)}
                          className="hidden"
                        />
                        {!lettureFasce.inizialeA1?.fotoUrl ? (
                          <button
                            type="button"
                            onClick={() => setActivePhotoChooser({ key: 'inizialeA1', label: 'Iniziale' })}
                            className="w-full py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-sky-700 dark:text-sky-300 text-[10px] font-semibold flex items-center justify-center gap-1 border border-slate-300 dark:border-slate-700 transition cursor-pointer active:scale-95"
                          >
                            <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>Foto Lettura Iniziale</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10px]">
                            <div 
                              onClick={() => setAnteprimaFotoContatore({ url: lettureFasce.inizialeA1!.fotoUrl!, nome: lettureFasce.inizialeA1!.fotoNome || 'Contatore Iniziale', titolo: 'Lettura Iniziale' })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            >
                              <img src={lettureFasce.inizialeA1!.fotoUrl} alt="Iniziale" className="w-5 h-5 rounded object-cover border border-sky-500/40" />
                              <span className="text-sky-700 dark:text-sky-300 font-medium truncate max-w-[80px]">Foto OK</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveMeterPhoto('inizialeA1')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Lettura Finale */}
                      <div className="space-y-1">
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                          Lettura Finale ({formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'})
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="es. 145"
                          value={letturaFinaleStr}
                          onChange={(e) => handleVolumetricChange('finale', e.target.value)}
                          className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-sky-500"
                        />
                        {!lettureFasce.finaleA1?.fotoUrl ? (
                          <button
                            type="button"
                            onClick={() => setActivePhotoChooser({ key: 'finaleA1', label: 'Finale' })}
                            className="w-full py-1.5 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-sky-700 dark:text-sky-300 text-[10px] font-semibold flex items-center justify-center gap-1 border border-slate-300 dark:border-slate-700 transition cursor-pointer active:scale-95"
                          >
                            <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>Foto Lettura Finale</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10px]">
                            <div 
                              onClick={() => setAnteprimaFotoContatore({ url: lettureFasce.finaleA1!.fotoUrl!, nome: lettureFasce.finaleA1!.fotoNome || 'Contatore Finale', titolo: 'Lettura Finale' })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            >
                              <img src={lettureFasce.finaleA1!.fotoUrl} alt="Finale" className="w-5 h-5 rounded object-cover border border-sky-500/40" />
                              <span className="text-sky-700 dark:text-sky-300 font-medium truncate max-w-[80px]">Foto OK</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveMeterPhoto('finaleA1')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                      {/* Consumo Calcolato */}
                      <div>
                        <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">
                          Consumo Calcolato ({formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'})
                        </label>
                        <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono font-bold text-xs flex items-center justify-between">
                          <span>
                            {(() => {
                              const inNum = parseFloat(letturaInizialeStr.replace(',', '.'));
                              const finNum = parseFloat(letturaFinaleStr.replace(',', '.'));
                              if (!isNaN(inNum) && !isNaN(finNum) && finNum >= inNum) {
                                return (Math.round((finNum - inNum) * 100) / 100);
                              }
                              return 0;
                            })()} {formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'}
                          </span>
                          <span className="text-[10px] text-slate-500">Auto (Fin - Iniz)</span>
                        </div>
                      </div>

                      {/* Prezzo Unitario (Calcolo Automatico Importo / Consumo con override) */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                            Prezzo Unitario (€/{formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'})
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setIsManualCostoUnitario(false);
                              calculateAutoCostoUnitario(importoStr, consumoStr, letturaInizialeStr, letturaFinaleStr, true);
                            }}
                            className="text-[9px] text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 underline font-mono cursor-pointer"
                            title="Ricalcola automaticamente dividendo Importo Fattura per Consumo"
                          >
                            Auto (Imp/Cons)
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder={formData.tipoUtenza === 'GAS' ? '1,05' : '2,20'}
                            value={costoUnitarioStr}
                            onChange={(e) => handleCostoUnitarioChange(e.target.value)}
                            className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-sky-500"
                          />
                          <span className="absolute right-3 top-2 text-slate-600 dark:text-slate-400 font-mono text-xs">€</span>
                        </div>
                        <p className="text-[9px] text-slate-600 dark:text-slate-400 mt-0.5">
                          {isManualCostoUnitario ? 'Tariffa manuale' : 'Calcolato auto (Importo / Consumo)'}
                        </p>
                      </div>
                    </div>

                    {/* Box Dinamico Anteprima Ripartizione */}
                    <div className={`p-2.5 rounded-xl border text-[11px] ${
                      metodoRipartizione === 'consumi' 
                        ? 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800/60 text-sky-800 dark:text-sky-200' 
                        : 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-200'
                    }`}>
                      {metodoRipartizione === 'consumi' ? (
                        <div className="space-y-0.5">
                          {(() => {
                            const inNum = parseFloat(letturaInizialeStr.replace(',', '.'));
                            const finNum = parseFloat(letturaFinaleStr.replace(',', '.'));
                            const cons = (!isNaN(inNum) && !isNaN(finNum) && finNum >= inNum) ? Math.round((finNum - inNum) * 100) / 100 : 0;
                            const unitPrice = parseFloat(costoUnitarioStr.replace(',', '.')) || (formData.tipoUtenza === 'GAS' ? 1.05 : 2.20);
                            const totCalc = Math.min(parseFloat(importoStr.replace(',', '.')) || 0, Math.round(cons * unitPrice * 100) / 100);
                            return (
                              <>
                                <span className="font-bold flex items-center justify-between">
                                  <span>Quota Conduttore su Consumi:</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">€ {totCalc.toFixed(2)}</span>
                                </span>
                                <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                                  Calcolo: ({cons} {formData.tipoUtenza === 'ACQUA' ? 'm³' : 'Smc'} × € {unitPrice.toFixed(2)})
                                </span>
                              </>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="font-bold flex items-center gap-1 text-slate-900 dark:text-white">
                            <span>📅 Quota Inquilino Pro-Quota Giorni Attiva:</span>
                          </span>
                          <span className="text-[10px] text-slate-700 dark:text-slate-300 block">
                            Addebito proporzionale ai giorni effettivi di locazione: <code>(Totale Fattura / Giorni Totali) × Giorni Fitto</code>.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SEZIONE TARI: NASCONDI COMPLETAMENTE IL BOX RILEVAZIONI */}
              {formData.tipoUtenza === 'TARI' && null}

              {/* SEZIONE ALTRE SPESE (CONDOMINIO, ALTRE SPESE, MANUTENZIONE) */}
              {formData.tipoUtenza !== 'LUCE' && formData.tipoUtenza !== 'ACQUA' && formData.tipoUtenza !== 'GAS' && formData.tipoUtenza !== 'TARI' && (
                <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <span className="font-bold text-xs text-slate-700 dark:text-slate-300 block">
                    Spesa Forfettaria / Amministrativa
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Questa spesa non prevede letture contatore ed è gestita come spesa fissa o ripartita sui giorni di competenza.
                  </p>
                </div>
              )}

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
              <span>{editingSpesa ? 'Salva Modifiche' : 'Registra Bolletta'}</span>
            </button>
          </div>

        </form>

        {/* Modal Anteprima Foto Contatore */}
        {anteprimaFotoContatore && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/90 p-4">
            <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex flex-col max-h-[85vh]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {anteprimaFotoContatore.titolo} - {anteprimaFotoContatore.nome}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={anteprimaFotoContatore.url}
                    download={anteprimaFotoContatore.nome || 'foto_contatore.jpg'}
                    className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-lg transition"
                    title="Scarica Foto Contatore"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <button
                    onClick={() => setAnteprimaFotoContatore(null)}
                    className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
                <img 
                  src={anteprimaFotoContatore.url} 
                  alt={anteprimaFotoContatore.nome} 
                  className="max-w-full max-h-[60vh] object-contain rounded-xl"
                />
              </div>
            </div>
          </div>
        )}

        {/* Modal Anteprima Allegato Fattura */}
        {anteprimaAllegato && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/90 p-4">
            <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 flex flex-col max-h-[85vh]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-white text-sm truncate">{anteprimaAllegato.nome}</span>
                <div className="flex items-center gap-2">
                  {anteprimaAllegato.dataUrl && (
                    <a
                      href={anteprimaAllegato.dataUrl}
                      download={anteprimaAllegato.nome}
                      className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-lg transition"
                      title="Scarica File"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    onClick={() => setAnteprimaAllegato(null)}
                    className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
                {anteprimaAllegato.tipo === 'image' && anteprimaAllegato.dataUrl ? (
                  <AuthenticatedImage
                    id={anteprimaAllegato.id}
                    fileName={anteprimaAllegato.nome}
                    src={anteprimaAllegato.dataUrl}
                    alt={anteprimaAllegato.nome}
                    className="max-w-full max-h-[60vh] object-contain rounded-xl"
                  />
                ) : (
                  <iframe src={anteprimaAllegato.dataUrl} className="w-full h-[60vh] rounded-xl" title={anteprimaAllegato.nome} />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modale Universale Scelta Fotocamera vs Galleria (Requisito 2 / FOTO 1) */}
        {activePhotoChooser && (
          <ModalUniversalMediaChooser
            isOpen={true}
            onClose={() => setActivePhotoChooser(null)}
            title={`Foto Contatore ${activePhotoChooser.label}`}
            acceptTypes="image-only"
            onFilesSelected={(files) => {
              if (activePhotoChooser && files.length > 0) {
                handleProcessMeterFile(activePhotoChooser.key, files[0]);
                setActivePhotoChooser(null);
              }
            }}
          />
        )}

      </div>
    </div>
  );
};
