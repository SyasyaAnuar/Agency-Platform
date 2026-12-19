import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { OpsBarcodeScannerModal } from './OpsBarcodeScannerModal';
import {
  AppLanguage,
  BusinessOSState,
  OpsInspectionRecord,
  OpsPartFitmentSpec,
} from '../../types/agency';

interface OpsForemanAndChecklistModalProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  onUpdateState: (patch: Partial<BusinessOSState>, auditNote?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

interface CheckpointZone {
  zoneTitle: string;
  items: Array<{ id: string; label: string }>;
}

// Exact 45 Workshop Foreman Checkpoints grouped into 6 quick zones
const WORKSHOP_45_ZONES: CheckpointZone[] = [
  {
    zoneTitle: '1. Enjin & Bendalir (8 Titik)',
    items: [
      { id: 'w1', label: 'Paras & keadaan minyak enjin' },
      { id: 'w2', label: 'Penapis minyak enjin (Oil Filter)' },
      { id: 'w3', label: 'Paras air penyejuk (Coolant) & radiator cap' },
      { id: 'w4', label: 'Kebocoran hos radiator & paip bypass' },
      { id: 'w5', label: 'Minyak kotak gear (ATF / CVT / Manual)' },
      { id: 'w6', label: 'Minyak brek (DOT3 / DOT4) & tahap kelembapan' },
      { id: 'w7', label: 'Minyak stereng kuasa (jika hidraulik)' },
      { id: 'w8', label: 'Tali sawat enjin (Drive belt / Timing cover)' },
    ],
  },
  {
    zoneTitle: '2. Brek & Tayar / Roda (8 Titik)',
    items: [
      { id: 'w9', label: 'Ketebalan pad brek hadapan (kiri & kanan)' },
      { id: 'w10', label: 'Pad/shoe brek belakang & silinder roda' },
      { id: 'w11', label: 'Keadaan cakera rotor brek (berlekuk/bengkok)' },
      { id: 'w12', label: 'Hos brek fleksibel & kebocoran kaliper' },
      { id: 'w13', label: 'Bunga tayar hadapan & tekanan angin (PSI)' },
      { id: 'w14', label: 'Bunga tayar belakang & tayar simpanan' },
      { id: 'w15', label: 'Nat rim & keseimbangan roda (wheel bearing)' },
      { id: 'w16', label: 'Brek tangan / parking brake cengkaman' },
    ],
  },
  {
    zoneTitle: '3. Suspensi & Stereng (7 Titik)',
    items: [
      { id: 'w17', label: 'Penyerap hentak (Absorber) hadapan' },
      { id: 'w18', label: 'Penyerap hentak belakang & spring' },
      { id: 'w19', label: 'Lower arm bush & ball joint' },
      { id: 'w20', label: 'Tie rod end & rack end (free play)' },
      { id: 'w21', label: 'Drive shaft boot (getah koyak / minyak keluar)' },
      { id: 'w22', label: 'Mounting enjin & mounting gearbox' },
      { id: 'w23', label: 'Pusingan stereng & steering rack boot' },
    ],
  },
  {
    zoneTitle: '4. Elektrik, Bateri & Lampu (8 Titik)',
    items: [
      { id: 'w24', label: 'Kesihatan bateri (CCA & voltan 12.6V / 14V caj)' },
      { id: 'w25', label: 'Terminal bateri bersih & tidak longgar' },
      { id: 'w26', label: 'Lampu hadapan (rendah & tinggi)' },
      { id: 'w27', label: 'Lampu isyarat membelok (signal kiri/kanan/hazard)' },
      { id: 'w28', label: 'Lampu brek & lampu brek ketiga' },
      { id: 'w29', label: 'Lampu undur & lampu nombor plat' },
      { id: 'w30', label: 'Hon berfungsi jelas' },
      { id: 'w31', label: 'Imbasan kod ralat OBD2 (Check Engine / ABS)' },
    ],
  },
  {
    zoneTitle: '5. Kabin, Aircond & Wiper (7 Titik)',
    items: [
      { id: 'w32', label: 'Suhu sejuk aircond & kompressor berfungsi' },
      { id: 'w33', label: 'Penapis kabin aircond (Cabin Filter)' },
      { id: 'w34', label: 'Getah bilah pengelap cermin (Wiper) depan & belakang' },
      { id: 'w35', label: 'Semburan air pencuci cermin (Washer)' },
      { id: 'w36', label: 'Tali pinggang keledar semua tempat duduk' },
      { id: 'w37', label: 'Panel meter & lampu amaran dashboard' },
      { id: 'w38', label: 'Tingkap kuasa & kunci pintu pusat' },
    ],
  },
  {
    zoneTitle: '6. Bawah Kereta, Ekzos & Ujian Jalan (7 Titik)',
    items: [
      { id: 'w39', label: 'Tiada kebocoran ekzos / pemangkin (catalytic)' },
      { id: 'w40', label: 'Pelindung bawah enjin & klip bumper kemas' },
      { id: 'w41', label: 'Penapis udara enjin (Air Filter) bersih' },
      { id: 'w42', label: 'Palam pencucuh (Spark plug) mengikut jadual km' },
      { id: 'w43', label: 'Ujian jalan: tiada bunyi ketukan / gegaran kelajuan' },
      { id: 'w44', label: 'Pelekat servis seterusnya ditampal pada cermin' },
      { id: 'w45', label: 'Pemeriksaan akhir Foreman sebelum serahan kunci' },
    ],
  },
];

// Exact 21-Point Puspakom Pre-Inspection Checklist (B5/B7/Berkala)
const PUSPAKOM_21_POINTS = [
  { id: 'p1', label: '1. Nombor chasis pada badan kenderaan jelas & sepadan geran/VOC' },
  { id: 'p2', label: '2. Nombor enjin jelas & sepadan geran/VOC (tiada kesan ketuk)' },
  { id: 'p3', label: '3. Cermin hadapan: ketelusan cahaya minimum 70% (JPJ)' },
  { id: 'p4', label: '4. Cermin sisi hadapan pemandu & penumpang: minimum 50% (JPJ)' },
  { id: 'p5', label: '5. Cermin belakang & sisi penumpang belakang mengikut garis panduan' },
  { id: 'p6', label: '6. Tiada retak cermin hadapan dalam zon penglihatan pemandu' },
  { id: 'p7', label: '7. Spesifikasi nombor plat JPJ (saiz, jarak & warna huruf sah)' },
  { id: 'p8', label: '8. Ujian penjajaran sisi (Side Slip) dalam had toleransi' },
  { id: 'p9', label: '9. Ujian brek kaki (keberkesanan & imbangan kiri/kanan)' },
  { id: 'p10', label: '10. Ujian brek tangan (Parking brake pegang beban)' },
  { id: 'p11', label: '11. Ujian suspensi & komponen bawah (tiada kimpalan potong-sambung haram)' },
  { id: 'p12', label: '12. Keadaan bunga tayar >= 1.6mm & tiada benjolan sisi' },
  { id: 'p13', label: '13. Lampu hadapan tinggi/rendah & aras suluhan tepat' },
  { id: 'p14', label: '14. Lampu signal, brek, undur, hazard & lampu plat berfungsi' },
  { id: 'p15', label: '15. Pengelap cermin (Wiper) & penyembur air berfungsi' },
  { id: 'p16', label: '16. Hon & tali pinggang keledar semua tempat duduk berfungsi' },
  { id: 'p17', label: '17. Pelepasan asap / ekzos mematuhi had alam sekitar (JAS)' },
  { id: 'p18', label: '18. Pintu, bonet & cermin sisi kiri/kanan berfungsi kukuh' },
  { id: 'p19', label: '19. Alat pemadam api & segi tiga keselamatan (kenderaan perdagangan/berkala)' },
  { id: 'p20', label: '20. Tiada ubah suai rim/ekzos/lampu HID/strobe yang menyalahi Akta' },
  { id: 'p21', label: '21. Dokumen lengkap: VOC/Geran asal, IC wakil & borang janji temu Puspakom' },
];

export const OpsForemanAndChecklistModal: React.FC<OpsForemanAndChecklistModalProps> = ({
  businessOS,
  language,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const fitments = businessOS.partFitments || [];
  const inspections = businessOS.inspections || [];

  const [mode, setMode] = useState<'workshop-45' | 'puspakom-21'>('workshop-45');
  const [plateNo, setPlateNo] = useState('');
  const [vinChassis, setVinChassis] = useState('');
  const [vehicleModel, setVehicleModel] = useState(fitments[0]?.modelName || '');
  const [mileageKm, setMileageKm] = useState('');
  const [foremanName, setForemanName] = useState(businessOS.staff[0]?.name || 'Foreman');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [vinScannerOpen, setVinScannerOpen] = useState(false);

  // Part Fitment Mismatch Checker
  const [selectedFitmentId, setSelectedFitmentId] = useState<string>(fitments[0]?.id || '');
  const [candidatePartCode, setCandidatePartCode] = useState('');

  const selectedSpec: OpsPartFitmentSpec | undefined = useMemo(
    () => fitments.find((f) => f.id === selectedFitmentId) || fitments[0],
    [fitments, selectedFitmentId]
  );

  const mismatchCheck = useMemo(() => {
    const query = candidatePartCode.trim().toUpperCase();
    if (!query || !selectedSpec) return null;
    const expectedBlob = `${selectedSpec.oilFilterCode} ${selectedSpec.airFilterCode} ${selectedSpec.sparkPlugCode} ${selectedSpec.engineOilGrade} ${selectedSpec.batterySize}`.toUpperCase();
    if (expectedBlob.includes(query)) {
      return {
        matched: true,
        message: isMs
          ? `SEPADAN: Kod/spesifikasi "${query}" sesuai untuk ${selectedSpec.modelName}.`
          : `MATCH: "${query}" fits ${selectedSpec.modelName}.`,
      };
    }
    const otherMatch = fitments.find((f) => {
      if (f.id === selectedSpec.id) return false;
      const otherBlob = `${f.oilFilterCode} ${f.airFilterCode} ${f.sparkPlugCode} ${f.batterySize}`.toUpperCase();
      return otherBlob.includes(query);
    });
    if (otherMatch) {
      return {
        matched: false,
        message: isMs
          ? `AMARAN SALAH KERETA: Kod "${query}" ialah untuk ${otherMatch.modelName}, BUKAN untuk ${selectedSpec.modelName}!`
          : `MISMATCH WARNING: "${query}" belongs to ${otherMatch.modelName}, NOT ${selectedSpec.modelName}!`,
      };
    }
    return {
      matched: false,
      message: isMs
        ? `PERLU SEMAKAN: "${query}" tiada dalam jadual standard ${selectedSpec.modelName}. Semak manual pengeluar.`
        : `VERIFY: "${query}" not listed for ${selectedSpec.modelName}.`,
    };
  }, [candidatePartCode, fitments, isMs, selectedSpec]);

  const toggleCheckpoint = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const markZonePassed = (items: Array<{ id: string }>) => {
    setCheckedIds((prev) => Array.from(new Set([...prev, ...items.map((i) => i.id)])));
  };

  const totalCheckpoints = mode === 'workshop-45' ? 45 : 21;

  const handleSaveInspection = async () => {
    if (!plateNo.trim()) {
      onError(isMs ? 'Sila isi nombor plat kenderaan.' : 'Please enter vehicle plate.');
      return;
    }
    const rec: OpsInspectionRecord = {
      id: `insp-${Date.now()}`,
      plateNo: plateNo.trim().toUpperCase(),
      vinChassis: vinChassis.trim().toUpperCase() || '-',
      vehicleModel: vehicleModel.trim() || selectedSpec?.modelName || '-',
      mileageKm: mileageKm.trim() || '-',
      foremanName: foremanName.trim() || 'Foreman',
      mode,
      checkedIds,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    await onUpdateState(
      { inspections: [rec, ...inspections].slice(0, 80) },
      `Pemeriksaan ${mode === 'workshop-45' ? '45-Titik' : 'Puspakom 21-Titik'} disimpan untuk ${rec.plateNo}.`
    );
    onNotify(
      isMs
        ? `Rekod pemeriksaan ${rec.plateNo} (${checkedIds.length}/${totalCheckpoints} titik) disimpan.`
        : `Inspection for ${rec.plateNo} saved.`
    );
    setCheckedIds([]);
    setNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Foreman Android Mode + 45-Point & Puspakom 21-Point */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-emerald-600" />
              <span>
                {isMs
                  ? 'Mod Foreman Android · SOP 45-Titik Bengkel & Semakan 21-Titik Puspakom'
                  : 'Foreman Android Mode · 45-Point Workshop & 21-Point Puspakom Checklist'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Imbas kod bar VIN/chasis dengan kamera Android, rekod perbatuan, semak semua zon dan sahkan alat ganti ikut model.'
                : 'Scan VIN/chassis barcode via camera, log mileage, complete all inspection zones, and verify fitment.'}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode('workshop-45');
                setCheckedIds([]);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                mode === 'workshop-45' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isMs ? '45-Titik Bengkel' : '45-Pt Workshop'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('puspakom-21');
                setCheckedIds([]);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                mode === 'puspakom-21' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isMs ? '21-Titik Puspakom' : '21-Pt Puspakom'}
            </button>
          </div>
        </div>

        {/* Vehicle & VIN Capture Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <input
            type="text"
            value={plateNo}
            onChange={(e) => setPlateNo(e.target.value)}
            placeholder={isMs ? 'No. Plat (cth: VAB 8821)' : 'Plate No.'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono uppercase min-h-[38px]"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={vinChassis}
              onChange={(e) => setVinChassis(e.target.value)}
              placeholder={isMs ? 'No. VIN / Chasis' : 'VIN / Chassis No.'}
              className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono uppercase min-h-[38px]"
            />
            <button
              type="button"
              onClick={() => setVinScannerOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 px-2.5 py-2 text-xs font-semibold shrink-0 min-h-[38px]"
              title={isMs ? 'Imbas Kod Bar VIN' : 'Scan VIN Barcode'}
            >
              <Barcode className="w-4 h-4" />
              <span>{isMs ? 'Imbas' : 'Scan'}</span>
            </button>
          </div>
          <input
            type="text"
            value={vehicleModel}
            onChange={(e) => setVehicleModel(e.target.value)}
            placeholder={isMs ? 'Model Kenderaan' : 'Vehicle Model'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={mileageKm}
            onChange={(e) => setMileageKm(e.target.value)}
            placeholder={isMs ? 'Odometer (km)' : 'Mileage (km)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
          />
          <select
            value={foremanName}
            onChange={(e) => setForemanName(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
          >
            {businessOS.staff.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Progress Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {mode === 'workshop-45'
              ? isMs
                ? 'Kemajuan Pemeriksaan 45-Titik'
                : '45-Point Progress'
              : isMs
              ? 'Kemajuan Senarai Semak 21-Titik Puspakom'
              : '21-Point Puspakom Progress'}
          </span>
          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
            {checkedIds.length} / {totalCheckpoints} {isMs ? 'disemak' : 'checked'}
          </span>
        </div>

        {mode === 'workshop-45' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {WORKSHOP_45_ZONES.map((zone) => (
              <div
                key={zone.zoneTitle}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{zone.zoneTitle}</h3>
                  <button
                    type="button"
                    onClick={() => markZonePassed(zone.items)}
                    className="text-[11px] font-semibold text-emerald-600 hover:underline"
                  >
                    {isMs ? 'Tanda Semua Lulus' : 'Pass All'}
                  </button>
                </div>
                <div className="space-y-1.5">
                  {zone.items.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checkedIds.includes(item.id)}
                        onChange={() => toggleCheckpoint(item.id)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            {PUSPAKOM_21_POINTS.map((pt) => (
              <label
                key={pt.id}
                className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer py-1"
              >
                <input
                  type="checkbox"
                  checked={checkedIds.includes(pt.id)}
                  onChange={() => toggleCheckpoint(pt.id)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>{pt.label}</span>
              </label>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isMs
                ? 'Catatan kerosakan, cadangan alat ganti atau keputusan pra-Puspakom...'
                : 'Findings, recommended parts, or Puspakom notes...'
            }
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
          />
          <button
            type="button"
            onClick={() => void handleSaveInspection()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>{isMs ? 'Simpan Laporan Pemeriksaan' : 'Save Inspection Report'}</span>
          </button>
        </div>

        {inspections.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isMs ? 'Rekod Pemeriksaan Terkini' : 'Recent Inspection Records'}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {inspections.slice(0, 6).map((rec) => (
                <div key={rec.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {rec.plateNo} · {rec.vehicleModel}
                    </span>
                    <span className="text-slate-500 ml-2">
                      VIN: {rec.vinChassis} · {rec.mileageKm} km · {rec.foremanName}
                    </span>
                  </div>
                  <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {rec.mode === 'workshop-45' ? '45-Titik' : 'Puspakom 21'} ({rec.checkedIds.length}/
                    {rec.mode === 'workshop-45' ? 45 : 21})
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Model–Engine–Oil–Parts Fitment Matcher (Prevents Cross-Car Spare Parts Errors) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Car className="w-4 h-4 text-blue-600" />
              <span>
                {isMs
                  ? 'Jadual Padanan Model · Enjin · Minyak & Alat Ganti (Elak Tersalah Barang)'
                  : 'Model · Engine · Oil & Parts Fitment Matcher'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Pilih model kenderaan dan semak kod penapis/minyak/plag sebelum mengeluarkan alat ganti daripada stor.'
                : 'Select vehicle model and verify part code before issuing stock.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Pilih Model Kenderaan' : 'Select Vehicle Model'}
            </label>
            <select
              value={selectedFitmentId}
              onChange={(e) => setSelectedFitmentId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            >
              {fitments.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.modelName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Semak Kod Alat Ganti / Penapis' : 'Verify Spare Part Code'}
            </label>
            <input
              type="text"
              value={candidatePartCode}
              onChange={(e) => setCandidatePartCode(e.target.value)}
              placeholder={isMs ? 'Taip kod barang (cth: 15601-BZ010 atau PW811577)' : 'Type part code e.g. PF-101'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono uppercase min-h-[40px]"
            />
          </div>
        </div>

        {mismatchCheck && (
          <div
            className={`rounded-lg border p-3 text-xs flex items-center gap-2 font-semibold ${
              mismatchCheck.matched
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'
            }`}
          >
            {mismatchCheck.matched ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{mismatchCheck.message}</span>
          </div>
        )}

        {selectedSpec && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs">
            <div>
              <div className="text-slate-500">{isMs ? 'Kod Enjin' : 'Engine'}</div>
              <div className="font-mono font-bold mt-0.5">{selectedSpec.engineCode}</div>
            </div>
            <div>
              <div className="text-slate-500">{isMs ? 'Gred Minyak' : 'Oil Grade'}</div>
              <div className="font-mono font-bold mt-0.5">{selectedSpec.engineOilGrade}</div>
            </div>
            <div>
              <div className="text-slate-500">{isMs ? 'Kapasiti' : 'Capacity'}</div>
              <div className="font-mono font-bold mt-0.5">{selectedSpec.oilCapacityL}</div>
            </div>
            <div>
              <div className="text-slate-500">Oil Filter</div>
              <div className="font-mono font-bold mt-0.5">{selectedSpec.oilFilterCode}</div>
            </div>
            <div>
              <div className="text-slate-500">Air Filter</div>
              <div className="font-mono font-bold mt-0.5">{selectedSpec.airFilterCode}</div>
            </div>
            <div>
              <div className="text-slate-500">{isMs ? 'Plag / Bateri' : 'Plug / Battery'}</div>
              <div className="font-mono font-bold mt-0.5">
                {selectedSpec.sparkPlugCode} · {selectedSpec.batterySize}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2 text-[11px] text-slate-500">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
          <span>
            {isMs
              ? 'Sentiasa padankan nombor enjin sebenar sebelum menuang minyak atau memasang penapis bagi mengelak kerosakan enjin pelanggan.'
              : 'Always cross-check physical engine plate before servicing.'}
          </span>
        </div>
      </div>

      {vinScannerOpen && (
        <OpsBarcodeScannerModal
          language={language}
          mode="register"
          onClose={() => setVinScannerOpen(false)}
          onDetected={(code) => {
            setVinChassis(code.toUpperCase());
            setVinScannerOpen(false);
            onNotify(isMs ? `Kod VIN/Chasis ${code} diisi.` : `Scanned VIN: ${code}`);
          }}
        />
      )}
    </div>
  );
};
