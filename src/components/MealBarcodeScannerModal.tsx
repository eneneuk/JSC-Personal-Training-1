import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Flashlight,
  RefreshCw,
  ScanBarcode,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { HTMLCanvasElementLuminanceSource } from '@zxing/browser';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
} from '@zxing/library';
import { MealSlotType } from '../types';

export interface ScannedBarcodeIngredient {
  name: string;
  assumedAmount: string;
  weightGrams: number;
  caloriesKcal: number;
  sugarGrams: number;
  saltGrams: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  satFatGrams: number;
  fibreGrams: number;
  assumptionNote: string;
}

export interface ScannedBarcodeMealResult {
  barcode: string;
  mealTitle: string;
  productImageUrl: string;
  capturedImageDataUrl?: string;
  isSnack: boolean;
  snackReason: string;
  detectedMealSlot: string;
  estimatedPortionGrams: number;
  aiConfidencePercent: number;
  assumptionSummary: string;
  keyAssumptionsList: string[];
  ingredients: ScannedBarcodeIngredient[];
  totals: {
    caloriesKcal: number;
    sugarGrams: number;
    saltGrams: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    satFatGrams: number;
    fibreGrams: number;
  };
  coachingAssessment: string;
  suggestedSwapOrTweak: string;
}

interface NativeBarcodeDetectorInstance {
  detect: (
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap
  ) => Promise<Array<{ rawValue?: string }>>;
}

type WindowWithBarcodeDetector = Window & {
  BarcodeDetector?: new (options?: {
    formats?: string[];
  }) => NativeBarcodeDetectorInstance;
};

function createZxingMultiFormatReader(): MultiFormatReader {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
    BarcodeFormat.QR_CODE,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  return reader;
}

function decodeCanvasWithZxing(
  reader: MultiFormatReader,
  canvas: HTMLCanvasElement
): string | null {
  try {
    const luminance = new HTMLCanvasElementLuminanceSource(canvas);
    const bitmap = new BinaryBitmap(new HybridBinarizer(luminance));
    const result = reader.decode(bitmap);
    const raw = result?.getText()?.trim() || '';
    return raw || null;
  } catch {
    return null;
  }
}

export interface MealBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  mealSlot: MealSlotType;
  onBarcodeMealResolved: (result: ScannedBarcodeMealResult) => void;
}

export const MealBarcodeScannerModal: React.FC<MealBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  mealSlot,
  onBarcodeMealResolved,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isLookupRunningRef = useRef<boolean>(false);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mobileCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);

  const [manualBarcode, setManualBarcode] = useState<string>('');
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [detectedCodeLabel, setDetectedCodeLabel] = useState<string | null>(null);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);

  const stopScannerCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsStartingCamera(false);
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const lookupBarcodeOnServer = useCallback(
    async (opts: {
      barcode?: string;
      imageBase64?: string;
      mimeType?: string;
      capturedImageDataUrl?: string;
    }) => {
      if (isLookupRunningRef.current) return;
      isLookupRunningRef.current = true;
      setIsLookingUp(true);
      setLookupNotice(null);

      if (opts.barcode) {
        setDetectedCodeLabel(opts.barcode);
      }

      try {
        const res = await fetch('/api/meals/lookup-barcode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            barcode: opts.barcode || '',
            imageBase64: opts.imageBase64 || '',
            mimeType: opts.mimeType || 'image/jpeg',
            mealSlot,
          }),
        });
        const data = await res.json();
        if (data && data.found && data.mealTitle) {
          stopScannerCamera();
          onBarcodeMealResolved({
            ...(data as ScannedBarcodeMealResult),
            capturedImageDataUrl: opts.capturedImageDataUrl,
          });
          onClose();
          return;
        }
        setLookupNotice(
          data?.message ||
            'Product barcode was not found in the nutrition database. Try snapping the packet front or enter another barcode.'
        );
      } catch {
        setLookupNotice(
          'Could not connect to the barcode nutrition service. Please check your connection and try again.'
        );
      } finally {
        isLookupRunningRef.current = false;
        setIsLookingUp(false);
      }
    },
    [mealSlot, onBarcodeMealResolved, onClose, stopScannerCamera]
  );

  const startLiveBarcodeScanner = useCallback(
    async (preferredFacing: 'environment' | 'user' = 'environment') => {
      stopScannerCamera();
      setCameraError(null);
      setLookupNotice(null);
      setDetectedCodeLabel(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Live camera streaming is unavailable in this browser. Tap "Scan from Camera Photo" below to scan with your device camera.'
        );
        return;
      }

      setIsStartingCamera(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        setFacingMode(preferredFacing);
        setIsCameraActive(true);
        setIsStartingCamera(false);

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          try {
            const caps = videoTrack.getCapabilities?.() as
              | Record<string, unknown>
              | undefined;
            if (caps && 'torch' in caps && Boolean(caps.torch)) {
              setTorchSupported(true);
            }
            if (
              caps &&
              Array.isArray(caps.focusMode) &&
              caps.focusMode.includes('continuous')
            ) {
              await videoTrack.applyConstraints({
                advanced: [
                  { focusMode: 'continuous' } as unknown as MediaTrackConstraintSet,
                ],
              });
            }
          } catch {
            // Ignore unsupported advanced track constraints
          }
        }

        window.setTimeout(() => {
          const videoEl = videoRef.current;
          if (!videoEl || !streamRef.current) return;
          videoEl.srcObject = streamRef.current;
          videoEl.play().catch(() => {
            // ignore autoplay promise rejection
          });
        }, 40);

        const win = window as unknown as WindowWithBarcodeDetector;
        let nativeDetector: NativeBarcodeDetectorInstance | null = null;
        if (typeof win.BarcodeDetector === 'function') {
          try {
            nativeDetector = new win.BarcodeDetector({
              formats: [
                'ean_13',
                'ean_8',
                'upc_a',
                'upc_e',
                'code_128',
                'code_39',
                'itf',
                'qr_code',
              ],
            });
          } catch {
            nativeDetector = null;
          }
        }

        const zxingReader = createZxingMultiFormatReader();
        if (!fullCanvasRef.current) {
          fullCanvasRef.current = document.createElement('canvas');
        }
        if (!cropCanvasRef.current) {
          cropCanvasRef.current = document.createElement('canvas');
        }

        scanTimerRef.current = window.setInterval(async () => {
          const videoEl = videoRef.current;
          if (
            !videoEl ||
            videoEl.readyState < 2 ||
            videoEl.videoWidth === 0 ||
            isLookupRunningRef.current
          ) {
            return;
          }

          let foundCode: string | null = null;

          // 1. Fast hardware-accelerated BarcodeDetector (Android Chrome / Safari 17.2+)
          if (nativeDetector) {
            try {
              const hits = await nativeDetector.detect(videoEl);
              const validHit = hits.find(
                (h) => h.rawValue && h.rawValue.replace(/\D/g, '').length >= 8
              );
              if (validHit?.rawValue) {
                foundCode = validHit.rawValue.replace(/\D/g, '');
              }
            } catch {
              // Fall through to ZXing canvas decoder
            }
          }

          // 2. Universal ZXing 1D/2D fallback (iOS Safari, iPadOS, Firefox, all tablets/phones)
          if (!foundCode && fullCanvasRef.current && cropCanvasRef.current) {
            const vw = videoEl.videoWidth;
            const vh = videoEl.videoHeight;

            // First decode high-contrast center barcode band for speed & accuracy on curved packets
            const bandW = Math.round(vw * 0.84);
            const bandH = Math.round(vh * 0.42);
            const bandX = Math.round((vw - bandW) / 2);
            const bandY = Math.round((vh - bandH) / 2);

            const cropCanvas = cropCanvasRef.current;
            cropCanvas.width = bandW;
            cropCanvas.height = bandH;
            const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
            if (cropCtx) {
              cropCtx.drawImage(videoEl, bandX, bandY, bandW, bandH, 0, 0, bandW, bandH);
              const decodedBand = decodeCanvasWithZxing(zxingReader, cropCanvas);
              if (decodedBand && decodedBand.replace(/\D/g, '').length >= 8) {
                foundCode = decodedBand.replace(/\D/g, '');
              }
            }

            // Also try full scaled frame if center band didn't catch an angled barcode
            if (!foundCode) {
              const scale = vw > 960 ? 960 / vw : 1;
              const fw = Math.max(1, Math.round(vw * scale));
              const fh = Math.max(1, Math.round(vh * scale));
              const fullCanvas = fullCanvasRef.current;
              fullCanvas.width = fw;
              fullCanvas.height = fh;
              const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
              if (fullCtx) {
                fullCtx.drawImage(videoEl, 0, 0, fw, fh);
                const decodedFull = decodeCanvasWithZxing(zxingReader, fullCanvas);
                if (decodedFull && decodedFull.replace(/\D/g, '').length >= 8) {
                  foundCode = decodedFull.replace(/\D/g, '');
                }
              }
            }
          }

          if (foundCode) {
            try {
              navigator.vibrate?.(40);
            } catch {
              // ignore vibration errors
            }

            // Capture current video frame so user has a visual reference if OpenFoodFacts has no photo
            let frameDataUrl: string | undefined;
            if (fullCanvasRef.current) {
              const vw = videoEl.videoWidth;
              const vh = videoEl.videoHeight;
              const scale = Math.max(vw, vh) > 560 ? 560 / Math.max(vw, vh) : 1;
              fullCanvasRef.current.width = Math.max(1, Math.round(vw * scale));
              fullCanvasRef.current.height = Math.max(1, Math.round(vh * scale));
              const ctx = fullCanvasRef.current.getContext('2d');
              if (ctx) {
                ctx.drawImage(
                  videoEl,
                  0,
                  0,
                  fullCanvasRef.current.width,
                  fullCanvasRef.current.height
                );
                frameDataUrl = fullCanvasRef.current.toDataURL('image/jpeg', 0.8);
              }
            }

            stopScannerCamera();
            await lookupBarcodeOnServer({
              barcode: foundCode,
              capturedImageDataUrl: frameDataUrl,
            });
          }
        }, 190);
      } catch {
        setIsStartingCamera(false);
        setIsCameraActive(false);
        setCameraError(
          'Live camera permission was declined or blocked. Tap "Scan from Camera Photo" below to snap the barcode with your phone or tablet camera.'
        );
      }
    },
    [lookupBarcodeOnServer, stopScannerCamera]
  );

  useEffect(() => {
    if (isOpen) {
      setManualBarcode('');
      setLookupNotice(null);
      setDetectedCodeLabel(null);
      void startLiveBarcodeScanner('environment');
    } else {
      stopScannerCamera();
    }
    return () => {
      stopScannerCamera();
    };
  }, [isOpen, startLiveBarcodeScanner, stopScannerCamera]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if torch fails
    }
  };

  const handleBarcodeImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopScannerCamera();
    setLookupNotice(null);
    setIsLookingUp(true);

    try {
      const imgUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load barcode image'));
        el.src = imgUrl;
      });

      const maxDim = Math.max(img.naturalWidth || 800, img.naturalHeight || 600);
      const decodeScale = maxDim > 1400 ? 1400 / maxDim : 1;
      const cw = Math.max(1, Math.round((img.naturalWidth || 800) * decodeScale));
      const ch = Math.max(1, Math.round((img.naturalHeight || 600) * decodeScale));

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, cw, ch);
      }
      URL.revokeObjectURL(imgUrl);

      let decodedDigits = '';

      // Try native BarcodeDetector first
      const win = window as unknown as WindowWithBarcodeDetector;
      if (typeof win.BarcodeDetector === 'function') {
        try {
          const detector = new win.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
          });
          const hits = await detector.detect(canvas);
          const hit = hits.find((h) => h.rawValue && h.rawValue.replace(/\D/g, '').length >= 8);
          if (hit?.rawValue) {
            decodedDigits = hit.rawValue.replace(/\D/g, '');
          }
        } catch {
          // fall through to ZXing
        }
      }

      // Try ZXing reader on full image and center crop
      if (!decodedDigits) {
        const reader = createZxingMultiFormatReader();
        const fullRes = decodeCanvasWithZxing(reader, canvas);
        if (fullRes && fullRes.replace(/\D/g, '').length >= 8) {
          decodedDigits = fullRes.replace(/\D/g, '');
        } else {
          const crop = document.createElement('canvas');
          crop.width = Math.round(cw * 0.85);
          crop.height = Math.round(ch * 0.5);
          const cropCtx = crop.getContext('2d', { willReadFrequently: true });
          if (cropCtx) {
            cropCtx.drawImage(
              canvas,
              Math.round(cw * 0.075),
              Math.round(ch * 0.25),
              crop.width,
              crop.height,
              0,
              0,
              crop.width,
              crop.height
            );
            const cropRes = decodeCanvasWithZxing(reader, crop);
            if (cropRes && cropRes.replace(/\D/g, '').length >= 8) {
              decodedDigits = cropRes.replace(/\D/g, '');
            }
          }
        }
      }

      // Prepare compressed JPEG for preview & server-side vision fallback if needed
      const previewScale = Math.max(cw, ch) > 720 ? 720 / Math.max(cw, ch) : 1;
      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = Math.max(1, Math.round(cw * previewScale));
      previewCanvas.height = Math.max(1, Math.round(ch * previewScale));
      const pCtx = previewCanvas.getContext('2d');
      pCtx?.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
      const dataUrl = previewCanvas.toDataURL('image/jpeg', 0.82);
      const base64 = dataUrl.split(',')[1] || '';

      setIsLookingUp(false);
      await lookupBarcodeOnServer({
        barcode: decodedDigits || undefined,
        imageBase64: base64,
        mimeType: 'image/jpeg',
        capturedImageDataUrl: dataUrl,
      });
    } catch {
      setIsLookingUp(false);
      setLookupNotice('Could not read that image. Please try another photo or enter the barcode digits.');
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = manualBarcode.replace(/\D/g, '');
    if (digits.length < 8) {
      setLookupNotice('Please enter an 8 to 14 digit product barcode (EAN-8, UPC, or EAN-13).');
      return;
    }
    await lookupBarcodeOnServer({ barcode: digits });
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={() => {
        stopScannerCamera();
        onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden space-y-4 p-4 sm:p-5"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <ScanBarcode className="w-4 h-4 text-slate-800 shrink-0" />
            <h3
              id="barcode-scanner-modal-title"
              className="text-sm sm:text-base font-bold text-slate-900 truncate"
            >
              Scan Product Barcode
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopScannerCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            aria-label="Close barcode scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Camera Viewfinder */}
        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-16/10 border border-slate-800 flex items-center justify-center">
          {isCameraActive ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Clean Horizontal Barcode Alignment Frame */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-4">
                <div className="w-4/5 max-w-[270px] h-24 rounded-lg border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)] relative flex items-center justify-center">
                  <div className="w-11/12 h-px bg-rose-400/90" />
                </div>
                <span className="mt-2 text-[11px] font-mono text-white/90 drop-shadow-xs">
                  Centre barcode inside frame (12–20 cm away)
                </span>
              </div>

              {/* Camera Controls (Flip & Optional Torch) */}
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      torchOn
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900/85 text-white border border-slate-700'
                    }`}
                  >
                    <Flashlight className="w-3 h-3" />
                    <span>{torchOn ? 'Torch On' : 'Torch'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void startLiveBarcodeScanner(
                      facingMode === 'environment' ? 'user' : 'environment'
                    )
                  }
                  className="px-2.5 py-1 rounded-md bg-slate-900/85 hover:bg-slate-800 text-white border border-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Flip
                </button>
              </div>
            </>
          ) : isLookingUp ? (
            <div className="p-6 text-center text-white space-y-2">
              <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin mx-auto" />
              <div className="text-xs font-semibold">
                {detectedCodeLabel
                  ? `Looking up barcode ${detectedCodeLabel}...`
                  : 'Reading barcode & nutrition data...'}
              </div>
            </div>
          ) : (
            <div className="p-5 text-center text-slate-300 space-y-2.5">
              <ScanBarcode className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-xs leading-relaxed">
                {isStartingCamera
                  ? 'Opening rear camera...'
                  : cameraError || 'Ready to scan food or drink barcode.'}
              </p>
              {!isStartingCamera && (
                <button
                  type="button"
                  onClick={() => void startLiveBarcodeScanner('environment')}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Retry Live Camera</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Hidden Inputs for Native Mobile Camera Snapshot & Photo Upload */}
        <input
          ref={mobileCaptureInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleBarcodeImageFile}
          className="hidden"
        />
        <input
          ref={fileUploadInputRef}
          type="file"
          accept="image/*"
          onChange={handleBarcodeImageFile}
          className="hidden"
        />

        {/* Mobile/Tablet Snapshot & Photo Upload Fallback Row */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isLookingUp}
            onClick={() => mobileCaptureInputRef.current?.click()}
            className="py-2 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            <span>Snap Barcode Photo</span>
          </button>

          <button
            type="button"
            disabled={isLookingUp}
            onClick={() => fileUploadInputRef.current?.click()}
            className="py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            <span>Upload Barcode Image</span>
          </button>
        </div>

        {/* Manual Barcode Number Entry */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={manualBarcode}
            onChange={(e) => setManualBarcode(e.target.value)}
            placeholder="Or type barcode digits (e.g. 5060292302294)"
            className="flex-1 px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
          />
          <button
            type="submit"
            disabled={isLookingUp || manualBarcode.replace(/\D/g, '').length < 8}
            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Look Up</span>
          </button>
        </form>

        {lookupNotice && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{lookupNotice}</span>
          </div>
        )}

        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Supports UK/EU EAN-13, EAN-8, and UPC packaged food &amp; drink barcodes.</span>
        </div>
      </div>
    </div>
  );
};
