import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MessageCircle,
  Package,
  Plus,
  Send,
  Settings,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  Video,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { createDefaultOnlineBizHub, normalizeOnlineBizHub } from '../../data/onlineBizPresets';
import {
  OnlineAffiliateLink,
  OnlineBusinessProfile,
  OnlineFulfillmentMode,
  OnlineHqCheckRecord,
  OnlineLocalStockItem,
  OnlineOrderRecord,
  OnlineOrderStatus,
  OnlinePublishItem,
  OnlineRemixDraft,
  OnlineSocialPlatform,
  OnlineVendorPlacement,
  PersonalOnlineBizHub,
} from '../../types/agency';
import { checkHqUrlWithAi, remixOnlineBizContentWithAi } from '../../utils/aiClient';
import { compressImageFileToDataUrl } from '../../utils/opsEngineHelpers';
import { renderBoutiquePosterPngBlob } from '../../utils/posterCanvas';

const LOCAL_ONLINE_BIZ_KEY = 'ops_personal_online_biz_hub_v1';

type SubSection = 'studio' | 'publish' | 'orders' | 'affiliate' | 'inventory' | 'calc' | 'settings';

const ALL_SOCIAL_PLATFORMS: OnlineSocialPlatform[] = [
  'TikTok',
  'Instagram',
  'Facebook',
  'WhatsApp Status',
  'Telegram',
];

const ORDER_STATUS_META: Record<
  OnlineOrderStatus,
  { ms: string; en: string; tone: string }
> = {
  lead: { ms: 'Tanya / Lead', en: 'Lead / Inquiry', tone: 'text-slate-600 dark:text-slate-300' },
  'awaiting-payment': {
    ms: 'Menunggu Bayaran',
    en: 'Awaiting Payment',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  'paid-need-hq': {
    ms: 'Sudah Bayar (Order HQ!)',
    en: 'Paid (Order HQ!)',
    tone: 'text-rose-700 dark:text-rose-400 font-bold',
  },
  'ordered-hq': {
    ms: 'Sudah Order HQ',
    en: 'Ordered from HQ',
    tone: 'text-[#5B52EC] dark:text-[#A59FFF] font-semibold',
  },
  shipped: {
    ms: 'Pos / Tracking',
    en: 'Shipped / Tracking',
    tone: 'text-sky-700 dark:text-sky-400',
  },
  done: { ms: 'Selesai', en: 'Completed', tone: 'text-emerald-700 dark:text-emerald-400' },
};

function buildWaHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const intl = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  const enc = encodeURIComponent(text);
  return intl.length >= 9 ? `https://wa.me/${intl}?text=${enc}` : `https://wa.me/?text=${enc}`;
}

function loadInitialHub(remote?: PersonalOnlineBizHub): PersonalOnlineBizHub {
  if (remote && Array.isArray(remote.profiles) && remote.profiles.length > 0) {
    return normalizeOnlineBizHub(remote);
  }
  try {
    const raw = localStorage.getItem(LOCAL_ONLINE_BIZ_KEY);
    if (raw) {
      return normalizeOnlineBizHub(JSON.parse(raw) as PersonalOnlineBizHub);
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultOnlineBizHub();
}

export const PersonalOnlineBizView: React.FC = () => {
  const { businessOS, saveBusinessOS, language } = useAgency();
  const isMs = language === 'ms';

  const [hub, setHub] = useState<PersonalOnlineBizHub>(() => loadInitialHub(businessOS.onlineBiz));
  const [section, setSection] = useState<SubSection>('studio');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Brand switcher / add brand modal state
  const [showNewBrand, setShowNewBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandUrl, setNewBrandUrl] = useState('');
  const [newBrandMode, setNewBrandMode] = useState<'dropship-brand' | 'affiliate' | 'hybrid'>('hybrid');

  // Studio AI state
  const imgInputRef = useRef<HTMLInputElement>(null);
  const [rawMaterial, setRawMaterial] = useState('');
  const [productFocus, setProductFocus] = useState('');
  const [affiliateInputUrl, setAffiliateInputUrl] = useState('');
  const [sourceImgBase64, setSourceImgBase64] = useState('');
  const [sourceImgPreview, setSourceImgPreview] = useState('');
  const [remixing, setRemixing] = useState(false);
  const [activeDraft, setActiveDraft] = useState<OnlineRemixDraft | null>(null);
  const [buildingPoster, setBuildingPoster] = useState(false);

  // Built-in HQ Stock Checker & Publish Queue state
  const [checkUrl, setCheckUrl] = useState('');
  const [checkingUrl, setCheckingUrl] = useState(false);
  const [selectedPlatforms, setSelectedPlatforms] = useState<OnlineSocialPlatform[]>([
    'TikTok',
    'Instagram',
    'Facebook',
    'WhatsApp Status',
  ]);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);

  // Orders form state
  const [ordName, setOrdName] = useState('');
  const [ordPhone, setOrdPhone] = useState('');
  const [ordAddress, setOrdAddress] = useState('');
  const [ordRegion, setOrdRegion] = useState<'SM' | 'SS'>('SM');
  const [ordItems, setOrdItems] = useState('');
  const [ordQty, setOrdQty] = useState('1');
  const [ordSell, setOrdSell] = useState('');
  const [ordCost, setOrdCost] = useState('');
  const [ordPayRef, setOrdPayRef] = useState('');
  const [ordStatus, setOrdStatus] = useState<OnlineOrderStatus>('paid-need-hq');

  // Affiliate link form state
  const [affTitle, setAffTitle] = useState('');
  const [affPlatform, setAffPlatform] = useState<OnlineAffiliateLink['platform']>('Shopee');
  const [affUrl, setAffUrl] = useState('');
  const [affComm, setAffComm] = useState('');
  const [affNotes, setAffNotes] = useState('');

  // Local stock form state
  const [stkName, setStkName] = useState('');
  const [stkCost, setStkCost] = useState('');
  const [stkSellSm, setStkSellSm] = useState('');
  const [stkSellSs, setStkSellSs] = useState('');
  const [stkQty, setStkQty] = useState('0');

  // Vendor consignment form state
  const [vndShop, setVndShop] = useState('');
  const [vndContact, setVndContact] = useState('');
  const [vndProduct, setVndProduct] = useState('');
  const [vndPlaced, setVndPlaced] = useState('10');
  const [vndPrice, setVndPrice] = useState('16');
  const [vndComm, setVndComm] = useState('25');

  // Calculator state
  const [calcRegion, setCalcRegion] = useState<'SM' | 'SS'>('SM');
  const [calcCost, setCalcCost] = useState('10');
  const [calcMarkup, setCalcMarkup] = useState<'60' | '50'>('60');
  const [calcQty, setCalcQty] = useState('12');
  const [calcShopPct, setCalcShopPct] = useState('25');

  const activeBiz: OnlineBusinessProfile = useMemo(() => {
    return hub.profiles.find((p) => p.id === hub.activeBusinessId) || hub.profiles[0];
  }, [hub.activeBusinessId, hub.profiles]);

  const bizOrders = useMemo(
    () => hub.orders.filter((o) => o.businessId === activeBiz.id),
    [activeBiz.id, hub.orders]
  );
  const paidNeedHqCount = bizOrders.filter((o) => o.status === 'paid-need-hq').length;
  const bizDrafts = useMemo(
    () => hub.savedDrafts.filter((d) => d.businessId === activeBiz.id),
    [activeBiz.id, hub.savedDrafts]
  );
  const bizAffLinks = useMemo(
    () => hub.affiliateLinks.filter((l) => l.businessId === activeBiz.id),
    [activeBiz.id, hub.affiliateLinks]
  );
  const bizLocalStock = useMemo(
    () => hub.localStock.filter((s) => s.businessId === activeBiz.id),
    [activeBiz.id, hub.localStock]
  );
  const bizVendors = useMemo(
    () => hub.vendorPlacements.filter((v) => v.businessId === activeBiz.id),
    [activeBiz.id, hub.vendorPlacements]
  );

  const persistHub = async (next: PersonalOnlineBizHub, toast?: string) => {
    const stamped: PersonalOnlineBizHub = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    setHub(stamped);
    setError(null);
    try {
      localStorage.setItem(LOCAL_ONLINE_BIZ_KEY, JSON.stringify(stamped));
    } catch {
      // ignore quota error
    }
    try {
      await saveBusinessOS({
        ...businessOS,
        onlineBiz: stamped,
      });
    } catch {
      // keeps local state responsive even if offline
    }
    if (toast) {
      setNotice(toast);
      window.setTimeout(() => setNotice((prev) => (prev === toast ? null : prev)), 4000);
    }
  };

  const updateActiveProfile = async (patch: Partial<OnlineBusinessProfile>, toast?: string) => {
    const nextProfiles = hub.profiles.map((p) =>
      p.id === activeBiz.id ? { ...p, ...patch } : p
    );
    await persistHub({ ...hub, profiles: nextProfiles }, toast);
  };

  const copyText = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    setNotice(isMs ? `${label} disalin!` : `${label} copied!`);
    window.setTimeout(() => setNotice(null), 2500);
  };

  const handleCreateBrand = async () => {
    if (!newBrandName.trim()) return;
    const id = `biz-${Date.now()}`;
    const created: OnlineBusinessProfile = {
      id,
      brandName: newBrandName.trim(),
      tagline:
        newBrandMode === 'affiliate'
          ? 'Link affiliate — AI urus video, caption & reply'
          : 'Bisnes online peribadi — order direct HQ / stok sendiri / vendor',
      mode: newBrandMode,
      fulfillmentMode: 'direct-hq',
      hqWebsiteUrl: newBrandUrl.trim() || 'https://',
      agentCode: '',
      defaultAffiliateUrl: newBrandMode === 'affiliate' ? newBrandUrl.trim() : '',
      brandTone: 'Mesra, santai, meyakinkan & senang close jualan di WhatsApp',
      activeTargetMonthlyRm: 0,
      payment: { ...activeBiz.payment },
    };
    setNewBrandName('');
    setNewBrandUrl('');
    setShowNewBrand(false);
    setActiveDraft(null);
    await persistHub(
      {
        ...hub,
        activeBusinessId: id,
        profiles: [...hub.profiles, created],
      },
      isMs ? `Bisnes "${created.brandName}" dicipta & dibuka!` : `Business "${created.brandName}" created!`
    );
  };

  const handlePickSourcePhoto = async (file?: File | null) => {
    if (!file) return;
    try {
      const full = await compressImageFileToDataUrl(file, 900, 0.76);
      const preview = await compressImageFileToDataUrl(file, 360, 0.6);
      setSourceImgBase64(full);
      setSourceImgPreview(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca gambar produk.');
    } finally {
      if (imgInputRef.current) imgInputRef.current.value = '';
    }
  };

  const handleRunAiRemix = async (overrideUrl?: string, overrideRaw?: string, overrideLabel?: string) => {
    const urlToUse = (overrideUrl ?? affiliateInputUrl) || activeBiz.defaultAffiliateUrl || '';
    const textToUse = (overrideRaw ?? rawMaterial).trim();
    if (!textToUse && !urlToUse.trim() && !productFocus.trim() && !sourceImgBase64) {
      setError(
        isMs
          ? 'Tampal bahan ejen/HQ, masukkan link affiliate, atau muat naik gambar produk dahulu.'
          : 'Paste HQ materials, an affiliate link, or upload a product photo first.'
      );
      return;
    }

    setRemixing(true);
    setError(null);
    try {
      const res = await remixOnlineBizContentWithAi({
        brandName: activeBiz.brandName,
        brandTone: activeBiz.brandTone,
        mode: activeBiz.mode,
        fulfillmentMode: activeBiz.fulfillmentMode,
        hqWebsiteUrl: activeBiz.hqWebsiteUrl,
        agentCode: activeBiz.agentCode,
        affiliateUrl: urlToUse.trim(),
        rawMaterialText: textToUse,
        productFocus: overrideLabel || productFocus.trim(),
        bankName: activeBiz.payment.bankName,
        accountNo: activeBiz.payment.accountNo,
        accountHolder: activeBiz.payment.accountHolder,
        duitNowNote: activeBiz.payment.duitNowNote,
        postageSm: activeBiz.payment.postageSm,
        postageSs: activeBiz.payment.postageSs,
        imageBase64: sourceImgBase64 || undefined,
        mimeType: 'image/jpeg',
        language,
      });

      const draft: OnlineRemixDraft = {
        id: `drf-${Date.now()}`,
        businessId: activeBiz.id,
        sourceLabel: overrideLabel || productFocus.trim() || urlToUse.trim() || activeBiz.brandName,
        sourceUrl: urlToUse.trim() || undefined,
        ...res,
        createdAt: new Date().toISOString(),
      };
      setActiveDraft(draft);
      await persistHub(
        {
          ...hub,
          savedDrafts: [draft, ...hub.savedDrafts].slice(0, 30),
        },
        isMs
          ? 'Pakej lengkap marketing, video 9:16, voiceover & skrip bayaran siap dijana!'
          : 'Complete marketing, 9:16 video, voiceover & payment reply pack ready!'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isMs
          ? 'Gagal menjana kandungan AI.'
          : 'AI remix failed.'
      );
    } finally {
      setRemixing(false);
    }
  };

  const handleAddOrder = async () => {
    if (!ordName.trim() || !ordItems.trim()) {
      setError(
        isMs ? 'Isi nama pelanggan dan item pesanan.' : 'Enter customer name and order items.'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const record: OnlineOrderRecord = {
      id: `ord-${Date.now()}`,
      businessId: activeBiz.id,
      customerName: ordName.trim(),
      customerPhone: ordPhone.trim(),
      address: ordAddress.trim(),
      region: ordRegion,
      itemsSummary: ordItems.trim(),
      qty: Math.max(1, Number(ordQty) || 1),
      sellTotal: Math.max(0, Number(ordSell) || 0),
      hqCostTotal: Math.max(0, Number(ordCost) || 0),
      paymentRef: ordPayRef.trim(),
      status: ordStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setOrdName('');
    setOrdPhone('');
    setOrdAddress('');
    setOrdItems('');
    setOrdQty('1');
    setOrdSell('');
    setOrdCost('');
    setOrdPayRef('');
    await persistHub(
      { ...hub, orders: [record, ...hub.orders] },
      record.status === 'paid-need-hq'
        ? isMs
          ? 'Pesanan direkod! Notis sedia dihantar kepada anda untuk terus order di HQ.'
          : 'Paid order saved! Ready to order direct from HQ.'
        : isMs
        ? 'Pesanan pelanggan berjaya disimpan.'
        : 'Customer order saved.'
    );
  };

  const buildHqOrderBlock = (o: OnlineOrderRecord) => {
    return [
      `[ORDER DIRECT HQ - ${activeBiz.brandName.toUpperCase()}]`,
      activeBiz.agentCode ? `Kod Ejen: ${activeBiz.agentCode}` : null,
      `Nama: ${o.customerName}`,
      `No Tel: ${o.customerPhone || '-'}`,
      `Alamat (${o.region}): ${o.address || '-'}`,
      `Item: ${o.itemsSummary} x ${o.qty}`,
      `Jumlah Bayaran Cust: RM ${o.sellTotal.toFixed(2)}`,
      o.paymentRef ? `Ref Bayaran: ${o.paymentRef}` : null,
      activeBiz.hqWebsiteUrl ? `Web HQ: ${activeBiz.hqWebsiteUrl}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const monthlyStats = useMemo(() => {
    const gross = bizOrders.reduce((sum, o) => sum + (o.status !== 'lead' ? o.sellTotal : 0), 0);
    const cost = bizOrders.reduce((sum, o) => sum + (o.status !== 'lead' ? o.hqCostTotal : 0), 0);
    const profit = gross - cost;
    return { gross, cost, profit };
  }, [bizOrders]);

  const calc = useMemo(() => {
    const cost = Math.max(0, Number(calcCost) || 0);
    const qty = Math.max(1, Number(calcQty) || 1);
    const markup = calcMarkup === '60' ? 0.6 : 0.5;
    const regionAdd = calcRegion === 'SS' ? 3 : 0;
    const retail = Math.round((cost * (1 + markup) + regionAdd) * 100) / 100;
    const shopPct = Math.min(80, Math.max(0, Number(calcShopPct) || 0)) / 100;
    const shopFee = Math.round(retail * shopPct * 100) / 100;
    const sellerNetDirect = Math.round((retail - cost) * qty * 100) / 100;
    const sellerNetVendor = Math.round((retail - shopFee - cost) * qty * 100) / 100;
    const gross = Math.round(retail * qty * 100) / 100;
    return { retail, shopFee, sellerNetDirect, sellerNetVendor, gross };
  }, [calcCost, calcMarkup, calcQty, calcRegion, calcShopPct]);

  const fulfillmentLabel = (mode: OnlineFulfillmentMode) => {
    if (mode === 'direct-hq') return isMs ? 'Direct HQ (Tak Pegang Stok)' : 'Direct HQ (Dropship)';
    if (mode === 'hold-stock') return isMs ? 'Pegang Stok Sendiri' : 'Hold Own Stock';
    return isMs ? 'Letak Pada Vendor (Konsainan)' : 'Vendor Consignment';
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Top Hero & Brand Switcher */}
      <section className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5B52EC] dark:text-[#A59FFF]">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {isMs ? 'BISNES ONLINE PERIBADI · PEMILIK SAHAJA' : 'PERSONAL ONLINE BIZ · OWNER ONLY'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{fulfillmentLabel(activeBiz.fulfillmentMode)}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {activeBiz.brandName}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B6A7A] dark:text-[#A4A3B5]">
              {activeBiz.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeBiz.hqWebsiteUrl && activeBiz.hqWebsiteUrl.startsWith('http') && (
              <a
                href={activeBiz.hqWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3.5 py-2 text-xs font-semibold text-[#1D1C24] dark:text-[#F4F3F8] min-h-[42px]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isMs ? 'Buka Web HQ' : 'Open HQ Web'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setShowNewBrand((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3.5 py-2 text-xs font-semibold min-h-[42px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMs ? 'Tambah / Tukar Bisnes' : 'Add Brand'}</span>
            </button>
          </div>
        </div>

        {/* Brand Switcher Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#F0EEF7] dark:border-[#262634]">
          {hub.profiles.map((prof) => {
            const active = prof.id === activeBiz.id;
            const pendingCount = hub.orders.filter(
              (o) => o.businessId === prof.id && o.status === 'paid-need-hq'
            ).length;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => {
                  setActiveDraft(null);
                  void persistHub({ ...hub, activeBusinessId: prof.id });
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] flex items-center gap-2 ${
                  active
                    ? 'bg-[#1D1C24] dark:bg-[#F4F3F8] text-white dark:text-[#1D1C24]'
                    : 'border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] text-[#4A495C] dark:text-[#C5C3D6]'
                }`}
              >
                <span>{prof.brandName}</span>
                {pendingCount > 0 && (
                  <span className="font-mono text-[11px] text-rose-500">({pendingCount}!)</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Add Brand Drawer */}
        {showNewBrand && (
          <div className="rounded-2xl border border-[#5B52EC]/30 bg-[#F4F3FF] dark:bg-[#201D3B] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder={isMs ? 'Nama bisnes / produk baharu' : 'New brand / business name'}
              className="rounded-xl border border-[#DAD6EA] dark:border-[#323244] bg-white dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
            />
            <input
              type="text"
              value={newBrandUrl}
              onChange={(e) => setNewBrandUrl(e.target.value)}
              placeholder={isMs ? 'Link Web HQ / Affiliate' : 'HQ / Affiliate URL'}
              className="rounded-xl border border-[#DAD6EA] dark:border-[#323244] bg-white dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
            />
            <select
              value={newBrandMode}
              onChange={(e) =>
                setNewBrandMode(e.target.value as 'dropship-brand' | 'affiliate' | 'hybrid')
              }
              className="rounded-xl border border-[#DAD6EA] dark:border-[#323244] bg-white dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
            >
              <option value="hybrid">{isMs ? 'Gabungan (Dropship + Affiliate)' : 'Hybrid'}</option>
              <option value="dropship-brand">{isMs ? 'Dropship Direct HQ' : 'Dropship Direct HQ'}</option>
              <option value="affiliate">{isMs ? 'Affiliate Link Sahaja' : 'Affiliate Link Only'}</option>
            </select>
            <button
              type="button"
              onClick={() => void handleCreateBrand()}
              className="rounded-xl bg-[#5B52EC] text-white px-4 py-2 text-xs font-semibold min-h-[42px]"
            >
              {isMs ? 'Simpan & Buka' : 'Create & Open'}
            </button>
          </div>
        )}

        {/* Quick KPI Snapshot */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
            <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Perlu Order HQ' : 'Need HQ Order'}</div>
            <div
              className={`font-mono tabular-nums text-xl font-bold mt-0.5 ${
                paidNeedHqCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#1D1C24] dark:text-[#F4F3F8]'
              }`}
            >
              {paidNeedHqCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
            <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Jualan Direkod' : 'Recorded Sales'}</div>
            <div className="font-mono tabular-nums text-xl font-bold text-[#1D1C24] dark:text-[#F4F3F8] mt-0.5">
              RM {monthlyStats.gross.toFixed(2)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
            <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Anggaran Untung' : 'Est. Profit'}</div>
            <div className="font-mono tabular-nums text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              RM {monthlyStats.profit.toFixed(2)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
            <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Link Affiliate / Draf' : 'Links / Drafts'}</div>
            <div className="font-mono tabular-nums text-xl font-bold text-[#5B52EC] dark:text-[#A59FFF] mt-0.5">
              {bizAffLinks.length} / {bizDrafts.length}
            </div>
          </div>
        </div>
      </section>

      {/* Paid Order Alert Banner */}
      {paidNeedHqCount > 0 && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
          <div className="flex items-center gap-2 font-semibold">
            <Bell className="w-4 h-4 shrink-0" />
            <span>
              {isMs
                ? `${paidNeedHqCount} pelanggan sudah bayar & menunggu anda buat order terus di HQ ${activeBiz.brandName}!`
                : `${paidNeedHqCount} paid customer order(s) waiting for direct HQ fulfillment!`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSection('orders')}
            className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px]"
          >
            {isMs ? 'Terus Order HQ →' : 'Open Orders →'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'studio', label: isMs ? 'Studio AI & Video' : 'AI Studio', icon: Sparkles },
            {
              id: 'publish',
              label: isMs
                ? `Semak Web & Terbit (${(hub.publishQueue || []).filter((p) => p.businessId === activeBiz.id).length})`
                : 'Check & Publish',
              icon: Globe,
            },
            {
              id: 'orders',
              label: isMs
                ? `Pesanan HQ${paidNeedHqCount > 0 ? ` (${paidNeedHqCount})` : ''}`
                : `Orders (${bizOrders.length})`,
              icon: Truck,
            },
            { id: 'affiliate', label: isMs ? `Link Affiliate (${bizAffLinks.length})` : 'Affiliate', icon: Link2 },
            { id: 'inventory', label: isMs ? 'Stok & Vendor' : 'Stock & Vendor', icon: Store },
            { id: 'calc', label: isMs ? 'Kalkulator & Tip' : 'Calc & Tips', icon: Calculator },
            { id: 'settings', label: isMs ? 'Tetapan Bisnes' : 'Settings', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-colors ${
                active
                  ? 'bg-[#5B52EC] text-white shadow-sm'
                  : 'bg-white dark:bg-[#191922] border border-[#E5E2EE] dark:border-[#2C2C3A] text-[#4A495C] dark:text-[#C5C3D6]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* 1. STUDIO AI: OLAH BAHAN HQ & LINK AFFILIATE -> VIDEO, POST & REPLY   */}
      {/* ==================================================================== */}
      {section === 'studio' && (
        <div className="space-y-5">
          <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Olah Bahan Ejen / HQ atau Link Affiliate (AI)'
                  : 'Remix HQ / Agent Materials or Affiliate Link (AI)'}
              </h2>
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                {isMs
                  ? 'Tampal bahan yang HQ beri, link affiliate, atau muat naik gambar produk — AI akan hasilkan caption, poster, skrip video pendek 9:16, voiceover, reply beserta info bayaran anda & borang order HQ.'
                  : 'Paste HQ materials, an affiliate link, or upload a product photo — AI builds your caption, poster copy, 9:16 video script, voiceover, closing reply with your payment info, and HQ order block.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B6A7A]">
                  {isMs ? 'Fokus Produk / Promo' : 'Product / Promo Focus'}
                </span>
                <input
                  type="text"
                  value={productFocus}
                  onChange={(e) => setProductFocus(e.target.value)}
                  placeholder="cth: Teega Crispy Macho Cheese Kombo 3 Pek"
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B6A7A]">
                  {isMs ? 'Link Affiliate / Web Produk (Pilihan)' : 'Affiliate / Product Link (Optional)'}
                </span>
                <input
                  type="text"
                  value={affiliateInputUrl}
                  onChange={(e) => setAffiliateInputUrl(e.target.value)}
                  placeholder="https://vt.tiktok.com/... atau https://shope.ee/..."
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#6B6A7A]">
                {isMs ? 'Tampal Bahan Mentah Dari HQ / Ejen (Copy / Harga / Info)' : 'Paste Raw HQ / Agent Copy'}
              </span>
              <textarea
                rows={4}
                value={rawMaterial}
                onChange={(e) => setRawMaterial(e.target.value)}
                placeholder={
                  isMs
                    ? 'Tampal sahaja ayat promosi atau info produk dari group ejen HQ di sini. AI akan olah semula supaya lebih menarik, tidak sama dengan ejen lain & sedia untuk post...'
                    : 'Paste raw copy or product specs from HQ agent group here...'
                }
                className="w-full rounded-2xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] p-3.5 text-xs"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePickSourcePhoto(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-4 py-2.5 text-xs font-semibold min-h-[44px]"
              >
                <Upload className="w-4 h-4" />
                <span>{sourceImgPreview ? (isMs ? 'Tukar Gambar Produk' : 'Change Photo') : isMs ? 'Muat Naik Gambar HQ' : 'Upload Product Photo'}</span>
              </button>

              {sourceImgPreview && (
                <div className="flex items-center gap-2">
                  <img
                    src={sourceImgPreview}
                    alt="Source preview"
                    className="w-11 h-11 rounded-xl object-cover border border-[#E8E5F1]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSourceImgBase64('');
                      setSourceImgPreview('');
                    }}
                    className="text-xs text-rose-500 underline"
                  >
                    {isMs ? 'Buang' : 'Remove'}
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={remixing}
                onClick={() => void handleRunAiRemix()}
                className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-60 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold min-h-[44px]"
              >
                {remixing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {remixing
                    ? isMs
                      ? 'Menjana Pakej Lengkap...'
                      : 'Generating Pack...'
                    : isMs
                    ? 'Olah & Jana Semua (Post + Video + Reply)'
                    : 'Generate Full Pack (AI)'}
                </span>
              </button>
            </div>
          </div>

          {/* Generated Pack */}
          {(activeDraft || bizDrafts[0]) && (() => {
            const draft = activeDraft || bizDrafts[0];
            const blocks = [
              { key: 'caption', title: isMs ? 'Caption Jualan (TikTok / IG / FB / WhatsApp)' : 'Social Caption', icon: Sparkles, text: draft.captionPost },
              { key: 'poster', title: isMs ? 'Tajuk & Isi Poster' : 'Poster Copy', icon: ShoppingBag, text: draft.posterCopy },
              { key: 'video', title: isMs ? 'Skrip Video Pendek 9:16 (Hook 3 Saat + Adegan)' : '9:16 Short Video Script', icon: Video, text: draft.videoScript916 },
              { key: 'vo', title: isMs ? 'Skrip Voiceover (Sedia Rakam)' : 'Voiceover Script', icon: MessageCircle, text: draft.voiceoverScript },
              { key: 'reply', title: isMs ? 'Auto-Reply Pelanggan + Maklumat Bayaran Anda' : 'Closing Reply + Payment Info', icon: CheckCircle2, text: draft.replyPaymentScript },
              { key: 'faq', title: isMs ? 'Skrip Jawab Bantahan & FAQ' : 'Objection / FAQ Replies', icon: AlertTriangle, text: draft.objectionFaq },
              { key: 'hq', title: isMs ? 'Sahkan Bayaran Pelanggan & Borang Order HQ' : 'Payment Confirm & HQ Order Block', icon: Truck, text: draft.paymentConfirmAndHqOrder },
              { key: 'platforms', title: isMs ? 'Versi Ikut Platform (TikTok / IG / Marketplace / Shopee / Status WA)' : 'Per-Platform Versions', icon: ShoppingBag, text: draft.platformVariants || '' },
              { key: 'comments', title: isMs ? 'Balas Komen & DM Pantas (Siap Salin)' : 'Quick Comment & DM Replies', icon: MessageCircle, text: draft.commentReplies || '' },
            ].filter((b) => b.text.trim().length > 0);
            return (
              <div className="space-y-4">
                {/* Built-in Poster PNG, Native Share & Publish Queue Toolbar */}
                <div className="boutique-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                      {isMs
                        ? 'Poster Siap, Kongsi Telefon & Jadual Terbit (Terbina Dalam)'
                        : 'Built-in Poster PNG, Native Share & Publish Queue'}
                    </div>
                    <div className="text-[11px] text-[#6B6A7A]">
                      {isMs
                        ? 'Jana poster 1080×1350 terus dari browser, kongsi terus ke TikTok/IG/FB/WA, atau simpan ke jadual terbit.'
                        : 'Render a 1080×1350 poster PNG, share directly from your phone, or queue for publishing.'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={buildingPoster}
                      onClick={async () => {
                        setBuildingPoster(true);
                        try {
                          const blob = await renderBoutiquePosterPngBlob({
                            brandName: activeBiz.brandName,
                            posterCopy: draft.posterCopy,
                            affiliateOrWebUrl: draft.sourceUrl || activeBiz.hqWebsiteUrl,
                            imageDataUrl: sourceImgPreview || undefined,
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `poster-${activeBiz.brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                          setNotice(isMs ? 'Poster PNG (1080×1350) berjaya dimuat turun!' : 'Poster PNG downloaded!');
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Gagal menjana poster PNG.');
                        } finally {
                          setBuildingPoster(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      {buildingPoster ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      <span>{isMs ? 'Muat Turun Poster (PNG)' : 'Download Poster'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const blob = await renderBoutiquePosterPngBlob({
                            brandName: activeBiz.brandName,
                            posterCopy: draft.posterCopy,
                            affiliateOrWebUrl: draft.sourceUrl || activeBiz.hqWebsiteUrl,
                            imageDataUrl: sourceImgPreview || undefined,
                          });
                          const file = new File([blob], 'poster-promo.png', { type: 'image/png' });
                          if (navigator.share) {
                            const shareData: ShareData = {
                              title: activeBiz.brandName,
                              text: draft.captionPost,
                            };
                            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                              shareData.files = [file];
                            }
                            await navigator.share(shareData);
                          } else {
                            copyText(draft.captionPost, isMs ? 'Caption' : 'Caption');
                          }
                        } catch {
                          copyText(draft.captionPost, isMs ? 'Caption' : 'Caption');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Kongsi Terus (TikTok/IG/WA)' : 'Share Now'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const qItem: OnlinePublishItem = {
                          id: `pub-${Date.now()}`,
                          businessId: activeBiz.id,
                          title: draft.sourceLabel || activeBiz.brandName,
                          caption: draft.captionPost,
                          posterCopy: draft.posterCopy,
                          videoScript916: draft.videoScript916,
                          sourceUrl: draft.sourceUrl || activeBiz.hqWebsiteUrl,
                          platforms: selectedPlatforms.length > 0 ? selectedPlatforms : ['TikTok', 'Instagram'],
                          status: 'approved',
                          createdAt: new Date().toISOString(),
                        };
                        void persistHub(
                          { ...hub, publishQueue: [qItem, ...(hub.publishQueue || [])].slice(0, 40) },
                          isMs ? 'Disimpan & diluluskan ke Jadual Terbit!' : 'Queued for publishing!'
                        );
                        setSection('publish');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#5B52EC]/35 bg-[#F4F3FF] dark:bg-[#221F44] text-[#5B52EC] dark:text-[#A59FFF] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Masuk Jadual Terbit' : 'Queue Post'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {blocks.map((b) => {
                    const Icon = b.icon;
                    return (
                      <div
                        key={b.key}
                        className="boutique-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                              <Icon className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#A59FFF]" />
                              <span>{b.title}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyText(b.text, b.title)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] px-2.5 py-1 text-[11px] font-semibold"
                            >
                              <ClipboardCopy className="w-3 h-3" />
                              <span>{isMs ? 'Salin' : 'Copy'}</span>
                            </button>
                          </div>
                          <pre className="whitespace-pre-wrap font-sans text-xs text-[#3C3B4D] dark:text-[#D5D3E4] leading-relaxed">
                            {b.text}
                          </pre>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 1B. SEMAK STOK WEB HQ (AI) & JADUAL TERBIT SOSIAL MEDIA               */}
      {/* ==================================================================== */}
      {section === 'publish' && (
        <div className="space-y-5">
          {/* Built-in HQ URL Stock & Info Checker */}
          <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#5B52EC]" />
                <span>
                  {isMs
                    ? 'Semak Stok & Info Laman Web HQ / Affiliate (Terbina Dalam AI)'
                    : 'Built-in HQ & Affiliate URL Stock Checker (AI)'}
                </span>
              </h2>
              <p className="text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Tampal link web HQ (cth: halaman produk Teega atau laman jualan awam) — AI cuba baca status stok, harga & isi penting. Jika laman dikunci log masuk / sekat bot, AI akan beritahu secara jujur tanpa meneka.'
                  : 'Paste any public HQ or product URL — AI inspects availability, price, and highlights honestly.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={checkUrl}
                onChange={(e) => setCheckUrl(e.target.value)}
                placeholder={activeBiz.hqWebsiteUrl || 'https://teega.my/...'}
                className="flex-1 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2.5 text-xs min-h-[44px]"
              />
              <button
                type="button"
                disabled={checkingUrl}
                onClick={async () => {
                  const target = (checkUrl.trim() || activeBiz.hqWebsiteUrl || '').trim();
                  if (!target.startsWith('http')) {
                    setError(isMs ? 'Masukkan URL HTTPS yang sah dahulu.' : 'Enter a valid HTTPS URL first.');
                    return;
                  }
                  setCheckingUrl(true);
                  setError(null);
                  try {
                    const res = await checkHqUrlWithAi({
                      url: target,
                      brandName: activeBiz.brandName,
                      language,
                    });
                    const rec: OnlineHqCheckRecord = {
                      id: `hqc-${Date.now()}`,
                      businessId: activeBiz.id,
                      url: res.url,
                      pageTitle: res.pageTitle,
                      stockStatus: res.stockStatus,
                      stockSummary: res.stockSummary,
                      detectedPriceText: res.detectedPriceText,
                      extractedHighlights: res.extractedHighlights,
                      suggestedPostAngle: res.suggestedPostAngle,
                      checkedAt: res.checkedAt,
                    };
                    await persistHub(
                      { ...hub, hqChecks: [rec, ...(hub.hqChecks || [])].slice(0, 20) },
                      isMs ? 'Semakan web HQ selesai!' : 'Web check completed!'
                    );
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Gagal menyemak laman web HQ.');
                  } finally {
                    setCheckingUrl(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-60 text-white px-5 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0"
              >
                {checkingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isMs ? 'Semak Stok & Info Web' : 'Check Web Stock'}</span>
              </button>
            </div>

            {/* Recent HQ Checks */}
            {(hub.hqChecks || []).filter((c) => c.businessId === activeBiz.id).length > 0 && (
              <div className="space-y-2.5 pt-2">
                {(hub.hqChecks || [])
                  .filter((c) => c.businessId === activeBiz.id)
                  .slice(0, 5)
                  .map((c) => {
                    const badgeColor =
                      c.stockStatus === 'in-stock'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : c.stockStatus === 'out-of-stock'
                        ? 'text-rose-700 dark:text-rose-400'
                        : c.stockStatus === 'low-stock'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300';
                    const statusLabel =
                      c.stockStatus === 'in-stock'
                        ? isMs ? 'ADA STOK' : 'IN STOCK'
                        : c.stockStatus === 'out-of-stock'
                        ? isMs ? 'HABIS STOK' : 'OUT OF STOCK'
                        : c.stockStatus === 'low-stock'
                        ? isMs ? 'STOK TERHAD' : 'LOW STOCK'
                        : isMs ? 'PERLU SEMAK MANUAL' : 'CHECK MANUALLY';
                    return (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                            {c.pageTitle}
                          </div>
                          <span className={`font-mono font-bold text-[11px] ${badgeColor}`}>
                            {statusLabel}
                            {c.detectedPriceText ? ` · ${c.detectedPriceText}` : ''}
                          </span>
                        </div>
                        <p className="text-[#4A495C] dark:text-[#C5C3D6] leading-relaxed">{c.stockSummary}</p>
                        {c.extractedHighlights && (
                          <p className="text-[11px] text-[#6B6A7A]">{c.extractedHighlights}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProductFocus(c.pageTitle);
                              setAffiliateInputUrl(c.url);
                              setRawMaterial(
                                [c.stockSummary, c.detectedPriceText, c.extractedHighlights, c.suggestedPostAngle]
                                  .filter(Boolean)
                                  .join('\n')
                              );
                              setSection('studio');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#5B52EC] text-white px-3 py-1.5 text-[11px] font-semibold"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{isMs ? 'Guna Info Di Studio AI' : 'Send to Studio AI'}</span>
                          </button>
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] px-3 py-1.5 text-[11px] font-semibold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{isMs ? 'Buka Web' : 'Open URL'}</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Built-in Publishing Queue */}
          <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {isMs ? 'Jadual Terbit & Pengedaran Sosial Media' : 'Publishing Queue & Distribution'}
                </h2>
                <p className="text-xs text-[#6B6A7A]">
                  {activeBiz.socialWebhookUrl
                    ? isMs
                      ? 'Webhook Auto-Post disambung — tekan Hantar Auto-Post untuk terus sebar.'
                      : 'Webhook Auto-Post connected — ready for one-tap dispatch.'
                    : isMs
                    ? 'Pilih platform sasaran, kongsi terus dari telefon atau muat turun poster PNG. (Pilihan: letak 1 URL Webhook dalam Tetapan Bisnes untuk auto-post automatik).'
                    : 'Share directly from phone, download poster PNG, or add an optional Webhook URL in Settings.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_SOCIAL_PLATFORMS.map((plat) => {
                  const on = selectedPlatforms.includes(plat);
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() =>
                        setSelectedPlatforms((prev) =>
                          prev.includes(plat) ? prev.filter((x) => x !== plat) : [...prev, plat]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border ${
                        on
                          ? 'border-[#5B52EC] bg-[#F4F3FF] dark:bg-[#221F44] text-[#5B52EC] dark:text-[#A59FFF]'
                          : 'border-[#E5E2EE] dark:border-[#2C2C3A] text-[#6B6A7A]'
                      }`}
                    >
                      {plat}
                    </button>
                  );
                })}
              </div>
            </div>

            {(hub.publishQueue || []).filter((p) => p.businessId === activeBiz.id).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DAD6EA] dark:border-[#323244] p-6 text-center text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Belum ada pos dalam jadual. Jana kandungan di Studio AI dan tekan "Masuk Jadual Terbit".'
                  : 'No posts queued yet. Generate a pack in AI Studio and click Queue Post.'}
              </div>
            ) : (
              <div className="space-y-3">
                {(hub.publishQueue || [])
                  .filter((p) => p.businessId === activeBiz.id)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#1D1C24] dark:text-[#F4F3F8]">{p.title}</div>
                          <div className="text-[11px] text-[#6B6A7A]">
                            {p.platforms.join(' · ')} ·{' '}
                            {p.status === 'published'
                              ? isMs ? 'Sudah Terbit' : 'Published'
                              : p.status === 'approved'
                              ? isMs ? 'Diluluskan Bos' : 'Approved'
                              : isMs ? 'Draf' : 'Draft'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void persistHub({
                              ...hub,
                              publishQueue: (hub.publishQueue || []).filter((x) => x.id !== p.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-500 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-[#3C3B4D] dark:text-[#D5D3E4] line-clamp-3">
                        {p.caption}
                      </pre>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => copyText(p.caption, 'Caption')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-1.5 text-[11px] font-semibold"
                        >
                          <ClipboardCopy className="w-3 h-3" />
                          <span>{isMs ? 'Salin Caption' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const blob = await renderBoutiquePosterPngBlob({
                                brandName: activeBiz.brandName,
                                posterCopy: p.posterCopy,
                                affiliateOrWebUrl: p.sourceUrl || activeBiz.hqWebsiteUrl,
                              });
                              const file = new File([blob], 'poster-promo.png', { type: 'image/png' });
                              if (navigator.share) {
                                const sd: ShareData = { title: p.title, text: p.caption };
                                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                                  sd.files = [file];
                                }
                                await navigator.share(sd);
                              } else {
                                copyText(p.caption, 'Caption');
                              }
                            } catch {
                              copyText(p.caption, 'Caption');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#5B52EC] text-white px-3 py-1.5 text-[11px] font-semibold"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>{isMs ? 'Kongsi Telefon' : 'Share'}</span>
                        </button>

                        {activeBiz.socialWebhookUrl && (
                          <button
                            type="button"
                            disabled={dispatchingId === p.id}
                            onClick={async () => {
                              setDispatchingId(p.id);
                              try {
                                const r = await fetch('/api/ops/webhook-dispatch', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    webhookUrl: activeBiz.socialWebhookUrl,
                                    eventName: 'online_biz.social_post',
                                    payload: {
                                      brandName: activeBiz.brandName,
                                      title: p.title,
                                      caption: p.caption,
                                      posterCopy: p.posterCopy,
                                      videoScript916: p.videoScript916,
                                      sourceUrl: p.sourceUrl,
                                      platforms: p.platforms,
                                    },
                                  }),
                                });
                                const data = (await r.json()) as { ok?: boolean; error?: string };
                                if (!r.ok || data.ok === false) {
                                  setError(data.error || 'Webhook gagal menerima pos.');
                                } else {
                                  await persistHub(
                                    {
                                      ...hub,
                                      publishQueue: (hub.publishQueue || []).map((x) =>
                                        x.id === p.id
                                          ? { ...x, status: 'published', publishedAt: new Date().toISOString() }
                                          : x
                                      ),
                                    },
                                    isMs ? 'Pos berjaya dihantar ke saluran auto-post!' : 'Post dispatched!'
                                  );
                                }
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Gagal menghantar.');
                              } finally {
                                setDispatchingId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-semibold"
                          >
                            {dispatchingId === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                            <span>{isMs ? 'Hantar Auto-Post' : 'Auto-Publish'}</span>
                          </button>
                        )}

                        {p.status !== 'published' && (
                          <button
                            type="button"
                            onClick={() =>
                              void persistHub({
                                ...hub,
                                publishQueue: (hub.publishQueue || []).map((x) =>
                                  x.id === p.id
                                    ? { ...x, status: 'published', publishedAt: new Date().toISOString() }
                                    : x
                                ),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-[11px] font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isMs ? 'Tanda Sudah Terbit' : 'Mark Published'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. PESANAN PELANGGAN -> BAYAR -> NOTIS BOS -> ORDER DIRECT HQ         */}
      {/* ==================================================================== */}
      {section === 'orders' && (
        <div className="space-y-5">
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Rekod Pesanan Baharu (Pelanggan → Bayar → Order HQ)'
                  : 'Add Customer Order (Paid → Direct HQ)'}
              </h2>
              <p className="text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Sentiasa semak resit masuk dalam app bank anda sebelum menukar status kepada Sudah Bayar & membuat order HQ.'
                  : 'Always verify incoming payment inside your banking app before placing the HQ order.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={ordName}
                onChange={(e) => setOrdName(e.target.value)}
                placeholder={isMs ? 'Nama pelanggan *' : 'Customer name *'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <input
                type="text"
                value={ordPhone}
                onChange={(e) => setOrdPhone(e.target.value)}
                placeholder={isMs ? 'No. WhatsApp pelanggan' : 'WhatsApp phone'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <input
                type="text"
                value={ordItems}
                onChange={(e) => setOrdItems(e.target.value)}
                placeholder={isMs ? 'Produk / Item *' : 'Items *'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={ordQty}
                  onChange={(e) => setOrdQty(e.target.value)}
                  placeholder="Qty"
                  className="w-20 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs font-mono min-h-[42px]"
                />
                <select
                  value={ordRegion}
                  onChange={(e) => setOrdRegion(e.target.value as 'SM' | 'SS')}
                  className="flex-1 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[42px]"
                >
                  <option value="SM">Semenanjung (SM)</option>
                  <option value="SS">Sabah / Sarawak (SS)</option>
                </select>
              </div>
              <input
                type="text"
                value={ordAddress}
                onChange={(e) => setOrdAddress(e.target.value)}
                placeholder={isMs ? 'Alamat penuh + poskod' : 'Full address + postcode'}
                className="sm:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <input
                type="number"
                step="0.01"
                value={ordSell}
                onChange={(e) => setOrdSell(e.target.value)}
                placeholder={isMs ? 'Jumlah Cust Bayar (RM)' : 'Customer Paid (RM)'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs font-mono min-h-[42px]"
              />
              <input
                type="number"
                step="0.01"
                value={ordCost}
                onChange={(e) => setOrdCost(e.target.value)}
                placeholder={isMs ? 'Kos Order HQ (RM)' : 'HQ Cost (RM)'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs font-mono min-h-[42px]"
              />
              <input
                type="text"
                value={ordPayRef}
                onChange={(e) => setOrdPayRef(e.target.value)}
                placeholder={isMs ? 'No. rujukan slip bayaran' : 'Payment receipt ref'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs font-mono min-h-[42px]"
              />
              <select
                value={ordStatus}
                onChange={(e) => setOrdStatus(e.target.value as OnlineOrderStatus)}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              >
                {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {isMs ? v.ms : v.en}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleAddOrder()}
                className="sm:col-span-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-4 py-2 text-xs font-semibold min-h-[42px]"
              >
                {isMs ? 'Simpan Pesanan' : 'Save Order'}
              </button>
            </div>
          </div>

          {/* Orders List */}
          <div className="space-y-3">
            {bizOrders.length === 0 ? (
              <div className="boutique-card rounded-2xl p-8 text-center text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Belum ada pesanan direkodkan untuk bisnes ini.'
                  : 'No orders recorded for this brand yet.'}
              </div>
            ) : (
              bizOrders.map((o) => {
                const st = ORDER_STATUS_META[o.status];
                const hqBlock = buildHqOrderBlock(o);
                const ownerNotifyText = isMs
                  ? `NOTIS BAYARAN MASUK (${activeBiz.brandName})\nPelanggan: ${o.customerName}\nItem: ${o.itemsSummary} x ${o.qty}\nBayaran: RM ${o.sellTotal.toFixed(2)}\nRef: ${o.paymentRef || '-'}\nSila buat order terus di HQ: ${activeBiz.hqWebsiteUrl}`
                  : `Paid order: ${o.customerName} (${o.itemsSummary} x${o.qty}, RM ${o.sellTotal.toFixed(2)})`;
                const custTrackingText = isMs
                  ? `Hai ${o.customerName}! Pesanan ${activeBiz.brandName} anda (${o.itemsSummary}) telah dihantar.\nKurier: ${o.courierName || '-'}\nNo. Tracking: ${o.trackingNo || '-'}\nTerima kasih membeli dengan kami!`
                  : `Hi ${o.customerName}! Your order (${o.itemsSummary}) has shipped. Tracking: ${o.trackingNo || '-'}`;
                return (
                  <div key={o.id} className="boutique-card rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-[#1D1C24] dark:text-[#F4F3F8]">
                          {o.customerName} · {o.itemsSummary} x {o.qty}
                        </div>
                        <div className="text-xs text-[#6B6A7A] mt-0.5">
                          {o.region} · {o.customerPhone || '-'} · {o.address || '-'}
                        </div>
                        <div className={`text-xs mt-1 ${st.tone}`}>
                          {isMs ? st.ms : st.en}
                          {o.paymentRef ? ` · Ref: ${o.paymentRef}` : ''}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-xs">
                        <div className="font-bold text-sm text-[#1D1C24] dark:text-[#F4F3F8]">
                          RM {o.sellTotal.toFixed(2)}
                        </div>
                        <div className="text-emerald-600 dark:text-emerald-400">
                          {isMs ? 'Untung:' : 'Profit:'} RM {(o.sellTotal - o.hqCostTotal).toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0EEF7] dark:border-[#262634]">
                      <select
                        value={o.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as OnlineOrderStatus;
                          void persistHub({
                            ...hub,
                            orders: hub.orders.map((x) =>
                              x.id === o.id
                                ? { ...x, status: nextStatus, updatedAt: new Date().toISOString() }
                                : x
                            ),
                          });
                        }}
                        className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-2.5 py-1.5 text-[11px] font-semibold min-h-[36px]"
                      >
                        {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {isMs ? v.ms : v.en}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => copyText(hqBlock, isMs ? 'Borang Order HQ' : 'HQ Order Block')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#5B52EC] text-white px-3 py-1.5 text-[11px] font-semibold min-h-[36px]"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        <span>{isMs ? 'Salin Order HQ' : 'Copy HQ Order'}</span>
                      </button>

                      {activeBiz.payment.ownerWhatsapp && (
                        <a
                          href={buildWaHref(activeBiz.payment.ownerWhatsapp, ownerNotifyText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] px-3 py-1.5 text-[11px] font-semibold min-h-[36px]"
                        >
                          <Bell className="w-3 h-3" />
                          <span>{isMs ? 'Notis Bos WA' : 'Notify Boss'}</span>
                        </a>
                      )}

                      <input
                        type="text"
                        value={o.trackingNo || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          void persistHub({
                            ...hub,
                            orders: hub.orders.map((x) => (x.id === o.id ? { ...x, trackingNo: val } : x)),
                          });
                        }}
                        placeholder={isMs ? 'No. Tracking...' : 'Tracking no...'}
                        className="w-32 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-1.5 text-[11px] font-mono min-h-[36px]"
                      />

                      {o.customerPhone && (
                        <a
                          href={buildWaHref(o.customerPhone, custTrackingText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-[11px] font-semibold min-h-[36px]"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{isMs ? 'WA Tracking' : 'WA Tracking'}</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void persistHub({
                            ...hub,
                            orders: hub.orders.filter((x) => x.id !== o.id),
                          })
                        }
                        aria-label="Delete order"
                        className="ml-auto rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. KOLEKSI LINK AFFILIATE -> 1-KLIK JANA VIDEO & POST (AI)            */}
      {/* ==================================================================== */}
      {section === 'affiliate' && (
        <div className="space-y-5">
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Simpan Link Affiliate (AI Urus Video, Post & Skrip)'
                  : 'Save Affiliate Links (AI Manages Video & Posts)'}
              </h2>
              <p className="text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Masukkan link Shopee, TikTok Shop atau web jenama. Tekan satu butang untuk jana skrip video 9:16, caption & balasan komen secara automatik.'
                  : 'Save Shopee, TikTok Shop, or official brand links and generate full video/post packs in one tap.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                type="text"
                value={affTitle}
                onChange={(e) => setAffTitle(e.target.value)}
                placeholder={isMs ? 'Nama produk *' : 'Product title *'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <select
                value={affPlatform}
                onChange={(e) => setAffPlatform(e.target.value as OnlineAffiliateLink['platform'])}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              >
                <option value="Shopee">Shopee</option>
                <option value="TikTok Shop">TikTok Shop</option>
                <option value="Web Rasmi HQ">Web Rasmi HQ</option>
                <option value="Lain-lain">Lain-lain</option>
              </select>
              <input
                type="text"
                value={affUrl}
                onChange={(e) => setAffUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <input
                type="text"
                value={affComm}
                onChange={(e) => setAffComm(e.target.value)}
                placeholder={isMs ? 'Komisen (cth: 10%)' : 'Commission note'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <input
                type="text"
                value={affNotes}
                onChange={(e) => setAffNotes(e.target.value)}
                placeholder={isMs ? 'Info ringkas / kelebihan produk' : 'Key selling points'}
                className="sm:col-span-4 rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs min-h-[42px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!affTitle.trim() || !affUrl.trim()) {
                    setError(isMs ? 'Isi nama produk dan link affiliate.' : 'Enter product title and link.');
                    return;
                  }
                  const item: OnlineAffiliateLink = {
                    id: `aff-${Date.now()}`,
                    businessId: activeBiz.id,
                    title: affTitle.trim(),
                    platform: affPlatform,
                    url: affUrl.trim(),
                    commissionNote: affComm.trim(),
                    rawNotes: affNotes.trim(),
                    postsCreated: 0,
                    createdAt: new Date().toISOString(),
                  };
                  setAffTitle('');
                  setAffUrl('');
                  setAffComm('');
                  setAffNotes('');
                  void persistHub(
                    { ...hub, affiliateLinks: [item, ...hub.affiliateLinks] },
                    isMs ? 'Link affiliate disimpan!' : 'Affiliate link saved!'
                  );
                }}
                className="rounded-xl bg-[#5B52EC] text-white px-4 py-2 text-xs font-semibold min-h-[42px]"
              >
                {isMs ? 'Simpan Link' : 'Save Link'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bizAffLinks.map((lnk) => (
              <div key={lnk.id} className="boutique-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[#1D1C24] dark:text-[#F4F3F8]">
                      {lnk.title}
                    </div>
                    <div className="text-[11px] text-[#6B6A7A]">
                      {lnk.platform}
                      {lnk.commissionNote ? ` · ${lnk.commissionNote}` : ''} · {lnk.postsCreated}{' '}
                      {isMs ? 'post dijana' : 'posts generated'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void persistHub({
                        ...hub,
                        affiliateLinks: hub.affiliateLinks.filter((x) => x.id !== lnk.id),
                      })
                    }
                    className="text-slate-400 hover:text-rose-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] font-mono text-[#5B52EC] dark:text-[#A59FFF] truncate">
                  {lnk.url}
                </div>
                {lnk.rawNotes && <p className="text-xs text-[#6B6A7A]">{lnk.rawNotes}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProductFocus(lnk.title);
                      setAffiliateInputUrl(lnk.url);
                      setRawMaterial(lnk.rawNotes);
                      setSection('studio');
                      void persistHub({
                        ...hub,
                        affiliateLinks: hub.affiliateLinks.map((x) =>
                          x.id === lnk.id ? { ...x, postsCreated: x.postsCreated + 1 } : x
                        ),
                      });
                      void handleRunAiRemix(lnk.url, lnk.rawNotes, lnk.title);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] text-white px-3.5 py-2 text-xs font-semibold min-h-[38px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isMs ? 'Jana Video & Post (AI)' : 'Generate Video & Post'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(lnk.url, 'Link Affiliate')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] px-3 py-2 text-xs font-semibold min-h-[38px]"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    <span>{isMs ? 'Salin Link' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 4. STOK SENDIRI (BUILT-IN) & PRODUK LETAK PADA VENDOR (KONSAINAN)     */}
      {/* ==================================================================== */}
      {section === 'inventory' && (
        <div className="space-y-5">
          {/* Fulfillment Mode Switcher */}
          <div className="boutique-card rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isMs ? 'Mod Pengurusan Stok Bisnes Ini' : 'Fulfillment & Stock Mode'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'direct-hq',
                    title: isMs ? 'Direct HQ (Tak Pegang Stok)' : 'Direct HQ (Dropship)',
                    desc: isMs
                      ? 'Pelanggan bayar anda dahulu, kemudian anda terus order di web HQ.'
                      : 'Customer pays you first, then you order straight from HQ.',
                  },
                  {
                    id: 'hold-stock',
                    title: isMs ? 'Pegang Stok Sendiri' : 'Hold Own Stock',
                    desc: isMs
                      ? 'Gunakan kiraan stok sedia ada di bawah bila anda mula simpan stok.'
                      : 'Track your own inventory counts & low-stock alerts below.',
                  },
                  {
                    id: 'vendor-consignment',
                    title: isMs ? 'Letak Pada Vendor (Konsainan)' : 'Vendor Consignment',
                    desc: isMs
                      ? 'Jejak kedai rakan, baki rak, komisen % & bayaran tertunggak.'
                      : 'Track partner shops, rack balance, commission % & payouts due.',
                  },
                ] as const
              ).map((m) => {
                const active = activeBiz.fulfillmentMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      void updateActiveProfile(
                        { fulfillmentMode: m.id },
                        isMs ? `Mod stok ditukar kepada: ${m.title}` : `Mode changed to ${m.title}`
                      )
                    }
                    className={`text-left rounded-2xl p-4 border transition-all ${
                      active
                        ? 'border-[#5B52EC] bg-[#F4F3FF] dark:bg-[#221F44]'
                        : 'border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">{m.title}</div>
                    <div className="text-[11px] text-[#6B6A7A] mt-1">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Built-in Hold Stock Section */}
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-[#5B52EC]" />
                  <span>
                    {isMs
                      ? 'Stok Sendiri (Sedia Bila Anda Nak Pegang Stok)'
                      : 'Own Stock Tracker (Ready Anytime)'}
                  </span>
                </h3>
                <p className="text-xs text-[#6B6A7A]">
                  {activeBiz.fulfillmentMode === 'direct-hq'
                    ? isMs
                      ? 'Mod semasa: Direct HQ (anda tak wajib pegang stok; jadual ini sedia apabila diperlukan).'
                      : 'Current mode: Direct HQ (optional ready table if you hold stock later).'
                    : isMs
                    ? 'Kemaskini baki stok yang anda pegang sendiri.'
                    : 'Update your own local stock counts.'}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E8E5F1] dark:border-[#262634] text-left text-[#6B6A7A]">
                    <th className="py-2 pr-3">{isMs ? 'Produk' : 'Product'}</th>
                    <th className="py-2 px-3 text-right">{isMs ? 'Kos' : 'Cost'}</th>
                    <th className="py-2 px-3 text-right">{isMs ? 'Jual SM / SS' : 'Sell SM / SS'}</th>
                    <th className="py-2 px-3 text-right">{isMs ? 'Baki' : 'Qty'}</th>
                    <th className="py-2 pl-3 text-right">{isMs ? 'Ubah' : 'Adj'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEF7] dark:divide-[#262634]">
                  {bizLocalStock.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#1D1C24] dark:text-[#F4F3F8]">
                        {item.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        RM {item.costPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        RM {item.sellPriceSm.toFixed(2)} / {item.sellPriceSs.toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                          item.quantity > 0 && item.quantity <= item.minLevel
                            ? 'text-rose-600'
                            : 'text-[#1D1C24] dark:text-[#F4F3F8]'
                        }`}
                      >
                        {item.quantity}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void persistHub({
                                ...hub,
                                localStock: hub.localStock.map((x) =>
                                  x.id === item.id ? { ...x, quantity: Math.max(0, x.quantity - 1) } : x
                                ),
                              })
                            }
                            className="w-7 h-7 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] font-bold"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void persistHub({
                                ...hub,
                                localStock: hub.localStock.map((x) =>
                                  x.id === item.id ? { ...x, quantity: x.quantity + 1 } : x
                                ),
                              })
                            }
                            className="w-7 h-7 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] font-bold"
                          >
                            +
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-[#F0EEF7] dark:border-[#262634]">
              <input
                type="text"
                value={stkName}
                onChange={(e) => setStkName(e.target.value)}
                placeholder={isMs ? 'Nama produk' : 'Product name'}
                className="col-span-2 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="number"
                value={stkCost}
                onChange={(e) => setStkCost(e.target.value)}
                placeholder={isMs ? 'Kos RM' : 'Cost'}
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <input
                type="number"
                value={stkSellSm}
                onChange={(e) => setStkSellSm(e.target.value)}
                placeholder={isMs ? 'Jual SM' : 'SM'}
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <input
                type="number"
                value={stkQty}
                onChange={(e) => setStkQty(e.target.value)}
                placeholder="Qty"
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!stkName.trim()) return;
                  const newItem: OnlineLocalStockItem = {
                    id: `ols-${Date.now()}`,
                    businessId: activeBiz.id,
                    name: stkName.trim(),
                    costPrice: Number(stkCost) || 0,
                    sellPriceSm: Number(stkSellSm) || 0,
                    sellPriceSs: Number(stkSellSs) || (Number(stkSellSm) || 0) + 3,
                    quantity: Number(stkQty) || 0,
                    minLevel: 5,
                  };
                  setStkName('');
                  setStkCost('');
                  setStkSellSm('');
                  setStkSellSs('');
                  setStkQty('0');
                  void persistHub({ ...hub, localStock: [...hub.localStock, newItem] });
                }}
                className="rounded-lg bg-[#1D1C24] dark:bg-[#5B52EC] text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
              >
                {isMs ? '+ Tambah' : '+ Add'}
              </button>
            </div>
          </div>

          {/* Built-in Vendor Consignment Placements */}
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-1.5">
                <Store className="w-4 h-4 text-[#5B52EC]" />
                <span>
                  {isMs
                    ? 'Produk Letak Pada Vendor / Kedai (Konsainan)'
                    : 'Vendor / Partner Shop Consignment'}
                </span>
              </h3>
              <p className="text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Rekod berapa pek diletak di kedai/kafe/stesen minyak, komisen kedai % dan baki bayaran yang perlu dikutip.'
                  : 'Track packs placed at partner shops, commission %, and payouts owed to you.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                type="text"
                value={vndShop}
                onChange={(e) => setVndShop(e.target.value)}
                placeholder={isMs ? 'Nama kedai / vendor *' : 'Shop name *'}
                className="col-span-2 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={vndProduct}
                onChange={(e) => setVndProduct(e.target.value)}
                placeholder={isMs ? 'Produk *' : 'Product *'}
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="number"
                value={vndPlaced}
                onChange={(e) => setVndPlaced(e.target.value)}
                placeholder="Qty Letak"
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <input
                type="number"
                value={vndComm}
                onChange={(e) => setVndComm(e.target.value)}
                placeholder="Komisen %"
                className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!vndShop.trim() || !vndProduct.trim()) return;
                  const p: OnlineVendorPlacement = {
                    id: `vnd-${Date.now()}`,
                    businessId: activeBiz.id,
                    shopName: vndShop.trim(),
                    shopContact: vndContact.trim(),
                    productName: vndProduct.trim(),
                    qtyPlaced: Math.max(0, Number(vndPlaced) || 0),
                    qtySold: 0,
                    unitPrice: Math.max(0, Number(vndPrice) || 0),
                    commissionPct: Math.min(80, Math.max(0, Number(vndComm) || 0)),
                    paidOutAmount: 0,
                    lastRestockDate: new Date().toISOString().slice(0, 10),
                  };
                  setVndShop('');
                  setVndContact('');
                  setVndProduct('');
                  void persistHub({ ...hub, vendorPlacements: [p, ...hub.vendorPlacements] });
                }}
                className="rounded-lg bg-[#5B52EC] text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
              >
                {isMs ? '+ Rekod Vendor' : '+ Add Vendor'}
              </button>
            </div>

            {bizVendors.length > 0 && (
              <div className="space-y-2.5 pt-2">
                {bizVendors.map((v) => {
                  const balance = Math.max(0, v.qtyPlaced - v.qtySold);
                  const grossSold = v.qtySold * v.unitPrice;
                  const netOwed = grossSold * (1 - v.commissionPct / 100) - v.paidOutAmount;
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                          {v.shopName} · {v.productName}
                        </div>
                        <div className="text-[#6B6A7A] font-mono tabular-nums mt-0.5">
                          Letak: {v.qtyPlaced} · Terjual: {v.qtySold} · Baki Rak: {balance} · Komisen Kedai: {v.commissionPct}%
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {isMs ? 'Kutip:' : 'Due:'} RM {Math.max(0, netOwed).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void persistHub({
                              ...hub,
                              vendorPlacements: hub.vendorPlacements.map((x) =>
                                x.id === v.id ? { ...x, qtySold: Math.min(x.qtyPlaced, x.qtySold + 1) } : x
                              ),
                            })
                          }
                          className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-2.5 py-1 text-[11px] font-semibold"
                        >
                          +1 Terjual
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 5. KALKULATOR MARGIN (SM/SS) & CHECKLIST OPERASI LANCAR               */}
      {/* ==================================================================== */}
      {section === 'calc' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="boutique-card rounded-3xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isMs
                ? `Kalkulator Untung ${activeBiz.brandName} (SM / SS & Konsainan)`
                : `Margin Calculator (${activeBiz.brandName})`}
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">{isMs ? 'Kawasan' : 'Region'}</span>
                <select
                  value={calcRegion}
                  onChange={(e) => setCalcRegion(e.target.value as 'SM' | 'SS')}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[40px]"
                >
                  <option value="SM">Semenanjung (RM)</option>
                  <option value="SS">Sabah / Sarawak (RM SS)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">{isMs ? 'Kos Seunit (RM)' : 'Unit Cost'}</span>
                <input
                  type="number"
                  value={calcCost}
                  onChange={(e) => setCalcCost(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">{isMs ? 'Markup' : 'Markup'}</span>
                <select
                  value={calcMarkup}
                  onChange={(e) => setCalcMarkup(e.target.value as '60' | '50')}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[40px]"
                >
                  <option value="60">Kos +60%</option>
                  <option value="50">Kos +50%</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">{isMs ? 'Anggaran Pek / Bulan' : 'Est. Qty / Month'}</span>
                <input
                  type="number"
                  value={calcQty}
                  onChange={(e) => setCalcQty(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
                />
              </label>
              <label className="col-span-2 block space-y-1">
                <span className="text-[#6B6A7A]">{isMs ? 'Komisen Kedai Vendor (%)' : 'Vendor Shop Fee (%)'}</span>
                <input
                  type="number"
                  value={calcShopPct}
                  onChange={(e) => setCalcShopPct(e.target.value)}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
                />
              </label>
            </div>
            <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] p-4 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[#6B6A7A] font-sans">{isMs ? 'Harga Jual Cadangan' : 'Suggested Retail'}</div>
                <div className="text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  RM {calc.retail.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[#6B6A7A] font-sans">{isMs ? 'Jualan Kasar / Bulan' : 'Gross / Month'}</div>
                <div className="text-base font-bold text-[#5B52EC] dark:text-[#A59FFF]">
                  RM {calc.gross.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[#6B6A7A] font-sans">{isMs ? 'Untung Direct HQ' : 'Direct HQ Profit'}</div>
                <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  RM {calc.sellerNetDirect.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[#6B6A7A] font-sans">{isMs ? 'Untung Konsainan Vendor' : 'Vendor Profit'}</div>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400">
                  RM {calc.sellerNetVendor.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div className="boutique-card rounded-3xl p-5 space-y-3 text-xs text-[#3C3B4D] dark:text-[#D5D3E4]">
            <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isMs
                ? 'Perkara Tambahan Supaya Aliran Anda 100% Lancar'
                : 'Extra Checklist for Smooth Dropship & Affiliate Ops'}
            </h2>
            <ul className="space-y-2.5 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Sahkan Duit Masuk Sebelum Order HQ:</strong> Elak slip palsu — semak baki sebenar dalam app bank/DuitNow dahulu sebelum tekan order di web HQ.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Asingkan Harga & Postage SM vs SS:</strong> Pastikan alamat pelanggan (poskod Sabah/Sarawak vs Semenanjung) tepat sebelum beri jumlah bayaran.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Syarat Aktif HQ vs Untung Bersih:</strong> Jika jenama ada syarat jualan aktif (contoh RM100/bulan), ingat angka itu ialah jualan kasar — pantau untung bersih sebenar dalam tab Pesanan.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Follow-Up 24 Jam & Repeat Order:</strong> Selepas pelanggan terima parcel, hantar WhatsApp tanya rasa/kualiti & minta ulasan/repeat order (atau tawarkan kombo lebih jimat).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Rekod Pembeli Tegar (Database):</strong> Simpan no. telefon semua pelanggan supaya setiap kali ada perisa/produk baharu atau promo gaji, terus boleh broadcast!
                </span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 6. TETAPAN BISNES, BANK PEMBAYARAN & LINK HQ (BOLEH TUKAR BILA-BILA)  */}
      {/* ==================================================================== */}
      {section === 'settings' && (
        <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs ? 'Tetapan Jenama & Pembayaran Anda' : 'Brand & Payment Settings'}
              </h2>
              <p className="text-xs text-[#6B6A7A]">
                {isMs
                  ? 'Semua maklumat di bawah akan dimasukkan automatik ke dalam skrip reply AI, notis pesanan & borang order HQ.'
                  : 'Used automatically inside AI reply drafts, boss payment alerts & HQ order blocks.'}
              </p>
            </div>
            {hub.profiles.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const remaining = hub.profiles.filter((p) => p.id !== activeBiz.id);
                  void persistHub(
                    {
                      ...hub,
                      activeBusinessId: remaining[0].id,
                      profiles: remaining,
                    },
                    isMs ? 'Profil bisnes dipadam.' : 'Brand profile removed.'
                  );
                }}
                className="text-xs text-rose-500 hover:underline font-semibold"
              >
                {isMs ? 'Padam Bisnes Ini' : 'Delete Brand'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Nama Bisnes / Jenama' : 'Brand Name'}</span>
              <input
                type="text"
                value={activeBiz.brandName}
                onChange={(e) => void updateActiveProfile({ brandName: e.target.value })}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Jenis Bisnes' : 'Business Model'}</span>
              <select
                value={activeBiz.mode}
                onChange={(e) =>
                  void updateActiveProfile({
                    mode: e.target.value as 'dropship-brand' | 'affiliate' | 'hybrid',
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              >
                <option value="hybrid">Gabungan (Dropship + Affiliate)</option>
                <option value="dropship-brand">Dropship Direct HQ</option>
                <option value="affiliate">Affiliate Link Sahaja</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Kod Ejen HQ' : 'HQ Agent Code'}</span>
              <input
                type="text"
                value={activeBiz.agentCode}
                onChange={(e) => void updateActiveProfile({ agentCode: e.target.value })}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'URL Laman Web HQ' : 'HQ Website URL'}</span>
              <input
                type="text"
                value={activeBiz.hqWebsiteUrl}
                onChange={(e) => void updateActiveProfile({ hqWebsiteUrl: e.target.value })}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Link Affiliate Utama' : 'Default Affiliate URL'}</span>
              <input
                type="text"
                value={activeBiz.defaultAffiliateUrl}
                onChange={(e) => void updateActiveProfile({ defaultAffiliateUrl: e.target.value })}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'No. WhatsApp Notis Bos' : 'Owner Alert WhatsApp'}</span>
              <input
                type="text"
                value={activeBiz.payment.ownerWhatsapp}
                onChange={(e) =>
                  void updateActiveProfile({
                    payment: { ...activeBiz.payment, ownerWhatsapp: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Nama Bank' : 'Bank Name'}</span>
              <input
                type="text"
                value={activeBiz.payment.bankName}
                onChange={(e) =>
                  void updateActiveProfile({
                    payment: { ...activeBiz.payment, bankName: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'No. Akaun Bank' : 'Account No.'}</span>
              <input
                type="text"
                value={activeBiz.payment.accountNo}
                onChange={(e) =>
                  void updateActiveProfile({
                    payment: { ...activeBiz.payment, accountNo: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Nama Pemegang Akaun' : 'Account Holder'}</span>
              <input
                type="text"
                value={activeBiz.payment.accountHolder}
                onChange={(e) =>
                  void updateActiveProfile({
                    payment: { ...activeBiz.payment, accountHolder: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Nota DuitNow QR / Arahan Bayaran' : 'DuitNow QR / Payment Note'}</span>
              <input
                type="text"
                value={activeBiz.payment.duitNowNote}
                onChange={(e) =>
                  void updateActiveProfile({
                    payment: { ...activeBiz.payment, duitNowNote: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">Postage SM</span>
                <input
                  type="number"
                  value={activeBiz.payment.postageSm}
                  onChange={(e) =>
                    void updateActiveProfile({
                      payment: { ...activeBiz.payment, postageSm: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#6B6A7A]">Postage SS</span>
                <input
                  type="number"
                  value={activeBiz.payment.postageSs}
                  onChange={(e) =>
                    void updateActiveProfile({
                      payment: { ...activeBiz.payment, postageSs: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
                />
              </label>
            </div>
            <label className="sm:col-span-3 block space-y-1">
              <span className="text-[#6B6A7A]">{isMs ? 'Gaya / Nada Jenama Untuk AI' : 'Brand Voice / Tone'}</span>
              <input
                type="text"
                value={activeBiz.brandTone}
                onChange={(e) => void updateActiveProfile({ brandTone: e.target.value })}
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 min-h-[42px]"
              />
            </label>
            <label className="sm:col-span-3 block space-y-1">
              <span className="text-[#6B6A7A]">
                {isMs
                  ? 'URL Webhook Auto-Post Sosial Media (Pilihan — untuk auto-hantar ke FB/IG/TikTok/Telegram)'
                  : 'Optional Auto-Publish Webhook URL (HTTPS)'}
              </span>
              <input
                type="url"
                value={activeBiz.socialWebhookUrl || ''}
                onChange={(e) => void updateActiveProfile({ socialWebhookUrl: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#2C2C3A] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[42px]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
