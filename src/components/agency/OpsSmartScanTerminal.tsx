import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MessageSquare,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { DEFAULT_PART_FITMENTS } from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  OpsApprovalTask,
  OpsPartFitmentSpec,
  OpsPaymentMethod,
  OpsSaleLine,
  OpsSaleRecord,
  OpsStockItem,
  OpsStockReorderRequest,
  OpsStockReorderStatus,
  OpsVehicleProfile,
} from '../../types/agency';
import { scanVehiclePlateAndPhotoWithAi } from '../../utils/aiClient';
import { compressImageFileToDataUrl } from '../../utils/opsEngineHelpers';
import { OpsAiStockIntake } from './OpsAiStockIntake';

interface OpsSmartScanTerminalProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  actorName: string;
  canEditStock: boolean;
  canKeyInSale: boolean;
  allocateReceiptNo: () => string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

function normalizePlate(v: string): string {
  return v.toUpperCase().replace(/\s+/g, '').trim();
}

function buildWaHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const intl = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(text);
  return intl.length >= 9 ? `https://wa.me/${intl}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function matchesFitmentSpec(text: string, spec: OpsPartFitmentSpec): boolean {
  const hay = text.toLowerCase();
  const tokens = [
    ...(spec.keywords || []),
    ...(spec.compatibleSkus || []),
    spec.oilFilterCode,
    spec.airFilterCode,
    spec.sparkPlugCode,
    spec.batterySize,
    spec.engineOilGrade,
  ]
    .flatMap((t) => t.toLowerCase().split(/[\s/,]+/))
    .filter((t) => t.length >= 3);
  return tokens.some((tok) => hay.includes(tok));
}

export const OpsSmartScanTerminal: React.FC<OpsSmartScanTerminalProps> = ({
  businessOS,
  language,
  currency,
  today,
  actorName,
  canEditStock,
  canKeyInSale,
  allocateReceiptNo,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const [showProductIntake, setShowProductIntake] = useState(false);
  const fitments: OpsPartFitmentSpec[] =
    businessOS.partFitments && businessOS.partFitments.length > 0
      ? businessOS.partFitments
      : DEFAULT_PART_FITMENTS;
  const vehicleProfiles = useMemo(() => businessOS.vehicleProfiles || [], [businessOS.vehicleProfiles]);
  const stockReorders = useMemo(() => businessOS.stockReorders || [], [businessOS.stockReorders]);

  // Step 1: Vehicle Plate / Photo Scan
  const [plateInput, setPlateInput] = useState('');
  const [makeModelInput, setMakeModelInput] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [mileageInput, setMileageInput] = useState('');
  const [custNameInput, setCustNameInput] = useState('');
  const [custPhoneInput, setCustPhoneInput] = useState('');
  const [conditionNote, setConditionNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [scanningVehicle, setScanningVehicle] = useState(false);
  const [selectedFitmentId, setSelectedFitmentId] = useState<string>(fitments[0]?.id || '');
  const [onlyCompatibleParts, setOnlyCompatibleParts] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 3 & 4: Zero-Cashier Sale Order Cart & Direct Checkout
  const [orderLines, setOrderLines] = useState<OpsSaleLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<OpsPaymentMethod>('QR / DuitNow');
  const [lastCompletedReceipt, setLastCompletedReceipt] = useState<OpsSaleRecord | null>(null);
  const [requestingPartKey, setRequestingPartKey] = useState<string | null>(null);
  const [orderQtyDraft, setOrderQtyDraft] = useState<number>(2);

  const selectedFitment = useMemo(
    () => fitments.find((f) => f.id === selectedFitmentId) || fitments[0] || null,
    [fitments, selectedFitmentId]
  );

  // Match existing profile + past history by plate
  const matchedProfile = useMemo(() => {
    const key = normalizePlate(plateInput);
    if (!key) return null;
    return vehicleProfiles.find((p) => normalizePlate(p.plateNo) === key) || null;
  }, [plateInput, vehicleProfiles]);

  const matchedHistorySales = useMemo(() => {
    const key = normalizePlate(plateInput);
    if (!key) return [];
    return businessOS.sales
      .filter((s) => !s.voided && normalizePlate(s.referenceCode) === key)
      .slice(0, 5);
  }, [businessOS.sales, plateInput]);

  const matchedInspections = useMemo(() => {
    const key = normalizePlate(plateInput);
    if (!key) return [];
    return (businessOS.inspections || [])
      .filter((r) => normalizePlate(r.plateNo) === key)
      .slice(0, 3);
  }, [businessOS.inspections, plateInput]);

  // Compatible Store Stock Items ONLY for the selected/scanned vehicle
  const filteredStockItems = useMemo(() => {
    if (!onlyCompatibleParts || !selectedFitment) return businessOS.stock;
    return businessOS.stock.filter((stk) => {
      const hay = `${stk.name} ${stk.skuCode || ''} ${stk.fitmentModels || ''} ${stk.supplierName || ''}`;
      return matchesFitmentSpec(hay, selectedFitment);
    });
  }, [businessOS.stock, onlyCompatibleParts, selectedFitment]);

  // Always show the exact OEM spec parts checklist for this vehicle model (even if not yet in stock list!)
  const vehicleRequiredOemParts = useMemo(() => {
    if (!selectedFitment) return [];
    const defs = [
      { key: 'oil', label: `Minyak Enjin (${selectedFitment.engineOilGrade} · ${selectedFitment.oilCapacityL})`, code: selectedFitment.engineOilGrade, estPrice: 145 },
      { key: 'oil-filter', label: `Oil Filter`, code: selectedFitment.oilFilterCode, estPrice: 28 },
      { key: 'air-filter', label: `Air Filter`, code: selectedFitment.airFilterCode, estPrice: 42 },
      { key: 'plug', label: `Spark Plug`, code: selectedFitment.sparkPlugCode, estPrice: 65 },
      { key: 'battery', label: `Bateri`, code: selectedFitment.batterySize, estPrice: 210 },
    ];
    return defs.map((d) => {
      const linkedStock = businessOS.stock.find((s) => {
        const hay = `${s.name} ${s.skuCode || ''} ${s.fitmentModels || ''}`.toLowerCase();
        const tokens = d.code.toLowerCase().split(/[\s/,]+/).filter((t) => t.length >= 3);
        return tokens.some((t) => hay.includes(t));
      });
      return {
        ...d,
        linkedStock,
        qtyInStore: linkedStock ? linkedStock.quantity : 0,
        outOfStock: !linkedStock || linkedStock.quantity <= 0,
        lowStock: Boolean(linkedStock && linkedStock.quantity > 0 && linkedStock.quantity <= linkedStock.minLevel),
      };
    });
  }, [businessOS.stock, selectedFitment]);

  const autoPickFitmentFromModel = (modelText: string) => {
    const low = modelText.toLowerCase();
    const matched = fitments.find((f) => {
      const kw = f.keywords || f.modelName.toLowerCase().split(/[\s/()]+/);
      return kw.some((k) => k.length >= 3 && low.includes(k.toLowerCase()));
    });
    if (matched) {
      setSelectedFitmentId(matched.id);
    }
  };

  const handleLoadVehicleProfile = (prof: OpsVehicleProfile) => {
    setPlateInput(prof.plateNo);
    setMakeModelInput(prof.makeModel);
    setVehicleColor(prof.vehicleColor || '');
    setCustNameInput(prof.customerName);
    setCustPhoneInput(prof.customerPhone);
    setMileageInput(prof.lastMileageKm || '');
    setPhotoDataUrl(prof.photoDataUrl || '');
    if (prof.fitmentId) {
      setSelectedFitmentId(prof.fitmentId);
    } else {
      autoPickFitmentFromModel(prof.makeModel);
    }
  };

  const handleScanVehiclePhoto = async (file: File | null) => {
    if (!file) return;
    setScanningVehicle(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, 520, 0.6);
      setPhotoDataUrl(compressed);
      const base64 = compressed.includes(',') ? compressed.split(',')[1] : compressed;
      const aiRes = await scanVehiclePlateAndPhotoWithAi({
        imageBase64: base64,
        mimeType: 'image/jpeg',
      });
      if (aiRes.plateNo) {
        setPlateInput(aiRes.plateNo);
        const existing = vehicleProfiles.find(
          (v) => normalizePlate(v.plateNo) === normalizePlate(aiRes.plateNo)
        );
        if (existing) {
          setCustNameInput(existing.customerName);
          setCustPhoneInput(existing.customerPhone);
          setMileageInput(existing.lastMileageKm || '');
        }
      }
      if (aiRes.makeModel) {
        setMakeModelInput(aiRes.makeModel);
        autoPickFitmentFromModel(aiRes.makeModel);
      }
      if (aiRes.vehicleColor) setVehicleColor(aiRes.vehicleColor);
      if (aiRes.conditionNote) setConditionNote(aiRes.conditionNote);

      onNotify(
        isMs
          ? `Imbasan berjaya: ${aiRes.plateNo || 'Plat tidak jelas'} · ${aiRes.makeModel || 'Model disemak'}. Alat ganti padan telah ditapis.`
          : `Vehicle scanned: ${aiRes.plateNo || '-'} · ${aiRes.makeModel || '-'}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal mengimbas foto kenderaan.');
    } finally {
      setScanningVehicle(false);
    }
  };

  const handleAddToOrder = (
    itemId: string,
    name: string,
    price: number,
    linkedStockId?: string
  ) => {
    setOrderLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === itemId);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          itemId,
          name,
          qty: 1,
          unitPrice: price,
          entitySlot: 'entityA',
          category: 'product',
          linkedStockId,
        },
      ];
    });
  };

  // Instant One-Tap Alert to Spare Part / Store / Warehouse Department!
  const handleOrderOutOfStockFromStore = async (params: {
    partKey: string;
    partName: string;
    skuCode?: string;
    stockItem?: OpsStockItem;
  }) => {
    setRequestingPartKey(params.partKey);
    try {
      const nowIso = new Date().toISOString();
      const plate = plateInput.trim().toUpperCase() || 'TIDAK DINYATAKAN';
      const carModel = makeModelInput.trim() || selectedFitment?.modelName || 'Model Tidak Diketahui';
      const qtyReq = Math.max(1, Number(orderQtyDraft) || 2);
      const reqNo = `REQ-${String(stockReorders.length + 1).padStart(3, '0')}`;

      const reorder: OpsStockReorderRequest = {
        id: `reord-${Date.now()}`,
        reqNo,
        stockId: params.stockItem?.id,
        partName: params.partName,
        skuCode: params.skuCode || params.stockItem?.skuCode || '',
        rackLocation: params.stockItem?.rackLocation || '',
        plateNo: plate,
        vehicleModel: carModel,
        requestedQty: qtyReq,
        currentQty: params.stockItem?.quantity ?? 0,
        requestedBy: actorName,
        status: 'Pending Store',
        note: isMs
          ? `Permintaan terus daripada Terminal Pesanan untuk kenderaan ${plate} (${carModel}).`
          : `Urgent store order from Sale Order terminal for ${plate} (${carModel}).`,
        createdAt: nowIso,
      };

      const task: OpsApprovalTask = {
        id: `tsk-reord-${Date.now()}`,
        deadline: today,
        title: `[STOR / GUDANG] Pesan ${params.partName} (${qtyReq} unit) untuk ${plate}`,
        source: 'Staf',
        department: 'Spare Part / Stor / Gudang',
        priority: 'restock',
        amountRm: params.stockItem ? params.stockItem.unitCost * qtyReq : 0,
        recipientLabel: params.stockItem?.supplierName || 'Pembekal Alat Ganti',
        aiDraftNote: `Model: ${carModel} · SKU: ${reorder.skuCode || '-'} · Rak: ${reorder.rackLocation || '-'} · Baki semasa: ${reorder.currentQty}`,
        linkedStockId: params.stockItem?.id,
        restockQty: qtyReq,
        status: 'Menunggu Kelulusan',
        createdAt: nowIso,
      };

      const chatAlert = {
        id: `wc-sto-${Date.now()}`,
        senderId: 'smart-terminal',
        senderName: actorName,
        senderRole: 'Pesanan Stor Automatik',
        channel: 'Stok & Harga' as const,
        text: `[PESAN ALAT GANTI ${reqNo}] Stok habis/rendah: ${params.partName} (SKU: ${reorder.skuCode || '-'}, Rak: ${reorder.rackLocation || '-'}). Perlukan ${qtyReq} unit untuk kereta ${plate} (${carModel}). Mohon Stor/Gudang terus buat pesanan!`,
        refTag: plate,
        escalatedToOwner: true,
        createdAt: nowIso,
      };

      await onUpdateState(
        {
          stockReorders: [reorder, ...stockReorders],
          tasks: [task, ...businessOS.tasks],
          workChat: [chatAlert, ...(businessOS.workChat || [])].slice(0, 120),
        },
        isMs
          ? `Notifikasi ${reqNo} dihantar terus ke Stor / Gudang & Chat Rasmi (Stok & Harga)!`
          : `Reorder ${reqNo} sent straight to Store / Warehouse & Team Chat!`
      );
    } finally {
      setRequestingPartKey(null);
    }
  };

  const handleUpdateReorderStatus = async (
    req: OpsStockReorderRequest,
    nextStatus: OpsStockReorderStatus
  ) => {
    const nowIso = new Date().toISOString();
    let nextStock = businessOS.stock;
    if (nextStatus === 'Stock Received' && req.stockId && req.status !== 'Stock Received') {
      nextStock = businessOS.stock.map((s) =>
        s.id === req.stockId ? { ...s, quantity: s.quantity + req.requestedQty } : s
      );
    }
    await onUpdateState(
      {
        stock: nextStock,
        stockReorders: stockReorders.map((r) =>
          r.id === req.id ? { ...r, status: nextStatus, updatedAt: nowIso } : r
        ),
      },
      nextStatus === 'Stock Received'
        ? isMs
          ? `${req.partName} (+${req.requestedQty}) diterima & ditambah ke stok stor.`
          : `${req.partName} (+${req.requestedQty}) received into inventory.`
        : `${req.reqNo}: ${nextStatus}`
    );
  };

  const orderTotal = useMemo(
    () => orderLines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0),
    [orderLines]
  );

  // Zero-Cashier Self-Checkout: Saves Sale + Deducts Stock + Updates Vehicle Profile + Generates Receipt!
  const handleCompleteZeroCashierSale = async () => {
    if (orderLines.length === 0) {
      onError(isMs ? 'Sila tambah sekurang-kurangnya 1 servis atau alat ganti.' : 'Add at least 1 item to order.');
      return;
    }
    const nowIso = new Date().toISOString();
    const plateClean = plateInput.trim().toUpperCase() || 'WALK-IN';
    const receiptNo = allocateReceiptNo();

    const sale: OpsSaleRecord = {
      id: `sale-term-${Date.now()}`,
      receiptNo,
      createdAt: nowIso,
      customerName: custNameInput.trim() || (isMs ? 'Pelanggan Terminal' : 'Walk-in Customer'),
      customerPhone: custPhoneInput.trim(),
      referenceCode: plateClean,
      paymentMethod,
      lines: orderLines,
      totalAmount: orderTotal,
      entityATotal: orderTotal,
      entityBTotal: 0,
      staffName: actorName,
      notes: `Terminal Pantas (Tanpa Juruwang)${makeModelInput ? ` · ${makeModelInput}` : ''}${mileageInput ? ` · ${mileageInput} km` : ''}`,
    };

    // Deduct stock automatically
    const updatedStock = businessOS.stock.map((stk) => {
      const used = orderLines
        .filter((l) => l.linkedStockId === stk.id)
        .reduce((sum, l) => sum + l.qty, 0);
      if (used <= 0) return stk;
      return { ...stk, quantity: Math.max(0, stk.quantity - used) };
    });

    // Save/Update Vehicle Profile with photo & mileage
    let updatedProfiles = [...vehicleProfiles];
    if (plateInput.trim()) {
      const pIdx = updatedProfiles.findIndex(
        (p) => normalizePlate(p.plateNo) === normalizePlate(plateClean)
      );
      const prof: OpsVehicleProfile = {
        id: pIdx >= 0 ? updatedProfiles[pIdx].id : `veh-${Date.now()}`,
        plateNo: plateClean,
        makeModel: makeModelInput.trim() || selectedFitment?.modelName || 'Kenderaan',
        fitmentId: selectedFitment?.id,
        vehicleColor: vehicleColor.trim() || undefined,
        customerName: sale.customerName,
        customerPhone: sale.customerPhone,
        lastMileageKm: mileageInput.trim() || undefined,
        photoDataUrl: photoDataUrl || (pIdx >= 0 ? updatedProfiles[pIdx].photoDataUrl : undefined),
        lastVisitAt: today,
        notes: conditionNote.trim() || undefined,
      };
      if (pIdx >= 0) {
        updatedProfiles[pIdx] = prof;
      } else {
        updatedProfiles = [prof, ...updatedProfiles];
      }
    }

    await onUpdateState(
      {
        sales: [sale, ...businessOS.sales],
        stock: updatedStock,
        vehicleProfiles: updatedProfiles.slice(0, 120),
      },
      isMs
        ? `Bil ${receiptNo} (${currency} ${orderTotal.toFixed(2)}) selesai terus tanpa juruwang!`
        : `Order ${receiptNo} (${currency} ${orderTotal.toFixed(2)}) completed!`
    );

    setLastCompletedReceipt(sale);
    setOrderLines([]);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="boutique-card rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
              {isMs ? 'Terminal Satu Skrin (Tanpa Juruwang)' : 'Single-Terminal Flow (No Cashier)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isMs ? 'Imbas Plat -> Alat Ganti Padan -> Pesan Stor / Terus Bil' : 'Scan Plate -> Exact Parts -> Store Alert / Direct Bill'}</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
            {isMs
              ? 'Terminal Imbas Kenderaan, Alat Ganti Tepat & Pesanan Stor Automatik'
              : 'Smart Vehicle Scan Terminal & Instant Store Reorder'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              e.target.value = '';
              void handleScanVehiclePhoto(f);
            }}
          />
          <button
            type="button"
            disabled={scanningVehicle}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] disabled:opacity-60 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
          >
            {scanningVehicle ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>
              {scanningVehicle
                ? isMs
                  ? 'Mengimbas Kereta...'
                  : 'Scanning...'
                : isMs
                ? 'Imbas Plat / Ambil Gambar Kereta'
                : 'Scan Plate / Car Photo'}
            </span>
          </button>
          {canEditStock && (
            <button
              type="button"
              onClick={() => setShowProductIntake((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0 transition-colors ${
                showProductIntake
                  ? 'bg-[#1D1C24] dark:bg-[#F4F3F8] text-white dark:text-[#1D1C24]'
                  : 'border border-[#E8E5F1] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:bg-[#F5F3FA] dark:hover:bg-[#242432] text-[#1D1C24] dark:text-[#F4F3F8]'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>{isMs ? 'Snap Produk → Masuk Stok' : 'Snap Product → Stock In'}</span>
            </button>
          )}
        </div>
      </div>

      {showProductIntake && canEditStock && (
        <OpsAiStockIntake
          businessOS={businessOS}
          language={language}
          currency={currency}
          actorName={actorName}
          onUpdateState={onUpdateState}
          onNotify={onNotify}
          onError={onError}
          onClose={() => setShowProductIntake(false)}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Vehicle Info + Photo + Exact Compatible Parts */}
        <div className="xl:col-span-8 space-y-5">
          {/* Vehicle Card */}
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-start">
              {/* Saved / Captured Vehicle Photo */}
              <div className="rounded-2xl overflow-hidden border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#F6F5FA] dark:bg-[#191922] aspect-[4/3] flex flex-col items-center justify-center text-center p-2">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt={plateInput || 'Foto kenderaan'}
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="space-y-1.5 text-slate-500 dark:text-slate-400 hover:text-[#5B52EC] text-xs"
                  >
                    <Car className="w-7 h-7 mx-auto opacity-70" />
                    <div className="font-medium">
                      {isMs ? 'Tiada foto lagi\nKetik untuk imbas' : 'Tap to snap car photo'}
                    </div>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'No. Plat Kenderaan' : 'Plate No.'}
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={plateInput}
                      onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                      placeholder="cth: WXY 8789"
                      className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] pl-8 pr-3 py-2 font-mono font-bold uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'Padanan Model Tepat (Tapis Alat Ganti)' : 'Exact Model Fitment'}
                  </label>
                  <select
                    value={selectedFitmentId}
                    onChange={(e) => {
                      setSelectedFitmentId(e.target.value);
                      const f = fitments.find((x) => x.id === e.target.value);
                      if (f) setMakeModelInput(f.modelName);
                    }}
                    className="w-full rounded-xl border border-[#5B52EC]/40 bg-[#EFEDFF]/40 dark:bg-[#26224F]/40 px-2.5 py-2 font-semibold text-[#1D1C24] dark:text-[#F4F3F8]"
                  >
                    {fitments.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.modelName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'Mileage (km)' : 'Mileage (km)'}
                  </label>
                  <input
                    type="text"
                    value={mileageInput}
                    onChange={(e) => setMileageInput(e.target.value)}
                    placeholder="cth: 82500"
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'Nama Pelanggan' : 'Customer Name'}
                  </label>
                  <input
                    type="text"
                    value={custNameInput}
                    onChange={(e) => setCustNameInput(e.target.value)}
                    placeholder={isMs ? 'Pilihan / walk-in' : 'Optional / walk-in'}
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'No. WhatsApp (Resit)' : 'WhatsApp Phone'}
                  </label>
                  <input
                    type="text"
                    value={custPhoneInput}
                    onChange={(e) => setCustPhoneInput(e.target.value)}
                    placeholder="012-3456789"
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'Warna / Nota Keadaan' : 'Color / Note'}
                  </label>
                  <input
                    type="text"
                    value={conditionNote || vehicleColor}
                    onChange={(e) => setConditionNote(e.target.value)}
                    placeholder={isMs ? 'cth: Putih · Calar bumper kiri' : 'Condition note'}
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* Recent Saved Vehicle Profiles Quick Pick */}
            {vehicleProfiles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F0EEF7] dark:border-[#262634] text-[11px]">
                <span className="text-slate-500">{isMs ? 'Kenderaan tersimpan:' : 'Recent:'}</span>
                {vehicleProfiles.slice(0, 5).map((vp) => (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => handleLoadVehicleProfile(vp)}
                    className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] hover:border-[#5B52EC] px-2.5 py-1 font-mono font-semibold"
                  >
                    {vp.plateNo} · <span className="font-sans font-normal">{vp.makeModel.slice(0, 16)}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Instant Vehicle History Summary */}
            {(matchedProfile || matchedHistorySales.length > 0 || matchedInspections.length > 0) && (
              <div className="rounded-2xl bg-[#F7F5FC] dark:bg-[#1B1A26] p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-[#5B52EC] dark:text-[#9D96FF] flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>
                    {isMs ? 'Sejarah Servis Kenderaan Ditemui' : 'Vehicle Service History Found'} ({plateInput})
                  </span>
                </div>
                {matchedHistorySales.map((s) => (
                  <div key={s.id} className="flex justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="font-sans truncate">
                      {s.createdAt.slice(0, 10)} · {s.lines.map((l) => l.name).join(', ')}
                    </span>
                    <span className="font-semibold shrink-0">
                      {currency} {s.totalAmount.toFixed(2)}
                    </span>
                  </div>
                ))}
                {matchedInspections.map((ins) => (
                  <div key={ins.id} className="text-[11px] text-slate-600 dark:text-slate-400">
                    Semakan {ins.mode === 'workshop-45' ? '45-Titik' : 'Puspakom 21'} ({ins.mileageKm} km) · {ins.foremanName}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Exact Compatible Parts List ONLY for this Car */}
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EEF7] dark:border-[#262634] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#5B52EC]" />
                  <span>
                    {isMs
                      ? `Alat Ganti Khas Untuk ${selectedFitment?.modelName || 'Model Dipilih'}`
                      : `Compatible Parts Only — ${selectedFitment?.modelName || 'Selected'}`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isMs
                    ? 'Hanya alat ganti padan dengan model ini dipaparkan. Jika habis stok, tekan "Pesan ke Stor" untuk terus maklum bahagian Alat Ganti / Gudang.'
                    : 'Only parts matching this exact vehicle appear. Tap "Order from Store" when out of stock.'}
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>{isMs ? 'Qty Pesan:' : 'Order Qty:'}</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={orderQtyDraft}
                    onChange={(e) => setOrderQtyDraft(Math.max(1, Number(e.target.value) || 1))}
                    className="w-12 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-1.5 py-1 font-mono text-center"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setOnlyCompatibleParts((v) => !v)}
                  className={`rounded-lg px-2.5 py-1.5 font-semibold whitespace-nowrap ${
                    onlyCompatibleParts
                      ? 'bg-[#EFEDFF] dark:bg-[#26224F] text-[#5B52EC] dark:text-[#9D96FF]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {onlyCompatibleParts
                    ? isMs
                      ? 'Padanan Tepat Sahaja'
                      : 'Exact Match Only'
                    : isMs
                    ? 'Semua Stok'
                    : 'All Stock'}
                </button>
              </div>
            </div>

            {/* Required OEM Spec Checklist for This Exact Model */}
            <div className="divide-y divide-[#F0EEF7] dark:divide-[#262634]">
              {vehicleRequiredOemParts.map((part) => {
                const pendingReq = stockReorders.find(
                  (r) =>
                    r.status !== 'Stock Received' &&
                    r.partName.toLowerCase().includes(part.code.toLowerCase().split(' ')[0])
                );
                return (
                  <div
                    key={part.key}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
                        {part.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Kod Tepat: {part.code}
                        {part.linkedStock?.rackLocation ? ` · Rak: ${part.linkedStock.rackLocation}` : ''}
                        {' · '}
                        <span
                          className={
                            part.outOfStock
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : part.lowStock
                              ? 'text-amber-600 dark:text-amber-400 font-bold'
                              : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          }
                        >
                          {part.outOfStock
                            ? isMs
                              ? 'HABIS STOK (0)'
                              : 'OUT OF STOCK (0)'
                            : `Stok Stor: ${part.qtyInStore} ${part.linkedStock?.unit || 'unit'}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!part.outOfStock && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAddToOrder(
                              part.linkedStock?.id || `oem-${part.key}`,
                              `${part.label} (${part.code})`,
                              part.linkedStock ? Math.round(part.linkedStock.unitCost * 1.4) : part.estPrice,
                              part.linkedStock?.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1D1C24] dark:bg-[#F4F3F8] text-white dark:text-[#1D1C24] px-3 py-1.5 text-[11px] font-semibold"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isMs ? 'Masukkan Pesanan' : 'Add to Order'}</span>
                        </button>
                      )}

                      {(part.outOfStock || part.lowStock) && (
                        <button
                          type="button"
                          disabled={requestingPartKey === part.key || Boolean(pendingReq)}
                          onClick={() =>
                            void handleOrderOutOfStockFromStore({
                              partKey: part.key,
                              partName: `${part.label} (${part.code})`,
                              skuCode: part.code,
                              stockItem: part.linkedStock,
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                            pendingReq
                              ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                        >
                          <Send className="w-3 h-3" />
                          <span>
                            {pendingReq
                              ? `${isMs ? 'Menunggu Stor' : 'Pending Store'} (${pendingReq.reqNo})`
                              : requestingPartKey === part.key
                              ? '...'
                              : isMs
                              ? 'Pesan ke Stor / Gudang'
                              : 'Order from Store'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Extra Matching Store Stock Items */}
            {filteredStockItems.length > 0 && (
              <div className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3.5 space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">
                  {isMs ? 'Stok Stor Berkaitan:' : 'Matching Store Inventory:'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredStockItems.map((stk) => {
                    const low = stk.quantity <= stk.minLevel;
                    return (
                      <div
                        key={stk.id}
                        className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{stk.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {stk.skuCode || '-'} · {stk.rackLocation || 'Stor'} · Baki: {stk.quantity} {stk.unit}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {stk.quantity > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleAddToOrder(
                                  stk.id,
                                  stk.name,
                                  Math.round(stk.unitCost * 1.35 * 100) / 100,
                                  stk.id
                                )
                              }
                              className="rounded-lg bg-[#5B52EC] text-white px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              + Order
                            </button>
                          ) : null}
                          {low && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleOrderOutOfStockFromStore({
                                  partKey: stk.id,
                                  partName: stk.name,
                                  skuCode: stk.skuCode,
                                  stockItem: stk,
                                })
                              }
                              className="rounded-lg bg-rose-600 text-white px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              {isMs ? 'Pesan Stor' : 'Alert Store'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Zero-Cashier Self-Checkout & Store/Warehouse Request Queue */}
        <div className="xl:col-span-4 space-y-5">
          {/* Sale Order Cart */}
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0EEF7] dark:border-[#262634] pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#5B52EC]" />
                <h3 className="font-display text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {isMs ? 'Bil Pesanan Terus (Tanpa Juruwang)' : 'Direct Terminal Bill'}
                </h3>
              </div>
              <span className="font-mono text-xs font-semibold text-[#5B52EC] tabular-nums">
                {orderLines.length} item
              </span>
            </div>

            {orderLines.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {isMs
                  ? 'Pilih alat ganti padan di sebelah kiri atau imbas plat kereta untuk mula pesanan.'
                  : 'Select compatible parts or scan a vehicle to start an order.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F0EEF7] dark:divide-[#262634] text-xs">
                {orderLines.map((line) => (
                  <div key={line.itemId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{line.name}</div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {line.qty} × {currency} {line.unitPrice.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold tabular-nums">
                        {currency} {(line.qty * line.unitPrice).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setOrderLines((prev) => prev.filter((l) => l.itemId !== line.itemId))
                        }
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">{isMs ? 'Jumlah Perlu Dibayar' : 'Total Due'}</span>
                <span className="font-mono text-xl font-bold text-[#1D1C24] dark:text-[#F4F3F8] tabular-nums">
                  {currency} {orderTotal.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(['QR / DuitNow', 'Card', 'Cash', 'Bank Transfer'] as OpsPaymentMethod[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`rounded-lg py-2 px-2 font-semibold border transition-colors ${
                      paymentMethod === pm
                        ? 'border-[#5B52EC] bg-[#EFEDFF] dark:bg-[#26224F] text-[#5B52EC] dark:text-[#9D96FF]'
                        : 'border-[#E5E2EE] dark:border-[#2C2C3A] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={orderLines.length === 0 || !canKeyInSale}
                onClick={() => void handleCompleteZeroCashierSale()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-3 text-xs font-semibold min-h-[44px]"
              >
                <QrCode className="w-4 h-4" />
                <span>
                  {isMs
                    ? 'Sahkan Bayaran & Cetak / Hantar Resit'
                    : 'Complete Payment & Send Receipt'}
                </span>
              </button>
            </div>

            {lastCompletedReceipt && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3.5 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {lastCompletedReceipt.receiptNo} · {currency}{' '}
                    {lastCompletedReceipt.totalAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#1E1E29] border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 text-[11px] font-semibold"
                  >
                    <Printer className="w-3 h-3" />
                    <span>{isMs ? 'Cetak Resit' : 'Print'}</span>
                  </button>
                  <a
                    href={buildWaHref(
                      lastCompletedReceipt.customerPhone,
                      `Terima kasih! Resit rasmi ${businessOS.businessName}\nNo. Resit: ${lastCompletedReceipt.receiptNo}\nPlat: ${lastCompletedReceipt.referenceCode}\nJumlah: ${currency} ${lastCompletedReceipt.totalAmount.toFixed(2)} (${lastCompletedReceipt.paymentMethod})`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 text-[11px] font-semibold"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>{isMs ? 'Hantar WhatsApp' : 'WhatsApp Receipt'}</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Live Warehouse / Spare Part Reorder Queue */}
          <div className="boutique-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#F0EEF7] dark:border-[#262634] pb-2.5">
              <div className="flex items-center gap-2">
                <Warehouse className="w-4 h-4 text-rose-600" />
                <h4 className="font-display text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {isMs ? 'Barisan Pesanan ke Stor / Gudang' : 'Store & Warehouse Order Queue'}
                </h4>
              </div>
              <span className="font-mono text-xs text-rose-600 font-bold tabular-nums">
                {stockReorders.filter((r) => r.status !== 'Stock Received').length}
              </span>
            </div>

            {stockReorders.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-2">
                {isMs
                  ? 'Tiada permintaan alat ganti tertunda. Setiap klik "Pesan ke Stor" akan muncul di sini & dalam Chat Rasmi.'
                  : 'No pending warehouse alerts yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F0EEF7] dark:divide-[#262634] max-h-[280px] overflow-y-auto text-xs">
                {stockReorders.slice(0, 10).map((req) => (
                  <div key={req.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        {req.reqNo} · {req.plateNo}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500">{req.status}</span>
                    </div>
                    <div className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
                      {req.partName} ({req.requestedQty} unit)
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {req.vehicleModel} · {isMs ? 'Diminta oleh' : 'By'} {req.requestedBy}
                    </div>
                    {canEditStock && req.status !== 'Stock Received' && (
                      <div className="flex items-center gap-1.5 pt-1">
                        {req.status === 'Pending Store' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateReorderStatus(req, 'Ordered')}
                            className="rounded-md bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[10px] font-semibold"
                          >
                            {isMs ? 'Tanda Sudah Dipesan' : 'Mark Ordered'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleUpdateReorderStatus(req, 'Stock Received')}
                          className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[10px] font-semibold"
                        >
                          {isMs ? 'Stok Diterima (+Stok)' : 'Stock Received'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-start gap-1.5 text-[10px] text-slate-500 pt-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>
                {isMs
                  ? 'Semua permintaan habis stok automatik dihantar ke saluran Chat Rasmi "Stok & Harga" dan Tab Kelulusan.'
                  : 'All out-of-stock requests notify the Stock & Price chat channel automatically.'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
