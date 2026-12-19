import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { PublicSiteFetchResponse, fetchPublicSite, submitPublicSiteBooking } from '../../utils/aiClient';
import { AppLanguage, PublicSiteConfig } from '../../types/agency';

interface PublicSiteViewProps {
  language: AppLanguage;
  fallbackConfig?: PublicSiteConfig;
  standaloneMode: boolean;
  onExitPreview?: () => void;
}

const DEFAULT_CFG: PublicSiteConfig = {
  enabled: true,
  siteName: 'Pusat Servis, Cuci Kereta & Roadtax Sungai Bertih',
  tagline:
    'Tempahan cuci kereta, bengkel 45-titik pemeriksaan, pembaharuan roadtax/Puspakom & rak snek Teega.',
  locationLabel: 'Sungai Bertih, Klang, Selangor',
  whatsappPhone: '60123456789',
  telegramHandle: '',
  operatingHoursText: 'Setiap hari 10:00 pagi – 10:00 malam (Jumaat rehat solat Jumaat 12:45 – 14:45)',
  carwashSpotlight:
    'Snow Wash + Vacuum · Gambar 4 sisi sebelum mula kerja · Kunci dihantar dalam bakul kaunter · Kad setia cuci percuma.',
  workshopSpotlight:
    'Pemeriksaan Foreman 45-Titik · Sedia semakan Puspakom 21-Titik · Padanan minyak enjin & alat ganti ikut model.',
  teegaSpotlight:
    'Snek Teega House of Snack (Harga Semenanjung RM & Sabah/Sarawak RM SS) · Pertanyaan ejen & konsainan.',
};

export const PublicSiteView: React.FC<PublicSiteViewProps> = ({
  language,
  fallbackConfig,
  standaloneMode,
  onExitPreview,
}) => {
  const isMs = language === 'ms';
  const [config, setConfig] = useState<PublicSiteConfig>(fallbackConfig || DEFAULT_CFG);
  const [activePillar, setActivePillar] = useState<'carwash-roadtax' | 'workshop' | 'teega'>('carwash-roadtax');

  const [statusQuery, setStatusQuery] = useState('');
  const [searchingStatus, setSearchingStatus] = useState(false);
  const [statusMatches, setStatusMatches] = useState<PublicSiteFetchResponse['matches']>([]);
  const [statusChecked, setStatusChecked] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [plateOrRef, setPlateOrRef] = useState('');
  const [serviceRequested, setServiceRequested] = useState('Cuci Snow Wash + Vacuum');
  const [preferredDateTime, setPreferredDateTime] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdBookingNo, setCreatedBookingNo] = useState<string | null>(null);
  const [confirmationDraft, setConfirmationDraft] = useState<{
    subject: string;
    body: string;
    email?: string;
  } | null>(null);

  const loadSite = useCallback(async () => {
    try {
      const res = await fetchPublicSite();
      if (res?.config) {
        setConfig(res.config);
      }
    } catch {
      if (fallbackConfig) setConfig(fallbackConfig);
    }
  }, [fallbackConfig]);

  useEffect(() => {
    void loadSite();
  }, [loadSite]);

  const handleStatusSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = statusQuery.trim();
    if (clean.length < 3) return;
    setSearchingStatus(true);
    try {
      const res = await fetchPublicSite(clean);
      setStatusMatches(res.matches || []);
      setStatusChecked(true);
    } catch {
      setStatusMatches([]);
      setStatusChecked(true);
    } finally {
      setSearchingStatus(false);
    }
  };

  const handleSelectPillar = (slug: 'carwash-roadtax' | 'workshop' | 'teega', defaultService: string) => {
    setActivePillar(slug);
    setServiceRequested(defaultService);
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setCreatedBookingNo(null);
    if (!customerName.trim() || !customerPhone.trim() || !serviceRequested.trim()) {
      setSubmitError(
        isMs ? 'Sila lengkapkan nama, nombor telefon dan pilihan servis.' : 'Please enter your name, phone, and service.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitPublicSiteBooking({
        unitSlug: activePillar,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        plateOrRef: plateOrRef.trim().toUpperCase(),
        serviceRequested: serviceRequested.trim(),
        preferredDateTime: preferredDateTime.trim() || (isMs ? 'Hari ini / Secepat mungkin' : 'Today / Earliest slot'),
        notes: notes.trim(),
      });
      setCreatedBookingNo(res.booking.bookingNo);
      if (res.confirmationEmailText) {
        setConfirmationDraft({
          subject: res.confirmationSubject || `Pengesahan ${res.booking.bookingNo}`,
          body: res.confirmationEmailText,
          email: res.booking.customerEmail,
        });
      }
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setPlateOrRef('');
      setNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menghantar tempahan.');
    } finally {
      setSubmitting(false);
    }
  };

  const cleanWaDigits = (config.whatsappPhone || '60123456789').replace(/[^0-9]/g, '');
  const waHref = `https://wa.me/${cleanWaDigits}?text=${encodeURIComponent(
    isMs
      ? `Salam ${config.siteName}, saya ingin bertanya mengenai tempahan/servis (${serviceRequested}).`
      : `Hello ${config.siteName}, I would like to inquire about (${serviceRequested}).`
  )}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Customer Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {!standaloneMode && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isMs ? 'Kembali ke Admin' : 'Back to Admin'}</span>
              </button>
            )}
            <span className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
              {config.siteName}
            </span>
          </div>

          <nav aria-label="Customer sections" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#perkhidmatan" className="hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap">
              {isMs ? 'Perkhidmatan' : 'Services'}
            </a>
            <a href="#semak-status" className="hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap">
              {isMs ? 'Semak Status' : 'Track Status'}
            </a>
            <a href="#tempahan" className="hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap">
              {isMs ? 'Tempah Slot' : 'Book Slot'}
            </a>
          </nav>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp Kaunter</span>
          </a>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-14">
        {/* Hero Band */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="text-xs font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {config.locationLabel} · {config.operatingHoursText}
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
              {isMs
                ? 'Satu Pintu untuk Cuci Kereta, Roadtax, Bengkel 45-Titik & Snek.'
                : 'One-Stop Carwash, Roadtax, 45-Point Workshop & Snacks.'}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {config.tagline}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#tempahan"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-3 text-sm font-semibold text-white min-h-[44px]"
              >
                <CalendarClock className="w-4 h-4" />
                <span>{isMs ? 'Hantar Tempahan Online' : 'Book Online Now'}</span>
              </a>
              <a
                href="#semak-status"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
              >
                <Search className="w-4 h-4" />
                <span>{isMs ? 'Semak Status Kereta / Tiket' : 'Check Car / Ticket Status'}</span>
              </a>
            </div>
          </div>

          {/* Right Column: Live Status Checker Card */}
          <div
            id="semak-status"
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {isMs ? 'Semakan Status Langsung' : 'Live Service Status Check'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isMs
                  ? 'Masukkan nombor plat kenderaan atau nombor rujukan tempahan (WEB- / RES-).'
                  : 'Enter your vehicle plate number or booking/receipt reference.'}
              </p>
            </div>

            <form onSubmit={(e) => void handleStatusSearch(e)} className="flex gap-2">
              <input
                type="text"
                value={statusQuery}
                onChange={(e) => setStatusQuery(e.target.value)}
                placeholder={isMs ? 'Contoh: VAB 8821 atau WEB-2612...' : 'e.g. VAB 8821 or WEB-2612...'}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm uppercase font-mono min-h-[44px]"
              />
              <button
                type="submit"
                disabled={searchingStatus || statusQuery.trim().length < 3}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold disabled:opacity-50 min-h-[44px]"
              >
                {searchingStatus ? '...' : isMs ? 'Semak' : 'Check'}
              </button>
            </form>

            {statusChecked && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {statusMatches.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isMs
                      ? 'Tiada rekod aktif ditemui buat masa ini. Hubungi kaunter melalui WhatsApp untuk pengesahan pantas.'
                      : 'No active matching record found yet. Contact counter via WhatsApp for quick assistance.'}
                  </p>
                ) : (
                  statusMatches.map((m, idx) => (
                    <div
                      key={`${m.ticketNo}-${idx}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-slate-100">
                        <span>{m.plateOrRef || m.ticketNo}</span>
                        <span className="text-blue-600 dark:text-blue-400">{m.stage}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        {m.ticketNo} · {m.serviceRequested}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-4 h-4 shrink-0 text-amber-500" />
              <span>{config.operatingHoursText}</span>
            </div>
          </div>
        </section>

        {/* Three Business Pillars */}
        <section id="perkhidmatan" className="space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isMs ? 'Perkhidmatan Utama Kami' : 'Our Core Services'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isMs
                ? 'Pilih bahagian perkhidmatan di bawah untuk terus mengisi borang tempahan atau pertanyaan.'
                : 'Select a service line below to pre-fill your online booking request.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold text-sm">
                  <Car className="w-4 h-4" />
                  <span>{isMs ? 'Carwash, Roadtax & Puspakom' : 'Carwash, Roadtax & Puspakom'}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {config.carwashSpotlight}
                </p>
                <div className="text-xs font-mono text-slate-500 tabular-nums">
                  Snow Wash dari RM18 · Cuci Motor dari RM8 · Roadtax & Insurans (En Asri)
                </div>
              </div>
              <a
                href="#tempahan"
                onClick={() => handleSelectPillar('carwash-roadtax', 'Cuci Snow Wash + Vacuum / Roadtax')}
                className="inline-flex items-center justify-center rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 px-4 py-2 text-xs font-semibold min-h-[40px]"
              >
                {isMs ? 'Pilih Cuci / Roadtax' : 'Select Carwash / Roadtax'}
              </a>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                  <Wrench className="w-4 h-4" />
                  <span>{isMs ? 'Bengkel Servis & Foreman 45-Titik' : 'Workshop & 45-Point Foreman'}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {config.workshopSpotlight}
                </p>
                <div className="text-xs font-mono text-slate-500 tabular-nums">
                  Servis Enjin · Brek & Suspensi · Semakan Pra-Puspakom 21-Titik
                </div>
              </div>
              <a
                href="#tempahan"
                onClick={() => handleSelectPillar('workshop', 'Pemeriksaan Bengkel 45-Titik / Servis Minyak Hitam')}
                className="inline-flex items-center justify-center rounded-lg border border-emerald-600 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 px-4 py-2 text-xs font-semibold min-h-[40px]"
              >
                {isMs ? 'Pilih Servis Bengkel' : 'Select Workshop Service'}
              </a>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
                  <Package className="w-4 h-4" />
                  <span>Teega House of Snack & Kafe</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {config.teegaSpotlight}
                </p>
                <div className="text-xs font-mono text-slate-500 tabular-nums">
                  Rak Kafe Kaunter · Tempahan Pek Snek · Pertanyaan Konsainan & Ejen
                </div>
              </div>
              <a
                href="#tempahan"
                onClick={() => handleSelectPillar('teega', 'Tempahan Snek Teega / Pertanyaan Ejen & Konsainan')}
                className="inline-flex items-center justify-center rounded-lg border border-amber-600 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 px-4 py-2 text-xs font-semibold min-h-[40px]"
              >
                {isMs ? 'Pilih Snek Teega' : 'Select Teega Inquiry'}
              </a>
            </div>
          </div>
        </section>

        {/* Booking Form + AI Approval Gate Disclosure */}
        <section
          id="tempahan"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                {isMs ? 'Borang Tempahan & Pertanyaan Online' : 'Online Booking & Inquiry Form'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {isMs
                  ? 'Permohonan terus masuk ke papan admin untuk disemak & disahkan oleh penyelia / pemilik.'
                  : 'Requests are queued for Owner / Admin confirmation before slot lock.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <span>{isMs ? 'Disemak dengan bantuan sistem pintar' : 'Smart dispatch & owner review'}</span>
            </div>
          </div>

          {createdBookingNo && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-3 text-sm text-emerald-900 dark:text-emerald-100">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
                <div>
                  <div className="font-bold">
                    {isMs
                      ? `Tempahan diterima! No. Rujukan: ${createdBookingNo}`
                      : `Booking received! Reference: ${createdBookingNo}`}
                  </div>
                  <p className="text-xs mt-1 text-emerald-800 dark:text-emerald-200">
                    {isMs
                      ? 'Status semasa: Menunggu Kelulusan Pemilik / Penyelia. Simpan salinan pengesahan ini atau semak status menggunakan nombor rujukan di atas.'
                      : 'Status: Pending Owner Approval. Save your confirmation copy or track above using your reference number.'}
                  </p>
                </div>
              </div>

              {confirmationDraft && (
                <div className="flex flex-wrap items-center gap-2 pl-8">
                  <button
                    type="button"
                    onClick={() => {
                      const emlContent = [
                        `Subject: ${confirmationDraft.subject}`,
                        confirmationDraft.email ? `To: ${confirmationDraft.email}` : '',
                        'Content-Type: text/plain; charset=UTF-8',
                        '',
                        confirmationDraft.body,
                      ]
                        .filter((l) => l !== '')
                        .join('\n');
                      const blob = new Blob([emlContent], { type: 'message/rfc822;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `Pengesahan-${createdBookingNo}.eml`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    {isMs ? 'Muat Turun Slip / Emel Pengesahan' : 'Download Confirmation Slip'}
                  </button>
                  {confirmationDraft.email && (
                    <a
                      href={`mailto:${encodeURIComponent(confirmationDraft.email)}?subject=${encodeURIComponent(
                        confirmationDraft.subject
                      )}&body=${encodeURIComponent(confirmationDraft.body)}`}
                      className="rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      {isMs ? `Buka Draf Emel (${confirmationDraft.email})` : `Open Email Draft`}
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              {submitError}
            </div>
          )}

          <form onSubmit={(e) => void handleBookingSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Bahagian / Unit' : 'Department / Unit'}
              </label>
              <select
                value={activePillar}
                onChange={(e) => setActivePillar(e.target.value as 'carwash-roadtax' | 'workshop' | 'teega')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              >
                <option value="carwash-roadtax">Carwash, Roadtax & Puspakom</option>
                <option value="workshop">Bengkel Servis (45-Titik)</option>
                <option value="teega">Teega House of Snack / Ejen</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Nama Penuh' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={isMs ? 'Contoh: Encik Faizal' : 'e.g. Faizal'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'No. Telefon / WhatsApp' : 'Phone / WhatsApp'}
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="012-3456789"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm font-mono min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Emel Pengesahan (Pilihan)' : 'Confirmation Email (Optional)'}
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="nama@emel.com"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'No. Plat Kenderaan / Rujukan' : 'Vehicle Plate / Ref'}
              </label>
              <input
                type="text"
                value={plateOrRef}
                onChange={(e) => setPlateOrRef(e.target.value)}
                placeholder={isMs ? 'Contoh: VAB 8821 (Jika ada)' : 'e.g. VAB 8821'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm font-mono uppercase min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Servis / Produk Diminta' : 'Requested Service / Item'}
              </label>
              <input
                type="text"
                required
                value={serviceRequested}
                onChange={(e) => setServiceRequested(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Tarikh & Masa Pilihan' : 'Preferred Date & Time'}
              </label>
              <input
                type="text"
                value={preferredDateTime}
                onChange={(e) => setPreferredDateTime(e.target.value)}
                placeholder={isMs ? 'Contoh: Esok 11:00 pagi' : 'e.g. Tomorrow 11:00am'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isMs ? 'Catatan Tambahan (Model kereta / simptom / pek snek)' : 'Notes (Car model / symptoms / items)'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isMs ? 'Contoh: Myvi 1.5, mahu semak roadtax tamat bulan depan' : 'Optional details...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <MapPin className="w-3.5 h-3.5" />
                <span>{config.locationLabel}</span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-2.5 text-sm font-semibold min-h-[44px]"
              >
                {submitting
                  ? isMs
                    ? 'Menghantar...'
                    : 'Submitting...'
                  : isMs
                  ? 'Hantar Tempahan Sekarang'
                  : 'Submit Booking Request'}
              </button>
            </div>
          </form>
        </section>

        {/* PDPA Privacy Notice & Wash Terms Footer */}
        <footer className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 p-6 text-xs text-slate-600 dark:text-slate-400 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>
              {isMs
                ? 'Notis Privasi PDPA 2010 & Terma Pemeriksaan Cuci Kenderaan'
                : 'PDPA 2010 Privacy Notice & Vehicle Inspection Terms'}
            </span>
          </div>
          <p className="leading-relaxed">
            {isMs
              ? '1) Data nama, nombor telefon, nombor plat dan dokumen roadtax/Puspakom hanya digunakan untuk tujuan operasi, invois dan peringatan pembaharuan sah. 2) Kru bay cuci mengambil gambar 4 sisi kenderaan sebelum kerja bermula sebagai rekod keadaan asal (disimpan maksimum 60 hari dan dipadam automatik selepas tempoh tersebut). 3) Pelanggan dinasihatkan mengeluarkan barangan berharga sebelum menyerahkan kunci di kaunter bakul.'
              : '1) Customer name, phone, plate, and roadtax/Puspakom records are used solely for service dispatch and renewal reminders under PDPA 2010. 2) 4-side pre-wash condition photos are retained for up to 60 days and auto-purged thereafter. 3) Please remove valuables prior to basket key handoff.'}
          </p>
        </footer>
      </main>
    </div>
  );
};
