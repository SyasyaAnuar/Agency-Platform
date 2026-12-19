import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsApprovalTask,
  OpsComplianceItem,
  OpsComplianceStandard,
  OpsExpiryRecord,
} from '../../types/agency';
import { runComplianceAudit } from '../../utils/aiClient';
import { MarkdownBlock } from './MarkdownBlock';

interface OpsComplianceHubProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  today: string;
  isOwnerSession?: boolean;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onOpenApprovalsTab?: () => void;
}

const STANDARDS: ReadonlyArray<'ALL' | OpsComplianceStandard> = [
  'ALL',
  'App Build & PDPA Security',
  'ISO 9001',
  'ISO 45001 / OSH',
  'ISO 14001',
  'ISO 22000 / Halal',
  'Building & Architect',
  'Legal & Licensing',
];

export const OpsComplianceHub: React.FC<OpsComplianceHubProps> = ({
  businessOS,
  language,
  today,
  isOwnerSession = true,
  onUpdateState,
  onNotify,
  onError,
  onOpenApprovalsTab,
}) => {
  const isMs = language === 'ms';
  const items = businessOS.complianceItems || [];

  const [standardFilter, setStandardFilter] = useState<'ALL' | OpsComplianceStandard>('ALL');
  const [auditFocus, setAuditFocus] = useState('');
  const [auditing, setAuditing] = useState(false);
  const [showAuditorGuide, setShowAuditorGuide] = useState(false);

  // Add custom compliance item
  const [newStd, setNewStd] = useState<OpsComplianceStandard>('ISO 9001');
  const [newReq, setNewReq] = useState('');
  const [newEvidence, setNewEvidence] = useState('');
  const [newDept, setNewDept] = useState('Admin & Operasi');
  const [newRef, setNewRef] = useState('');
  const [newExpiry, setNewExpiry] = useState('');

  const stats = useMemo(() => {
    const total = items.length;
    const compliant = items.filter((i) => i.status === 'Compliant').length;
    const missing = items.filter((i) => i.status === 'Missing').length;
    const score = total > 0 ? Math.round((compliant / total) * 100) : 0;
    return { total, compliant, missing, score };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (standardFilter === 'ALL') return items;
    return items.filter((i) => i.standard === standardFilter);
  }, [items, standardFilter]);

  const handleCycleStatus = async (item: OpsComplianceItem) => {
    const nextStatus: OpsComplianceItem['status'] =
      item.status === 'Missing' ? 'In Review' : item.status === 'In Review' ? 'Compliant' : 'Missing';
    const nextItems = items.map((i) => (i.id === item.id ? { ...i, status: nextStatus } : i));
    await onUpdateState(
      { complianceItems: nextItems },
      `${item.standard}: ${nextStatus}`
    );
  };

  const handleUpdateField = async (id: string, patch: Partial<OpsComplianceItem>) => {
    const nextItems = items.map((i) => (i.id === id ? { ...i, ...patch } : i));
    await onUpdateState({ complianceItems: nextItems });
  };

  const handleDeleteItem = async (id: string) => {
    await onUpdateState({
      complianceItems: items.filter((i) => i.id !== id),
    });
  };

  const handleQueueComplianceToOwner = async (item: OpsComplianceItem) => {
    const task: OpsApprovalTask = {
      id: `tsk-cmp-${Date.now()}`,
      deadline: item.expiryDate || today,
      title: `Selesaikan Pematuhan [${item.standard}]: ${item.requirement}`,
      source: 'SISTEM',
      department: item.ownerDept || 'Admin & Compliance',
      priority: 'approval-required',
      amountRm: 0,
      recipientLabel: item.documentRef || item.standard,
      aiDraftNote: `Bukti diperlukan: ${item.requiredEvidence}`,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    await onUpdateState(
      {
        tasks: [task, ...businessOS.tasks],
      },
      isMs ? 'Item pematuhan dihantar ke Kelulusan Owner.' : 'Compliance item queued to Owner Approvals.'
    );
    if (onOpenApprovalsTab) onOpenApprovalsTab();
  };

  const handleSyncToExpiryWatchlist = async (item: OpsComplianceItem) => {
    if (!item.expiryDate) {
      onError(isMs ? 'Sila tetapkan tarikh luput sijil dahulu.' : 'Please set a certificate expiry date first.');
      return;
    }
    const exp: OpsExpiryRecord = {
      id: `exp-cmp-${Date.now()}`,
      customerName: `${item.standard} · ${item.requirement}`,
      phone: item.ownerDept,
      referenceCode: item.documentRef || item.standard,
      expiryType: item.standard,
      expiryDate: item.expiryDate,
      estimatedValue: 0,
      notes: item.requiredEvidence,
    };
    await onUpdateState(
      { expiries: [exp, ...businessOS.expiries] },
      isMs ? 'Sijil pematuhan ditambah ke Senarai Luput.' : 'Added to Expiry Watchlist.'
    );
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReq.trim()) return;
    const created: OpsComplianceItem = {
      id: `cmp-${Date.now()}`,
      standard: newStd,
      requirement: newReq.trim(),
      requiredEvidence: newEvidence.trim() || (isMs ? 'Dokumen sokongan & rekod audit' : 'Supporting records & audit log'),
      ownerDept: newDept.trim() || 'Admin',
      status: 'Missing',
      documentRef: newRef.trim() || undefined,
      expiryDate: newExpiry || undefined,
    };
    setNewReq('');
    setNewEvidence('');
    setNewRef('');
    setNewExpiry('');
    await onUpdateState(
      { complianceItems: [created, ...items] },
      isMs ? 'Rekod pematuhan ditambah.' : 'Compliance requirement added.'
    );
  };

  const handleRunAiAudit = async (overrideFocus?: string) => {
    if (auditing) return;
    setAuditing(true);
    try {
      const effectiveFocus = (overrideFocus ?? auditFocus).trim();
      const res = await runComplianceAudit({
        businessName: businessOS.businessName,
        industrySubtitle: businessOS.industrySubtitle,
        existingItems: items.map((i) => ({
          standard: i.standard,
          requirement: i.requirement,
          status: i.status,
        })),
        focusArea: effectiveFocus || undefined,
        language,
      });

      const existingLower = new Set(items.map((i) => i.requirement.toLowerCase()));
      const newRequirements: OpsComplianceItem[] = (res.missingRequirements || [])
        .filter((m) => m.requirement && !existingLower.has(m.requirement.toLowerCase()))
        .slice(0, 8)
        .map((m, idx) => ({
          id: `cmp-ai-${Date.now()}-${idx}`,
          standard: m.standard,
          requirement: m.requirement,
          requiredEvidence: m.requiredEvidence,
          ownerDept: m.ownerDept || 'Admin',
          status: 'Missing',
        }));

      await onUpdateState({
        lastComplianceAuditAt: new Date().toISOString(),
        lastComplianceAuditNote: res.summary,
        complianceItems: [...items, ...newRequirements],
      });

      onNotify(
        isMs
          ? `Audit AI selesai: ${newRequirements.length} syarat sijil tambahan dikenal pasti.`
          : `AI Audit complete: ${newRequirements.length} additional requirements identified.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Compliance audit failed.');
    } finally {
      setAuditing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
      {/* Header + Readiness Meter */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {isMs
                ? 'Pusat Audit & Sijil: ISO · OSH (DOSH) · Bangunan/Arkitek · Guaman'
                : 'Audit & Certification Hub: ISO · OSH · Building/Architect · Legal'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isMs
              ? 'Jejak syarat kelulusan ISO 9001/45001/14001/22000, pelan arkitek/BOMBA/CCC, lesen PBT/SSM/PDPA serta bukti audit.'
              : 'Track ISO 9001/45001/14001/22000 certification evidence, Architect/BOMBA/CCC building permits, DOSH & Legal compliance.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isMs ? 'Skor Kesediaan Audit' : 'Audit Readiness'}
            </div>
            <div
              className={`text-lg font-bold ${
                stats.score >= 80
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : stats.score >= 50
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {stats.score}% ({stats.compliant}/{stats.total})
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAuditorGuide((v) => !v)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap"
          >
            {showAuditorGuide
              ? isMs
                ? 'Tutup Panduan Audit'
                : 'Hide Auditor Guide'
              : isMs
              ? 'Apa Juruaudit ISO/OSH Mahu?'
              : 'What ISO/OSH Auditors Check'}
          </button>
        </div>
      </div>

      {/* Collapsible Auditor Reference Guide */}
      {showAuditorGuide && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 dark:text-slate-300">
          <div className="space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">
              1. {isMs ? 'Syarat Wajib Lulus Sijil ISO (9001 · 45001 · 14001 · 22000)' : 'ISO Certification Audit Pillars'}
            </div>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>{isMs ? 'Polisi & SOP Bertulis:' : 'Written Policy & SOPs:'}</strong>{' '}
                {isMs ? 'Carta organisasi, tanggungjawab staf & aliran kerja piawai.' : 'Org chart, roles & standard workflows.'}
              </li>
              <li>
                <strong>{isMs ? 'Bukti Rekod Harian:' : 'Live Operational Logs:'}</strong>{' '}
                {isMs
                  ? 'Resit POS, semakan stok, kalibrasi alatan, jadual cuci & kehadiran staf (sudah dijana oleh sistem ini).'
                  : 'Receipts, stock logs, maintenance checklists & staff attendance (auto-logged in this app).'}
              </li>
              <li>
                <strong>{isMs ? 'Audit Dalaman, CAPA & Semakan Pengurusan:' : 'Internal Audit, CAPA & Management Review:'}</strong>{' '}
                {isMs
                  ? 'Bukti isu dikesan, tindakan pembetulan & minit mesyuarat tahunan bos.'
                  : 'Documented issue tracking, corrective action (CAPA) & management review minutes.'}
              </li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">
              2. {isMs ? 'OSH (DOSH), Bangunan/Arkitek & Guaman' : 'OSH (DOSH), Building/Architect & Legal'}
            </div>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>OSH / DOSH:</strong>{' '}
                {isMs ? 'Fail HIRARC (penilaian bahaya), rekod PPE, peti kecemasan, & sijil mesin PMA/PMT.' : 'HIRARC risk file, PPE issue logs, first aid & PMA/PMT machinery certs.'}
              </li>
              <li>
                <strong>{isMs ? 'Bangunan & Arkitek:' : 'Building & Architect:'}</strong>{' '}
                {isMs ? 'Pelan lantai diluluskan, CCC/CFO, Sijil BOMBA, Lesen Premis PBT & Kad Hijau CIDB (jika ubah suai/kontraktor).' : 'Approved floor plan, CCC/CFO, Fire Cert (BOMBA), Council License & CIDB.'}
              </li>
              <li>
                <strong>{isMs ? 'Guaman & Pematuhan:' : 'Legal & Regulatory:'}</strong>{' '}
                {isMs ? 'SSM terkini, e-Invoice/TIN LHDN, Notis Privasi PDPA & surat tawaran/kontrak staf/vendor bertulis.' : 'SSM registration, e-Invoice/Tax, PDPA notice & signed staff/vendor contracts.'}
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* AI Compliance Readiness Auditor (Owner Only) */}
      {isOwnerSession && (
        <>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={auditFocus}
              onChange={(e) => setAuditFocus(e.target.value)}
              placeholder={
                isMs
                  ? 'Skop audit khas (pilihan, cth: "Kilang gudang 2 tingkat" atau "Nilai keselamatan & PDPA binaan app ini")'
                  : 'Optional custom audit scope (e.g., "2-storey warehouse" or "Evaluate this app build security & PDPA")'
              }
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
            <button
              type="button"
              disabled={auditing}
              onClick={() => {
                const selfBuildPrompt = isMs
                  ? 'Nilai keselamatan, senibina sistem, kawalan akses RBAC, pengasingan data pelanggan, PDPA 2010, terma perkhidmatan SaaS & pematuhan undang-undang untuk binaan aplikasi saya sendiri sebelum dilancarkan atau dijual kepada klien.'
                  : 'Evaluate security, software architecture, RBAC role isolation, customer data separation, PDPA privacy law, SaaS terms & legal compliance of my own app build before launch or resale.';
                setAuditFocus(selfBuildPrompt);
                void handleRunAiAudit(selfBuildPrompt);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{isMs ? 'Nilai Binaan App Sendiri' : 'Audit My Own Build'}</span>
            </button>
            <button
              type="button"
              disabled={auditing}
              onClick={() => void handleRunAiAudit()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {auditing
                  ? isMs
                    ? 'Mengaudit...'
                    : 'Auditing...'
                  : isMs
                  ? 'AI Semak Syarat Sijil'
                  : 'AI Audit Requirements'}
              </span>
            </button>
          </div>

          {businessOS.lastComplianceAuditNote && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                {isMs ? 'Laporan Audit AI Terkini' : 'Latest AI Compliance Assessment'}
              </div>
              <MarkdownBlock content={businessOS.lastComplianceAuditNote} />
            </div>
          )}
        </>
      )}

      {/* Standard Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {STANDARDS.map((std) => {
          const active = standardFilter === std;
          const count = std === 'ALL' ? items.length : items.filter((i) => i.standard === std).length;
          return (
            <button
              key={std}
              type="button"
              onClick={() => setStandardFilter(std)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-blue-600 text-white font-semibold'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {std === 'ALL' ? (isMs ? `Semua (${count})` : `All (${count})`) : `${std} (${count})`}
            </button>
          );
        })}
      </div>

      {/* Checklist Items */}
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {filteredItems.length === 0 ? (
          <div className="py-6 text-xs text-slate-500">
            {isMs ? 'Tiada item pematuhan bagi kategori ini.' : 'No compliance requirements in this category yet.'}
          </div>
        ) : (
          filteredItems.map((item) => {
            const statusColor =
              item.status === 'Compliant'
                ? 'bg-emerald-600 text-white'
                : item.status === 'In Review'
                ? 'border border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30'
                : 'border border-red-400 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30';

            return (
              <div key={item.id} className="py-3.5 space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-blue-600 dark:text-blue-400">{item.standard}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.ownerDept}</span>
                      {item.expiryDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {isMs ? 'Luput' : 'Exp'}: {item.expiryDate}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.requirement}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {isMs ? 'Bukti Audit' : 'Evidence'}: {item.requiredEvidence}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCycleStatus(item)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap ${statusColor}`}
                    >
                      {item.status === 'Compliant' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : item.status === 'In Review' ? (
                        <ClipboardCheck className="w-3.5 h-3.5" />
                      ) : (
                        <FileWarning className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {item.status === 'Compliant'
                          ? isMs
                            ? 'Patuh & Lengkap'
                            : 'Compliant'
                          : item.status === 'In Review'
                          ? isMs
                            ? 'Sedang Disemak'
                            : 'In Review'
                          : isMs
                          ? 'Belum Lengkap'
                          : 'Missing'}
                      </span>
                    </button>

                    {item.status !== 'Compliant' && (
                      <button
                        type="button"
                        onClick={() => void handleQueueComplianceToOwner(item)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px] whitespace-nowrap"
                      >
                        {isMs ? '+ Tugas Bos' : '+ Queue Task'}
                      </button>
                    )}

                    {item.expiryDate && (
                      <button
                        type="button"
                        onClick={() => void handleSyncToExpiryWatchlist(item)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px] whitespace-nowrap"
                      >
                        {isMs ? '+ Senarai Luput' : '+ Expiry Watch'}
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Delete compliance item"
                      onClick={() => void handleDeleteItem(item.id)}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-400 hover:text-red-600 min-h-[36px] min-w-[36px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Document Ref & Expiry Updater */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={item.documentRef || ''}
                    onChange={(e) => void handleUpdateField(item.id, { documentRef: e.target.value })}
                    placeholder={isMs ? 'No. Rujukan Fail / Sijil' : 'Certificate / File Ref'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono min-h-[34px]"
                  />
                  <input
                    type="date"
                    value={item.expiryDate || ''}
                    onChange={(e) => void handleUpdateField(item.id, { expiryDate: e.target.value })}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono min-h-[34px]"
                  />
                  <input
                    type="text"
                    value={item.notes || ''}
                    onChange={(e) => void handleUpdateField(item.id, { notes: e.target.value })}
                    placeholder={isMs ? 'Nota juruaudit / tarikh pemeriksaan...' : 'Auditor note / inspection memo...'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[34px]"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Manual Compliance Item */}
      <form
        onSubmit={(e) => void handleAddItem(e)}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800"
      >
        <select
          value={newStd}
          onChange={(e) => setNewStd(e.target.value as OpsComplianceStandard)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
        >
          <option value="App Build & PDPA Security">App Build & PDPA Security</option>
          <option value="ISO 9001">ISO 9001</option>
          <option value="ISO 45001 / OSH">ISO 45001 / OSH</option>
          <option value="ISO 14001">ISO 14001</option>
          <option value="ISO 22000 / Halal">ISO 22000 / Halal</option>
          <option value="Building & Architect">Building & Architect</option>
          <option value="Legal & Licensing">Legal & Licensing</option>
        </select>
        <input
          type="text"
          value={newReq}
          onChange={(e) => setNewReq(e.target.value)}
          placeholder={isMs ? 'Syarat / Sijil diperlukan...' : 'Required cert / permit...'}
          className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
        />
        <input
          type="text"
          value={newEvidence}
          onChange={(e) => setNewEvidence(e.target.value)}
          placeholder={isMs ? 'Bukti / Dokumen sokongan' : 'Audit evidence needed'}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
        />
        <input
          type="date"
          value={newExpiry}
          onChange={(e) => setNewExpiry(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isMs ? 'Tambah Syarat' : 'Add Requirement'}</span>
        </button>
      </form>
    </div>
  );
};
