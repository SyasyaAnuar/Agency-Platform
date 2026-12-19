import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  Link2,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsDocumentRecord,
  OpsDocumentType,
  OpsSaleLine,
  OpsSaleRecord,
} from '../../types/agency';
import { draftJobOrInvoiceWhatsapp } from '../../utils/aiClient';

interface OpsQuotesSectionProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  cartLines: OpsSaleLine[];
  posCustomerName: string;
  posCustomerPhone: string;
  posRefCode: string;
  canKeyInSale?: boolean;
  canEditPrice?: boolean;
  isOwnerSession?: boolean;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const OpsQuotesSection: React.FC<OpsQuotesSectionProps> = ({
  businessOS,
  language,
  currency,
  today,
  cartLines,
  posCustomerName,
  posCustomerPhone,
  posRefCode,
  canKeyInSale = true,
  canEditPrice = true,
  isOwnerSession = true,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const docs = businessOS.documents || [];

  const [docType, setDocType] = useState<OpsDocumentType>('quote');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [refCode, setRefCode] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [taxRatePct, setTaxRatePct] = useState(String(businessOS.taxRatePct ?? 0));
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [draftMsg, setDraftMsg] = useState<{ docNo: string; text: string } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<OpsDocumentRecord | null>(null);

  const handleCreateDoc = async () => {
    if (!canKeyInSale) {
      onError(isMs ? 'Akaun staf ini tidak mempunyai kebenaran Key-in jualan/invois.' : 'Your staff role is not permitted to create sales or invoices.');
      return;
    }
    if (cartLines.length === 0 && !canEditPrice) {
      onError(isMs ? 'Anda hanya dibenarkan memilih item katalog tetap (tidak boleh ubah/cipta harga khas).' : 'Your role cannot enter custom pricing.');
      return;
    }
    const finalName = (custName.trim() || posCustomerName.trim() || (isMs ? 'Pelanggan' : 'Customer'));
    const finalPhone = custPhone.trim() || posCustomerPhone.trim();
    const finalRef = (refCode.trim() || posRefCode.trim()).toUpperCase();

    const lines: OpsSaleLine[] =
      cartLines.length > 0
        ? cartLines
        : customTitle.trim() && Number(customPrice) > 0
        ? [
            {
              itemId: `manual-${Date.now()}`,
              name: customTitle.trim(),
              qty: 1,
              unitPrice: Number(customPrice) || 0,
              entitySlot: 'entityA',
              category: 'service',
            },
          ]
        : [];

    if (lines.length === 0) {
      onError(
        isMs
          ? 'Pilih item POS di atas atau masukkan tajuk & harga item untuk sebut harga/invois.'
          : 'Select POS items above or enter an item title & price to create a quote/invoice.'
      );
      return;
    }

    const subtotal = Math.round(lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) * 100) / 100;
    const taxPct = Math.max(0, Number(taxRatePct) || 0);
    const taxAmount = Math.round(subtotal * (taxPct / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

    const prefix = docType === 'quote' ? 'QUO' : 'INV';
    const docNo = `${prefix}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(docs.length + 1).padStart(2, '0')}`;

    const newDoc: OpsDocumentRecord = {
      id: `doc-${Date.now()}`,
      docNo,
      docType,
      status: 'Sent',
      createdAt: new Date().toISOString(),
      dueDate: dueDate || today,
      customerName: finalName,
      customerPhone: finalPhone,
      referenceCode: finalRef,
      lines,
      subtotal,
      taxRatePct: taxPct,
      taxAmount,
      totalAmount,
      paymentLinkUrl: paymentLinkUrl.trim() || undefined,
    };

    setCustomTitle('');
    setCustomPrice('');
    setCustName('');
    setCustPhone('');
    setRefCode('');
    setPreviewDoc(newDoc);

    await onUpdateState(
      {
        documents: [newDoc, ...docs],
        taxRatePct: taxPct,
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            at: new Date().toISOString(),
            actor: 'Admin / Kaunter',
            action: docType === 'quote' ? 'Sebut Harga Dikeluarkan' : 'Invois Dikeluarkan',
            detail: `${docNo} · ${finalName} (${currency} ${totalAmount.toFixed(2)})`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `${docNo} (${currency} ${totalAmount.toFixed(2)}) ${isMs ? 'disimpan.' : 'saved.'}`
    );
  };

  const handleConvertQuoteToInvoice = async (docItem: OpsDocumentRecord) => {
    const invNo = docItem.docNo.replace(/^QUO/i, 'INV');
    const converted: OpsDocumentRecord = {
      ...docItem,
      id: `doc-${Date.now()}`,
      docNo: invNo === docItem.docNo ? `INV-${Date.now().toString().slice(-4)}` : invNo,
      docType: 'invoice',
      status: 'Sent',
      createdAt: new Date().toISOString(),
    };
    setPreviewDoc(converted);
    await onUpdateState(
      { documents: [converted, ...docs] },
      isMs ? `Ditukar kepada Invois ${converted.docNo}.` : `Converted to Invoice ${converted.docNo}.`
    );
  };

  const handleMarkPaid = async (docItem: OpsDocumentRecord) => {
    if (docItem.status === 'Paid') return;
    const nowIso = new Date().toISOString();
    const updatedDocs = docs.map((d) => (d.id === docItem.id ? { ...d, status: 'Paid' as const } : d));

    const entityATotal =
      Math.round(
        docItem.lines
          .filter((l) => l.entitySlot === 'entityA')
          .reduce((s, l) => s + l.qty * l.unitPrice, 0) *
          (1 + docItem.taxRatePct / 100) *
          100
      ) / 100;
    const entityBTotal = Math.round((docItem.totalAmount - entityATotal) * 100) / 100;

    const saleRec: OpsSaleRecord = {
      id: `sale-inv-${Date.now()}`,
      receiptNo: docItem.docNo,
      createdAt: nowIso,
      customerName: docItem.customerName,
      customerPhone: docItem.customerPhone,
      referenceCode: docItem.referenceCode,
      paymentMethod: 'Bank Transfer',
      lines: docItem.lines,
      totalAmount: docItem.totalAmount,
      entityATotal,
      entityBTotal: Math.max(0, entityBTotal),
      notes: isMs ? `Bayaran Invois ${docItem.docNo}` : `Invoice Payment ${docItem.docNo}`,
    };

    const existingCustomers = businessOS.customers || [];
    const matchIdx = existingCustomers.findIndex(
      (c) =>
        (docItem.customerPhone && c.phone === docItem.customerPhone) ||
        c.name.toLowerCase() === docItem.customerName.toLowerCase()
    );
    const nextCustomers =
      matchIdx >= 0
        ? existingCustomers.map((c, idx) =>
            idx === matchIdx
              ? {
                  ...c,
                  totalSpent: Math.round((c.totalSpent + docItem.totalAmount) * 100) / 100,
                  visitCount: c.visitCount + 1,
                  loyaltyPoints: c.loyaltyPoints + Math.floor(docItem.totalAmount),
                  lastVisitAt: today,
                }
              : c
          )
        : [
            {
              id: `cust-${Date.now()}`,
              name: docItem.customerName,
              phone: docItem.customerPhone,
              referenceCode: docItem.referenceCode,
              loyaltyPoints: Math.floor(docItem.totalAmount),
              creditBalance: 0,
              totalSpent: docItem.totalAmount,
              visitCount: 1,
              lastVisitAt: today,
              tags: 'Invoice',
            },
            ...existingCustomers,
          ];

    await onUpdateState(
      {
        documents: updatedDocs,
        sales: [saleRec, ...businessOS.sales],
        customers: nextCustomers,
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            at: nowIso,
            actor: 'Owner / Sistem',
            action: isMs ? 'Invois Dibayar' : 'Invoice Paid',
            detail: `${docItem.docNo} · ${currency} ${docItem.totalAmount.toFixed(2)}`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      isMs
        ? `${docItem.docNo} ditanda Dibayar & direkod ke jualan.`
        : `${docItem.docNo} marked Paid & logged to sales.`
    );
  };

  const handleDraftWhatsapp = async (docItem: OpsDocumentRecord) => {
    setDraftingId(docItem.id);
    try {
      const msg = await draftJobOrInvoiceWhatsapp({
        businessName: businessOS.businessName,
        kind: docItem.docType,
        customerName: docItem.customerName,
        referenceCode: docItem.referenceCode,
        docOrTicketNo: docItem.docNo,
        amount: docItem.totalAmount,
        currency,
        paymentLinkUrl: docItem.paymentLinkUrl,
        language,
      });
      setDraftMsg({ docNo: docItem.docNo, text: msg });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to draft WhatsApp message.');
    } finally {
      setDraftingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {isMs ? 'Sebut Harga, Invois SST & Pautan Bayaran' : 'Quotations, Tax Invoices & Payment Links'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMs
              ? 'Gunakan item dari bil POS di atas atau masukkan item B2B khas, lampirkan pautan ToyyibPay/Billplz/Stripe, dan tukar sebut harga kepada invois.'
              : 'Use items from the POS bill above or enter a custom B2B item, attach a payment link, and convert quotes into invoices.'}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setDocType('quote')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              docType === 'quote'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isMs ? 'Sebut Harga' : 'Quotation'}
          </button>
          <button
            type="button"
            onClick={() => setDocType('invoice')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              docType === 'invoice'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isMs ? 'Invois' : 'Invoice'}
          </button>
        </div>
      </div>

      {/* Create Quote / Invoice Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <input
          type="text"
          value={custName}
          onChange={(e) => setCustName(e.target.value)}
          placeholder={posCustomerName || (isMs ? 'Nama Syarikat / Pelanggan' : 'Client / Company Name')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
        />
        <input
          type="text"
          value={custPhone}
          onChange={(e) => setCustPhone(e.target.value)}
          placeholder={posCustomerPhone || (isMs ? 'No. Telefon WhatsApp' : 'WhatsApp Phone')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
        />
        <input
          type="text"
          value={refCode}
          onChange={(e) => setRefCode(e.target.value)}
          placeholder={posRefCode || businessOS.recordCodeLabel}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-label={isMs ? 'Tarikh Tamat / Bayar' : 'Due Date'}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
        />

        {cartLines.length === 0 && (
          <>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={isMs ? 'Tajuk servis / projek (jika tiada item POS)' : 'Service / project item (if POS empty)'}
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
            />
            <input
              type="number"
              step="0.01"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              placeholder={`${isMs ? 'Jumlah' : 'Amount'} (${currency})`}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
            />
          </>
        )}

        <input
          type="number"
          step="0.5"
          value={taxRatePct}
          onChange={(e) => setTaxRatePct(e.target.value)}
          placeholder={isMs ? 'Cukai SST % (cth: 0 atau 8)' : 'Tax / SST % (e.g. 0 or 8)'}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
        />
        <input
          type="url"
          value={paymentLinkUrl}
          onChange={(e) => setPaymentLinkUrl(e.target.value)}
          placeholder={isMs ? 'Pautan bayaran (ToyyibPay / Billplz / Stripe)' : 'Payment link URL (optional)'}
          className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
        />
        <button
          type="button"
          disabled={!canKeyInSale}
          onClick={() => void handleCreateDoc()}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white px-4 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
        >
          {docType === 'quote'
            ? isMs
              ? '+ Cipta Sebut Harga'
              : '+ Create Quotation'
            : isMs
            ? '+ Cipta Invois'
            : '+ Create Invoice'}
        </button>
      </div>

      {draftMsg && (
        <div className="border-t border-b border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 p-4 rounded-lg space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-300">
            <span>
              {isMs ? `Draf WhatsApp untuk ${draftMsg.docNo}` : `WhatsApp Draft for ${draftMsg.docNo}`}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(draftMsg.text);
                onNotify(isMs ? 'Mesej disalin.' : 'Message copied.');
              }}
              className="inline-flex items-center gap-1 underline"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>{isMs ? 'Salin' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{draftMsg.text}</p>
        </div>
      )}

      {previewDoc && (
        <div className="border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="font-display font-bold text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <span>
                {previewDoc.docNo} · {previewDoc.customerName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isMs ? 'Cetak A4' : 'Print A4'}</span>
            </button>
          </div>
          <div className="text-slate-500 font-mono">
            {isMs ? 'Tarikh Tamat' : 'Due'}: {previewDoc.dueDate} · Status: {previewDoc.status}
            {previewDoc.paymentLinkUrl ? ` · ${previewDoc.paymentLinkUrl}` : ''}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-1">
            {previewDoc.lines.map((l, i) => (
              <div key={i} className="py-1 flex justify-between">
                <span>
                  {l.name} ×{l.qty}
                </span>
                <span className="font-mono tabular-nums">
                  {currency} {(l.qty * l.unitPrice).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-between font-bold pt-1 border-t border-slate-200 dark:border-slate-800 font-mono tabular-nums">
            <span>
              {isMs ? 'Jumlah Termasuk Cukai' : 'Total incl. Tax'} ({previewDoc.taxRatePct}%)
            </span>
            <span>
              {currency} {previewDoc.totalAmount.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {/* Documents List */}
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {docs.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            {isMs ? 'Tiada sebut harga atau invois direkodkan lagi.' : 'No quotations or invoices yet.'}
          </p>
        ) : (
          docs.map((d) => (
            <div key={d.id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {d.docNo} · {d.customerName} {d.referenceCode ? `(${d.referenceCode})` : ''}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-2">
                  <span>{d.docType === 'quote' ? (isMs ? 'Sebut Harga' : 'Quote') : isMs ? 'Invois' : 'Invoice'}</span>
                  <span>·</span>
                  <span
                    className={
                      d.status === 'Paid'
                        ? 'text-emerald-600 font-semibold'
                        : d.status === 'Overdue'
                        ? 'text-red-600 font-semibold'
                        : 'text-amber-600 font-semibold'
                    }
                  >
                    {d.status}
                  </span>
                  <span>·</span>
                  <span>
                    {currency} {d.totalAmount.toFixed(2)}
                  </span>
                  <span>·</span>
                  <span>
                    {isMs ? 'Tamat' : 'Due'} {d.dueDate}
                  </span>
                  {d.paymentLinkUrl && (
                    <>
                      <span>·</span>
                      <a
                        href={d.paymentLinkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 underline"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>{isMs ? 'Pautan Bayaran' : 'Pay Link'}</span>
                      </a>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(d)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap"
                >
                  {isMs ? 'Lihat' : 'View'}
                </button>
                {isOwnerSession && (
                  <button
                    type="button"
                    disabled={draftingId === d.id}
                    onClick={() => void handleDraftWhatsapp(d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>{draftingId === d.id ? '...' : 'AI WhatsApp'}</span>
                  </button>
                )}
                {d.docType === 'quote' && (
                  <button
                    type="button"
                    onClick={() => void handleConvertQuoteToInvoice(d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 px-2.5 py-1.5 text-xs font-semibold min-h-[34px] whitespace-nowrap"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>{isMs ? 'Tukar ke Invois' : 'To Invoice'}</span>
                  </button>
                )}
                {d.status !== 'Paid' && (
                  <button
                    type="button"
                    onClick={() => void handleMarkPaid(d)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold min-h-[34px] whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isMs ? 'Tanda Dibayar' : 'Mark Paid'}</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
