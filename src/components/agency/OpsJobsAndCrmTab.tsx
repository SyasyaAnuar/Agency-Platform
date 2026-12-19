import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ClipboardCopy,
  FileEdit,
  Lock,
  Search,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsCustomerProfile,
  OpsJobBooking,
  OpsJobStage,
} from '../../types/agency';
import { draftJobOrInvoiceWhatsapp } from '../../utils/aiClient';

interface OpsJobsAndCrmTabProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  canViewCustomerPhone?: boolean;
  canEditClinicalOrJobNotes?: boolean;
  isOwnerSession?: boolean;
  actorName?: string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const STAGE_ORDER: OpsJobStage[] = ['Booked', 'In Progress', 'Quality Check', 'Ready', 'Completed'];

function maskPhone(phone: string, allow: boolean): string {
  if (allow || !phone || phone === '-') return phone || '-';
  return `${phone.slice(0, 4)}••••${phone.slice(-2)}`;
}

export const OpsJobsAndCrmTab: React.FC<OpsJobsAndCrmTabProps> = ({
  businessOS,
  language,
  currency,
  today,
  canViewCustomerPhone = true,
  canEditClinicalOrJobNotes = true,
  isOwnerSession = true,
  actorName = 'Staff',
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const jobs = businessOS.jobs || [];
  const customers = businessOS.customers || [];

  const [stageFilter, setStageFilter] = useState<'all' | OpsJobStage>('all');
  const [jobName, setJobName] = useState('');
  const [jobPhone, setJobPhone] = useState('');
  const [jobRef, setJobRef] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [jobTime, setJobTime] = useState(`${today} 14:00`);
  const [jobStaff, setJobStaff] = useState(businessOS.staff[0]?.name || '');
  const [jobEst, setJobEst] = useState('');
  const [draftingJobId, setDraftingJobId] = useState<string | null>(null);
  const [readyDraft, setReadyDraft] = useState<{ ticket: string; text: string } | null>(null);
  const [editingNoteJobId, setEditingNoteJobId] = useState<string | null>(null);
  const [noteDraftText, setNoteDraftText] = useState('');

  const [crmSearch, setCrmSearch] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustRef, setNewCustRef] = useState('');
  const [newCustCredit, setNewCustCredit] = useState('');
  const [newCustTags, setNewCustTags] = useState('');

  const filteredJobs = useMemo(
    () => (stageFilter === 'all' ? jobs : jobs.filter((j) => j.stage === stageFilter)),
    [jobs, stageFilter]
  );

  const filteredCustomers = useMemo(() => {
    const q = crmSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.referenceCode.toLowerCase().includes(q) ||
        c.tags.toLowerCase().includes(q)
    );
  }, [crmSearch, customers]);

  const handleAddJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobName.trim() || !jobTitle.trim()) return;
    const item: OpsJobBooking = {
      id: `job-${Date.now()}`,
      ticketNo: `JOB-${String(jobs.length + 101)}`,
      customerName: jobName.trim(),
      customerPhone: jobPhone.trim(),
      referenceCode: jobRef.trim().toUpperCase(),
      serviceTitle: jobTitle.trim(),
      scheduledAt: jobTime.trim() || today,
      assignedStaff: jobStaff || businessOS.staff[0]?.name || 'Team',
      stage: 'Booked',
      estimatedAmount: Number(jobEst) || 0,
    };
    setJobName('');
    setJobPhone('');
    setJobRef('');
    setJobTitle('');
    setJobEst('');
    await onUpdateState(
      { jobs: [item, ...jobs] },
      isMs ? `Tempahan ${item.ticketNo} ditambah.` : `Booking ${item.ticketNo} added.`
    );
  };

  const handleAdvanceStage = async (job: OpsJobBooking) => {
    if (!canEditClinicalOrJobNotes) return;
    const idx = STAGE_ORDER.indexOf(job.stage);
    const nextStage = STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, idx + 1)];
    if (nextStage === job.stage) return;
    await onUpdateState(
      {
        jobs: jobs.map((j) => (j.id === job.id ? { ...j, stage: nextStage } : j)),
      },
      `${job.ticketNo}: ${nextStage}`
    );
  };

  const handleSaveClinicalNote = async (job: OpsJobBooking) => {
    if (!canEditClinicalOrJobNotes) return;
    const trimmed = noteDraftText.trim();
    await onUpdateState(
      {
        jobs: jobs.map((j) =>
          j.id === job.id
            ? {
                ...j,
                clinicalNote: trimmed || undefined,
                clinicalUpdatedBy: trimmed ? actorName : undefined,
              }
            : j
        ),
      },
      isMs
        ? `Nota / preskripsi ${job.ticketNo} dikemas kini.`
        : `Clinical / job note for ${job.ticketNo} updated.`
    );
    setEditingNoteJobId(null);
    setNoteDraftText('');
  };

  const handleDraftJobReady = async (job: OpsJobBooking) => {
    if (!isOwnerSession) return;
    setDraftingJobId(job.id);
    try {
      const msg = await draftJobOrInvoiceWhatsapp({
        businessName: businessOS.businessName,
        kind: 'job-ready',
        customerName: job.customerName,
        referenceCode: job.referenceCode,
        docOrTicketNo: job.ticketNo,
        amount: job.estimatedAmount,
        currency,
        language,
      });
      setReadyDraft({ ticket: job.ticketNo, text: msg });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to draft job update.');
    } finally {
      setDraftingJobId(null);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const cust: OpsCustomerProfile = {
      id: `cust-${Date.now()}`,
      name: newCustName.trim(),
      phone: newCustPhone.trim(),
      referenceCode: newCustRef.trim().toUpperCase(),
      loyaltyPoints: 0,
      creditBalance: Number(newCustCredit) || 0,
      totalSpent: 0,
      visitCount: 0,
      lastVisitAt: today,
      tags: newCustTags.trim() || 'Regular',
    };
    setNewCustName('');
    setNewCustPhone('');
    setNewCustRef('');
    setNewCustCredit('');
    setNewCustTags('');
    await onUpdateState(
      { customers: [cust, ...customers] },
      isMs ? `Profil pelanggan ${cust.name} disimpan.` : `Customer ${cust.name} saved.`
    );
  };

  const handleSettleCredit = async (cust: OpsCustomerProfile) => {
    if (cust.creditBalance <= 0) return;
    const paidAmount = cust.creditBalance;
    await onUpdateState(
      {
        customers: customers.map((c) =>
          c.id === cust.id
            ? {
                ...c,
                creditBalance: 0,
                totalSpent: Math.round((c.totalSpent + paidAmount) * 100) / 100,
                loyaltyPoints: c.loyaltyPoints + Math.floor(paidAmount),
              }
            : c
        ),
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            at: new Date().toISOString(),
            actor: 'Kaunter / Owner',
            action: isMs ? 'Kutipan Kredit Pelanggan' : 'Customer Credit Settled',
            detail: `${cust.name} · ${currency} ${paidAmount.toFixed(2)}`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      isMs
        ? `Kredit ${cust.name} (${currency} ${paidAmount.toFixed(2)}) selesai dikutip.`
        : `Settled ${cust.name}'s credit (${currency} ${paidAmount.toFixed(2)}).`
    );
  };

  return (
    <div className="space-y-6">
      {/* Bookings & Live Job Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-600" />
              <span>
                {isMs ? 'Jadual Tempahan & Giliran Kerja Langsung' : 'Appointments, Bookings & Live Job Queue'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMs
                ? 'Sesuai untuk bengkel, carwash bay, klinik, salun, dan kerja lapangan — kemas kini status kerja & hantar notis siap ke WhatsApp.'
                : 'Built for clinics, salons, workshops, wash bays, and field jobs — advance job stages and draft WhatsApp pickup notices.'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
            {(['all', ...STAGE_ORDER] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  stageFilter === st
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {st === 'all' ? (isMs ? 'Semua' : 'All') : st}
              </button>
            ))}
          </div>
        </div>

        {readyDraft && (
          <div className="border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-300">
              <span>
                {isMs ? `Mesej Status Siap (${readyDraft.ticket})` : `Pickup Ready Message (${readyDraft.ticket})`}
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(readyDraft.text);
                  onNotify(isMs ? 'Mesej disalin.' : 'Copied message.');
                }}
                className="inline-flex items-center gap-1 underline"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>{isMs ? 'Salin' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{readyDraft.text}</p>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filteredJobs.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {isMs ? 'Tiada tempahan atau tiket kerja dalam peringkat ini.' : 'No bookings or tickets in this stage.'}
            </p>
          ) : (
            filteredJobs.map((job) => {
              const isEditingThisNote = editingNoteJobId === job.id;
              return (
                <div key={job.id} className="py-3 space-y-2.5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {job.ticketNo} · {job.customerName} {job.referenceCode ? `(${job.referenceCode})` : ''} — {job.serviceTitle}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {job.scheduledAt} · {isMs ? 'Staf' : 'Staff'}: {job.assignedStaff} · {isMs ? 'Peringkat' : 'Stage'}:{' '}
                        <span className="font-semibold text-blue-600 dark:text-blue-400">{job.stage}</span> · {currency}{' '}
                        {job.estimatedAmount.toFixed(2)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isOwnerSession && (
                        <button
                          type="button"
                          disabled={draftingJobId === job.id}
                          onClick={() => void handleDraftJobReady(job)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                          <span>{draftingJobId === job.id ? '...' : 'AI WhatsApp'}</span>
                        </button>
                      )}
                      {canEditClinicalOrJobNotes ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThisNote) {
                                setEditingNoteJobId(null);
                                setNoteDraftText('');
                              } else {
                                setEditingNoteJobId(job.id);
                                setNoteDraftText(job.clinicalNote || '');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <FileEdit className="w-3.5 h-3.5 text-blue-600" />
                            <span>
                              {job.clinicalNote
                                ? isMs
                                  ? 'Ubah Preskripsi / Nota'
                                  : 'Edit Note / Rx'
                                : isMs
                                ? '+ Preskripsi / Nota'
                                : '+ Note / Rx'}
                            </span>
                          </button>
                          {job.stage !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => void handleAdvanceStage(job)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap"
                            >
                              <span>{isMs ? 'Langkah Seterusnya' : 'Next Stage'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                          <Lock className="w-3 h-3" />
                          <span>
                            {isMs
                              ? 'Baca Sahaja · Hanya Doktor / Staf Dibenarkan boleh ubah'
                              : 'Read Only · Doctor / Authorized role only'}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {(job.clinicalNote || isEditingThisNote) && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {isMs ? 'Preskripsi / Nota Klinikal / Rekod Kerja' : 'Prescription / Clinical / Job Note'}
                        </span>
                        {job.clinicalUpdatedBy && (
                          <span className="font-mono">
                            {isMs ? 'Dikemas kini oleh:' : 'Updated by:'} {job.clinicalUpdatedBy}
                          </span>
                        )}
                      </div>

                      {isEditingThisNote && canEditClinicalOrJobNotes ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={noteDraftText}
                            onChange={(e) => setNoteDraftText(e.target.value)}
                            placeholder={
                              isMs
                                ? 'Masukkan preskripsi, dos ubat, atau nota kerja teknikal...'
                                : 'Enter prescription, dosage, or technical job notes...'
                            }
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveClinicalNote(job)}
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
                            >
                              {isMs ? 'Simpan Nota / Preskripsi' : 'Save Note / Rx'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteJobId(null);
                                setNoteDraftText('');
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                            >
                              {isMs ? 'Batal' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {job.clinicalNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={(e) => void handleAddJob(e)} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            placeholder={isMs ? 'Nama pelanggan' : 'Customer name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={jobPhone}
            onChange={(e) => setJobPhone(e.target.value)}
            placeholder={isMs ? 'No. Telefon' : 'Phone'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={jobRef}
            onChange={(e) => setJobRef(e.target.value)}
            placeholder={businessOS.recordCodeLabel}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder={isMs ? 'Servis / temujanji' : 'Service / booking'}
            className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={jobTime}
            onChange={(e) => setJobTime(e.target.value)}
            placeholder="YYYY-MM-DD HH:mm"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="number"
            step="0.01"
            value={jobEst}
            onChange={(e) => setJobEst(e.target.value)}
            placeholder={`${isMs ? 'Anggaran' : 'Est'} (${currency})`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            {isMs ? '+ Tempahan' : '+ Booking'}
          </button>
        </form>
      </div>

      {/* Unified CRM Customer Directory */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-600" />
              <span>
                {isMs ? 'Direktori Pelanggan (CRM, Mata Ganjaran & Kredit)' : 'Customer CRM, Loyalty Points & Credit Balances'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMs
                ? 'Dikemas kini automatik apabila bil POS atau invois dibayar. Urus rekod pelanggan tetap, mata ganjaran & baki hutang.'
                : 'Auto-updates on POS checkout or invoice payments. Track repeat visits, loyalty points, and unpaid customer credit.'}
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={crmSearch}
              onChange={(e) => setCrmSearch(e.target.value)}
              placeholder={isMs ? 'Cari pelanggan, telefon, tag...' : 'Search name, phone, tags...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[38px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3">{isMs ? 'Pelanggan & Tag' : 'Customer & Tags'}</th>
                <th className="py-2 px-3 text-right">{isMs ? 'Lawatan' : 'Visits'}</th>
                <th className="py-2 px-3 text-right">{isMs ? 'Mata' : 'Points'}</th>
                <th className="py-2 px-3 text-right">{isMs ? 'Jumlah Belanja' : 'Total Spent'}</th>
                <th className="py-2 pl-3 text-right">{isMs ? 'Baki Kredit' : 'Credit Due'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredCustomers.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {c.name} {c.referenceCode ? `· ${c.referenceCode}` : ''}
                    </div>
                    <div className="text-xs text-slate-500">
                      {maskPhone(c.phone, canViewCustomerPhone)} · {c.tags} · {isMs ? 'Terakhir' : 'Last'}: {c.lastVisitAt}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.visitCount}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    {c.loyaltyPoints}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                    {currency} {c.totalSpent.toFixed(2)}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums">
                    {c.creditBalance > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handleSettleCredit(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
                      >
                        <Wallet className="w-3 h-3" />
                        <span>
                          {isMs ? 'Kutip' : 'Settle'} {currency} {c.creditBalance.toFixed(2)}
                        </span>
                      </button>
                    ) : (
                      <span className="text-slate-400">{currency} 0.00</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={(e) => void handleAddCustomer(e)} className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder={isMs ? 'Nama pelanggan baru' : 'New customer name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder={isMs ? 'No. Telefon' : 'Phone'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={newCustRef}
            onChange={(e) => setNewCustRef(e.target.value)}
            placeholder={businessOS.recordCodeLabel}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="number"
            step="0.01"
            value={newCustCredit}
            onChange={(e) => setNewCustCredit(e.target.value)}
            placeholder={isMs ? `Kredit awal (${currency})` : `Credit (${currency})`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="text"
            value={newCustTags}
            onChange={(e) => setNewCustTags(e.target.value)}
            placeholder={isMs ? 'Tag (VIP / Korporat)' : 'Tags (VIP / Corporate)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            {isMs ? '+ Pelanggan' : '+ Customer'}
          </button>
        </form>
      </div>
    </div>
  );
};
