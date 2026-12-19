import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  ClipboardCopy,
  FileCheck2,
  MapPin,
  Package,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppLanguage, BusinessOSState, OpsApprovalTask } from '../../types/agency';

interface OpsTeegaAndKnowledgeTabProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  today: string;
  onUpdateState: (patch: Partial<BusinessOSState>, auditNote?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenApprovalsTab: () => void;
}

const TEEGA_ITEMS = [
  { id: 'tg-1', name: 'Teega Crispy Macho Cheese (Pek Besar)', costRm: 10, retailSm: 16, retailSs: 19 },
  { id: 'tg-2', name: 'Teega Baby Macho Cheese (Pek Mini)', costRm: 6.5, retailSm: 10, retailSs: 12 },
  { id: 'tg-3', name: 'Teega Mama Brownies Crispy', costRm: 12, retailSm: 18, retailSs: 21 },
  { id: 'tg-4', name: 'Teega Salted Egg Crispy', costRm: 11, retailSm: 17, retailSs: 20 },
];

export const OpsTeegaAndKnowledgeTab: React.FC<OpsTeegaAndKnowledgeTabProps> = ({
  businessOS,
  language,
  today,
  onUpdateState,
  onNotify,
  onOpenApprovalsTab,
}) => {
  const isMs = language === 'ms';

  // Teega Calculator state
  const [region, setRegion] = useState<'SM' | 'SS'>('SM');
  const [tier, setTier] = useState<'member' | 'agent'>('agent');
  const [costPerPack, setCostPerPack] = useState('10');
  const [markupMode, setMarkupMode] = useState<'60' | '50'>('60');
  const [consignSplitMode, setConsignSplitMode] = useState<'30-seller' | '20-shop' | '30-shop'>('30-seller');
  const [monthlyQty, setMonthlyQty] = useState('12');
  const [selectedTeegaId, setSelectedTeegaId] = useState(TEEGA_ITEMS[0].id);

  // Knowledge section state
  const [activeGuide, setActiveGuide] = useState<'az-roadtax' | 'pdpa-terms' | 'klang-osh'>('az-roadtax');

  const calc = useMemo(() => {
    const cost = Math.max(0, Number(costPerPack) || 0);
    const qty = Math.max(1, Number(monthlyQty) || 1);
    const markupPct = markupMode === '60' ? 60 : 50;
    const regionAdder = region === 'SS' ? 3 : 0; // RM SS logistics adjustment
    const suggestedRetail = Math.round((cost * (1 + markupPct / 100) + regionAdder) * 100) / 100;
    const tierDiscountPct = tier === 'agent' ? 15 : 10;
    const wholesaleBuyPrice = Math.round(suggestedRetail * (1 - tierDiscountPct / 100) * 100) / 100;

    const shopCommissionPct =
      consignSplitMode === '20-shop' ? 20 : consignSplitMode === '30-shop' ? 30 : 70; // 30% seller keeps 30% -> shop 70%, or 20/30% shop rack fee
    const sellerSharePerPack =
      consignSplitMode === '30-seller'
        ? Math.round(suggestedRetail * 0.3 * 100) / 100
        : Math.round(suggestedRetail * (1 - shopCommissionPct / 100) * 100) / 100;
    const shopSharePerPack = Math.round((suggestedRetail - sellerSharePerPack) * 100) / 100;

    const grossMonthlySales = Math.round(suggestedRetail * qty * 100) / 100;
    const netProfitEstimate =
      consignSplitMode === '30-seller'
        ? Math.round((sellerSharePerPack - cost * 0.4) * qty * 100) / 100
        : Math.round((sellerSharePerPack - cost) * qty * 100) / 100;
    const meetsRm100ActiveTarget = grossMonthlySales >= 100;

    return {
      cost,
      qty,
      suggestedRetail,
      wholesaleBuyPrice,
      sellerSharePerPack,
      shopSharePerPack,
      grossMonthlySales,
      netProfitEstimate,
      meetsRm100ActiveTarget,
    };
  }, [consignSplitMode, costPerPack, markupMode, monthlyQty, region, tier]);

  const promoCopyText = isMs
    ? `[DRAF KELULUSAN PEMILIK] Promosi Snek Teega House of Snack (${region === 'SS' ? 'Harga Sabah/Sarawak' : 'Harga Semenanjung'}): Rangup, keju padu & senang bawa dalam kereta! Dapatkan di kaunter ${businessOS.businessName} pada harga RM ${calc.suggestedRetail.toFixed(2)}/pek atau sertai rak konsainan kami.`
    : `[OWNER APPROVAL DRAFT] Teega House of Snack Promo (${region}): RM ${calc.suggestedRetail.toFixed(2)}/pack at ${businessOS.businessName}.`;

  const handleQueueTeegaDraft = async () => {
    const tsk: OpsApprovalTask = {
      id: `tsk-tg-${Date.now()}`,
      deadline: today,
      title: isMs
        ? `Luluskan Draf Promosi & Harga Snek Teega (${region === 'SS' ? 'RM SS' : 'RM SM'} · ${calc.qty} pek)`
        : `Approve Teega Promo & Pricing Draft (${region})`,
      source: 'Staf',
      department: 'Teega / Kafe Vendor',
      priority: 'approval-required',
      amountRm: calc.grossMonthlySales,
      recipientLabel: 'Pemilik / Admin (Kelulusan Wajib Sebelum Pos)',
      aiDraftNote: promoCopyText,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    await onUpdateState(
      { tasks: [tsk, ...businessOS.tasks] },
      'Draf promosi Teega dihantar untuk kelulusan pemilik sebelum diterbitkan.'
    );
    onNotify(
      isMs
        ? 'Draf promosi Teega dimasukkan ke Senarai Kelulusan Pemilik.'
        : 'Teega promo draft queued for Owner approval.'
    );
    onOpenApprovalsTab();
  };

  const pdpaCounterText =
    'NOTIS PRIVASI PDPA 2010 & TERMA CUCI KENDERAAN:\n' +
    '1. Data nama, no. telefon & no. plat digunakan khusus untuk urusan bil, semakan status dan peringatan pembaharuan roadtax/servis.\n' +
    '2. Sebelum kerja mencuci bermula, kru mengambil gambar 4 sisi kenderaan bagi merekod keadaan asal (disimpan 60 hari & dipadam automatik).\n' +
    '3. Sila pastikan barangan berharga dikeluarkan. Kunci diserahkan & diambil semula di bakul kaunter selepas bayaran disahkan.';

  return (
    <div className="space-y-6">
      {/* Teega House of Snack Margin & Consignment Calculator */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-600" />
              <span>
                {isMs
                  ? 'Kalkulator Margin, Konsainan & Promosi Teega House of Snack'
                  : 'Teega House of Snack Margin & Consignment Calculator'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Kira harga Semenanjung (RM) vs Sabah/Sarawak (RM SS), kos +60%/+50%, agihan rak konsainan & syarat aktif RM100.'
                : 'Calculate Semenanjung vs Sabah/Sarawak (RM SS) pricing, +60%/+50% markup, consignment split & RM100 active threshold.'}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setRegion('SM')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                region === 'SM' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Semenanjung (RM)
            </button>
            <button
              type="button"
              onClick={() => setRegion('SS')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                region === 'SS' ? 'bg-amber-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Sabah/Sarawak (RM SS)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Produk Rujukan Teega' : 'Teega Reference SKU'}
            </label>
            <select
              value={selectedTeegaId}
              onChange={(e) => {
                const picked = TEEGA_ITEMS.find((x) => x.id === e.target.value);
                setSelectedTeegaId(e.target.value);
                if (picked) setCostPerPack(String(picked.costRm));
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
            >
              {TEEGA_ITEMS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Kos Seunit (RM)' : 'Unit Cost (RM)'}
            </label>
            <input
              type="number"
              value={costPerPack}
              onChange={(e) => setCostPerPack(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Formula Margin & Pangkat' : 'Markup & Tier'}
            </label>
            <div className="flex gap-1.5">
              <select
                value={markupMode}
                onChange={(e) => setMarkupMode(e.target.value as '60' | '50')}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs min-h-[38px]"
              >
                <option value="60">Kos +60%</option>
                <option value="50">Kos +50%</option>
              </select>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as 'member' | 'agent')}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs min-h-[38px]"
              >
                <option value="agent">Agent</option>
                <option value="member">Member</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Agihan Konsainan' : 'Consignment Split'}
            </label>
            <select
              value={consignSplitMode}
              onChange={(e) => setConsignSplitMode(e.target.value as '30-seller' | '20-shop' | '30-shop')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
            >
              <option value="30-seller">30% Penjual / 70% Kedai</option>
              <option value="20-shop">20% Komisen Kedai / 80% Vendor</option>
              <option value="30-shop">30% Komisen Kedai / 70% Vendor</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isMs ? 'Anggaran Pek / Bulan' : 'Est. Packs / Month'}
            </label>
            <input
              type="number"
              value={monthlyQty}
              onChange={(e) => setMonthlyQty(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs">
          <div>
            <div className="text-slate-500">{isMs ? `Harga Jual (${region === 'SS' ? 'RM SS' : 'RM'})` : 'Retail Price'}</div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {region === 'SS' ? 'RM SS' : 'RM'} {calc.suggestedRetail.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{isMs ? 'Bahagian Penjual / Vendor' : 'Seller / Vendor Share'}</div>
            <div className="font-mono tabular-nums text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              RM {calc.sellerSharePerPack.toFixed(2)} · ({isMs ? 'Kedai:' : 'Shop:'} RM {calc.shopSharePerPack.toFixed(2)})
            </div>
          </div>
          <div>
            <div className="text-slate-500">{isMs ? 'Jualan Kasar Bulanan' : 'Monthly Gross Sales'}</div>
            <div className="font-mono tabular-nums text-base font-bold text-blue-600 dark:text-blue-400 mt-0.5">
              RM {calc.grossMonthlySales.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{isMs ? 'Anggaran Untung Bersih' : 'Est. Net Profit'}</div>
            <div className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              RM {calc.netProfitEstimate.toFixed(2)}
            </div>
          </div>
        </div>

        {/* RM100 Active Sales vs Net Profit Warning */}
        <div
          className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${
            calc.meetsRm100ActiveTarget
              ? 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>
              {calc.meetsRm100ActiveTarget
                ? isMs
                  ? 'Peringatan Syarat Aktif RM100 vs Untung Bersih:'
                  : 'RM100 Active Threshold vs Net Profit Note:'
                : isMs
                ? 'AMARAN: Jualan Kasar Bawah RM100 Sebulan!'
                : 'WARNING: Monthly Gross Under RM100!'}
            </strong>{' '}
            {isMs
              ? `Jumlah RM100/bulan ialah syarat JUALAN KASAR minimum untuk kekal aktif sebagai ${tier === 'agent' ? 'Agent' : 'Member'} — BUKAN untung bersih (untung bersih sebenar anda sekitar RM ${calc.netProfitEstimate.toFixed(2)} selepas tolak kos & komisen rak).`
              : `RM100/month measures gross sales activity, not net profit (your estimated net profit is RM ${calc.netProfitEstimate.toFixed(2)}).`}
          </div>
        </div>

        {/* Copyable Promo + Owner Approval Queue */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>{isMs ? 'Draf Iklan WhatsApp / Sosial Teega' : 'Teega WhatsApp / Social Post Draft'}</span>
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(promoCopyText);
                  onNotify(isMs ? 'Draf iklan Teega disalin.' : 'Draft copied.');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>{isMs ? 'Salin Teks' : 'Copy Text'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleQueueTeegaDraft()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>{isMs ? 'Hantar untuk Kelulusan Pemilik' : 'Submit for Owner Approval'}</span>
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{promoCopyText}</p>
        </div>
      </div>

      {/* Staff Knowledge Base: A-Z Roadtax/Puspakom, PDPA Counter Notice, Sungai Bertih Klang Layout & OSHA */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-600" />
            <span>
              {isMs
                ? 'Panduan Kerja Staf: A–Z Roadtax & Puspakom · Notis PDPA · Susun Atur Klang & OSHA'
                : 'Staff Knowledge Base: Roadtax A–Z · PDPA Terms · Klang Layout & OSHA'}
            </span>
          </h3>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveGuide('az-roadtax')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                activeGuide === 'az-roadtax'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              A–Z Roadtax / Puspakom
            </button>
            <button
              type="button"
              onClick={() => setActiveGuide('pdpa-terms')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                activeGuide === 'pdpa-terms'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              Notis PDPA & Terma Cuci
            </button>
            <button
              type="button"
              onClick={() => setActiveGuide('klang-osh')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                activeGuide === 'klang-osh'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              Pelan Sungai Bertih & OSHA
            </button>
          </div>
        </div>

        {activeGuide === 'az-roadtax' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 dark:text-slate-300">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-blue-600" />
                <span>Aliran A–Z Roadtax & Insurans (Syarikat B · En Asri)</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>Semak nama pemilik, no. MyKad (imbas OCR kamera jika perlu) & no. plat kenderaan.</li>
                <li>Pastikan insurans/takaful aktif dahulu sebelum mencetak atau memperbaharui roadtax JPJ (LKM).</li>
                <li>Isi harga sebenar insurans & roadtax pada skrin POS (kerana kadar berbeza ikut CC & NCD).</li>
                <li>Jika kenderaan luput roadtax melebihi 3 tahun atau tukar hak milik (B5), jadualkan pemeriksaan Puspakom dahulu.</li>
                <li>Rekodkan tarikh luput baharu dalam tab Senarai Luput supaya sistem mengingatkan susulan tahun hadapan.</li>
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Senarai Semak Pantas Kaunter Puspakom & JPJ</span>
              </div>
              <ul className="list-disc list-inside space-y-1.5 leading-relaxed">
                <li><strong>B5 (Tukar Milik):</strong> Geran/VOC asal + pengesahan identiti + cermin gelap patuh JPJ.</li>
                <li><strong>B7 (Kenderaan Luput &gt;3 Tahun):</strong> Ujian lengkap brek, side slip, tayar, asap & nombor enjin/chasis.</li>
                <li><strong>Berkala (Perdagangan):</strong> Wajib ada alat pemadam api sah tarikh & segi tiga keselamatan.</li>
                <li><strong>Nota Sahih:</strong> Sentiasa rujuk kadar rasmi JPJ / Puspakom / MySIKAP sebelum muktamadkan bil.</li>
              </ul>
            </div>
          </div>
        )}

        {activeGuide === 'pdpa-terms' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Teks Papan Tanda Kaunter: Notis Privasi PDPA & Terma Cuci
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(pdpaCounterText);
                  onNotify('Teks notis PDPA disalin untuk cetakan kaunter.');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>Salin Untuk Cetak</span>
              </button>
            </div>
            <pre className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
              {pdpaCounterText}
            </pre>
          </div>
        )}

        {activeGuide === 'klang-osh' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 dark:text-slate-300">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>Susun Atur Operasi Sungai Bertih, Klang</span>
              </div>
              <ul className="list-disc list-inside space-y-1.5 leading-relaxed">
                <li><strong>Zon Hadapan:</strong> Kaunter Juruwang, Bakul Kunci Pelanggan, Meja En Asri (Roadtax) & Rak Kafe/Teega.</li>
                <li><strong>Zon Bay Cuci (A):</strong> Bay 1 & Bay 2 dilengkapi pemisah minyak/pasir, hos tekanan tinggi & tempat gantung kunci.</li>
                <li><strong>Zon Bengkel (B):</strong> Jek/lift servis, meja pemeriksaan 45-titik & stor alat ganti berlabel mengikut model.</li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Senarai Keselamatan Harian OSHA / HIRARC</span>
              </div>
              <ul className="list-disc list-inside space-y-1.5 leading-relaxed">
                <li>Uji suis pemutus litar (RCCB/RCD) kawasan basah sebelum operasi pagi (10:00).</li>
                <li>Gunakan kasut keselamatan kalis gelincir & sarung tangan ketika mengendalikan bahan kimia snow wash / degreaser.</li>
                <li>Pastikan alat pemadam api ABC mudah dicapai & minyak enjin terpakai disimpan dalam tong bertutup (sisa terjadual).</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
