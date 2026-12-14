import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImageUp,
  Layers,
  Plus,
  QrCode,
  ScanBarcode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createProductsBatch } from '../lib/dataService';
import { evaluateVaultScanAndSerial, parseScannedQrOrBarcode } from '../lib/vaultScanner';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type RecallNotice,
} from '../types/tracenest';

export interface BatchQueueItem {
  tempId: string;
  barcode: string;
  name: string;
  brand: string;
  modelNumber: string;
  serialNumber: string;
  batchNumber: string;
  category: ProductCategory;
}

const QUICK_SAMPLE_SCANS: Array<{
  label: string;
  subtitle: string;
  rawCode: string;
  serial?: string;
  name: string;
  brand: string;
  modelNumber: string;
  batchNumber: string;
  category: ProductCategory;
}> = [
  {
    label: 'AromaCraft Kettle GS1 QR + Serial (Recall Match)',
    subtitle: 'GS1 Digital Link · GTIN 8901234560012 · Serial AC1420',
    rawCode: 'https://id.gs1.org/01/08901234560012/21/AC1420?10=BATCH-2025-K09',
    serial: 'AC1420',
    name: 'Precision Pour Electric Kettle 1.0L',
    brand: 'AromaCraft',
    modelNumber: 'AC-EK100',
    batchNumber: 'BATCH-2025-K09',
    category: 'Electrical appliances',
  },
  {
    label: 'VoltaGrid Power Bank UPC + Serial (Verify)',
    subtitle: 'UPC 8901234560036 · Model VG-10K-SLIM · Serial VG884210',
    rawCode: '8901234560036',
    serial: 'VG884210',
    name: 'Volta Slim 10000mAh Power Bank',
    brand: 'VoltaGrid',
    modelNumber: 'VG-10K-SLIM',
    batchNumber: 'LOT-2025-88A',
    category: 'Electronics',
  },
  {
    label: 'AeraHome Purifier Serial Scan (Clear Record)',
    subtitle: 'Serial AH992014 · Model AH-H13-300',
    rawCode: 'AH992014',
    serial: 'AH992014',
    name: 'Aera Pure H13 HEPA Air Purifier',
    brand: 'AeraHome',
    modelNumber: 'AH-H13-300',
    batchNumber: 'AH-2026-B4',
    category: 'Electrical appliances',
  },
  {
    label: 'AeroHeat Kettle 1.5L (New Unregistered Barcode)',
    subtitle: 'EAN-13 8901425009123 · Model AK-150 · Serial AHK-7741',
    rawCode: '8901425009123',
    serial: 'AHK-7741',
    name: 'AeroHeat Electric Kettle 1.5L',
    brand: 'AeroHeat',
    modelNumber: 'AK-150',
    batchNumber: 'LOT-2025-19A',
    category: 'Electrical appliances',
  },
];

interface BarcodeDetectorResultLike {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement | ImageBitmap): Promise<BarcodeDetectorResultLike[]>;
}

interface BarcodeDetectorStatic {
  new (opts?: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

const REQUESTED_FORMATS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'data_matrix',
  'itf',
];

export function BarcodeScannerModal({
  open,
  onClose,
  products,
  notices = [],
  initialMode = 'lookup',
  onBatchCommitted,
}: {
  open: boolean;
  onClose: () => void;
  products: Product[];
  notices?: RecallNotice[];
  initialMode?: 'lookup' | 'batch';
  onBatchCommitted?: (result: { createdCount: number; matchCount: number }) => void;
}) {
  const { user, apiFetch } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'lookup' | 'batch'>(initialMode);
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'unavailable'>('idle');
  const [cameraStatusText, setCameraStatusText] = useState(
    'Use your device camera to scan QR Digital Passports, UPC, EAN-13, or Code 128 barcodes, upload a label photo, or test with sample codes.',
  );
  const [manualCode, setManualCode] = useState('');
  const [serialVerifyInput, setSerialVerifyInput] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState('');

  // Continuous Batch Queue state
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [committing, setCommitting] = useState(false);
  const [commitMessage, setCommitMessage] = useState<string | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  const activeScanQuery = (lastScannedCode || manualCode).trim();

  const evaluation = useMemo(() => {
    if (!activeScanQuery) return null;
    return evaluateVaultScanAndSerial({
      rawScan: activeScanQuery,
      serialToVerify: serialVerifyInput,
      products,
      notices,
    });
  }, [activeScanQuery, serialVerifyInput, products, notices]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState('idle');
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [open, onClose]);

  const handleDetectedCode = (
    raw: string,
    presetMeta?: Partial<Omit<BatchQueueItem, 'tempId' | 'barcode'>> & { serial?: string },
  ) => {
    const code = raw.trim();
    if (!code) return;
    const parsed = parseScannedQrOrBarcode(code);
    setLastScannedCode(code);
    setManualCode(code);

    const decodedSerial = presetMeta?.serial || parsed.serialNumber;
    if (decodedSerial) {
      setSerialVerifyInput(decodedSerial);
    }

    if (mode === 'batch') {
      const normalizedBarcode = parsed.barcode || code;
      setBatchQueue((prev) => {
        if (prev.some((item) => item.barcode.toLowerCase() === normalizedBarcode.toLowerCase())) {
          return prev;
        }
        const existing = products.find(
          (p) => (p.barcode || '').trim().toLowerCase() === normalizedBarcode.toLowerCase(),
        );
        return [
          ...prev,
          {
            tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            barcode: normalizedBarcode,
            name: presetMeta?.name || existing?.name || `Scanned Asset ${normalizedBarcode.slice(-6)}`,
            brand: presetMeta?.brand || existing?.brand || 'Generic OEM',
            modelNumber:
              presetMeta?.modelNumber ||
              parsed.modelNumber ||
              existing?.modelNumber ||
              `SKU-${normalizedBarcode.slice(-5)}`,
            serialNumber: decodedSerial || existing?.serialNumber || '',
            batchNumber:
              presetMeta?.batchNumber ||
              parsed.batchNumber ||
              existing?.batchNumber ||
              `LOT-${new Date().getFullYear()}-01`,
            category: presetMeta?.category || existing?.category || 'Electronics',
          },
        ];
      });
    }
  };

  const createBarcodeDetector = async (): Promise<BarcodeDetectorLike | null> => {
    const DetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorStatic }
    ).BarcodeDetector;
    if (!DetectorCtor) return null;

    try {
      let formats = REQUESTED_FORMATS;
      if (typeof DetectorCtor.getSupportedFormats === 'function') {
        const supported = await DetectorCtor.getSupportedFormats();
        const filtered = REQUESTED_FORMATS.filter((f) => supported.includes(f));
        if (filtered.length > 0) formats = filtered;
      }
      return new DetectorCtor({ formats });
    } catch {
      return new DetectorCtor();
    }
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setCameraStatusText(
        'Live camera streaming is unavailable in this browser context. Enter a code, upload a QR/barcode image, or select a sample probe.',
      );
      return;
    }
    setCameraState('starting');
    setCameraStatusText('Requesting camera permission...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('active');

      const detector = await createBarcodeDetector();
      if (!detector) {
        setCameraStatusText(
          'Camera stream active. Native BarcodeDetector API is unavailable in this browser — enter scanned code or serial manually.',
        );
        return;
      }

      setCameraStatusText(
        mode === 'batch'
          ? 'Camera scanning active (Batch Mode): hold QR codes or barcodes in frame.'
          : 'Camera scanning active: align QR passport, UPC/EAN barcode, or serial label in frame.',
      );

      let lastTick = 0;
      const scanFrame = async (ts: number) => {
        if (!streamRef.current || !videoRef.current) return;
        if (ts - lastTick > 400 && videoRef.current.readyState >= 2) {
          lastTick = ts;
          try {
            const barcodes = await detector.detect(videoRef.current);
            const firstValue = barcodes.find((b) => Boolean(b.rawValue))?.rawValue;
            if (firstValue) {
              handleDetectedCode(firstValue);
            }
          } catch {
            // Keep scanning gracefully across transient frame read errors
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraState('unavailable');
      setCameraStatusText(
        'Camera permission declined or no device camera attached. Use manual entry, image scan, or sample probes.',
      );
    }
  };

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const detector = await createBarcodeDetector();
    if (!detector) {
      setCameraStatusText(
        'Optical image decoding requires native BarcodeDetector support in Chromium/Edge/Android. Type the code or serial directly on the right.',
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const found = await detector.detect(bitmap);
      bitmap.close?.();
      const firstValue = found.find((b) => Boolean(b.rawValue))?.rawValue;
      if (firstValue) {
        handleDetectedCode(firstValue);
        setCameraStatusText(`Decoded "${firstValue}" from ${file.name}.`);
      } else {
        setCameraStatusText(`No readable QR code or barcode found in ${file.name}.`);
      }
    } catch {
      setCameraStatusText(`Unable to decode QR or barcode from ${file.name}.`);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDetectedCode(manualCode.trim());
    if (mode === 'batch') {
      setManualCode('');
    }
  };

  const handleCommitBatch = async () => {
    if (!user || batchQueue.length === 0) return;
    setCommitting(true);
    setCommitError(null);
    setCommitMessage(null);
    try {
      const payload = batchQueue.map((item) => ({
        name: item.name.trim() || `Scanned Item ${item.barcode}`,
        brand: item.brand.trim() || 'Generic OEM',
        manufacturer: item.brand.trim() || 'Generic OEM',
        category: item.category,
        collectionName: 'Home',
        roomLocation: 'Intake Staging',
        barcode: item.barcode,
        modelNumber: item.modelNumber.trim(),
        serialNumber: item.serialNumber.trim(),
        batchNumber: item.batchNumber.trim(),
        lotNumber: '',
        purchaseDate: new Date().toISOString().slice(0, 10),
        purchasePrice: '',
        currency: 'INR',
        seller: '',
        warrantyProvider: '',
        warrantyStartDate: '',
        warrantyExpiryDate: '',
        expiryDate: '',
        notes: 'Registered via Optical QR & Batch Barcode Scanner',
        imageUrl: '',
        alertSubscription: true,
      }));
      const res = await createProductsBatch(user, payload, 'Optical Camera QR/Barcode Scanner', apiFetch);
      setCommitMessage(
        `Committed ${res.products.length} item(s) to Vault (${res.matchCount} recall match(es) detected).`,
      );
      setBatchQueue([]);
      onBatchCommitted?.({ createdCount: res.products.length, matchCount: res.matchCount });
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : 'Batch commit failed.');
    } finally {
      setCommitting(false);
    }
  };

  const newProductHref = useMemo(() => {
    const params = new URLSearchParams();
    const parsed = evaluation?.parsed;
    const barcodeVal = parsed?.barcode || (parsed?.format === 'gtin_barcode' ? parsed.raw : activeScanQuery);
    if (barcodeVal) params.set('barcode', barcodeVal);
    if (serialVerifyInput.trim()) params.set('serial', serialVerifyInput.trim());
    if (parsed?.modelNumber) params.set('model', parsed.modelNumber);
    if (parsed?.batchNumber) params.set('batch', parsed.batchNumber);
    return `/vault/new?${params.toString()}`;
  }, [evaluation, activeScanQuery, serialVerifyInput]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Camera QR, Barcode, and Serial Number Verification Scanner"
    >
      <div className="tn-panel rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl border border-cyan-500/35">
        <div className="p-4 sm:p-5 border-b border-[var(--tn-border)] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-[var(--tn-cyan)] shrink-0">
                <ScanBarcode className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Camera QR, Barcode &amp; Serial Verification Scanner
                </h2>
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Instant Vault item lookup, serial number verification, GS1 Digital Link parsing, and batch intake.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close scanner modal"
              className="p-1.5 rounded-lg text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] tn-panel-elevated shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex p-0.5 rounded-lg tn-panel-elevated text-xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setMode('lookup')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap text-center ${
                mode === 'lookup'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
              Lookup &amp; Verify Serial
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap text-center ${
                mode === 'batch'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
              Batch Intake
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Camera Preview & Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-6 tn-panel-elevated rounded-xl p-3 flex flex-col justify-between gap-3">
              <div className="relative rounded-lg overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-800">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
                />
                {cameraState !== 'active' && (
                  <div className="text-center px-4 py-6 space-y-2">
                    <Camera className="w-8 h-8 mx-auto text-cyan-400/75" aria-hidden="true" />
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraStatusText}</p>
                  </div>
                )}
                {cameraState === 'active' && (
                  <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-cyan-400/60 rounded-lg" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cameraState === 'active' ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="flex-1 py-2 px-3 text-xs font-medium text-red-100 bg-red-600/85 hover:bg-red-600 rounded-lg whitespace-nowrap"
                  >
                    Stop Camera Stream
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={cameraState === 'starting'}
                    className="flex-1 py-2 px-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-60 whitespace-nowrap"
                  >
                    {cameraState === 'starting' ? 'Connecting Camera...' : 'Activate Device Camera'}
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileScan}
                  className="sr-only"
                  aria-label="Upload QR code or barcode image"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 py-2 px-3 text-xs font-medium tn-panel text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
                >
                  <ImageUp className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                  Scan Photo
                </button>
              </div>
            </div>

            {/* Manual Entry + Serial Number Verification + Quick Sample Scans */}
            <div className="md:col-span-6 space-y-3">
              <form onSubmit={handleManualSubmit} className="space-y-2.5">
                <div>
                  <label htmlFor="scanner-manual-input" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                    {mode === 'batch'
                      ? 'Scan or Enter Barcode / GS1 QR to Queue'
                      : 'Barcode, GS1 QR Link, Passport URL, Serial, or Model'}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[var(--tn-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="scanner-manual-input"
                        type="text"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                        placeholder="e.g., 8901234560012 or AC1420"
                        className="tn-input w-full pl-8 pr-3 py-2 text-xs font-mono rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
                    >
                      {mode === 'batch' ? 'Queue Item' : 'Lookup & Verify'}
                    </button>
                  </div>
                </div>

                {mode === 'lookup' && (
                  <div>
                    <label htmlFor="scanner-serial-input" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                      Serial Number to Verify Against Vault &amp; Recalls (Optional)
                    </label>
                    <input
                      id="scanner-serial-input"
                      type="text"
                      value={serialVerifyInput}
                      onChange={(e) => setSerialVerifyInput(e.target.value)}
                      placeholder="Auto-filled from GS1 QR or enter unit serial (e.g., AC1420)"
                      className="tn-input w-full px-3 py-2 text-xs font-mono rounded-lg"
                    />
                  </div>
                )}
              </form>

              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--tn-text-muted)]">
                  Instant Sample Probes (Camera-Free Verification):
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {QUICK_SAMPLE_SCANS.map((sample) => (
                    <button
                      key={sample.rawCode}
                      type="button"
                      onClick={() => handleDetectedCode(sample.rawCode, sample)}
                      className="w-full text-left px-3 py-2 rounded-lg tn-panel-elevated hover:border-cyan-400/50 transition-colors flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--tn-text-primary)] truncate">{sample.label}</p>
                        <p className="font-mono text-[10px] text-[var(--tn-text-muted)] truncate">
                          {sample.subtitle}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--tn-cyan)] font-medium shrink-0">
                        {mode === 'batch' ? '+ Queue' : 'Probe'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {commitMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{commitMessage}</span>
            </div>
          )}
          {commitError && (
            <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-700 dark:text-red-300">
              {commitError}
            </div>
          )}

          {/* Mode-Specific Results */}
          {mode === 'lookup' ? (
            <div className="pt-3 border-t border-[var(--tn-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[var(--tn-text-primary)]">
                  Instant Lookup &amp; Serial Verification {activeScanQuery ? `for "${activeScanQuery}"` : ''}
                </h3>
                {activeScanQuery && (
                  <Link
                    to={newProductHref}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tn-cyan)] hover:underline whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Register New Item With Scanned Data
                  </Link>
                )}
              </div>

              {!evaluation ? (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Activate your camera, upload a QR/barcode photo, or enter a barcode or serial number above to inspect Vault status and recall range hits.
                </p>
              ) : (
                <div className="space-y-3">
                  {/* Decoded Payload Telemetry Summary */}
                  <div className="p-3 rounded-xl tn-panel-elevated flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[var(--tn-text-secondary)]">
                    <span>
                      Payload: <strong className="text-[var(--tn-text-primary)]">{evaluation.parsed.format.replace(/_/g, ' ')}</strong>
                    </span>
                    {evaluation.parsed.barcode && (
                      <span>
                        GTIN/UPC: <strong className="text-[var(--tn-text-primary)]">{evaluation.parsed.barcode}</strong>
                      </span>
                    )}
                    {evaluation.parsed.gtinValidation && (
                      <span
                        className={
                          evaluation.parsed.gtinValidation.validCheckDigit
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-amber-600 dark:text-amber-300'
                        }
                      >
                        GS1 Check Digit:{' '}
                        {evaluation.parsed.gtinValidation.validCheckDigit
                          ? 'Valid'
                          : evaluation.parsed.gtinValidation.validFormat
                            ? `Invalid (expected ${evaluation.parsed.gtinValidation.expectedCheckDigit})`
                            : 'Non-standard length'}
                      </span>
                    )}
                    {evaluation.effectiveSerial && (
                      <span>
                        Serial Probe: <strong className="text-[var(--tn-cyan)]">{evaluation.effectiveSerial}</strong>
                      </span>
                    )}
                  </div>

                  {/* Independent Recall Notice Serial Range Hit Alert */}
                  {evaluation.recallSerialNoticeHits.length > 0 && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-700 dark:text-red-300 space-y-1"
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          Recall Serial Range Match Detected ({evaluation.recallSerialNoticeHits.length} published notice)
                        </span>
                      </div>
                      {evaluation.recallSerialNoticeHits.map(({ notice, matchedSpec }) => (
                        <p key={notice.id}>
                          {notice.noticeCode} ({notice.brand}) — Serial &quot;{evaluation.effectiveSerial}&quot; falls within affected range{' '}
                          <span className="font-mono font-semibold">{matchedSpec}</span>.{' '}
                          <Link to={`/radar/${notice.id}`} onClick={onClose} className="underline font-medium">
                            Inspect Notice
                          </Link>
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Matched Vault Products */}
                  {evaluation.matches.length === 0 ? (
                    <div className="p-4 rounded-xl tn-panel-elevated flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="text-[var(--tn-text-primary)] font-medium">
                          No existing Vault product matches <code className="font-mono">{activeScanQuery}</code>.
                        </p>
                        {evaluation.recallModelOrBatchHits.length > 0 && (
                          <p className="text-amber-700 dark:text-amber-300">
                            Authority alert: {evaluation.recallModelOrBatchHits.map((n) => n.noticeCode).join(', ')} references this identifier.
                          </p>
                        )}
                      </div>
                      <Link
                        to={newProductHref}
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-500 whitespace-nowrap"
                      >
                        Register in Vault
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {evaluation.matches.map((match) => {
                        const p = match.product;
                        return (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-xl tn-panel-elevated space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <p className="font-semibold text-[var(--tn-text-primary)] text-sm">
                                  {p.name}
                                </p>
                                <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                                  {p.brand} · Model {p.modelNumber || '—'} · Batch {p.batchNumber || p.lotNumber || '—'} · Stored Serial {p.serialNumber || 'Unrecorded'}
                                </p>
                                <p className="text-[11px] text-[var(--tn-text-secondary)]">
                                  Matched via: {match.matchedBy.join(' · ')} · Recall standing:{' '}
                                  <strong className="text-[var(--tn-text-primary)]">{p.highestMatchStatus.replace(/_/g, ' ')}</strong>
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <Link
                                  to={`/vault/${p.id}/edit`}
                                  onClick={onClose}
                                  className="px-2.5 py-1.5 rounded-lg tn-panel text-[var(--tn-text-primary)] hover:border-cyan-400/50 font-medium whitespace-nowrap"
                                >
                                  Edit IDs
                                </Link>
                                <Link
                                  to={`/vault/${p.id}`}
                                  onClick={onClose}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-500 whitespace-nowrap"
                                >
                                  Open Dossier
                                </Link>
                              </div>
                            </div>

                            {/* Serial Verification Result Line */}
                            <div
                              className={`px-3 py-2 rounded-lg flex items-start gap-2 text-[11px] ${
                                match.serialVerification === 'verified_match'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : match.serialVerification === 'serial_mismatch'
                                    ? 'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30'
                                    : match.serialVerification === 'serial_not_recorded_on_item'
                                      ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                                      : 'tn-panel text-[var(--tn-text-secondary)]'
                              }`}
                            >
                              {match.serialVerification === 'verified_match' ? (
                                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              ) : match.serialVerification === 'serial_mismatch' ? (
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              ) : (
                                <QrCode className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              )}
                              <div className="space-y-0.5">
                                <p className="font-medium">{match.serialVerificationNote}</p>
                                {match.serialRecallWarning && (
                                  <p className="font-semibold text-red-700 dark:text-red-300">
                                    {match.serialRecallWarning}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="pt-3 border-t border-[var(--tn-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Continuous Batch Intake Queue ({batchQueue.length} item{batchQueue.length === 1 ? '' : 's'})
                  </h3>
                  <p className="text-[11px] text-[var(--tn-text-muted)]">
                    Duplicate scans are automatically skipped. Edit identifiers or commit directly to run safety matching.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {batchQueue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBatchQueue([])}
                      className="px-2.5 py-1.5 text-xs text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg"
                    >
                      Clear Queue
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={committing || batchQueue.length === 0}
                    onClick={handleCommitBatch}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
                  >
                    {committing ? 'Committing Batch...' : `Commit ${batchQueue.length} Item(s) to Vault`}
                  </button>
                </div>
              </div>

              {batchQueue.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Queue is empty. Scan barcodes continuously or click Quick Sample probes above to accumulate items.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {batchQueue.map((item, idx) => (
                    <div
                      key={item.tempId}
                      className="p-3 rounded-xl tn-panel-elevated grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                    >
                      <div className="sm:col-span-3">
                        <span className="font-mono text-[11px] text-[var(--tn-cyan)] block">#{idx + 1} · {item.barcode}</span>
                        <select
                          aria-label={`Category for ${item.barcode}`}
                          value={item.category}
                          onChange={(e) =>
                            setBatchQueue((prev) =>
                              prev.map((row) =>
                                row.tempId === item.tempId
                                  ? { ...row, category: e.target.value as ProductCategory }
                                  : row,
                              ),
                            )
                          }
                          className="tn-input w-full mt-1 px-2 py-1 text-[11px] rounded"
                        >
                          {PRODUCT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          aria-label={`Product name for ${item.barcode}`}
                          value={item.name}
                          onChange={(e) =>
                            setBatchQueue((prev) =>
                              prev.map((row) =>
                                row.tempId === item.tempId ? { ...row, name: e.target.value } : row,
                              ),
                            )
                          }
                          className="tn-input w-full px-2 py-1 text-xs rounded"
                          placeholder="Product Name"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          aria-label={`Model for ${item.barcode}`}
                          value={item.modelNumber}
                          onChange={(e) =>
                            setBatchQueue((prev) =>
                              prev.map((row) =>
                                row.tempId === item.tempId ? { ...row, modelNumber: e.target.value } : row,
                              ),
                            )
                          }
                          className="tn-input w-full px-2 py-1 text-xs font-mono rounded"
                          placeholder="Model"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          aria-label={`Serial for ${item.barcode}`}
                          value={item.serialNumber}
                          onChange={(e) =>
                            setBatchQueue((prev) =>
                              prev.map((row) =>
                                row.tempId === item.tempId ? { ...row, serialNumber: e.target.value } : row,
                              ),
                            )
                          }
                          className="tn-input w-full px-2 py-1 text-xs font-mono rounded"
                          placeholder="Serial"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <input
                          type="text"
                          aria-label={`Batch or lot for ${item.barcode}`}
                          value={item.batchNumber}
                          onChange={(e) =>
                            setBatchQueue((prev) =>
                              prev.map((row) =>
                                row.tempId === item.tempId ? { ...row, batchNumber: e.target.value } : row,
                              ),
                            )
                          }
                          className="tn-input w-full px-2 py-1 text-xs font-mono rounded"
                          placeholder="Batch"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          aria-label={`Remove ${item.name} from queue`}
                          onClick={() =>
                            setBatchQueue((prev) => prev.filter((row) => row.tempId !== item.tempId))
                          }
                          className="p-1.5 text-[var(--tn-text-muted)] hover:text-red-500 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
