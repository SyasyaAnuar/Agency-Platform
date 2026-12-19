import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  Camera,
  CheckCircle2,
  Loader2,
  PackagePlus,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsCatalogItem,
  OpsStockItem,
} from '../../types/agency';
import { scanProductPhotoWithAi } from '../../utils/aiClient';
import { compressImageFileToDataUrl } from '../../utils/opsEngineHelpers';

interface OpsAiStockIntakeProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  actorName: string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onClose?: () => void;
}

export const OpsAiStockIntake: React.FC<OpsAiStockIntakeProps> = ({
  businessOS,
  language,
  currency,
  actorName,
  onUpdateState,
  onNotify,
  onError,
  onClose,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [scanMime, setScanMime] = useState<string>('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [extractedOnce, setExtractedOnce] = useState(false);

  // Extracted / editable product metadata
  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [skuCode, setSkuCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [unit, setUnit] = useState('unit');
  const [packSize, setPackSize] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [compatibleModels, setCompatibleModels] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [rackLocation, setRackLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [minLevel, setMinLevel] = useState('3');
  const [unitCost, setUnitCost] = useState('');
  const [sellPrice, setSellPrice] = useState('');

  // Mandatory human input: incoming stock quantity
  const [incomingQty, setIncomingQty] = useState('');
  const [createCatalogItem, setCreateCatalogItem] = useState(true);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [forceCreateNew, setForceCreateNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setPhotoPreview('');
    setExtractedOnce(false);
    setProductName('');
    setBrand('');
    setCategory('');
    setSkuCode('');
    setBarcode('');
    setUnit('unit');
    setPackSize('');
    setBatchNo('');
    setExpiryDate('');
    setCompatibleModels('');
    setSupplierName('');
    setRackLocation('');
    setNotes('');
    setMinLevel('3');
    setUnitCost('');
    setSellPrice('');
    setIncomingQty('');
    setSelectedMatchId(null);
    setForceCreateNew(false);
    setCreateCatalogItem(true);
  };

  const matchedExisting = useMemo<OpsStockItem | null>(() => {
    const cleanBar = barcode.trim().toLowerCase();
    const cleanSku = skuCode.trim().toLowerCase();
    const cleanName = productName.trim().toLowerCase();
    if (!cleanBar && !cleanSku && cleanName.length < 3) return null;

    if (selectedMatchId) {
      const explicit = businessOS.stock.find((s) => s.id === selectedMatchId);
      if (explicit) return explicit;
    }

    return (
      businessOS.stock.find((s) => {
        if (cleanBar && s.barcode && s.barcode.trim().toLowerCase() === cleanBar) return true;
        if (cleanSku && s.skuCode && s.skuCode.trim().toLowerCase() === cleanSku) return true;
        if (cleanName.length >= 4 && s.name.trim().toLowerCase() === cleanName) return true;
        return false;
      }) || null
    );
  }, [barcode, businessOS.stock, productName, selectedMatchId, skuCode]);

  const activeTargetStock = forceCreateNew ? null : matchedExisting;

  const runExtraction = async (dataUrl: string, mime: string) => {
    setScanning(true);
    try {
      const result = await scanProductPhotoWithAi({
        imageBase64: dataUrl,
        mimeType: mime,
        industryHint:
          businessOS.industrySubtitle || businessOS.industryId || businessOS.businessName || '',
      });
      setProductName(result.productName || '');
      setBrand(result.brand || '');
      setCategory(result.category || '');
      setSkuCode(result.skuCode || '');
      setBarcode(result.barcode || '');
      setUnit(result.unit || 'unit');
      setPackSize(result.packSize || '');
      setBatchNo(result.batchNo || '');
      setExpiryDate(result.expiryDate || '');
      setCompatibleModels(result.compatibleModels || '');
      setSupplierName(result.suggestedSupplier || '');
      setNotes(result.descriptionNote || '');
      setMinLevel(String(result.suggestedMinLevel || 3));
      if (result.detectedPrice > 0) {
        setSellPrice(String(result.detectedPrice));
      }
      setExtractedOnce(true);
      setForceCreateNew(false);
      setSelectedMatchId(null);
      onNotify(
        language === 'ms'
          ? 'Maklumat produk berjaya diekstrak! Sila semak & masukkan kuantiti stok masuk.'
          : 'Product info extracted! Verify details and enter incoming quantity.'
      );
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : language === 'ms'
          ? 'Gagal mengekstrak maklumat produk daripada gambar.'
          : 'Failed to extract product details from photo.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      // Compress for fast AI vision upload while keeping text crisp
      const aiDataUrl = await compressImageFileToDataUrl(file, 960, 0.78);
      // Save smaller thumbnail inside Firestore doc to keep total doc well below 1 MiB
      const thumbUrl = await compressImageFileToDataUrl(file, 320, 0.55);
      setPhotoPreview(thumbUrl);
      setScanMime('image/jpeg');
      await runExtraction(aiDataUrl, 'image/jpeg');
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : language === 'ms'
          ? 'Gagal membaca fail gambar.'
          : 'Failed to process image file.'
      );
    } finally {
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleSaveStock = async () => {
    const qtyNum = Number(incomingQty);
    if (!productName.trim() && !activeTargetStock) {
      onError(
        language === 'ms'
          ? 'Masukkan nama produk atau ambil gambar produk terlebih dahulu.'
          : 'Enter product name or scan a product photo first.'
      );
      return;
    }
    if (!incomingQty.trim() || Number.isNaN(qtyNum) || qtyNum <= 0) {
      onError(
        language === 'ms'
          ? 'Sila masukkan kuantiti stok masuk (lebih daripada 0).'
          : 'Please enter the incoming stock quantity (greater than 0).'
      );
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const prevStock = businessOS.stock;
      const prevCatalog = businessOS.catalog;
      const parsedCost = Math.max(0, Number(unitCost) || 0);
      const parsedSell = Math.max(0, Number(sellPrice) || 0);
      const parsedMin = Math.max(1, Number(minLevel) || 3);

      let nextStock: OpsStockItem[];
      let nextCatalog: OpsCatalogItem[] = [...businessOS.catalog];
      let auditDetail = '';

      if (activeTargetStock) {
        const updatedQty = activeTargetStock.quantity + qtyNum;
        nextStock = businessOS.stock.map((s) =>
          s.id === activeTargetStock.id
            ? {
                ...s,
                quantity: updatedQty,
                unitCost: parsedCost > 0 ? parsedCost : s.unitCost,
                sellPrice: parsedSell > 0 ? parsedSell : s.sellPrice,
                rackLocation: rackLocation.trim() || s.rackLocation,
                batchNo: batchNo.trim() || s.batchNo,
                expiryDate: expiryDate.trim() || s.expiryDate,
                barcode: barcode.trim() || s.barcode,
                skuCode: skuCode.trim() || s.skuCode,
                brand: brand.trim() || s.brand,
                category: category.trim() || s.category,
                packSize: packSize.trim() || s.packSize,
                fitmentModels: compatibleModels.trim() || s.fitmentModels,
                imageDataUrl: photoPreview || s.imageDataUrl,
                notes: notes.trim() || s.notes,
                supplierName: supplierName.trim() || s.supplierName,
              }
            : s
        );

        // Update linked catalog price if human edited sell price
        if (parsedSell > 0) {
          nextCatalog = nextCatalog.map((c) =>
            c.linkedStockId === activeTargetStock.id ? { ...c, price: parsedSell } : c
          );
        }

        auditDetail = `Tambah stok +${qtyNum} ${activeTargetStock.unit} untuk "${activeTargetStock.name}" (${activeTargetStock.quantity} → ${updatedQty}).`;
      } else {
        const newStockId = `stk-${Date.now()}`;
        const createdItem: OpsStockItem = {
          id: newStockId,
          name: productName.trim(),
          unit: unit.trim() || 'unit',
          quantity: qtyNum,
          minLevel: parsedMin,
          unitCost: parsedCost,
          supplierName: supplierName.trim() || (language === 'ms' ? 'Pembekal Am' : 'General Supplier'),
          skuCode: skuCode.trim() || undefined,
          barcode: barcode.trim() || undefined,
          brand: brand.trim() || undefined,
          category: category.trim() || undefined,
          packSize: packSize.trim() || undefined,
          batchNo: batchNo.trim() || undefined,
          expiryDate: expiryDate.trim() || undefined,
          fitmentModels: compatibleModels.trim() || undefined,
          rackLocation: rackLocation.trim() || undefined,
          sellPrice: parsedSell > 0 ? parsedSell : undefined,
          imageDataUrl: photoPreview || undefined,
          notes: notes.trim() || undefined,
        };
        nextStock = [createdItem, ...businessOS.stock];

        if (createCatalogItem && parsedSell > 0) {
          const newCat: OpsCatalogItem = {
            id: `cat-${Date.now()}`,
            sku: skuCode.trim() || barcode.trim() || undefined,
            name: createdItem.name,
            category: 'product',
            price: parsedSell,
            entitySlot: 'entityA',
            linkedStockId: newStockId,
            active: true,
          };
          nextCatalog = [newCat, ...nextCatalog];
        }

        auditDetail = `Daftar produk baharu "${createdItem.name}" (+${qtyNum} ${createdItem.unit})${
          createdItem.skuCode ? ` [SKU: ${createdItem.skuCode}]` : ''
        }${createdItem.batchNo ? ` [Batch: ${createdItem.batchNo}]` : ''}.`;
      }

      await onUpdateState(
        {
          stock: nextStock,
          catalog: nextCatalog,
          auditLogs: [
            {
              id: `aud-in-${Date.now()}`,
              at: nowIso,
              actor: actorName,
              action: activeTargetStock ? 'Stok Masuk (Snap AI)' : 'Produk Baharu (Snap AI)',
              detail: auditDetail,
              undoPatch: { stock: prevStock, catalog: prevCatalog },
            },
            ...(businessOS.auditLogs || []).slice(0, 59),
          ],
        },
        activeTargetStock
          ? language === 'ms'
            ? `Stok "${activeTargetStock.name}" ditambah (+${qtyNum}).`
            : `Added +${qtyNum} stock to "${activeTargetStock.name}".`
          : language === 'ms'
          ? `Produk baharu "${productName.trim()}" berjaya disimpan (+${qtyNum} ${unit || 'unit'}).`
          : `New product "${productName.trim()}" created (+${qtyNum} ${unit || 'unit'}).`
      );

      resetForm();
      if (onClose) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5 border border-[#5B52EC]/25">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[#5B52EC] dark:text-[#A59FFF]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {language === 'ms'
                ? 'SEMUA INDUSTRI · RUNCIT · FARMASI · BENGKEL · F&B'
                : 'ALL INDUSTRIES · RETAIL · PHARMACY · WORKSHOP · F&B'}
            </span>
          </div>
          <h3 className="font-display text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
            {language === 'ms'
              ? 'Snap Gambar Produk → Masuk Stok Automatik'
              : 'Snap Product Photo → Auto Stock Intake'}
          </h3>
          <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
            {language === 'ms'
              ? 'Ambil gambar kotak, label, barcode atau alat ganti — AI akan ekstrak semua maklumat, anda hanya perlu isi kuantiti stok masuk.'
              : 'Snap any box, label, barcode, or spare part — AI extracts the product info, and you just enter the incoming quantity.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(photoPreview || productName) && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-2 text-xs font-medium text-[#6B6A7A] hover:text-[#1D1C24] dark:hover:text-[#F4F3F8] min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{language === 'ms' ? 'Set Semula' : 'Reset'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] p-2 text-[#6B6A7A] hover:text-[#1D1C24] dark:hover:text-[#F4F3F8] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hidden inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
      />

      {/* Step 1: Capture / Upload Product Photo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
            {language === 'ms' ? '1. Gambar Produk / Label / Barcode' : '1. Product / Label / Barcode Photo'}
          </div>

          <div className="rounded-2xl border-2 border-dashed border-[#DAD6EA] dark:border-[#323244] bg-[#FAF9FC] dark:bg-[#121218] overflow-hidden min-h-[190px] flex flex-col items-center justify-center p-4 text-center relative">
            {photoPreview ? (
              <>
                <img
                  src={photoPreview}
                  alt={productName || 'Captured product'}
                  className="w-full max-h-[220px] object-contain rounded-xl"
                />
                {scanning && (
                  <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>
                      {language === 'ms' ? 'AI sedang membaca label produk...' : 'AI reading product label...'}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2 py-4">
                <div className="mx-auto w-11 h-11 rounded-2xl bg-[#EFEDFF] dark:bg-[#26224F] flex items-center justify-center text-[#5B52EC] dark:text-[#A59FFF]">
                  <Camera className="w-5 h-5" />
                </div>
                <div className="text-xs font-medium text-[#1D1C24] dark:text-[#F4F3F8]">
                  {language === 'ms'
                    ? 'Ambil gambar hadapan kotak, label ubat, kod part atau barcode'
                    : 'Snap box front, medicine label, part code, or barcode'}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-60 text-white px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-colors"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{language === 'ms' ? 'Ambil Gambar' : 'Take Photo'}</span>
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:bg-[#F5F3FA] dark:hover:bg-[#242432] disabled:opacity-60 text-[#1D1C24] dark:text-[#F4F3F8] px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-colors"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{language === 'ms' ? 'Muat Naik' : 'Upload'}</span>
            </button>
          </div>

          {photoPreview && !scanning && (
            <button
              type="button"
              onClick={() => void runExtraction(photoPreview, scanMime)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#5B52EC]/30 bg-[#F4F3FF] dark:bg-[#221F44] text-[#5B52EC] dark:text-[#A59FFF] px-3 py-2 text-xs font-semibold min-h-[40px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{language === 'ms' ? 'Imbas Semula dengan AI' : 'Re-scan with AI'}</span>
            </button>
          )}
        </div>

        {/* Step 2 & 3: Extracted Info + Mandatory Human Stock Count */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
              {language === 'ms'
                ? '2. Semak Maklumat Produk (Auto-Isi AI)'
                : '2. Verify Product Info (AI Auto-Filled)'}
            </div>
            {extractedOnce && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {language === 'ms' ? 'Berjaya Diekstrak' : 'Extracted'}
              </span>
            )}
          </div>

          {/* Smart Match Banner */}
          {matchedExisting && !forceCreateNew && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'ms'
                      ? `Produk sedia ada dijumpai: "${matchedExisting.name}"`
                      : `Existing stock item matched: "${matchedExisting.name}"`}
                  </span>
                </div>
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-mono tabular-nums">
                  {language === 'ms' ? 'Baki semasa:' : 'Current balance:'} {matchedExisting.quantity}{' '}
                  {matchedExisting.unit}
                  {matchedExisting.rackLocation ? ` · ${matchedExisting.rackLocation}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForceCreateNew(true)}
                className="rounded-xl border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-emerald-950 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 min-h-[36px]"
              >
                {language === 'ms' ? 'Cipta Item Baharu' : 'Create As New'}
              </button>
            </div>
          )}

          {matchedExisting && forceCreateNew && (
            <div className="flex items-center justify-between rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-[11px]">
              <span>
                {language === 'ms'
                  ? 'Mod: Cipta sebagai rekod produk baharu.'
                  : 'Mode: Creating as a brand new stock item.'}
              </span>
              <button
                type="button"
                onClick={() => setForceCreateNew(false)}
                className="font-semibold text-[#5B52EC] dark:text-[#A59FFF] underline"
              >
                {language === 'ms' ? 'Kembali tambah ke stok sedia ada' : 'Link to existing item'}
              </button>
            </div>
          )}

          {/* Editable Product Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Nama Produk / Varian *' : 'Product Name / Variant *'}
              </span>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={
                  language === 'ms'
                    ? 'cth: Panadol Actifast 500mg / Penapis Minyak Myvi'
                    : 'e.g., Panadol Actifast 500mg / Oil Filter Myvi'
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Jenama' : 'Brand'}
              </span>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="GSK / Perodua / Nestlé"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Kategori' : 'Category'}
              </span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={language === 'ms' ? 'Farmasi / Alat Ganti / Runcit' : 'Pharmacy / Parts / Retail'}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Kod SKU / No. Part' : 'SKU / Part No.'}
              </span>
              <input
                type="text"
                value={skuCode}
                onChange={(e) => setSkuCode(e.target.value)}
                placeholder="15601-BZ010"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A] inline-flex items-center gap-1">
                <Barcode className="w-3 h-3" />
                {language === 'ms' ? 'Barcode (EAN/UPC)' : 'Barcode (EAN/UPC)'}
              </span>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="9556001234567"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Saiz Pek / Isi' : 'Pack Size'}
              </span>
              <input
                type="text"
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                placeholder="10 biji / 500ml / 1L"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Unit' : 'Unit'}
              </span>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="unit / kotak / botol"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Lokasi Rak' : 'Rack Location'}
              </span>
              <input
                type="text"
                value={rackLocation}
                onChange={(e) => setRackLocation(e.target.value)}
                placeholder="Rak A-2"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'No. Batch / Lot (jika ada)' : 'Batch / Lot No.'}
              </span>
              <input
                type="text"
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                placeholder="B2026-09A"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Tarikh Luput (Farmasi/F&B)' : 'Expiry Date'}
              </span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Pembekal' : 'Supplier'}
              </span>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={language === 'ms' ? 'Nama pembekal' : 'Supplier name'}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms'
                  ? 'Model Serasi (jika alat ganti / aksesori)'
                  : 'Compatible Models (if spare parts / accessories)'}
              </span>
              <input
                type="text"
                value={compatibleModels}
                onChange={(e) => setCompatibleModels(e.target.value)}
                placeholder={language === 'ms' ? 'cth: Myvi, Alza, Axia' : 'e.g., Myvi, Alza, Axia'}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Paras Min. Amaran' : 'Min. Alert Level'}
              </span>
              <input
                type="number"
                min={1}
                value={minLevel}
                onChange={(e) => setMinLevel(e.target.value)}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono tabular-nums min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? `Kos Seunit (${currency})` : `Unit Cost (${currency})`}
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono tabular-nums min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? `Harga Jual (${currency})` : `Sell Price (${currency})`}
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs font-mono tabular-nums min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {language === 'ms' ? 'Nota Ringkas AI' : 'Short Notes'}
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={language === 'ms' ? 'Spesifikasi / kegunaan' : 'Specs / usage'}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              />
            </label>
          </div>

          {/* Step 3: Mandatory Human Incoming Quantity Entry */}
          <div className="rounded-2xl border border-[#5B52EC]/35 bg-[#F4F3FF] dark:bg-[#1F1D3A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                <AlertCircle className="w-4 h-4 text-[#5B52EC] dark:text-[#A59FFF] shrink-0" />
                <span>
                  {language === 'ms'
                    ? '3. Masukkan Kuantiti Stok Masuk (Wajib Diisi Manusia)'
                    : '3. Enter Incoming Stock Quantity (Human Required)'}
                </span>
              </div>
              {activeTargetStock && (
                <span className="text-[11px] font-mono tabular-nums text-[#5B52EC] dark:text-[#A59FFF]">
                  {activeTargetStock.quantity} + {Number(incomingQty) || 0} ={' '}
                  {activeTargetStock.quantity + (Number(incomingQty) || 0)} {activeTargetStock.unit}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={incomingQty}
                onChange={(e) => setIncomingQty(e.target.value)}
                placeholder={language === 'ms' ? 'Berapa stok masuk? (cth: 24)' : 'How many units in? (e.g., 24)'}
                className="flex-1 rounded-xl border-2 border-[#5B52EC]/40 bg-white dark:bg-[#121218] px-4 py-3 text-base font-mono font-bold tabular-nums text-[#1D1C24] dark:text-[#F4F3F8] min-h-[48px]"
              />

              <button
                type="button"
                disabled={saving || scanning}
                onClick={() => void handleSaveStock()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-60 text-white px-5 py-3 text-sm font-semibold min-h-[48px] whitespace-nowrap shrink-0 transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PackagePlus className="w-4 h-4" />
                )}
                <span>
                  {activeTargetStock
                    ? language === 'ms'
                      ? 'Tambah Stok Masuk'
                      : 'Add Incoming Stock'
                    : language === 'ms'
                    ? 'Simpan Produk Baharu'
                    : 'Save New Product'}
                </span>
              </button>
            </div>

            {!activeTargetStock && (
              <label className="inline-flex items-center gap-2 text-xs text-[#4C4A5F] dark:text-[#C5C3D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createCatalogItem}
                  onChange={(e) => setCreateCatalogItem(e.target.checked)}
                  className="rounded border-[#C8C4DC] text-[#5B52EC]"
                />
                <span>
                  {language === 'ms'
                    ? 'Terus masukkan ke Katalog Jualan / Terminal Imbas (jika Harga Jualan > 0)'
                    : 'Also add straight to Sales Catalog / Scan Terminal (when Sell Price > 0)'}
                </span>
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
