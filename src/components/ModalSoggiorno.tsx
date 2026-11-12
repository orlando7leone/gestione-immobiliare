/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  CalendarDays, 
  X, 
  Check, 
  UserPlus, 
  Camera, 
  Euro, 
  Clock, 
  Image as ImageIcon, 
  Trash2, 
  Zap, 
  Droplets, 
  Flame, 
  Calculator, 
  Home, 
  Users,
  AlertCircle,
  FileText,
  Link,
  Layers,
  CheckCircle2,
  Eye,
  Lock,
  FolderDown,
  RotateCcw,
  Download
} from 'lucide-react';
import { 
  Immobile, 
  Inquilino, 
  ContrattoFitto, 
  SoggiornoBreve, 
  LetturaUtenzaSoggiorno, 
  TipologiaSoggiorno, 
  SpesaBolletta,
  OspiteSoggiorno
} from '../types';
import { 
  calcolaStatoDinamicoImmobile, 
  fromInputDateFormat, 
  parseDateFlexible, 
  toInputDateFormat, 
  formatDateDDMMYYYY, 
  matchesImmobile 
} from '../utils/dateCalculations';
import { APP_VERSION } from '../constants/version';
import { InfoButton } from './InfoButton';
import { ModalUniversalMediaChooser } from './ModalUniversalMediaChooser';
import { processFileForIndexedDB } from '../utils/imageCompression';
import { getFileBlobFromIndexedDB, resolveAttachmentImageOrFileUrl } from '../utils/indexedDBStorage';
import { blobToDataURL } from '../utils/googleDriveSync';
import { AuthenticatedImage } from './AuthenticatedImage';
import { validateAndPreserveAttachments } from '../utils/attachmentIntegrity';

interface ModalSoggiornoProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (soggiorno: SoggiornoBreve) => void;
  editingSoggiorno?: SoggiornoBreve | null;
  immobili: Immobile[];
  inquilini: Inquilino[];
  contratti: ContrattoFitto[];
  spese?: SpesaBolletta[];
  ospiti?: OspiteSoggiorno[];
  onAddNewGuest?: (guest: Inquilino) => void;
  onAddNewDedicatedGuest?: (guest: OspiteSoggiorno) => void;
  initialImmobileCodice?: string;
}

type PhotoTarget = 
  | 'LUCE_A1_INIZIO' | 'LUCE_A1_FINE'
  | 'LUCE_A2_INIZIO' | 'LUCE_A2_FINE'
  | 'LUCE_A3_INIZIO' | 'LUCE_A3_FINE'
  | 'ACQUA_INIZIO' | 'ACQUA_FINE'
  | 'GAS_INIZIO' | 'GAS_FINE';

export const ModalSoggiorno: React.FC<ModalSoggiornoProps> = ({
  isOpen,
  onClose,
  onSave,
  editingSoggiorno,
  immobili,
  inquilini,
  contratti,
  spese = [],
  ospiti = [],
  onAddNewGuest,
  onAddNewDedicatedGuest,
  initialImmobileCodice,
}) => {
  // Immobili liberi / sfitti alla data odierna basati rigorosamente su inquilini.dataUscita >= DATA_OGGI
  const immobiliLiberi = immobili.filter(imm => {
    const stato = calcolaStatoDinamicoImmobile(imm.codice, inquilini, new Date(), contratti);
    return !stato.isAffittato;
  });

  const [immobileCodice, setImmobileCodice] = useState('');
  const [ospiteId, setOspiteId] = useState('');
  const [ospiteNome, setOspiteNome] = useState('');
  const [ospiteTelefono, setOspiteTelefono] = useState('');
  const [ospiteEmail, setOspiteEmail] = useState('');
  const [ospiteCodiceFiscale, setOspiteCodiceFiscale] = useState('');
  
  const [tipologia, setTipologia] = useState<TipologiaSoggiorno>('Affitto Breve');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [canoneTotale, setCanoneTotale] = useState<number>(350);
  const [canoneTotaleStr, setCanoneTotaleStr] = useState<string>('350,00');
  const [depositoCauzionale, setDepositoCauzionale] = useState<number>(100);
  const [depositoCauzionaleStr, setDepositoCauzionaleStr] = useState<string>('100,00');
  const [statoPagamento, setStatoPagamento] = useState<'saldato' | 'in_attesa' | 'acconto'>('in_attesa');
  const [note, setNote] = useState('');

  // --- STATO UTENZA 1: ENERGIA ELETTRICA / LUCE (Fasce A1, A2, A3) ---
  const [luceModalita, setLuceModalita] = useState<'archivio_bollette' | 'manuale'>('archivio_bollette');
  const [luceBollettaRifId, setLuceBollettaRifId] = useState<string>('');
  const [luceImportoFattura, setLuceImportoFattura] = useState<number>(140);
  const [luceImportoStr, setLuceImportoStr] = useState<string>('140,00');
  const [luceConsumoFattura, setLuceConsumoFattura] = useState<number>(400);
  const [luceConsumoStr, setLuceConsumoStr] = useState<string>('400');

  const [a1Inizio, setA1Inizio] = useState<number | ''>(4200);
  const [a1InizioStr, setA1InizioStr] = useState<string>('4200');
  const [a1Fine, setA1Fine] = useState<number | ''>(4235);
  const [a1FineStr, setA1FineStr] = useState<string>('4235');
  const [a1FotoInizio, setA1FotoInizio] = useState<string>('');
  const [a1FotoInizioId, setA1FotoInizioId] = useState<string>('');
  const [a1FotoFine, setA1FotoFine] = useState<string>('');
  const [a1FotoFineId, setA1FotoFineId] = useState<string>('');

  const [a2Inizio, setA2Inizio] = useState<number | ''>(3100);
  const [a2InizioStr, setA2InizioStr] = useState<string>('3100');
  const [a2Fine, setA2Fine] = useState<number | ''>(3120);
  const [a2FineStr, setA2FineStr] = useState<string>('3120');
  const [a2FotoInizio, setA2FotoInizio] = useState<string>('');
  const [a2FotoInizioId, setA2FotoInizioId] = useState<string>('');
  const [a2FotoFine, setA2FotoFine] = useState<string>('');
  const [a2FotoFineId, setA2FotoFineId] = useState<string>('');

  const [a3Inizio, setA3Inizio] = useState<number | ''>(5800);
  const [a3InizioStr, setA3InizioStr] = useState<string>('5800');
  const [a3Fine, setA3Fine] = useState<number | ''>(5840);
  const [a3FineStr, setA3FineStr] = useState<string>('5840');
  const [a3FotoInizio, setA3FotoInizio] = useState<string>('');
  const [a3FotoInizioId, setA3FotoInizioId] = useState<string>('');
  const [a3FotoFine, setA3FotoFine] = useState<string>('');
  const [a3FotoFineId, setA3FotoFineId] = useState<string>('');

  // --- STATO UTENZA 2: ACQUA (m³) ---
  const [acquaModalita, setAcquaModalita] = useState<'archivio_bollette' | 'manuale'>('archivio_bollette');
  const [acquaBollettaRifId, setAcquaBollettaRifId] = useState<string>('');
  const [acquaImportoFattura, setAcquaImportoFattura] = useState<number>(66);
  const [acquaImportoStr, setAcquaImportoStr] = useState<string>('66,00');
  const [acquaConsumoFattura, setAcquaConsumoFattura] = useState<number>(30);
  const [acquaConsumoStr, setAcquaConsumoStr] = useState<string>('30');
  const [acquaInizio, setAcquaInizio] = useState<number | ''>(480);
  const [acquaInizioStr, setAcquaInizioStr] = useState<string>('480');
  const [acquaFine, setAcquaFine] = useState<number | ''>(483);
  const [acquaFineStr, setAcquaFineStr] = useState<string>('483');
  const [acquaFotoInizio, setAcquaFotoInizio] = useState<string>('');
  const [acquaFotoInizioId, setAcquaFotoInizioId] = useState<string>('');
  const [acquaFotoFine, setAcquaFotoFine] = useState<string>('');
  const [acquaFotoFineId, setAcquaFotoFineId] = useState<string>('');

  // --- STATO UTENZA 3: GAS (smc) ---
  const [gasModalita, setGasModalita] = useState<'archivio_bollette' | 'manuale'>('archivio_bollette');
  const [gasBollettaRifId, setGasBollettaRifId] = useState<string>('');
  const [gasImportoFattura, setGasImportoFattura] = useState<number>(85);
  const [gasImportoStr, setGasImportoStr] = useState<string>('85,00');
  const [gasConsumoFattura, setGasConsumoFattura] = useState<number>(70);
  const [gasConsumoStr, setGasConsumoStr] = useState<string>('70');
  const [gasInizio, setGasInizio] = useState<number | ''>(2150);
  const [gasInizioStr, setGasInizioStr] = useState<string>('2150');
  const [gasFine, setGasFine] = useState<number | ''>(2162);
  const [gasFineStr, setGasFineStr] = useState<string>('2162');
  const [gasFotoInizio, setGasFotoInizio] = useState<string>('');
  const [gasFotoInizioId, setGasFotoInizioId] = useState<string>('');
  const [gasFotoFine, setGasFotoFine] = useState<string>('');
  const [gasFotoFineId, setGasFotoFineId] = useState<string>('');

  // --- STATO UTENZA 4: TARI (pro-rata giorni) ---
  const [tariModalita, setTariModalita] = useState<'archivio_bollette' | 'manuale'>('archivio_bollette');
  const [tariBollettaRifId, setTariBollettaRifId] = useState<string>('');
  const [tariImportoFattura, setTariImportoFattura] = useState<number>(320);
  const [tariImportoStr, setTariImportoStr] = useState<string>('320,00');
  const [tariGiorniFattura, setTariGiorniFattura] = useState<number>(365);
  const [tariGiorniStr, setTariGiorniStr] = useState<string>('365');

  // Modal a Schede Tab Bar Navigation (Requisito 1 - v3.45 & v5.33)
  type TabSoggiorno = 'generali' | 'luce' | 'acqua' | 'gas' | 'tari' | 'riepilogo';
  const [activeTab, setActiveTab] = useState<TabSoggiorno>('generali');
  const [isComandiSchedaOpen, setIsComandiSchedaOpen] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const handleRipristinaCalcolato = () => {
    if (immobileCodice) {
      autoPopolaBollettePerImmobile(immobileCodice);
      setResetFeedback('Tariffe e parametri ricalcolati con successo dalle bollette!');
      setTimeout(() => setResetFeedback(null), 3500);
    }
  };

  // Modal rapido per creazione nuovo ospite
  const [isQuickGuestOpen, setIsQuickGuestOpen] = useState(false);
  const [newGuestNome, setNewGuestNome] = useState('');
  const [newGuestTelefono, setNewGuestTelefono] = useState('');
  const [newGuestEmail, setNewGuestEmail] = useState('');
  const [newGuestCF, setNewGuestCF] = useState('');

  // Modal anteprima foto ingrandita
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<{ title: string; url: string } | null>(null);

  // File upload management con scelta esplicita Fotocamera vs Galleria (Requisito 2)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [currentUploadTarget, setCurrentUploadTarget] = useState<PhotoTarget | null>(null);
  const [activePhotoChooser, setActivePhotoChooser] = useState<{ target: PhotoTarget; title: string } | null>(null);

  // Helper estrapolazione consumo numerico
  const parseConsumoVal = (val: string | number | undefined, defaultVal: number): number => {
    if (val === undefined || val === null) return defaultVal;
    if (typeof val === 'number') return val > 0 ? val : defaultVal;
    const clean = String(val).replace(',', '.');
    const match = clean.match(/(\d+(\.\d+)?)/);
    if (match) {
      const num = parseFloat(match[0]);
      if (!isNaN(num) && num > 0) return num;
    }
    return defaultVal;
  };

  const formatNumIt = (n: number | string | undefined | null): string => {
    if (n === undefined || n === null || n === '') return '';
    return String(n).replace('.', ',');
  };

  // Helper per filtrare bollette relative a un immobile specifico con matching robusto
  const getBillsForPropertyAndType = (immCode: string, type: 'LUCE' | 'ACQUA' | 'GAS' | 'TARI') => {
    const targetObj = immobili.find(i => matchesImmobile(i.codice, immCode) || i.id === immCode);
    return (spese || []).filter(s => {
      if (!s.immobile) return false;
      const immMatches = 
        matchesImmobile(s.immobile, immCode) ||
        (targetObj && (
          matchesImmobile(s.immobile, targetObj.codice) ||
          matchesImmobile(s.immobile, targetObj.id) ||
          (targetObj.nome && matchesImmobile(s.immobile, targetObj.nome))
        ));
      if (!immMatches) return false;

      const tu = (s.tipoUtenza || '').toUpperCase();
      if (type === 'LUCE') return tu === 'LUCE' || tu.includes('LUCE') || tu.includes('ENERG') || tu.includes('ELETTR');
      if (type === 'ACQUA') return tu === 'ACQUA' || tu.includes('ACQUA') || tu.includes('IDRIC');
      if (type === 'GAS') return tu === 'GAS' || tu.includes('GAS') || tu.includes('METAN');
      if (type === 'TARI') return tu === 'TARI' || tu.includes('TARI') || tu.includes('RIFIUT') || tu.includes('SPAZZ');
      return false;
    });
  };

  // Popolamento ed estrapolazione automatica bollette registrate in archivio (Punto 1 & 5 - v3.14)
  const autoPopolaBollettePerImmobile = (immCodice: string) => {
    if (!immCodice) return;

    // 1. LUCE
    const bLuceList = getBillsForPropertyAndType(immCodice, 'LUCE');
    if (bLuceList.length > 0) {
      const bLuce = bLuceList[0];
      setLuceModalita('archivio_bollette');
      setLuceBollettaRifId(bLuce.id);
      const imp = Number(bLuce.importoTotale) || 0;
      const kwh = parseConsumoVal(bLuce.consumoAcquaLuce, 0);
      setLuceImportoFattura(imp);
      setLuceImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setLuceConsumoFattura(kwh);
      setLuceConsumoStr(kwh > 0 ? String(kwh).replace('.', ',') : '');
    } else {
      setLuceModalita('manuale');
      setLuceBollettaRifId('');
      setLuceImportoFattura(0);
      setLuceImportoStr('');
      setLuceConsumoFattura(0);
      setLuceConsumoStr('');
    }

    // 2. ACQUA
    const bAcquaList = getBillsForPropertyAndType(immCodice, 'ACQUA');
    if (bAcquaList.length > 0) {
      const bAcqua = bAcquaList[0];
      setAcquaModalita('archivio_bollette');
      setAcquaBollettaRifId(bAcqua.id);
      const imp = Number(bAcqua.importoTotale) || 0;
      const m3 = parseConsumoVal(bAcqua.consumoAcquaLuce, 0);
      setAcquaImportoFattura(imp);
      setAcquaImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setAcquaConsumoFattura(m3);
      setAcquaConsumoStr(m3 > 0 ? String(m3).replace('.', ',') : '');
    } else {
      setAcquaModalita('manuale');
      setAcquaBollettaRifId('');
      setAcquaImportoFattura(0);
      setAcquaImportoStr('');
      setAcquaConsumoFattura(0);
      setAcquaConsumoStr('');
    }

    // 3. GAS
    const bGasList = getBillsForPropertyAndType(immCodice, 'GAS');
    if (bGasList.length > 0) {
      const bGas = bGasList[0];
      setGasModalita('archivio_bollette');
      setGasBollettaRifId(bGas.id);
      const imp = Number(bGas.importoTotale) || 0;
      const smc = parseConsumoVal(bGas.consumoAcquaLuce, 0);
      setGasImportoFattura(imp);
      setGasImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setGasConsumoFattura(smc);
      setGasConsumoStr(smc > 0 ? String(smc).replace('.', ',') : '');
    } else {
      setGasModalita('manuale');
      setGasBollettaRifId('');
      setGasImportoFattura(0);
      setGasImportoStr('');
      setGasConsumoFattura(0);
      setGasConsumoStr('');
    }

    // 4. TARI
    const bTariList = getBillsForPropertyAndType(immCodice, 'TARI');
    if (bTariList.length > 0) {
      const bTari = bTariList[0];
      setTariModalita('archivio_bollette');
      setTariBollettaRifId(bTari.id);
      const imp = Number(bTari.importoTotale) || 0;
      const gg = bTari.ggTotali && bTari.ggTotali > 0 ? bTari.ggTotali : 365;
      setTariImportoFattura(imp);
      setTariImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setTariGiorniFattura(gg);
      setTariGiorniStr(String(gg));
    } else {
      setTariModalita('manuale');
      setTariBollettaRifId('');
      setTariImportoFattura(0);
      setTariImportoStr('');
      setTariGiorniFattura(0);
      setTariGiorniStr('');
    }
  };

  // Popola dati all'apertura o modifica
  useEffect(() => {
    if (editingSoggiorno) {
      setImmobileCodice(editingSoggiorno.immobileCodice);
      setOspiteId(editingSoggiorno.ospiteId || '');
      setOspiteNome(editingSoggiorno.ospiteNome);
      setOspiteTelefono(editingSoggiorno.ospiteTelefono || '');
      setOspiteEmail(editingSoggiorno.ospiteEmail || '');
      setOspiteCodiceFiscale(editingSoggiorno.ospiteCodiceFiscale || '');
      setTipologia(editingSoggiorno.tipologia);
      setCheckIn(editingSoggiorno.checkIn);
      setCheckOut(editingSoggiorno.checkOut);
      setCanoneTotale(editingSoggiorno.canoneTotale || 0);
      setCanoneTotaleStr(formatNumIt(editingSoggiorno.canoneTotale || 0));
      setDepositoCauzionale(editingSoggiorno.depositoCauzionale || 0);
      setDepositoCauzionaleStr(formatNumIt(editingSoggiorno.depositoCauzionale || 0));
      setStatoPagamento(editingSoggiorno.statoPagamento);
      setNote(editingSoggiorno.note || '');

      // Ripristino Luce
      const luce = editingSoggiorno.lettureUtenze.find(l => l.tipo === 'LUCE');
      if (luce) {
        setLuceModalita(luce.modalitaTariffa || 'archivio_bollette');
        setLuceBollettaRifId(luce.bollettaRiferimentoId || '');
        const imp = luce.importoFattura ?? (luce.importoBollettaRif || 140);
        const cons = luce.consumoFattura ?? (luce.consumoTotaleBollettaRif || 400);
        setLuceImportoFattura(imp);
        setLuceImportoStr(formatNumIt(imp));
        setLuceConsumoFattura(cons);
        setLuceConsumoStr(formatNumIt(cons));

        setA1Inizio(luce.a1Inizio ?? 0);
        setA1InizioStr(formatNumIt(luce.a1Inizio ?? 0));
        setA1Fine(luce.a1Fine ?? 0);
        setA1FineStr(formatNumIt(luce.a1Fine ?? 0));
        setA1FotoInizio(luce.a1FotoInizioUrl || '');
        setA1FotoInizioId(luce.a1FotoInizioId || '');
        setA1FotoFine(luce.a1FotoFineUrl || '');
        setA1FotoFineId(luce.a1FotoFineId || '');

        setA2Inizio(luce.a2Inizio ?? 0);
        setA2InizioStr(formatNumIt(luce.a2Inizio ?? 0));
        setA2Fine(luce.a2Fine ?? 0);
        setA2FineStr(formatNumIt(luce.a2Fine ?? 0));
        setA2FotoInizio(luce.a2FotoInizioUrl || '');
        setA2FotoInizioId(luce.a2FotoInizioId || '');
        setA2FotoFine(luce.a2FotoFineUrl || '');
        setA2FotoFineId(luce.a2FotoFineId || '');

        setA3Inizio(luce.a3Inizio ?? 0);
        setA3InizioStr(formatNumIt(luce.a3Inizio ?? 0));
        setA3Fine(luce.a3Fine ?? 0);
        setA3FineStr(formatNumIt(luce.a3Fine ?? 0));
        setA3FotoInizio(luce.a3FotoInizioUrl || '');
        setA3FotoInizioId(luce.a3FotoInizioId || '');
        setA3FotoFine(luce.a3FotoFineUrl || '');
        setA3FotoFineId(luce.a3FotoFineId || '');

        // Helper re-idratazione asincrona foto contatori con garanzia Base64 da IndexedDB
        const rehydratePhoto = async (photoId?: string, currentUrl?: string, setter?: (url: string) => void) => {
          if (!photoId || !setter) return;
          if (currentUrl && currentUrl.startsWith('data:')) {
            setter(currentUrl);
            return;
          }
          try {
            const blob = await getFileBlobFromIndexedDB(photoId);
            if (blob && blob.size > 0) {
              const dUrl = await blobToDataURL(blob);
              setter(dUrl);
            }
          } catch {}
        };

        rehydratePhoto(luce.a1FotoInizioId, luce.a1FotoInizioUrl, setA1FotoInizio);
        rehydratePhoto(luce.a1FotoFineId, luce.a1FotoFineUrl, setA1FotoFine);
        rehydratePhoto(luce.a2FotoInizioId, luce.a2FotoInizioUrl, setA2FotoInizio);
        rehydratePhoto(luce.a2FotoFineId, luce.a2FotoFineUrl, setA2FotoFine);
        rehydratePhoto(luce.a3FotoInizioId, luce.a3FotoInizioUrl, setA3FotoInizio);
        rehydratePhoto(luce.a3FotoFineId, luce.a3FotoFineUrl, setA3FotoFine);
      }

      // Ripristino Acqua
      const acqua = editingSoggiorno.lettureUtenze.find(l => l.tipo === 'ACQUA');
      if (acqua) {
        setAcquaModalita(acqua.modalitaTariffa || 'archivio_bollette');
        setAcquaBollettaRifId(acqua.bollettaRiferimentoId || '');
        const imp = acqua.importoFattura ?? (acqua.importoBollettaRif || 66);
        const cons = acqua.consumoFattura ?? (acqua.consumoTotaleBollettaRif || 30);
        setAcquaImportoFattura(imp);
        setAcquaImportoStr(formatNumIt(imp));
        setAcquaConsumoFattura(cons);
        setAcquaConsumoStr(formatNumIt(cons));
        setAcquaInizio(acqua.letturaIniziale ?? 0);
        setAcquaInizioStr(formatNumIt(acqua.letturaIniziale ?? 0));
        setAcquaFine(acqua.letturaFinale ?? 0);
        setAcquaFineStr(formatNumIt(acqua.letturaFinale ?? 0));
        setAcquaFotoInizio(acqua.fotoInizialeUrl || '');
        setAcquaFotoInizioId(acqua.fotoInizialeId || '');
        setAcquaFotoFine(acqua.fotoFinaleUrl || '');
        setAcquaFotoFineId(acqua.fotoFinaleId || '');

        const rehydratePhoto = async (photoId?: string, currentUrl?: string, setter?: (url: string) => void) => {
          if (!photoId || !setter) return;
          if (currentUrl && currentUrl.startsWith('data:')) {
            setter(currentUrl);
            return;
          }
          try {
            const blob = await getFileBlobFromIndexedDB(photoId);
            if (blob && blob.size > 0) {
              const dUrl = await blobToDataURL(blob);
              setter(dUrl);
            }
          } catch {}
        };
        rehydratePhoto(acqua.fotoInizialeId, acqua.fotoInizialeUrl, setAcquaFotoInizio);
        rehydratePhoto(acqua.fotoFinaleId, acqua.fotoFinaleUrl, setAcquaFotoFine);
      }

      // Ripristino Gas
      const gas = editingSoggiorno.lettureUtenze.find(l => l.tipo === 'GAS');
      if (gas) {
        setGasModalita(gas.modalitaTariffa || 'archivio_bollette');
        setGasBollettaRifId(gas.bollettaRiferimentoId || '');
        const imp = gas.importoFattura ?? (gas.importoBollettaRif || 85);
        const cons = gas.consumoFattura ?? (gas.consumoTotaleBollettaRif || 70);
        setGasImportoFattura(imp);
        setGasImportoStr(formatNumIt(imp));
        setGasConsumoFattura(cons);
        setGasConsumoStr(formatNumIt(cons));
        setGasInizio(gas.letturaIniziale ?? 0);
        setGasInizioStr(formatNumIt(gas.letturaIniziale ?? 0));
        setGasFine(gas.letturaFinale ?? 0);
        setGasFineStr(formatNumIt(gas.letturaFinale ?? 0));
        setGasFotoInizio(gas.fotoInizialeUrl || '');
        setGasFotoInizioId(gas.fotoInizialeId || '');
        setGasFotoFine(gas.fotoFinaleUrl || '');
        setGasFotoFineId(gas.fotoFinaleId || '');

        const rehydratePhoto = async (photoId?: string, currentUrl?: string, setter?: (url: string) => void) => {
          if (!photoId || !setter) return;
          if (currentUrl && currentUrl.startsWith('data:')) {
            setter(currentUrl);
            return;
          }
          try {
            const blob = await getFileBlobFromIndexedDB(photoId);
            if (blob && blob.size > 0) {
              const dUrl = await blobToDataURL(blob);
              setter(dUrl);
            }
          } catch {}
        };
        rehydratePhoto(gas.fotoInizialeId, gas.fotoInizialeUrl, setGasFotoInizio);
        rehydratePhoto(gas.fotoFinaleId, gas.fotoFinaleUrl, setGasFotoFine);
      }

      // Ripristino Tari
      const tari = editingSoggiorno.lettureUtenze.find(l => l.tipo === 'TARI');
      if (tari) {
        setTariModalita(tari.modalitaTariffa || 'archivio_bollette');
        setTariBollettaRifId(tari.bollettaRiferimentoId || '');
        const imp = tari.importoFattura ?? (tari.importoBollettaRif || 320);
        const cons = tari.consumoFattura ?? 365;
        setTariImportoFattura(imp);
        setTariImportoStr(formatNumIt(imp));
        setTariGiorniFattura(cons);
        setTariGiorniStr(formatNumIt(cons));
      }
    } else {
      const defaultImm = initialImmobileCodice || '';
      setImmobileCodice(defaultImm);

      setOspiteId('');
      setOspiteNome('');
      setOspiteTelefono('');
      setOspiteEmail('');
      setOspiteCodiceFiscale('');

      setCheckIn('');
      setCheckOut('');
      setTipologia('Affitto Breve');
      setCanoneTotale(0);
      setCanoneTotaleStr('');
      setDepositoCauzionale(0);
      setDepositoCauzionaleStr('');
      setStatoPagamento('in_attesa');
      setNote('');

      // Nessuna bolletta pre-selezionata: tendina su opzione neutra vuota
      setLuceModalita('archivio_bollette');
      setLuceBollettaRifId('');
      setLuceImportoFattura(0);
      setLuceImportoStr('');
      setLuceConsumoFattura(0);
      setLuceConsumoStr('');

      setAcquaModalita('archivio_bollette');
      setAcquaBollettaRifId('');
      setAcquaImportoFattura(0);
      setAcquaImportoStr('');
      setAcquaConsumoFattura(0);
      setAcquaConsumoStr('');

      setGasModalita('archivio_bollette');
      setGasBollettaRifId('');
      setGasImportoFattura(0);
      setGasImportoStr('');
      setGasConsumoFattura(0);
      setGasConsumoStr('');

      setTariModalita('archivio_bollette');
      setTariBollettaRifId('');
      setTariImportoFattura(0);
      setTariImportoStr('');
      setTariGiorniFattura(0);
      setTariGiorniStr('');

      // Reset categorico di tutte le letture contatori e foto: nessun valore ereditato o fittizio
      setA1Inizio(0); setA1InizioStr('');
      setA1Fine(0); setA1FineStr('');
      setA1FotoInizio(''); setA1FotoFine('');
      setA1FotoInizioId(''); setA1FotoFineId('');

      setA2Inizio(0); setA2InizioStr('');
      setA2Fine(0); setA2FineStr('');
      setA2FotoInizio(''); setA2FotoFine('');
      setA2FotoInizioId(''); setA2FotoFineId('');

      setA3Inizio(0); setA3InizioStr('');
      setA3Fine(0); setA3FineStr('');
      setA3FotoInizio(''); setA3FotoFine('');
      setA3FotoInizioId(''); setA3FotoFineId('');

      setAcquaInizio(0); setAcquaInizioStr('');
      setAcquaFine(0); setAcquaFineStr('');
      setAcquaFotoInizio(''); setAcquaFotoFine('');
      setAcquaFotoInizioId(''); setAcquaFotoFineId('');

      setGasInizio(0); setGasInizioStr('');
      setGasFine(0); setGasFineStr('');
      setGasFotoInizio(''); setGasFotoFine('');
      setGasFotoInizioId(''); setGasFotoFineId('');
    }
  }, [editingSoggiorno, isOpen, initialImmobileCodice]);

  if (!isOpen) return null;

  // Calcolo giorni totali soggiorno
  const dIn = parseDateFlexible(checkIn);
  const dOut = parseDateFlexible(checkOut);
  const calcolaGiorni = (): number => {
    if (!dIn || !dOut) return 1;
    const diff = dOut.getTime() - dIn.getTime();
    return Math.max(1, Math.round(diff / (1000 * 60 * 60 * 24)));
  };
  const giorniTotali = calcolaGiorni();

  // --- CALCOLI AUTOMATICI COSTI UNITARI: FORMULA RIGOROSA Importo Fattura / Consumo Fattura (READONLY) ---
  const luceCostoUnitario = luceConsumoFattura > 0 ? Number((luceImportoFattura / luceConsumoFattura).toFixed(4)) : 0;
  const acquaCostoUnitario = acquaConsumoFattura > 0 ? Number((acquaImportoFattura / acquaConsumoFattura).toFixed(4)) : 0;
  const gasCostoUnitario = gasConsumoFattura > 0 ? Number((gasImportoFattura / gasConsumoFattura).toFixed(4)) : 0;
  const tariTariffaGiornaliera = tariGiorniFattura > 0 ? Number((tariImportoFattura / tariGiorniFattura).toFixed(4)) : 0;

  // 1. Luce Fasce A1, A2, A3
  const deltaA1 = Math.max(0, (Number(a1Fine) || 0) - (Number(a1Inizio) || 0));
  const deltaA2 = Math.max(0, (Number(a2Fine) || 0) - (Number(a2Inizio) || 0));
  const deltaA3 = Math.max(0, (Number(a3Fine) || 0) - (Number(a3Inizio) || 0));
  const totaleKwhLuce = Number((deltaA1 + deltaA2 + deltaA3).toFixed(1));
  const importoLuce = Number((totaleKwhLuce * luceCostoUnitario).toFixed(2));
  const quotaProprietarioLuce = Number(Math.max(0, (luceImportoFattura || 0) - importoLuce).toFixed(2));

  // 2. Acqua (m³)
  const deltaAcqua = Math.max(0, (Number(acquaFine) || 0) - (Number(acquaInizio) || 0));
  const importoAcqua = Number((deltaAcqua * acquaCostoUnitario).toFixed(2));
  const quotaProprietarioAcqua = Number(Math.max(0, (acquaImportoFattura || 0) - importoAcqua).toFixed(2));

  // 3. Gas (smc)
  const deltaGas = Math.max(0, (Number(gasFine) || 0) - (Number(gasInizio) || 0));
  const importoGas = Number((deltaGas * gasCostoUnitario).toFixed(2));
  const quotaProprietarioGas = Number(Math.max(0, (gasImportoFattura || 0) - importoGas).toFixed(2));

  // 4. Tari (giorni effettivi)
  const importoTari = Number((giorniTotali * tariTariffaGiornaliera).toFixed(2));
  const quotaProprietarioTari = Number(Math.max(0, (tariImportoFattura || 0) - importoTari).toFixed(2));

  // Totale Spese Utenze Soggiorno a Carico Ospite
  const totaleUtenzeCalcolato = Number(
    (importoLuce + importoAcqua + importoGas + importoTari).toFixed(2)
  );

  // Totale Spese Rimanenti / Scoperte a Carico Proprietario
  const totaleQuotaProprietarioScoperta = Number(
    (quotaProprietarioLuce + quotaProprietarioAcqua + quotaProprietarioGas + quotaProprietarioTari).toFixed(2)
  );

  // Totale Complessivo Dovuto Conduttore (Canone + Spese Utenze)
  const totaleDovutoConduttore = Number(
    ((canoneTotale || 0) + totaleUtenzeCalcolato).toFixed(2)
  );

  // Filtro bollette relative all'immobile selezionato con matching robusto (codice, id o nome)
  const targetImmObj = immobili.find(i => matchesImmobile(i.codice, immobileCodice) || i.id === immobileCodice);
  const matchProperty = (spesaImm: string | null | undefined): boolean => {
    if (!spesaImm) return false;
    if (matchesImmobile(spesaImm, immobileCodice)) return true;
    if (targetImmObj) {
      if (matchesImmobile(spesaImm, targetImmObj.codice)) return true;
      if (matchesImmobile(spesaImm, targetImmObj.id)) return true;
      if (targetImmObj.nome && matchesImmobile(spesaImm, targetImmObj.nome)) return true;
    }
    return false;
  };

  const bolletteImmobile = spese.filter(s => matchProperty(s.immobile));

  // Filtro completo per tipoUtenza (case-insensitive: LUCE, ACQUA, GAS, TARI con sinonimi)
  const bolletteLuce = bolletteImmobile.filter(s => {
    const tu = (s.tipoUtenza || '').toUpperCase();
    return tu === 'LUCE' || tu.includes('LUCE') || tu.includes('ENERG') || tu.includes('ELETTR');
  });
  const bolletteAcqua = bolletteImmobile.filter(s => {
    const tu = (s.tipoUtenza || '').toUpperCase();
    return tu === 'ACQUA' || tu.includes('ACQUA') || tu.includes('IDRIC');
  });
  const bolletteGas = bolletteImmobile.filter(s => {
    const tu = (s.tipoUtenza || '').toUpperCase();
    return tu === 'GAS' || tu.includes('GAS') || tu.includes('METAN');
  });
  const bolletteTari = bolletteImmobile.filter(s => {
    const tu = (s.tipoUtenza || '').toUpperCase();
    return tu === 'TARI' || tu.includes('TARI') || tu.includes('RIFIUT') || tu.includes('SPAZZ');
  });



  // Gestione selezione bolletta di riferimento con compilazione automatica e ricalcolo istantaneo
  const handleSelectBollettaLuce = (bollettaId: string) => {
    setLuceBollettaRifId(bollettaId);
    if (!bollettaId) {
      setLuceImportoFattura(0);
      setLuceImportoStr('');
      setLuceConsumoFattura(0);
      setLuceConsumoStr('');
      return;
    }
    setLuceModalita('archivio_bollette');
    const b = spese.find(item => item.id === bollettaId);
    if (b) {
      const imp = Number(b.importoTotale) || 0;
      const kwh = parseConsumoVal(b.consumoAcquaLuce, 0);
      setLuceImportoFattura(imp);
      setLuceImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setLuceConsumoFattura(kwh);
      setLuceConsumoStr(kwh > 0 ? String(kwh).replace('.', ',') : '');
    }
  };

  const handleSelectBollettaAcqua = (bollettaId: string) => {
    setAcquaBollettaRifId(bollettaId);
    if (!bollettaId) {
      setAcquaImportoFattura(0);
      setAcquaImportoStr('');
      setAcquaConsumoFattura(0);
      setAcquaConsumoStr('');
      return;
    }
    setAcquaModalita('archivio_bollette');
    const b = spese.find(item => item.id === bollettaId);
    if (b) {
      const imp = Number(b.importoTotale) || 0;
      const m3 = parseConsumoVal(b.consumoAcquaLuce, 0);
      setAcquaImportoFattura(imp);
      setAcquaImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setAcquaConsumoFattura(m3);
      setAcquaConsumoStr(m3 > 0 ? String(m3).replace('.', ',') : '');
    }
  };

  const handleSelectBollettaGas = (bollettaId: string) => {
    setGasBollettaRifId(bollettaId);
    if (!bollettaId) {
      setGasImportoFattura(0);
      setGasImportoStr('');
      setGasConsumoFattura(0);
      setGasConsumoStr('');
      return;
    }
    setGasModalita('archivio_bollette');
    const b = spese.find(item => item.id === bollettaId);
    if (b) {
      const imp = Number(b.importoTotale) || 0;
      const smc = parseConsumoVal(b.consumoAcquaLuce, 0);
      setGasImportoFattura(imp);
      setGasImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setGasConsumoFattura(smc);
      setGasConsumoStr(smc > 0 ? String(smc).replace('.', ',') : '');
    }
  };

  const handleSelectBollettaTari = (bollettaId: string) => {
    setTariBollettaRifId(bollettaId);
    if (!bollettaId) {
      setTariImportoFattura(0);
      setTariImportoStr('');
      setTariGiorniFattura(0);
      setTariGiorniStr('');
      return;
    }
    setTariModalita('archivio_bollette');
    const b = spese.find(item => item.id === bollettaId);
    if (b) {
      const imp = Number(b.importoTotale) || 0;
      const gg = b.ggTotali && b.ggTotali > 0 ? b.ggTotali : 365;
      setTariImportoFattura(imp);
      setTariImportoStr(imp > 0 ? imp.toFixed(2).replace('.', ',') : '');
      setTariGiorniFattura(gg);
      setTariGiorniStr(String(gg));
    }
  };

  // Gestione selezione ospite esistente da tendina
  const handleOspiteSelectChange = (id: string) => {
    setOspiteId(id);
    if (!id) {
      setOspiteNome('');
      setOspiteTelefono('');
      setOspiteEmail('');
      setOspiteCodiceFiscale('');
      return;
    }
    const foundOspite = (ospiti || []).find(o => o.id === id);
    if (foundOspite) {
      setOspiteNome(foundOspite.nome);
      setOspiteTelefono(foundOspite.telefono || '');
      setOspiteEmail(foundOspite.email || '');
      setOspiteCodiceFiscale(foundOspite.codiceFiscale || '');
      if (foundOspite.immobileCodice && !immobileCodice) {
        setImmobileCodice(foundOspite.immobileCodice);
      }
      return;
    }
    const found = inquilini.find(i => i.id === id);
    if (found) {
      setOspiteNome(found.nome);
      setOspiteTelefono(found.telefono || '');
      setOspiteEmail(found.email || '');
      setOspiteCodiceFiscale(found.codiceFiscale || '');
    }
  };

  // Creazione rapida nuovo ospite col tasto "+"
  // Confinato al registro soggiorni brevi / anagrafica ospiti dedicata
  const handleCreateQuickGuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGuestNome.trim()) return;

    const guestId = `ospite-${Date.now()}`;
    const cleanNome = newGuestNome.trim();
    const cleanTel = newGuestTelefono.trim();
    const cleanEmail = newGuestEmail.trim();
    const cleanCF = newGuestCF.trim().toUpperCase();

    const newDedicatedGuest: OspiteSoggiorno = {
      id: guestId,
      nome: cleanNome,
      telefono: cleanTel || undefined,
      email: cleanEmail || undefined,
      codiceFiscale: cleanCF || undefined,
      immobileCodice: immobileCodice || undefined,
    };

    if (onAddNewDedicatedGuest) {
      onAddNewDedicatedGuest(newDedicatedGuest);
    }

    setOspiteId(guestId);
    setOspiteNome(cleanNome);
    setOspiteTelefono(cleanTel);
    setOspiteEmail(cleanEmail);
    setOspiteCodiceFiscale(cleanCF);
    setIsQuickGuestOpen(false);
    setNewGuestNome('');
    setNewGuestTelefono('');
    setNewGuestEmail('');
    setNewGuestCF('');
  };

  // Trigger caricamento foto contatore con scelta Fotocamera o Galleria (Requisito 2)
  const triggerPhotoUpload = (target: PhotoTarget, title?: string) => {
    setActivePhotoChooser({
      target,
      title: title || 'Foto Lettura Contatore'
    });
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !currentUploadTarget) return;

    const file = files[0];
    try {
      const record = await processFileForIndexedDB(file);
      const urlStr = record.dataUrl || record.url || '';
      switch (currentUploadTarget) {
        case 'LUCE_A1_INIZIO': setA1FotoInizio(urlStr); setA1FotoInizioId(record.id); break;
        case 'LUCE_A1_FINE': setA1FotoFine(urlStr); setA1FotoFineId(record.id); break;
        case 'LUCE_A2_INIZIO': setA2FotoInizio(urlStr); setA2FotoInizioId(record.id); break;
        case 'LUCE_A2_FINE': setA2FotoFine(urlStr); setA2FotoFineId(record.id); break;
        case 'LUCE_A3_INIZIO': setA3FotoInizio(urlStr); setA3FotoInizioId(record.id); break;
        case 'LUCE_A3_FINE': setA3FotoFine(urlStr); setA3FotoFineId(record.id); break;
        case 'ACQUA_INIZIO': setAcquaFotoInizio(urlStr); setAcquaFotoInizioId(record.id); break;
        case 'ACQUA_FINE': setAcquaFotoFine(urlStr); setAcquaFotoFineId(record.id); break;
        case 'GAS_INIZIO': setGasFotoInizio(urlStr); setGasFotoInizioId(record.id); break;
        case 'GAS_FINE': setGasFotoFine(urlStr); setGasFotoFineId(record.id); break;
      }
    } catch (err) {
      console.error('Errore salvataggio foto contatore:', err);
    } finally {
      setCurrentUploadTarget(null);
      if (e.target) e.target.value = '';
    }
  };

  const handlePhotoFilesSelected = async (files: FileList | File[]) => {
    if (!activePhotoChooser || files.length === 0) return;
    const file = files[0];
    const target = activePhotoChooser.target;
    try {
      const record = await processFileForIndexedDB(file);
      const urlStr = record.dataUrl || record.url || '';
      switch (target) {
        case 'LUCE_A1_INIZIO': setA1FotoInizio(urlStr); setA1FotoInizioId(record.id); break;
        case 'LUCE_A1_FINE': setA1FotoFine(urlStr); setA1FotoFineId(record.id); break;
        case 'LUCE_A2_INIZIO': setA2FotoInizio(urlStr); setA2FotoInizioId(record.id); break;
        case 'LUCE_A2_FINE': setA2FotoFine(urlStr); setA2FotoFineId(record.id); break;
        case 'LUCE_A3_INIZIO': setA3FotoInizio(urlStr); setA3FotoInizioId(record.id); break;
        case 'LUCE_A3_FINE': setA3FotoFine(urlStr); setA3FotoFineId(record.id); break;
        case 'ACQUA_INIZIO': setAcquaFotoInizio(urlStr); setAcquaFotoInizioId(record.id); break;
        case 'ACQUA_FINE': setAcquaFotoFine(urlStr); setAcquaFotoFineId(record.id); break;
        case 'GAS_INIZIO': setGasFotoInizio(urlStr); setGasFotoInizioId(record.id); break;
        case 'GAS_FINE': setGasFotoFine(urlStr); setGasFotoFineId(record.id); break;
      }
    } catch (err) {
      console.error('Errore salvataggio foto contatore:', err);
    } finally {
      setActivePhotoChooser(null);
    }
  };

  // Submit Salvataggio Soggiorno
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!immobileCodice || !ospiteNome.trim() || !checkIn || !checkOut) {
      alert('Compila tutti i campi obbligatori: Immobile, Nome Ospite, Data Check-in e Check-out.');
      return;
    }

    // Preserva foto da editingSoggiorno se non sovrascritte
    const prevLuce = editingSoggiorno?.lettureUtenze?.find(u => u.tipo === 'LUCE');
    const prevAcqua = editingSoggiorno?.lettureUtenze?.find(u => u.tipo === 'ACQUA');
    const prevGas = editingSoggiorno?.lettureUtenze?.find(u => u.tipo === 'GAS');

    const finalA1InizioUrl = a1FotoInizio || prevLuce?.a1FotoInizioUrl;
    const finalA1InizioId = a1FotoInizioId || prevLuce?.a1FotoInizioId;
    const finalA1FineUrl = a1FotoFine || prevLuce?.a1FotoFineUrl;
    const finalA1FineId = a1FotoFineId || prevLuce?.a1FotoFineId;

    const finalA2InizioUrl = a2FotoInizio || prevLuce?.a2FotoInizioUrl;
    const finalA2InizioId = a2FotoInizioId || prevLuce?.a2FotoInizioId;
    const finalA2FineUrl = a2FotoFine || prevLuce?.a2FotoFineUrl;
    const finalA2FineId = a2FotoFineId || prevLuce?.a2FotoFineId;

    const finalA3InizioUrl = a3FotoInizio || prevLuce?.a3FotoInizioUrl;
    const finalA3InizioId = a3FotoInizioId || prevLuce?.a3FotoInizioId;
    const finalA3FineUrl = a3FotoFine || prevLuce?.a3FotoFineUrl;
    const finalA3FineId = a3FotoFineId || prevLuce?.a3FotoFineId;

    const finalAcquaInizioUrl = acquaFotoInizio || prevAcqua?.fotoInizialeUrl;
    const finalAcquaInizioId = acquaFotoInizioId || prevAcqua?.fotoInizialeId;
    const finalAcquaFineUrl = acquaFotoFine || prevAcqua?.fotoFinaleUrl;
    const finalAcquaFineId = acquaFotoFineId || prevAcqua?.fotoFinaleId;

    const finalGasInizioUrl = gasFotoInizio || prevGas?.fotoInizialeUrl;
    const finalGasInizioId = gasFotoInizioId || prevGas?.fotoInizialeId;
    const finalGasFineUrl = gasFotoFine || prevGas?.fotoFinaleUrl;
    const finalGasFineId = gasFotoFineId || prevGas?.fotoFinaleId;

    const payloadLetture: LetturaUtenzaSoggiorno[] = [
      // 1. LUCE (Fasce A1, A2, A3)
      {
        tipo: 'LUCE',
        modalitaTariffa: luceModalita,
        bollettaRiferimentoId: luceBollettaRifId || undefined,
        importoFattura: Number(luceImportoFattura) || 0,
        consumoFattura: Number(luceConsumoFattura) || 0,
        costoUnitario: luceCostoUnitario,
        a1Inizio: Number(a1Inizio) || 0,
        a1Fine: Number(a1Fine) || 0,
        a1FotoInizioId: finalA1InizioId || undefined,
        a1FotoInizioUrl: finalA1InizioUrl || undefined,
        a1FotoFineId: finalA1FineId || undefined,
        a1FotoFineUrl: finalA1FineUrl || undefined,
        a2Inizio: Number(a2Inizio) || 0,
        a2Fine: Number(a2Fine) || 0,
        a2FotoInizioId: finalA2InizioId || undefined,
        a2FotoInizioUrl: finalA2InizioUrl || undefined,
        a2FotoFineId: finalA2FineId || undefined,
        a2FotoFineUrl: finalA2FineUrl || undefined,
        a3Inizio: Number(a3Inizio) || 0,
        a3Fine: Number(a3Fine) || 0,
        a3FotoInizioId: finalA3InizioId || undefined,
        a3FotoInizioUrl: finalA3InizioUrl || undefined,
        a3FotoFineId: finalA3FineId || undefined,
        a3FotoFineUrl: finalA3FineUrl || undefined,
        consumoEffettivo: totaleKwhLuce,
        importoCalcolato: importoLuce,
        quotaProprietarioScoperta: quotaProprietarioLuce,
      },
      // 2. ACQUA (m³)
      {
        tipo: 'ACQUA',
        modalitaTariffa: acquaModalita,
        bollettaRiferimentoId: acquaBollettaRifId || undefined,
        importoFattura: Number(acquaImportoFattura) || 0,
        consumoFattura: Number(acquaConsumoFattura) || 0,
        costoUnitario: acquaCostoUnitario,
        letturaIniziale: Number(acquaInizio) || 0,
        letturaFinale: Number(acquaFine) || 0,
        fotoInizialeId: finalAcquaInizioId || undefined,
        fotoInizialeUrl: finalAcquaInizioUrl || undefined,
        fotoFinaleId: finalAcquaFineId || undefined,
        fotoFinaleUrl: finalAcquaFineUrl || undefined,
        consumoEffettivo: deltaAcqua,
        importoCalcolato: importoAcqua,
        quotaProprietarioScoperta: quotaProprietarioAcqua,
      },
      // 3. GAS (smc)
      {
        tipo: 'GAS',
        modalitaTariffa: gasModalita,
        bollettaRiferimentoId: gasBollettaRifId || undefined,
        importoFattura: Number(gasImportoFattura) || 0,
        consumoFattura: Number(gasConsumoFattura) || 0,
        costoUnitario: gasCostoUnitario,
        letturaIniziale: Number(gasInizio) || 0,
        letturaFinale: Number(gasFine) || 0,
        fotoInizialeId: finalGasInizioId || undefined,
        fotoInizialeUrl: finalGasInizioUrl || undefined,
        fotoFinaleId: finalGasFineId || undefined,
        fotoFinaleUrl: finalGasFineUrl || undefined,
        consumoEffettivo: deltaGas,
        importoCalcolato: importoGas,
        quotaProprietarioScoperta: quotaProprietarioGas,
      },
      // 4. TARI (pro-rata giorni)
      {
        tipo: 'TARI',
        modalitaTariffa: tariModalita,
        bollettaRiferimentoId: tariBollettaRifId || undefined,
        importoFattura: Number(tariImportoFattura) || 0,
        consumoFattura: Number(tariGiorniFattura) || 365,
        costoUnitario: tariTariffaGiornaliera,
        giorniTari: giorniTotali,
        consumoEffettivo: giorniTotali,
        importoCalcolato: importoTari,
        quotaProprietarioScoperta: quotaProprietarioTari,
      }
    ];

    const preservedAllegati = await validateAndPreserveAttachments(editingSoggiorno?.allegati, editingSoggiorno?.allegati);

    const newSoggiorno: SoggiornoBreve = {
      id: editingSoggiorno ? editingSoggiorno.id : `sog-${Date.now()}`,
      immobileCodice,
      ospiteId: ospiteId || undefined,
      ospiteNome: ospiteNome.trim(),
      ospiteTelefono: ospiteTelefono.trim() || undefined,
      ospiteEmail: ospiteEmail.trim() || undefined,
      ospiteCodiceFiscale: ospiteCodiceFiscale.trim() || undefined,
      tipologia,
      checkIn,
      checkOut,
      giorniTotali,
      canoneTotale,
      depositoCauzionale,
      lettureUtenze: payloadLetture,
      totaleSpeseUtenze: totaleUtenzeCalcolato,
      quotaProprietarioScoperta: totaleQuotaProprietarioScoperta,
      metodoCalcoloUtenze: 'letture_effettive',
      statoPagamento,
      allegati: preservedAllegati,
      note: note.trim() || undefined,
    };

    onSave(newSoggiorno);
    onClose();
  };

  return (
    <div className="modal-overlay-responsive">
      {/* Input nativo FOTOCAMERA (capture="environment") per scattare direttamente da fotocamera */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoFileSelected}
        className="hidden"
      />

      {/* Input nativo GALLERIA (senza capture) per selezionare da galleria/file */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoFileSelected}
        className="hidden"
      />

      <div className="modal-container-responsive w-full h-full max-w-none max-h-none flex flex-col p-0 overflow-hidden">
        
        {/* Header Modal Full-Screen */}
        <div className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-950/90 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 sm:p-2.5 rounded-2xl bg-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-400 border border-fuchsia-500/30">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                {editingSoggiorno ? 'Modifica Soggiorno & Ripartizione' : 'Nuovo Soggiorno & Affitto Breve'}
              </h3>
              <InfoButton 
                title="Soggiorno & Affitto Breve"
                text="Modulo ripartizione con calcolo automatico tariffe unitarie, rilevazione letture contatori e calcolo economico complessivo."
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Chiudi Modale"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form principale a tutta altezza senza elementi bloccati in basso */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          
          {/* BARRA SUPERIORE CON TASTO SCHEDA E COMANDI IN MASSIMO 1 RIGA (Requisito 7) */}
          <div className="bg-slate-50 dark:bg-[#0b1120] border-b-2 border-slate-300 dark:border-[#334155] p-2 sm:px-4 flex-shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-sm">
            
            {/* Tasto che fa comparire la Scheda Totale */}
            <button
              type="button"
              onClick={() => setIsComandiSchedaOpen(!isComandiSchedaOpen)}
              className="inline-flex items-center justify-between md:justify-start gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-900 dark:text-white border-2 border-indigo-500/60 hover:border-indigo-400 text-xs font-bold transition active:scale-95 cursor-pointer shadow-sm w-full md:w-auto"
              title="Clicca per aprire la scheda con il breakdown economico del soggiorno"
            >
              <div className="flex items-center gap-1.5 truncate">
                <Euro className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span className="truncate">Scheda Comandi & Totale:</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-300 font-black">€ {totaleDovutoConduttore.toFixed(2)}</span>
              </div>
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded-md border border-indigo-300 dark:border-indigo-800 font-mono flex-shrink-0">
                {isComandiSchedaOpen ? '▲ Nascondi' : '▼ Apri Scheda'}
              </span>
            </button>

            {/* COMANDI AZIONE: "RIPRISTINA CALCOLATO", "CHIUDI", "SALVA MODIFICHE" IN MASSIMO UNA RIGA */}
            <div className="flex items-center gap-1 sm:gap-2 flex-nowrap w-full md:w-auto justify-between md:justify-end">
              {/* 🔄 Ripristina Calcolato */}
              <button
                type="button"
                onClick={handleRipristinaCalcolato}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 font-bold text-[10px] sm:text-xs border-2 border-amber-500/50 transition cursor-pointer active:scale-95 shadow-sm whitespace-nowrap text-center truncate"
                title="Ricalcola le tariffe e i parametri in base alle bollette registrate"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span className="truncate">Ripristina Calcolato</span>
              </button>

              {/* ❌ Chiudi */}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-bold text-[10px] sm:text-xs border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 whitespace-nowrap text-center truncate"
                title="Chiudi senza salvare"
              >
                <X className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 flex-shrink-0" />
                <span className="truncate">Chiudi</span>
              </button>

              {/* 💾 Salva Modifiche */}
              <button
                type="submit"
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-[10px] sm:text-xs border-2 border-fuchsia-400/60 shadow-lg shadow-fuchsia-500/15 dark:shadow-fuchsia-950/60 transition active:scale-95 cursor-pointer whitespace-nowrap text-center truncate"
                title="Salva le modifiche del soggiorno e delle letture"
              >
                <Check className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">Salva Modifiche</span>
              </button>
            </div>
          </div>

          {/* SCHEDA A COMPARSA (Eliminata la riga "COMANDI AZIONE:" come da Requisito 7, mostra subito totale & breakdown) */}
          {isComandiSchedaOpen && (
            <div className="bg-slate-100 dark:bg-[#070b14] border-b-2 border-indigo-500/50 p-4 sm:p-5 flex-shrink-0 space-y-3.5 shadow-2xl animate-in slide-in-from-top-2 duration-150">
              {resetFeedback && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-3 py-1.5 rounded-xl animate-in fade-in flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  <span>{resetFeedback}</span>
                </div>
              )}

              {/* FOTO_2: RIEPILOGO ECONOMICO IN TEMPO REALE & BREAKDOWN */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Sinistra: Totale Dovuto + Canone + Totale Utenze */}
                <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">TOTALE DOVUTO:</span>
                    <span className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 drop-shadow">
                      € {totaleDovutoConduttore.toFixed(2)}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      statoPagamento === 'saldato'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    }`}>
                      {statoPagamento === 'saldato' ? 'SALDATO' : 'DA SALDARE'}
                    </span>
                  </div>

                  <div className="h-5 w-px bg-slate-100 dark:bg-slate-800 hidden sm:block" />

                  <div className="flex items-center gap-3 text-xs">
                    <div>
                      <span className="text-slate-600 dark:text-slate-400 text-[10px] block">🏠 Canone Alloggio</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">€ {(canoneTotale || 0).toFixed(2)}</span>
                    </div>
                    <div className="text-slate-600 font-bold">+</div>
                    <div>
                      <span className="text-slate-600 dark:text-slate-400 text-[10px] block">⚡ Totale Utenze</span>
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">€ {totaleUtenzeCalcolato.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Destra: Breakdown Utenze Ospite (Luce, Acqua, Gas, TARI) */}
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mr-1 hidden xl:inline">
                    BREAKDOWN UTENZE:
                  </span>
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/40 text-[11px]">
                    <span className="text-amber-600 dark:text-amber-400">⚡ Luce:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">€ {importoLuce.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50/90 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-800/40 text-[11px]">
                    <span className="text-sky-600 dark:text-sky-400">💧 Acqua:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">€ {importoAcqua.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50/90 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800/40 text-[11px]">
                    <span className="text-rose-600 dark:text-rose-400">🔥 Gas:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">€ {importoGas.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/40 text-[11px]">
                    <span className="text-emerald-600 dark:text-emerald-400">🗑️ TARI:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">€ {importoTari.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Tasto Chiudi Scheda */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsComandiSchedaOpen(false)}
                  className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs font-semibold border border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  ▲ Chiudi Scheda
                </button>
              </div>
            </div>
          )}

        {/* Barra di Navigazione a Schede (Tab Bar Superiori) - Scorrevole Touch su Mobile (Requisito 1 & 2) */}
        <div className="touch-tabs-scroll bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-2 sm:px-4 flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('generali')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'generali'
                ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-500/15 dark:shadow-fuchsia-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">🏠</span>
            <span>Dati Generali & Anagrafica</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('luce')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'luce'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-500/15 dark:shadow-amber-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">⚡</span>
            <span>Luce (Fasce A1 / A2 / A3)</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/85 dark:bg-black/40 text-amber-200">
              € {importoLuce.toFixed(2)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('acqua')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'acqua'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-500/15 dark:shadow-sky-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">💧</span>
            <span>Acqua</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/85 dark:bg-black/40 text-sky-200">
              € {importoAcqua.toFixed(2)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gas')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'gas'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-500/15 dark:shadow-rose-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">🔥</span>
            <span>Gas</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/85 dark:bg-black/40 text-rose-200">
              € {importoGas.toFixed(2)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tari')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'tari'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15 dark:shadow-emerald-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">🗑️</span>
            <span>TARI</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/85 dark:bg-black/40 text-emerald-200">
              € {importoTari.toFixed(2)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('riepilogo')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'riepilogo'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15 dark:shadow-indigo-950/50'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="text-sm sm:text-base">📊</span>
            <span>Riepilogo Totali & Comandi</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/85 dark:bg-black/40 text-emerald-300 font-bold">
              € {totaleDovutoConduttore.toFixed(2)}
            </span>
          </button>
        </div>

        {/* Area Contenuto Scorrevole a pieno schermo (Senza elementi bloccati in basso) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs sm:text-sm">
          
          {/* TAB 1: 🏠 DATI GENERALI & ANAGRAFICA */}
          {activeTab === 'generali' && (
            <div className="space-y-4 max-w-5xl mx-auto">
          
          {/* SEZIONE 1: IMMOBILE & ASSEGNAZIONE OSPITE CON TASTO RAPIDO "+" */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Home className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                1. Immobile & Assegnazione Ospite
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {immobiliLiberi.length} Unità Libere Oggi
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Selezione Immobile */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Immobile di Destinazione *
                </label>
                <select
                  value={immobileCodice}
                  onChange={(e) => {
                    const newCod = e.target.value;
                    setImmobileCodice(newCod);
                    // Resetta le bollette collegate su tendina neutra vuota
                    setLuceBollettaRifId('');
                    setLuceImportoFattura(0);
                    setLuceImportoStr('');
                    setLuceConsumoFattura(0);
                    setLuceConsumoStr('');

                    setAcquaBollettaRifId('');
                    setAcquaImportoFattura(0);
                    setAcquaImportoStr('');
                    setAcquaConsumoFattura(0);
                    setAcquaConsumoStr('');

                    setGasBollettaRifId('');
                    setGasImportoFattura(0);
                    setGasImportoStr('');
                    setGasConsumoFattura(0);
                    setGasConsumoStr('');

                    setTariBollettaRifId('');
                    setTariImportoFattura(0);
                    setTariImportoStr('');
                    setTariGiorniFattura(0);
                    setTariGiorniStr('');
                  }}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-medium focus:outline-none focus:border-indigo-500"
                  required
                >
                  <option value="">-- Seleziona Immobile --</option>
                  <optgroup label="-- Immobili Liberi / Sfitti Oggi (Consigliati) --">
                    {immobiliLiberi.map(imm => (
                      <option key={imm.id} value={imm.codice}>
                        🟢 {imm.codice} - {imm.nome}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="-- Tutti gli Altri Immobili --">
                    {immobili
                      .filter(i => !immobiliLiberi.some(lib => lib.id === i.id))
                      .map(imm => (
                        <option key={imm.id} value={imm.codice}>
                          ⚪ {imm.codice} - {imm.nome}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              {/* Selezione Ospite con tasto "+" affiancato */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1 flex items-center justify-between">
                  <span>Ospite / Inquilino Conduttore *</span>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-normal">Anagrafica o Nuovo</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={ospiteId}
                    onChange={(e) => handleOspiteSelectChange(e.target.value)}
                    className="flex-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Seleziona Ospite --</option>
                    {ospiti && ospiti.length > 0 && (
                      <optgroup label="-- Ospiti Affitti Brevi (Dedicati) --">
                        {ospiti.map(o => (
                          <option key={o.id} value={o.id}>
                            👤 {o.nome} {o.immobileCodice ? `(${o.immobileCodice})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {inquilini.length > 0 && (
                      <optgroup label="-- Altri Conduttori Registrati --">
                        {inquilini.map(inq => (
                          <option key={inq.id} value={inq.id}>
                            {inq.nome}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  {/* PULSANTE "+" PER CREAZIONE RAPIDA OSPITE */}
                  <button
                    type="button"
                    onClick={() => setIsQuickGuestOpen(true)}
                    className="px-2.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md transition flex items-center gap-1 cursor-pointer flex-shrink-0"
                    title="+ Nuovo Ospite / Inquilino Rapido"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs font-bold">+ Ospite</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Dati Specifici Ospite */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">Nome Completo</label>
                <input
                  type="text"
                  placeholder="Nome e Cognome Ospite"
                  value={ospiteNome}
                  onChange={(e) => setOspiteNome(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">Recapito Telefonico</label>
                <input
                  type="tel"
                  placeholder="es. +39 333 1234567"
                  value={ospiteTelefono}
                  onChange={(e) => setOspiteTelefono(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">Codice Fiscale / Documento</label>
                <input
                  type="text"
                  placeholder="CF o N° Carta Identità"
                  value={ospiteCodiceFiscale}
                  onChange={(e) => setOspiteCodiceFiscale(e.target.value.toUpperCase())}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* SEZIONE 2: DATE SOGGIORNO & CANONE */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              2. Periodo Check-in / Check-out & Tipologia
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Check-in (Inizio) *</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="flex-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono"
                    required
                  />
                  <input
                    type="date"
                    value={toInputDateFormat(checkIn)}
                    onChange={(e) => setCheckIn(fromInputDateFormat(e.target.value))}
                    className="w-10 bg-slate-50 dark:bg-slate-850 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Check-out (Fine) *</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="flex-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono"
                    required
                  />
                  <input
                    type="date"
                    value={toInputDateFormat(checkOut)}
                    onChange={(e) => setCheckOut(fromInputDateFormat(e.target.value))}
                    className="w-10 bg-slate-50 dark:bg-slate-850 border border-slate-300 dark:border-slate-700 rounded-xl px-1 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Tipologia Soggiorno</label>
                <select
                  value={tipologia}
                  onChange={(e) => setTipologia(e.target.value as TipologiaSoggiorno)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                >
                  <option value="Affitto Breve">Affitto Breve</option>
                  <option value="Turistico">Turistico</option>
                  <option value="Transitorio">Transitorio</option>
                  <option value="Studenti">Studenti</option>
                  <option value="Comodato">Comodato</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-center">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">Durata Soggiorno</span>
                <strong className="text-slate-900 dark:text-white font-mono text-sm">{giorniTotali} {giorniTotali === 1 ? 'giorno' : 'giorni'}</strong>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>Canone Soggiorno (€)</span>
                  <span className="text-[9px] text-slate-500">virgola o punto</span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={canoneTotaleStr}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9.,]/g, '');
                    setCanoneTotaleStr(clean);
                    const num = parseFloat(clean.replace(',', '.'));
                    setCanoneTotale(isNaN(num) ? 0 : num);
                  }}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono font-bold"
                  placeholder="350,00"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>Deposito Cauzionale (€)</span>
                  <span className="text-[9px] text-slate-500">virgola o punto</span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={depositoCauzionaleStr}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9.,]/g, '');
                    setDepositoCauzionaleStr(clean);
                    const num = parseFloat(clean.replace(',', '.'));
                    setDepositoCauzionale(isNaN(num) ? 0 : num);
                  }}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono"
                  placeholder="100,00"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 text-[11px] mb-1">Stato Pagamento</label>
                <select
                  value={statoPagamento}
                  onChange={(e) => setStatoPagamento(e.target.value as any)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white"
                >
                  <option value="in_attesa">In Attesa Saldo</option>
                  <option value="acconto">Acconto Versato</option>
                  <option value="saldato">Interamente Saldato</option>
                </select>
              </div>
            </div>
          </div>

            {/* Note Aggiuntive & Accordi Soggiorno */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Note Soggiorno & Accordi Particolari</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="es. Check-in ore 15:00, chiavi riconsegnate al check-out, deposito rimborsato."
                className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}

        {/* TAB 2: ⚡ LUCE (FASCE A1 / A2 / A3) */}
        {activeTab === 'luce' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            {/* UTENZA A: ENERGIA ELETTRICA / LUCE (Fasce A1, A2, A3) */}
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                    <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    a) Energia Elettrica / Luce (Fasce A1, A2, A3)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      Consumo: <strong>{totaleKwhLuce} kWh</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Quota Ospite: <strong>€ {importoLuce.toFixed(2)}</strong>
                    </span>
                    {quotaProprietarioLuce > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        Quota Scoperta Prop.: <strong>€ {quotaProprietarioLuce.toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* MODALITÀ: ARCHIVIO BOLLETTE vs INSERIMENTO MANUALE */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-850 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Modalità Determinazione Costo Unitario Luce:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLuceModalita('archivio_bollette')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          luceModalita === 'archivio_bollette'
                            ? 'bg-amber-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FolderDown className="w-3 h-3" />
                        <span>👉 Archivio Bollette</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLuceModalita('manuale')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          luceModalita === 'manuale'
                            ? 'bg-amber-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>👉 Inserimento Manuale</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-1">
                    <div className="sm:col-span-3">
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                          <Link className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          Seleziona Bolletta Luce Registrata ({immobileCodice})
                        </span>
                        <span className="text-[10px] text-amber-700 dark:text-amber-300 font-mono">
                          {bolletteLuce.length} bollette trovate per questa unità
                        </span>
                      </label>
                      <select
                        value={luceBollettaRifId}
                        onChange={(e) => handleSelectBollettaLuce(e.target.value)}
                        disabled={luceModalita === 'manuale'}
                        className={`w-full bg-slate-100 dark:bg-slate-950 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:border-amber-400 transition ${
                          luceModalita === 'manuale' ? 'opacity-40 cursor-not-allowed bg-white/60 dark:bg-slate-900/60' : ''
                        }`}
                      >
                        <option value="">
                          {luceModalita === 'manuale'
                            ? '-- Disabilitato in Inserimento Manuale --'
                            : '-- Seleziona Bolletta Luce Registrata --'}
                        </option>
                        {bolletteLuce.length > 0 ? (
                          <optgroup label={`-- Bollette Luce per ${immobileCodice} (${bolletteLuce.length}) --`}>
                            {bolletteLuce.map(b => (
                              <option key={b.id} value={b.id}>
                                N° {b.numeroBolletta} ({b.fornitore}) - € {b.importoTotale.toFixed(2)} • Consumo: {b.consumoAcquaLuce || 'N/D'} • Periodo {b.periodoDa} - {b.periodoA}
                              </option>
                            ))}
                          </optgroup>
                        ) : (
                          <option value="" disabled>-- Nessuna bolletta Luce salvata per {immobileCodice} --</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Importo Fattura (€)</span>
                        {luceModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-amber-600 dark:text-amber-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={luceImportoStr}
                        readOnly={luceModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setLuceImportoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setLuceImportoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                          luceModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-amber-800 dark:text-amber-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400'
                        }`}
                        placeholder="140,00"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Consumo Fattura (kWh)</span>
                        {luceModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-amber-600 dark:text-amber-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={luceConsumoStr}
                        readOnly={luceModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setLuceConsumoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setLuceConsumoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs transition ${
                          luceModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-amber-800 dark:text-amber-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-amber-400'
                        }`}
                        placeholder="400"
                      />
                    </div>

                    {/* CALCOLO AUTOMATICO COSTO UNITARIO: READONLY / NON MODIFICABILE A MANO */}
                    <div>
                      <label className="block text-amber-700 dark:text-amber-300 font-semibold text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          Costo Unitario [READONLY]
                        </span>
                        <span className="text-[9px] text-slate-600 dark:text-slate-400 font-mono">
                          = Importo / Consumo
                        </span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${luceCostoUnitario.toFixed(4)} € / kWh`}
                        className="w-full bg-slate-100 dark:bg-slate-950 border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-amber-700 dark:text-amber-300 font-mono font-bold text-xs cursor-not-allowed select-none shadow-inner"
                        title="Calcolato automaticamente: Importo Fattura / Consumo Fattura"
                      />
                    </div>
                  </div>
                </div>

                {/* RILEVAZIONE FASCE CONTATORE ELETTRICO (A1, A2, A3) CON FOTO (FOTO 1 - v5.32) */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-100 dark:from-slate-950 via-white dark:via-slate-900 to-indigo-50/80 dark:to-indigo-950/40 border-2 border-indigo-300 dark:border-indigo-900/50 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b-2 border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Rilevazione Fasce Contatore Elettrico (A1, A2, A3) con Foto
                    </span>
                    <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 border border-indigo-300 dark:border-indigo-800/50">
                      Energia Elettrica
                    </span>
                  </div>

                  {/* Sintesi Consumi calcolati */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-3 text-slate-700 dark:text-slate-300 flex-wrap">
                      <span>Fascia A1: <strong className="text-amber-600 dark:text-amber-400 font-mono">{deltaA1} kWh</strong></span>
                      <span>•</span>
                      <span>Fascia A2: <strong className="text-amber-600 dark:text-amber-400 font-mono">{deltaA2} kWh</strong></span>
                      <span>•</span>
                      <span>Fascia A3: <strong className="text-amber-600 dark:text-amber-400 font-mono">{deltaA3} kWh</strong></span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200">
                      Totale Consumo Luce: <strong className="text-emerald-600 dark:text-emerald-400 font-mono font-black text-sm">{totaleKwhLuce} kWh</strong>
                    </div>
                  </div>

                  {/* 1. LETTURA INIZIALE */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-300 block">
                      1. Lettura Iniziale (Inizio periodo):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Fascia A1 */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A1</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Ore di punta</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 1450"
                          value={a1Inizio}
                          onChange={(e) => setA1Inizio(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a1FotoInizio ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A1_INIZIO', 'Fascia A1 - Lettura Iniziale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A1</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A1 - Iniziale', url: a1FotoInizio })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a1FotoInizio} alt="A1 Iniziale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A1_INIZIO', 'Fascia A1 - Modifica Foto Iniziale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA1FotoInizio('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Fascia A2 */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A2</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Intermedia</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 1020"
                          value={a2Inizio}
                          onChange={(e) => setA2Inizio(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a2FotoInizio ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A2_INIZIO', 'Fascia A2 - Lettura Iniziale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A2</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A2 - Iniziale', url: a2FotoInizio })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a2FotoInizio} alt="A2 Iniziale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A2_INIZIO', 'Fascia A2 - Modifica Foto Iniziale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA2FotoInizio('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Fascia A3 */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A3</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Serali/Festivi</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 610"
                          value={a3Inizio}
                          onChange={(e) => setA3Inizio(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a3FotoInizio ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A3_INIZIO', 'Fascia A3 - Lettura Iniziale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A3</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A3 - Iniziale', url: a3FotoInizio })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a3FotoInizio} alt="A3 Iniziale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A3_INIZIO', 'Fascia A3 - Modifica Foto Iniziale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA3FotoInizio('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. LETTURA FINALE */}
                  <div className="space-y-2 pt-3 border-t-2 border-slate-300 dark:border-[#334155]">
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 block">
                      2. Lettura Finale (Fine periodo):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Fascia A1 Finale */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A1</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Ore di punta</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 1650"
                          value={a1Fine}
                          onChange={(e) => setA1Fine(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a1FotoFine ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A1_FINE', 'Fascia A1 - Lettura Finale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A1</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A1 - Finale', url: a1FotoFine })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a1FotoFine} alt="A1 Finale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A1_FINE', 'Fascia A1 - Modifica Foto Finale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA1FotoFine('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Fascia A2 Finale */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A2</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Intermedia</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 1040"
                          value={a2Fine}
                          onChange={(e) => setA2Fine(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a2FotoFine ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A2_FINE', 'Fascia A2 - Lettura Finale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A2</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A2 - Finale', url: a2FotoFine })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a2FotoFine} alt="A2 Finale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A2_FINE', 'Fascia A2 - Modifica Foto Finale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA2FotoFine('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Fascia A3 Finale */}
                      <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155]">
                        <div className="flex items-center justify-between">
                          <label className="block text-slate-900 dark:text-white font-bold text-xs">Fascia A3</label>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Serali/Festivi</span>
                        </div>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="es. 730"
                          value={a3Fine}
                          onChange={(e) => setA3Fine(e.target.value === '' ? '' : parseFloat(e.target.value))}
                          className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                        />
                        {!a3FotoFine ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload('LUCE_A3_FINE', 'Fascia A3 - Lettura Finale')}
                            className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Foto A3</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                            <div
                              onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Fascia A3 - Finale', url: a3FotoFine })}
                              className="flex items-center gap-1.5 cursor-pointer min-w-0"
                              title="Ingrandisci Foto"
                            >
                              <img src={a3FotoFine} alt="A3 Finale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                              <span className="text-slate-900 dark:text-white font-bold truncate max-w-[75px]">Foto OK</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => triggerPhotoUpload('LUCE_A3_FINE', 'Fascia A3 - Modifica Foto Finale')}
                                className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                                title="Cambia foto"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setA3FotoFine('')}
                                className="p-1 text-rose-500 hover:text-rose-400"
                                title="Rimuovi foto"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
            </div>
          </div>
        )}

        {/* TAB 3: 💧 ACQUA */}
        {activeTab === 'acqua' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            {/* UTENZA B: ACQUA (m³) */}
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                    <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    b) Acqua Potabile / Fornitura Idrica (m³)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                      Consumo: <strong>{deltaAcqua} m³</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Quota Ospite: <strong>€ {importoAcqua.toFixed(2)}</strong>
                    </span>
                    {quotaProprietarioAcqua > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        Quota Scoperta Prop.: <strong>€ {quotaProprietarioAcqua.toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* MODALITÀ: ARCHIVIO BOLLETTE vs MANUALE ACQUA */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-850 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Modalità Determinazione Costo Unitario Acqua:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAcquaModalita('archivio_bollette')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          acquaModalita === 'archivio_bollette'
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FolderDown className="w-3 h-3" />
                        <span>👉 Archivio Bollette</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAcquaModalita('manuale')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          acquaModalita === 'manuale'
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>👉 Inserimento Manuale</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-1">
                    <div className="sm:col-span-3">
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1 font-bold text-sky-700 dark:text-sky-300">
                          <Link className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          Seleziona Bolletta Acqua Registrata ({immobileCodice})
                        </span>
                        <span className="text-[10px] text-sky-700 dark:text-sky-300 font-mono">
                          {bolletteAcqua.length} bollette trovate per questa unità
                        </span>
                      </label>
                      <select
                        value={acquaBollettaRifId}
                        onChange={(e) => handleSelectBollettaAcqua(e.target.value)}
                        disabled={acquaModalita === 'manuale'}
                        className={`w-full bg-slate-100 dark:bg-slate-950 border border-sky-500/50 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:border-sky-400 transition ${
                          acquaModalita === 'manuale' ? 'opacity-40 cursor-not-allowed bg-white/60 dark:bg-slate-900/60' : ''
                        }`}
                      >
                        <option value="">
                          {acquaModalita === 'manuale'
                            ? '-- Disabilitato in Inserimento Manuale --'
                            : '-- Seleziona Bolletta Acqua Registrata --'}
                        </option>
                        {bolletteAcqua.length > 0 ? (
                          <optgroup label={`-- Bollette Acqua per ${immobileCodice} (${bolletteAcqua.length}) --`}>
                            {bolletteAcqua.map(b => (
                              <option key={b.id} value={b.id}>
                                N° {b.numeroBolletta} ({b.fornitore}) - € {b.importoTotale.toFixed(2)} • Consumo: {b.consumoAcquaLuce || 'N/D'} • Periodo {b.periodoDa} - {b.periodoA}
                              </option>
                            ))}
                          </optgroup>
                        ) : (
                          <option value="" disabled>-- Nessuna bolletta Acqua salvata per {immobileCodice} --</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Importo Fattura (€)</span>
                        {acquaModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-sky-600 dark:text-sky-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={acquaImportoStr}
                        readOnly={acquaModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setAcquaImportoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setAcquaImportoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                          acquaModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-sky-800 dark:text-sky-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-sky-400'
                        }`}
                        placeholder="66,00"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Consumo Fattura (m³)</span>
                        {acquaModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-sky-600 dark:text-sky-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={acquaConsumoStr}
                        readOnly={acquaModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setAcquaConsumoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setAcquaConsumoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs transition ${
                          acquaModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-sky-800 dark:text-sky-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-sky-400'
                        }`}
                        placeholder="30"
                      />
                    </div>

                    {/* CALCOLO AUTOMATICO COSTO UNITARIO ACQUA: READONLY */}
                    <div>
                      <label className="block text-sky-700 dark:text-sky-300 font-semibold text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Lock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          Costo Unitario [READONLY]
                        </span>
                        <span className="text-[9px] text-slate-600 dark:text-slate-400 font-mono">
                          = Importo / Consumo
                        </span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${acquaCostoUnitario.toFixed(4)} € / m³`}
                        className="w-full bg-slate-100 dark:bg-slate-950 border border-sky-500/50 rounded-lg px-2.5 py-1.5 text-sky-700 dark:text-sky-300 font-mono font-bold text-xs cursor-not-allowed select-none shadow-inner"
                        title="Calcolato automaticamente: Importo Fattura / Consumo Fattura"
                      />
                    </div>
                  </div>
                </div>

                {/* RILEVAZIONE CONTATORE ACQUA CON FOTO (COME IN FIGURA 2 - REQUISITO 4) */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-100 dark:from-slate-950 via-white dark:via-slate-900 to-sky-50/80 dark:to-sky-950/40 border-2 border-sky-300 dark:border-sky-900/50 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b-2 border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      Rilevazione Contatore Idrico con Foto Prova
                    </span>
                    <span className="text-[10px] text-sky-700 dark:text-sky-300 font-mono font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950 border border-sky-300 dark:border-sky-800/50">
                      Consumo: {deltaAcqua} m³
                    </span>
                  </div>

                  {/* 1. LETTURA INIZIALE */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-300 block">
                      1. Lettura Iniziale (Inizio periodo):
                    </span>
                    <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] max-w-md">
                      <div className="flex items-center justify-between">
                        <label className="block text-slate-900 dark:text-white font-bold text-xs">Lettura Ingresso (Check-in)</label>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Consumo m³</span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="es. 480"
                        value={acquaInizio}
                        onChange={(e) => setAcquaInizio(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                      />
                      {!acquaFotoInizio ? (
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload('ACQUA_INIZIO', 'Contatore Acqua - Lettura Iniziale')}
                          className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                        >
                          <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>Foto Acqua Ingresso</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                          <div
                            onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Acqua - Iniziale', url: acquaFotoInizio })}
                            className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            title="Ingrandisci Foto"
                          >
                            <img src={acquaFotoInizio} alt="Acqua Iniziale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                            <span className="text-slate-900 dark:text-white font-bold truncate max-w-[120px]">Foto OK</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerPhotoUpload('ACQUA_INIZIO', 'Modifica Foto Contatore Acqua (Iniziale)')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                              title="Cambia foto"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAcquaFotoInizio('')}
                              className="p-1 text-rose-500 hover:text-rose-400"
                              title="Rimuovi foto"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. LETTURA FINALE */}
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-300 block">
                      2. Lettura Finale (Fine periodo):
                    </span>
                    <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] max-w-md">
                      <div className="flex items-center justify-between">
                        <label className="block text-slate-900 dark:text-white font-bold text-xs">Lettura Uscita (Check-out)</label>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Consumo m³</span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="es. 483"
                        value={acquaFine}
                        onChange={(e) => setAcquaFine(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-cyan-400"
                      />
                      {!acquaFotoFine ? (
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload('ACQUA_FINE', 'Contatore Acqua - Lettura Finale')}
                          className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                        >
                          <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>Foto Acqua Uscita</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                          <div
                            onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Acqua - Finale', url: acquaFotoFine })}
                            className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            title="Ingrandisci Foto"
                          >
                            <img src={acquaFotoFine} alt="Acqua Finale" className="w-6 h-6 rounded object-cover border border-cyan-400" />
                            <span className="text-slate-900 dark:text-white font-bold truncate max-w-[120px]">Foto OK</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerPhotoUpload('ACQUA_FINE', 'Modifica Foto Contatore Acqua (Finale)')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-cyan-400"
                              title="Cambia foto"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAcquaFotoFine('')}
                              className="p-1 text-rose-500 hover:text-rose-400"
                              title="Rimuovi foto"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
        )}

        {/* TAB 4: 🔥 GAS */}
        {activeTab === 'gas' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            {/* UTENZA C: GAS (smc) */}
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                    <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    c) Gas Metano / GPL (smc)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                      Consumo: <strong>{deltaGas} smc</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Quota Ospite: <strong>€ {importoGas.toFixed(2)}</strong>
                    </span>
                    {quotaProprietarioGas > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        Quota Scoperta Prop.: <strong>€ {quotaProprietarioGas.toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* MODALITÀ: ARCHIVIO BOLLETTE vs MANUALE GAS */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-850 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Modalità Determinazione Costo Unitario Gas:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGasModalita('archivio_bollette')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          gasModalita === 'archivio_bollette'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FolderDown className="w-3 h-3" />
                        <span>👉 Archivio Bollette</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGasModalita('manuale')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          gasModalita === 'manuale'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>👉 Inserimento Manuale</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-1">
                    <div className="sm:col-span-3">
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300">
                          <Link className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                          Seleziona Bolletta Gas Registrata ({immobileCodice})
                        </span>
                        <span className="text-[10px] text-rose-700 dark:text-rose-300 font-mono">
                          {bolletteGas.length} bollette trovate per questa unità
                        </span>
                      </label>
                      <select
                        value={gasBollettaRifId}
                        onChange={(e) => handleSelectBollettaGas(e.target.value)}
                        disabled={gasModalita === 'manuale'}
                        className={`w-full bg-slate-100 dark:bg-slate-950 border border-rose-500/50 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:border-rose-400 transition ${
                          gasModalita === 'manuale' ? 'opacity-40 cursor-not-allowed bg-white/60 dark:bg-slate-900/60' : ''
                        }`}
                      >
                        <option value="">
                          {gasModalita === 'manuale'
                            ? '-- Disabilitato in Inserimento Manuale --'
                            : '-- Seleziona Bolletta Gas Registrata --'}
                        </option>
                        {bolletteGas.length > 0 ? (
                          <optgroup label={`-- Bollette Gas per ${immobileCodice} (${bolletteGas.length}) --`}>
                            {bolletteGas.map(b => (
                              <option key={b.id} value={b.id}>
                                N° {b.numeroBolletta} ({b.fornitore}) - € {b.importoTotale.toFixed(2)} • Consumo: {b.consumoAcquaLuce || 'N/D'} • Periodo {b.periodoDa} - {b.periodoA}
                              </option>
                            ))}
                          </optgroup>
                        ) : (
                          <option value="" disabled>-- Nessuna bolletta Gas salvata per {immobileCodice} --</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Importo Fattura (€)</span>
                        {gasModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-rose-600 dark:text-rose-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={gasImportoStr}
                        readOnly={gasModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setGasImportoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setGasImportoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                          gasModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-rose-800 dark:text-rose-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400'
                        }`}
                        placeholder="85,00"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Consumo Fattura (smc)</span>
                        {gasModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-rose-600 dark:text-rose-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={gasConsumoStr}
                        readOnly={gasModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setGasConsumoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setGasConsumoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs transition ${
                          gasModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-rose-800 dark:text-rose-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400'
                        }`}
                        placeholder="70"
                      />
                    </div>

                    {/* CALCOLO AUTOMATICO COSTO UNITARIO GAS: READONLY */}
                    <div>
                      <label className="block text-rose-700 dark:text-rose-300 font-semibold text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Lock className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                          Costo Unitario [READONLY]
                        </span>
                        <span className="text-[9px] text-slate-600 dark:text-slate-400 font-mono">
                          = Importo / Consumo
                        </span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${gasCostoUnitario.toFixed(4)} € / smc`}
                        className="w-full bg-slate-100 dark:bg-slate-950 border border-rose-500/50 rounded-lg px-2.5 py-1.5 text-rose-700 dark:text-rose-300 font-mono font-bold text-xs cursor-not-allowed select-none shadow-inner"
                        title="Calcolato automaticamente: Importo Fattura / Consumo Fattura"
                      />
                    </div>
                  </div>
                </div>

                {/* RILEVAZIONE CONTATORE GAS CON FOTO (COME IN FIGURA 2 - REQUISITO 4) */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-100 dark:from-slate-950 via-white dark:via-slate-900 to-rose-50/80 dark:to-rose-950/40 border-2 border-rose-300 dark:border-rose-900/50 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b-2 border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      Rilevazione Contatore Gas con Foto Prova
                    </span>
                    <span className="text-[10px] text-rose-700 dark:text-rose-300 font-mono font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950 border border-rose-300 dark:border-rose-800/50">
                      Consumo: {deltaGas} smc
                    </span>
                  </div>

                  {/* 1. LETTURA INIZIALE */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-300 block">
                      1. Lettura Iniziale (Inizio periodo):
                    </span>
                    <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] max-w-md">
                      <div className="flex items-center justify-between">
                        <label className="block text-slate-900 dark:text-white font-bold text-xs">Lettura Ingresso (Check-in)</label>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Consumo smc</span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="es. 1250"
                        value={gasInizio}
                        onChange={(e) => setGasInizio(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-rose-400"
                      />
                      {!gasFotoInizio ? (
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload('GAS_INIZIO', 'Contatore Gas - Lettura Iniziale')}
                          className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                        >
                          <Camera className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>Foto Gas Ingresso</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                          <div
                            onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Gas - Iniziale', url: gasFotoInizio })}
                            className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            title="Ingrandisci Foto"
                          >
                            <img src={gasFotoInizio} alt="Gas Iniziale" className="w-6 h-6 rounded object-cover border border-rose-400" />
                            <span className="text-slate-900 dark:text-white font-bold truncate max-w-[120px]">Foto OK</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerPhotoUpload('GAS_INIZIO', 'Modifica Foto Contatore Gas (Iniziale)')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400"
                              title="Cambia foto"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setGasFotoInizio('')}
                              className="p-1 text-rose-500 hover:text-rose-400"
                              title="Rimuovi foto"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. LETTURA FINALE */}
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-300 block">
                      2. Lettura Finale (Fine periodo):
                    </span>
                    <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-[#0b1120] border-2 border-slate-300 dark:border-[#334155] max-w-md">
                      <div className="flex items-center justify-between">
                        <label className="block text-slate-900 dark:text-white font-bold text-xs">Lettura Uscita (Check-out)</label>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">Consumo smc</span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="es. 1290"
                        value={gasFine}
                        onChange={(e) => setGasFine(e.target.value === '' ? '' : parseFloat(e.target.value))}
                        className="w-full bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono font-bold text-xs focus:outline-none focus:border-rose-400"
                      />
                      {!gasFotoFine ? (
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload('GAS_FINE', 'Contatore Gas - Lettura Finale')}
                          className="w-full py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                        >
                          <Camera className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>Foto Gas Uscita</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between p-1.5 rounded-xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] text-xs">
                          <div
                            onClick={() => setPreviewPhotoUrl({ title: 'Foto Contatore Gas - Finale', url: gasFotoFine })}
                            className="flex items-center gap-1.5 cursor-pointer min-w-0"
                            title="Ingrandisci Foto"
                          >
                            <img src={gasFotoFine} alt="Gas Finale" className="w-6 h-6 rounded object-cover border border-rose-400" />
                            <span className="text-slate-900 dark:text-white font-bold truncate max-w-[120px]">Foto OK</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => triggerPhotoUpload('GAS_FINE', 'Modifica Foto Contatore Gas (Finale)')}
                              className="p-1 text-slate-600 dark:text-slate-400 hover:text-rose-400"
                              title="Cambia foto"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setGasFotoFine('')}
                              className="p-1 text-rose-500 hover:text-rose-400"
                              title="Rimuovi foto"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
        )}

        {/* TAB 5: 🗑️ TARI & MANUTENZIONI */}
        {activeTab === 'tari' && (
          <div className="space-y-4 max-w-5xl mx-auto">
            {/* UTENZA D: TARI (Tassa Rifiuti - Pro-rata Giorni) */}
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                    <Trash2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    d) TARI (Tassa Rifiuti - Pro-rata {giorniTotali} gg)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Soggiorno: <strong>{giorniTotali} giorni</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Quota Ospite TARI: <strong>€ {importoTari.toFixed(2)}</strong>
                    </span>
                    {quotaProprietarioTari > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                        Quota Scoperta Prop.: <strong>€ {quotaProprietarioTari.toFixed(2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* MODALITÀ TARI: ARCHIVIO vs MANUALE */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-850 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Modalità Determinazione Tariffa Giornaliera TARI:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTariModalita('archivio_bollette')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          tariModalita === 'archivio_bollette'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FolderDown className="w-3 h-3" />
                        <span>👉 Archivio TARI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTariModalita('manuale')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                          tariModalita === 'manuale'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>👉 Inserimento Manuale</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-1">
                    <div className="sm:col-span-3">
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                          <Link className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Seleziona Avviso / Bolletta TARI Registrata ({immobileCodice})
                        </span>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-mono">
                          {bolletteTari.length} avvisi trovati per questa unità
                        </span>
                      </label>
                      <select
                        value={tariBollettaRifId}
                        onChange={(e) => handleSelectBollettaTari(e.target.value)}
                        disabled={tariModalita === 'manuale'}
                        className={`w-full bg-slate-100 dark:bg-slate-950 border border-emerald-500/50 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:border-emerald-400 transition ${
                          tariModalita === 'manuale' ? 'opacity-40 cursor-not-allowed bg-white/60 dark:bg-slate-900/60' : ''
                        }`}
                      >
                        <option value="">
                          {tariModalita === 'manuale'
                            ? '-- Disabilitato in Inserimento Manuale --'
                            : '-- Seleziona TARI Registrata --'}
                        </option>
                        {bolletteTari.length > 0 ? (
                          <optgroup label={`-- Avvisi TARI per ${immobileCodice} (${bolletteTari.length}) --`}>
                            {bolletteTari.map(b => (
                              <option key={b.id} value={b.id}>
                                Avviso TARI N° {b.numeroBolletta} - € {b.importoTotale.toFixed(2)} • Copertura: {b.ggTotali || 365} giorni
                              </option>
                            ))}
                          </optgroup>
                        ) : (
                          <option value="" disabled>-- Nessun avviso TARI salvato per {immobileCodice} --</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Importo TARI (€)</span>
                        {tariModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [virgola o punto]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tariImportoStr}
                        readOnly={tariModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setTariImportoStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setTariImportoFattura(isNaN(num) ? 0 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                          tariModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-emerald-800 dark:text-emerald-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-400'
                        }`}
                        placeholder="320,00"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 text-[10px] mb-1 flex items-center justify-between">
                        <span>Giorni Coperti da TARI</span>
                        {tariModalita === 'archivio_bollette' ? (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> [READONLY da Archivio]
                          </span>
                        ) : (
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-mono">
                            [giorni fattura]
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tariGiorniStr}
                        readOnly={tariModalita === 'archivio_bollette'}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                          setTariGiorniStr(val);
                          const num = parseFloat(val.replace(',', '.'));
                          setTariGiorniFattura(isNaN(num) ? 365 : num);
                        }}
                        className={`w-full rounded-lg px-2.5 py-1.5 font-mono text-xs transition ${
                          tariModalita === 'archivio_bollette'
                            ? 'bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-750 text-emerald-800 dark:text-emerald-200 cursor-not-allowed select-none'
                            : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-400'
                        }`}
                        placeholder="365"
                      />
                    </div>

                    {/* CALCOLO AUTOMATICO COSTO GIORNALIERO TARI: READONLY */}
                    <div>
                      <label className="block text-emerald-700 dark:text-emerald-300 font-semibold text-[10px] mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Quota / Giorno [READONLY]
                        </span>
                        <span className="text-[9px] text-slate-600 dark:text-slate-400 font-mono">
                          = Importo / Giorni
                        </span>
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${tariTariffaGiornaliera.toFixed(4)} € / giorno`}
                        className="w-full bg-slate-100 dark:bg-slate-950 border border-emerald-500/50 rounded-lg px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-xs cursor-not-allowed select-none shadow-inner"
                        title="Calcolato automaticamente: Importo TARI / Giorni Bolletta"
                      />
                    </div>
                  </div>
                </div>
              </div>

          </div>
        )}

        {/* TAB 6: 📊 SCHEDA RIEPILOGO TOTALI & COMANDI (FOTO_1 E FOTO_2 IN SCHEDA DEDICATA) */}
        {activeTab === 'riepilogo' && (
          <div className="space-y-4 max-w-5xl mx-auto animate-in fade-in">
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-100 dark:bg-[#070b14] border-2 border-indigo-500/50 shadow-2xl space-y-5">
              
              {/* Header Scheda Riepilogo: Titolo affiancato al pulsante compatto info (i) */}
              <div className="flex items-center justify-between pb-4 border-b-2 border-slate-300 dark:border-[#334155]">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/40">
                    <Euro className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h4 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                    <span>Scheda Riepilogo Economico & Comandi</span>
                    <InfoButton 
                      title="Riepilogo Economico & Comandi" 
                      text="Quadro complessivo del soggiorno, canone, consumi utenze e comandi di salvataggio modifiche." 
                    />
                  </h4>
                </div>
              </div>

              {/* FOTO_2: TOTALE DOVUTO CONDUTTORE & BREAKDOWN */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/40 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block tracking-wider">
                    TOTALE DOVUTO CONDUTTORE
                  </span>
                  <strong className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 block">
                    € {totaleDovutoConduttore.toFixed(2)}
                  </strong>
                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    statoPagamento === 'saldato'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  }`}>
                    {statoPagamento === 'saldato' ? 'SALDATO' : 'DA SALDARE'}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block tracking-wider">
                    🏠 Canone Alloggio
                  </span>
                  <strong className="text-2xl font-black font-mono text-slate-900 dark:text-white block">
                    € {(canoneTotale || 0).toFixed(2)}
                  </strong>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                    {giorniTotali} giorni di soggiorno ({tipologia})
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-500/40 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block tracking-wider">
                    ⚡ Totale Spese Utenze
                  </span>
                  <strong className="text-2xl font-black font-mono text-sky-600 dark:text-sky-400 block">
                    € {totaleUtenzeCalcolato.toFixed(2)}
                  </strong>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                    Somma ricalcolata Luce + Acqua + Gas + TARI
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-[#334155] space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block tracking-wider">
                    📅 Durata Soggiorno
                  </span>
                  <strong className="text-2xl font-black font-mono text-amber-700 dark:text-amber-300 block">
                    {giorniTotali} giorni
                  </strong>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 block font-mono">
                    {checkIn || '-'} ➔ {checkOut || '-'}
                  </span>
                </div>
              </div>

              {/* Dettaglio Utenze 4 Colonne */}
              <div className="space-y-2 pt-2">
                <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Breakdown Analitico Utenze Ospite:
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/50 space-y-1">
                    <span className="text-amber-600 dark:text-amber-400 font-bold text-xs flex items-center gap-1">
                      ⚡ Luce (Fasce A1/A2/A3)
                    </span>
                    <strong className="text-xl font-bold font-mono text-slate-900 dark:text-white block">
                      € {importoLuce.toFixed(2)}
                    </strong>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                      Consumo: {totaleKwhLuce.toFixed(2)} kWh
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800/50 space-y-1">
                    <span className="text-sky-600 dark:text-sky-400 font-bold text-xs flex items-center gap-1">
                      💧 Acqua
                    </span>
                    <strong className="text-xl font-bold font-mono text-slate-900 dark:text-white block">
                      € {importoAcqua.toFixed(2)}
                    </strong>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                      Consumo: {deltaAcqua.toFixed(2)} m³
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/50 space-y-1">
                    <span className="text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center gap-1">
                      🔥 Gas
                    </span>
                    <strong className="text-xl font-bold font-mono text-slate-900 dark:text-white block">
                      € {importoGas.toFixed(2)}
                    </strong>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                      Consumo: {deltaGas.toFixed(2)} Smc
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/50 space-y-1">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1">
                      🗑️ TARI
                    </span>
                    <strong className="text-xl font-bold font-mono text-slate-900 dark:text-white block">
                      € {importoTari.toFixed(2)}
                    </strong>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400 block">
                      Pro-rata {giorniTotali} giorni
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer Scheda Riepilogo: comandi d'azione unici in basso */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t-2 border-slate-300 dark:border-[#334155]">
                <button
                  type="button"
                  onClick={handleRipristinaCalcolato}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 font-bold text-xs border-2 border-amber-500/50 transition cursor-pointer active:scale-95 shadow-sm"
                  title="Ricalcola le tariffe e i parametri in base alle bollette registrate"
                >
                  <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Ripristina Calcolato</span>
                </button>

                <div className="w-full sm:w-auto flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs border-2 border-slate-300 dark:border-[#334155] transition cursor-pointer active:scale-95 shadow-sm"
                    title="Chiudi senza salvare"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                    <span>Chiudi</span>
                  </button>

                  <button
                    type="submit"
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-xs sm:text-sm border-2 border-fuchsia-400/60 shadow-lg shadow-fuchsia-500/15 dark:shadow-fuchsia-950/60 transition active:scale-95 cursor-pointer"
                    title="Salva le modifiche del soggiorno e delle letture"
                  >
                    <Check className="w-4 h-4" />
                    <span>✓ Salva Modifiche</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

          </div>
        </form>

      </div>

      {/* MODAL UNIVERSALE SCELTA FOTOCAMERA O GALLERIA (Requisito 2 / FOTO 1) */}
      {activePhotoChooser && (
        <ModalUniversalMediaChooser
          isOpen={true}
          onClose={() => setActivePhotoChooser(null)}
          title={activePhotoChooser.title}
          acceptTypes="image-only"
          onFilesSelected={handlePhotoFilesSelected}
        />
      )}

      {/* MODAL ANTEPRIMA FOTO INGRANDITA */}
      {previewPhotoUrl && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-3xl p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {previewPhotoUrl.title}
              </h4>
              <div className="flex items-center gap-1.5">
                <a
                  href={previewPhotoUrl.url}
                  download={`${previewPhotoUrl.title.replace(/\s+/g, '_')}.jpg`}
                  className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-lg transition"
                  title="Scarica Foto"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhotoUrl(null)}
                  className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-black/50 rounded-2xl p-2 max-h-[65vh] overflow-hidden">
              <AuthenticatedImage
                src={previewPhotoUrl.url}
                alt={previewPhotoUrl.title}
                fileName={previewPhotoUrl.title}
                className="max-h-[60vh] max-w-full object-contain rounded-xl"
              />
            </div>
            <div className="text-right pt-1">
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold"
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RAPIDO CREAZIONE OSPITE CON TASTO "+" */}
      {isQuickGuestOpen && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-750 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                  Nuovo Ospite / Inquilino Rapido
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickGuestOpen(false)}
                className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateQuickGuest} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Nome e Cognome *</label>
                <input
                  type="text"
                  required
                  placeholder="es. Mario Rossi"
                  value={newGuestNome}
                  onChange={(e) => setNewGuestNome(e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">Telefono</label>
                  <input
                    type="tel"
                    placeholder="Cellulare"
                    value={newGuestTelefono}
                    onChange={(e) => setNewGuestTelefono(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="Indirizzo email"
                    value={newGuestEmail}
                    onChange={(e) => setNewGuestEmail(e.target.value)}
                    className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Codice Fiscale / Documento</label>
                <input
                  type="text"
                  placeholder="Codice Fiscale o Carta d'Identità"
                  value={newGuestCF}
                  onChange={(e) => setNewGuestCF(e.target.value.toUpperCase())}
                  className="w-full bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsQuickGuestOpen(false)}
                  className="px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-md transition"
                >
                  Aggiungi & Seleziona
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
