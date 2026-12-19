import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  MessageCircle,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  FridayBreakConfig,
  OpsVehiclePhotoSide,
  OpsWashKeyRecord,
  OpsWashKeyStage,
} from '../../types/agency';

interface OpsCarwashKeysAndPhotosProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  onUpdateState: (patch: Partial<BusinessOSState>, auditNote?: string) => Promise<void>;
  onPublishOrgEvent?: (input: {
    eventType: 'washKey';
    refNo: string;
    summary: string;
    amount: number;
    status: string;
    customerName?: string;
    plateOrRef?: string;
    workerNames?: string[];
  }) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const STAGES: OpsWashKeyStage[] = ['Mula', 'Bantu', 'Siap', 'Serah'];
const PHOTO_SIDES: OpsVehiclePhotoSide['side'][] = ['Depan', 'Belakang', 'Kiri', 'Kanan'];

function parseHhMmToMinutes(hhmm: string, fallbackMins: number): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMins;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Computes active wash elapsed minutes between startedAtMs and endMs without false timezone shifts
 * and excluding any overlap with Friday break hours (default 12:45 - 14:45 local time).
 */
export function computeActiveWashMinutes(
  startedAtMs: number,
  endMs: number,
  fridayBreak?: FridayBreakConfig
): number {
  if (!startedAtMs || Number.isNaN(startedAtMs) || endMs <= startedAtMs) return 0;
  let totalMinutes = Math.floor((endMs - startedAtMs) / 60000);
  if (totalMinutes <= 0) return 0;

  if (fridayBreak?.enabled) {
    const breakStartMin = parseHhMmToMinutes(fridayBreak.startTime || '12:45', 12 * 60 + 45);
    const breakEndMin = parseHhMmToMinutes(fridayBreak.endTime || '14:45', 14 * 60 + 45);
    if (breakEndMin > breakStartMin) {
      // Subtract overlapping Friday break minutes if job spans across a Friday 12:45-14:45 window (capped within 3 days scan)
      const cursor = new Date(startedAtMs);
      cursor.setHours(0, 0, 0, 0);
      for (let d = 0; d < 3 && cursor.getTime() <= endMs; d++) {
        if (cursor.getDay() === 5) {
          const dayStart = cursor.getTime();
          const bStartMs = dayStart + breakStartMin * 60000;
          const bEndMs = dayStart + breakEndMin * 60000;
          const overlapStart = Math.max(startedAtMs, bStartMs);
          const overlapEnd = Math.min(endMs, bEndMs);
          if (overlapEnd > overlapStart) {
            totalMinutes -= Math.floor((overlapEnd - overlapStart) / 60000);
          }
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
  }
  return Math.max(0, totalMinutes);
}

async function compressVehicleImage(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca fail gambar.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 480;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.58));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function buildWaHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const intl = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  return `https://wa.me/${intl || '60123456789'}?text=${encodeURIComponent(text)}`;
}

export const OpsCarwashKeysAndPhotos: React.FC<OpsCarwashKeysAndPhotosProps> = ({
  businessOS,
  language,
  currency,
  onUpdateState,
  onPublishOrgEvent,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const washKeys = businessOS.washKeys || [];
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [plateNo, setPlateNo] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceName, setServiceName] = useState('Cuci Snow Wash + Vacuum (Kereta)');
  const [priceInput, setPriceInput] = useState('18');
  const [targetMins, setTargetMins] = useState('35');
  const [selectedWorkers, setSelectedWorkers] = useState<string[]>(() =>
    businessOS.staff.slice(0, 1).map((s) => s.id)
  );
  const [uploadingPhotoKeyId, setUploadingPhotoKeyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const toggleWorkerSelection = (staffId: string) => {
    setSelectedWorkers((prev) => {
      if (prev.includes(staffId)) {
        return prev.filter((id) => id !== staffId);
      }
      if (prev.length >= 2) {
        return [prev[1], staffId];
      }
      return [...prev, staffId];
    });
  };

  const handleCreateWashKey = async () => {
    if (!plateNo.trim()) {
      onError(isMs ? 'Sila isi nombor plat kenderaan.' : 'Please enter vehicle plate number.');
      return;
    }
    const now = Date.now();
    const workers = businessOS.staff.filter((s) => selectedWorkers.includes(s.id)).slice(0, 2);
    const keyTagNo = `K-${String(washKeys.length + 1).padStart(3, '0')}`;
    const nextKey: OpsWashKeyRecord = {
      id: `wk-${now}-${Math.random().toString(36).slice(2, 5)}`,
      keyTagNo,
      plateNo: plateNo.trim().toUpperCase(),
      vehicleModel: vehicleModel.trim() || '-',
      customerName: customerName.trim() || (isMs ? 'Pelanggan Kaunter' : 'Walk-in Customer'),
      customerPhone: customerPhone.trim(),
      serviceName: serviceName.trim() || 'Cuci Kenderaan',
      price: Math.max(0, Number(priceInput) || 0),
      stage: 'Mula',
      startedAtMs: now,
      targetMinutes: Math.max(10, Number(targetMins) || 35),
      workerStaffIds: workers.map((w) => w.id),
      workerNames: workers.map((w) => w.name),
      basketPaidVerified: false,
      photos: [],
    };

    await onUpdateState(
      { washKeys: [nextKey, ...washKeys] },
      `Kunci ${keyTagNo} (${nextKey.plateNo}) dibuka di bay cuci.`
    );
    if (onPublishOrgEvent) {
      await onPublishOrgEvent({
        eventType: 'washKey',
        refNo: keyTagNo,
        summary: `${nextKey.plateNo} · ${nextKey.serviceName} (Mula)`,
        amount: nextKey.price,
        status: 'Mula',
        customerName: nextKey.customerName,
        plateOrRef: nextKey.plateNo,
        workerNames: nextKey.workerNames,
      });
    }
    setPlateNo('');
    setVehicleModel('');
    setCustomerName('');
    setCustomerPhone('');
    onNotify(
      isMs
        ? `Tag kunci ${keyTagNo} (${nextKey.plateNo}) dimulakan pada 0 minit (tiada kiraan lewat palsu).`
        : `Wash key ${keyTagNo} started at 0 min.`
    );
  };

  const handleStageChange = async (keyItem: OpsWashKeyRecord, nextStage: OpsWashKeyStage) => {
    if (nextStage === 'Serah' && !keyItem.basketPaidVerified) {
      onError(
        isMs
          ? 'Sila tandakan pengesahan "Kunci dalam bakul & bayaran disahkan" sebelum Serah.'
          : 'Confirm basket key & payment verification before Handover.'
      );
      return;
    }
    const updatedKeys = washKeys.map((k) =>
      k.id === keyItem.id
        ? {
            ...k,
            stage: nextStage,
            completedAtMs: nextStage === 'Siap' || nextStage === 'Serah' ? k.completedAtMs || Date.now() : undefined,
          }
        : k
    );
    await onUpdateState(
      { washKeys: updatedKeys },
      `Kunci ${keyItem.keyTagNo} (${keyItem.plateNo}) -> ${nextStage}`
    );
    if (onPublishOrgEvent) {
      await onPublishOrgEvent({
        eventType: 'washKey',
        refNo: keyItem.keyTagNo,
        summary: `${keyItem.plateNo} · ${keyItem.serviceName} (${nextStage})`,
        amount: keyItem.price,
        status: nextStage,
        customerName: keyItem.customerName,
        plateOrRef: keyItem.plateNo,
        workerNames: keyItem.workerNames,
      });
    }
    onNotify(isMs ? `${keyItem.plateNo} dikemas kini ke status ${nextStage}.` : `${keyItem.plateNo} -> ${nextStage}`);
  };

  const handleUploadSidePhoto = async (
    keyItem: OpsWashKeyRecord,
    side: OpsVehiclePhotoSide['side'],
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingPhotoKeyId(`${keyItem.id}-${side}`);
    try {
      const dataUrl = await compressVehicleImage(file);
      const nowIso = new Date().toISOString();
      const exp = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(); // 60 days retention
      const photoEntry: OpsVehiclePhotoSide = {
        side,
        dataUrl,
        capturedAt: nowIso,
        expiresAt: exp,
      };
      const nextPhotos = [...keyItem.photos.filter((p) => p.side !== side), photoEntry];
      await onUpdateState(
        {
          washKeys: washKeys.map((k) => (k.id === keyItem.id ? { ...k, photos: nextPhotos } : k)),
        },
        `Gambar sisi ${side} untuk ${keyItem.plateNo} disimpan (simpanan 60 hari).`
      );
      onNotify(
        isMs
          ? `Gambar sisi ${side} (${keyItem.plateNo}) disimpan dengan tempoh simpanan 60 hari.`
          : `${side} photo saved (60-day retention).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal memuat naik gambar.');
    } finally {
      setUploadingPhotoKeyId(null);
    }
  };

  const handlePurgeExpiredPhotos = async () => {
    const cutoff = Date.now();
    let purgedCount = 0;
    const cleaned = washKeys.map((k) => {
      const kept = k.photos.filter((p) => {
        const expMs = Date.parse(p.expiresAt);
        const valid = Number.isNaN(expMs) || expMs > cutoff;
        if (!valid) purgedCount++;
        return valid;
      });
      return { ...k, photos: kept };
    });
    await onUpdateState({ washKeys: cleaned }, `Pembersihan gambar kereta luput >60 hari (${purgedCount} foto).`);
    onNotify(
      isMs
        ? `Semakan selesai: ${purgedCount} gambar melebihi 60 hari telah dipadam.`
        : `Purged ${purgedCount} expired photos.`
    );
  };

  const commRateNote =
    businessOS.commissionEnabled === false
      ? isMs
        ? 'Komisen dimatikan (0% untuk jimat bajet)'
        : 'Commissions disabled (0%)'
      : isMs
      ? 'Maksimum 2 kru · Komisen dibahagi sama rata 50/50'
      : 'Max 2 workers · Split 50/50 equally';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-600" />
            <span>
              {isMs
                ? 'Papan Kunci Bay Cuci (Mula · Bantu · Siap · Serah) & Foto 4 Sisi'
                : 'Carwash Keys Board (Start · Assist · Ready · Handover) & 4-Side Photos'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isMs
              ? `Pemasa tepat berasaskan masa sebenar (rehat Jumaat dikecualikan) · Bakul kunci kaunter · ${commRateNote}`
              : `Accurate epoch elapsed timer (Friday break excluded) · Counter basket handoff · ${commRateNote}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handlePurgeExpiredPhotos()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{isMs ? 'Bersih Foto >60 Hari' : 'Purge >60d Photos'}</span>
        </button>
      </div>

      {/* Create New Key Entry */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <input
            type="text"
            value={plateNo}
            onChange={(e) => setPlateNo(e.target.value)}
            placeholder={isMs ? 'No. Plat (cth: VAB 8821)' : 'Plate (e.g. VAB 8821)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono uppercase min-h-[38px]"
          />
          <input
            type="text"
            value={vehicleModel}
            onChange={(e) => setVehicleModel(e.target.value)}
            placeholder={isMs ? 'Model (cth: Myvi / X50)' : 'Model (e.g. Myvi)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={isMs ? 'Nama Pelanggan' : 'Customer Name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder={isMs ? 'No. WhatsApp (01x-...)' : 'WhatsApp Phone'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="text"
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder={isMs ? 'Jenis Cuci / Servis' : 'Wash / Service'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder={currency}
              className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-mono min-h-[38px]"
            />
            <input
              type="number"
              value={targetMins}
              onChange={(e) => setTargetMins(e.target.value)}
              title={isMs ? 'Sasaran minit siap' : 'Target minutes'}
              className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-mono min-h-[38px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 mr-1">
              <Users className="w-3.5 h-3.5" />
              <span>{isMs ? 'Pelaksana (Maks 2):' : 'Workers (Max 2):'}</span>
            </span>
            {businessOS.staff.map((stf) => {
              const active = selectedWorkers.includes(stf.id);
              return (
                <button
                  key={stf.id}
                  type="button"
                  onClick={() => toggleWorkerSelection(stf.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {stf.name}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void handleCreateWashKey()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold min-h-[38px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMs ? 'Buka Tag Kunci (Mula)' : 'Start Wash Key'}</span>
          </button>
        </div>
      </div>

      {/* Active Wash Keys Grid */}
      {washKeys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500">
          {isMs
            ? 'Tiada kunci aktif di bay cuci. Masukkan nombor plat di atas untuk memulakan penjejakan Mula · Bantu · Siap · Serah beserta foto 4 sisi.'
            : 'No active wash keys yet. Enter a vehicle plate above to track Start · Assist · Ready · Handover and 4-side photos.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {washKeys.map((wk) => {
            const endReference = wk.completedAtMs || nowMs;
            const elapsedMins = computeActiveWashMinutes(wk.startedAtMs, endReference, businessOS.fridayBreak);
            const isOverdue = wk.stage !== 'Siap' && wk.stage !== 'Serah' && elapsedMins > wk.targetMinutes;
            const waText = isMs
              ? `Salam ${wk.customerName}, kenderaan anda ${wk.plateNo} (${wk.serviceName}) telah SIAP dicuci (${elapsedMins} minit). Kunci boleh diambil di bakul kaunter. Terima kasih!`
              : `Hello ${wk.customerName}, your vehicle ${wk.plateNo} (${wk.serviceName}) is READY (${elapsedMins} min). Key is at the counter basket.`;

            return (
              <div
                key={wk.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                      {wk.keyTagNo} · {wk.plateNo} ({wk.vehicleModel})
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {wk.customerName} · {wk.serviceName} · {currency} {wk.price.toFixed(2)}
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-bold ${
                      isOverdue ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {elapsedMins} min{isOverdue ? (isMs ? ' LEWAT' : ' LATE') : ` / ${wk.targetMinutes}m`}
                    </span>
                  </div>
                </div>

                {/* Assigned Workers (Max 2, 50/50 split) */}
                <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {isMs ? 'Kru:' : 'Crew:'}{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {wk.workerNames.length > 0 ? wk.workerNames.join(' & ') : '-'}
                    </strong>
                    {wk.workerNames.length === 2 && businessOS.commissionEnabled !== false
                      ? isMs
                        ? ' (Kongsi 50/50)'
                        : ' (50/50 split)'
                      : ''}
                  </span>
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {wk.stage}
                  </span>
                </div>

                {/* Stage Progression Buttons */}
                <div className="grid grid-cols-4 gap-1.5">
                  {STAGES.map((stg) => {
                    const active = wk.stage === stg;
                    return (
                      <button
                        key={stg}
                        type="button"
                        onClick={() => void handleStageChange(wk, stg)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors min-h-[34px] ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {stg}
                      </button>
                    );
                  })}
                </div>

                {/* Basket Key Handoff Verification */}
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wk.basketPaidVerified}
                    onChange={(e) => {
                      const next = e.target.checked;
                      void onUpdateState({
                        washKeys: washKeys.map((x) =>
                          x.id === wk.id ? { ...x, basketPaidVerified: next } : x
                        ),
                      });
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>
                    {isMs
                      ? 'Pelanggan sudah bayar & kunci diletak dalam bakul kaunter'
                      : 'Payment verified & key placed in counter basket'}
                  </span>
                </label>

                {/* 4-Side Pre-Wash Photos (60-day retention) */}
                <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {isMs
                          ? `Gambar 4 Sisi Sebelum Mula (${wk.photos.length}/4 · Simpanan 60 Hari)`
                          : `4-Side Pre-Wash Photos (${wk.photos.length}/4 · 60-Day Retention)`}
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PHOTO_SIDES.map((side) => {
                      const existingPhoto = wk.photos.find((p) => p.side === side);
                      const isBusy = uploadingPhotoKeyId === `${wk.id}-${side}`;
                      return (
                        <label
                          key={side}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-center cursor-pointer hover:border-blue-500 transition-colors"
                        >
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handleUploadSidePhoto(wk, side, file);
                            }}
                          />
                          {existingPhoto ? (
                            <div className="space-y-1">
                              <img
                                src={existingPhoto.dataUrl}
                                alt={`${wk.plateNo} ${side}`}
                                className="w-full h-14 object-cover rounded"
                              />
                              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{side}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="h-14 flex flex-col items-center justify-center text-[11px] text-slate-500">
                              <Camera className="w-4 h-4 mb-0.5 text-slate-400" />
                              <span>{isBusy ? '...' : side}</span>
                            </div>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* WhatsApp Direct Link + Remove */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  {wk.customerPhone ? (
                    <a
                      href={buildWaHref(wk.customerPhone, waText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isMs ? 'WhatsApp Pelanggan (Siap)' : 'WhatsApp Ready'}</span>
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {isMs ? 'Tiada no. telefon untuk WhatsApp' : 'No phone saved for WhatsApp'}
                    </span>
                  )}

                  {wk.stage === 'Serah' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateState({
                          washKeys: washKeys.filter((x) => x.id !== wk.id),
                        })
                      }
                      className="text-[11px] text-slate-500 hover:text-red-600 underline"
                    >
                      {isMs ? 'Arkib Kunci' : 'Archive Key'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
