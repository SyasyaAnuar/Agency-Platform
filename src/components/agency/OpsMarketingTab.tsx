import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Download,
  Film,
  Image as ImageIcon,
  Megaphone,
  Pause,
  Play,
  Share2,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsMediaAspect,
  OpsPosterSpec,
  OpsPosterTheme,
  OpsSocialCampaign,
  OpsSocialPlatform,
  OpsSocialStatus,
  OpsVideoScene,
  OpsVisualMotif,
} from '../../types/agency';
import { generateSocialCampaignPost } from '../../utils/aiClient';
import { shareContent } from '../../utils/shareAndExport';
import {
  exportShortVideoBlob,
  getTotalVideoDurationSec,
  POSTER_THEMES,
  renderPosterToCanvas,
  renderVideoFrame,
  triggerBlobDownload,
} from '../../utils/socialMediaRenderer';

interface OpsMarketingTabProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  today: string;
  isOwnerSession?: boolean;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const PLATFORMS: OpsSocialPlatform[] = ['TikTok', 'Instagram', 'Facebook', 'WhatsApp Broadcast'];
const STATUSES: OpsSocialStatus[] = ['Idea', 'Scheduled', 'Published'];
const ASPECTS: Array<{ id: OpsMediaAspect; labelMs: string; labelEn: string }> = [
  { id: '9:16', labelMs: '9:16 TikTok / Reels / Status', labelEn: '9:16 TikTok / Reels / Status' },
  { id: '1:1', labelMs: '1:1 Segi Empat (IG / FB)', labelEn: '1:1 Square (IG / FB)' },
  { id: '4:5', labelMs: '4:5 Potret (IG Feed)', labelEn: '4:5 Portrait (IG Feed)' },
  { id: '16:9', labelMs: '16:9 Landskap (YouTube / FB)', labelEn: '16:9 Landscape (YouTube / FB)' },
];
const MOTIFS: Array<{ id: OpsVisualMotif; labelMs: string; labelEn: string }> = [
  { id: 'carwash', labelMs: 'Carwash / Cuci', labelEn: 'Carwash' },
  { id: 'workshop', labelMs: 'Bengkel / Auto', labelEn: 'Workshop / Auto' },
  { id: 'clinic', labelMs: 'Klinik / Kesihatan', labelEn: 'Clinic / Health' },
  { id: 'food', labelMs: 'Makanan / Kafe', labelEn: 'Food / Cafe' },
  { id: 'promo', labelMs: 'Promosi / Diskaun', labelEn: 'Promo / Discount' },
  { id: 'service', labelMs: 'Servis Am', labelEn: 'General Service' },
];

function guessDefaultMotif(industryId: string): OpsVisualMotif {
  if (industryId.includes('carwash')) return 'carwash';
  if (industryId.includes('automotive') || industryId.includes('workshop')) return 'workshop';
  if (industryId.includes('clinic')) return 'clinic';
  if (industryId.includes('fnb')) return 'food';
  return 'promo';
}

function buildDefaultPosterSpec(
  businessOS: BusinessOSState,
  aspectRatio: OpsMediaAspect,
  isMs: boolean
): OpsPosterSpec {
  const firstCatalog = businessOS.catalog[0];
  const contact = businessOS.whatsappBusinessPhone || businessOS.publicSite?.whatsappPhone || '';
  return {
    badgeText: isMs ? 'PROMOSI TERKINI' : 'SPECIAL OFFER',
    headline: firstCatalog
      ? `${firstCatalog.name}`
      : isMs
      ? `Servis Terbaik Di ${businessOS.businessName}`
      : `Top Service At ${businessOS.businessName}`,
    subheadline: businessOS.industrySubtitle || (isMs ? 'Pantas, berkualiti & dipercayai' : 'Fast, trusted & quality'),
    priceTag: firstCatalog ? `${businessOS.currency} ${firstCatalog.price.toFixed(0)}` : isMs ? 'PAKEJ JIMAT' : 'BEST DEAL',
    ctaText: isMs ? 'Tempah / WhatsApp Sekarang' : 'Book / WhatsApp Now',
    footerContact: contact ? `WhatsApp: ${contact}` : businessOS.businessName,
    bullets: businessOS.catalog.slice(0, 3).map((c) => `${c.name} (${businessOS.currency} ${c.price})`),
    theme: 'ocean-blue',
    motif: guessDefaultMotif(businessOS.industryId),
    aspectRatio,
  };
}

function buildDefaultScenes(spec: OpsPosterSpec, businessName: string, isMs: boolean): OpsVideoScene[] {
  return [
    {
      id: 'scene-1',
      label: 'Hook',
      headline: spec.headline || businessName,
      subtext: isMs ? 'Sedang mencari servis yang kemas & cepat?' : 'Looking for fast & reliable service?',
      highlightBadge: spec.badgeText,
      durationSec: 3,
    },
    {
      id: 'scene-2',
      label: isMs ? 'Kelebihan' : 'Benefits',
      headline: isMs ? 'Kenapa Pilih Kami?' : 'Why Choose Us?',
      subtext: spec.bullets.slice(0, 2).join(' • ') || spec.subheadline,
      highlightBadge: businessName.slice(0, 22),
      durationSec: 3,
    },
    {
      id: 'scene-3',
      label: isMs ? 'Harga' : 'Offer',
      headline: spec.priceTag || (isMs ? 'Tawaran Istimewa' : 'Special Offer'),
      subtext: spec.subheadline,
      highlightBadge: isMs ? 'SLOT TERHAD' : 'LIMITED SLOT',
      durationSec: 3,
    },
    {
      id: 'scene-4',
      label: 'CTA',
      headline: spec.ctaText || (isMs ? 'Hubungi Kami Hari Ini' : 'Contact Us Today'),
      subtext: spec.footerContact || businessName,
      highlightBadge: isMs ? 'TEMPAH SEKARANG' : 'BOOK NOW',
      durationSec: 3,
    },
  ];
}

export const OpsMarketingTab: React.FC<OpsMarketingTabProps> = ({
  businessOS,
  language,
  today,
  isOwnerSession = true,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const campaigns = businessOS.campaigns || [];

  const [platform, setPlatform] = useState<OpsSocialPlatform>('TikTok');
  const [aspectRatio, setAspectRatio] = useState<OpsMediaAspect>('9:16');
  const [topic, setTopic] = useState('');
  const [schedDate, setSchedDate] = useState(today);
  const [generating, setGenerating] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftHashtags, setDraftHashtags] = useState('');
  const [voiceoverScript, setVoiceoverScript] = useState('');

  const [posterSpec, setPosterSpec] = useState<OpsPosterSpec>(() =>
    buildDefaultPosterSpec(businessOS, '9:16', language === 'ms')
  );
  const [videoScenes, setVideoScenes] = useState<OpsVideoScene[]>(() =>
    buildDefaultScenes(buildDefaultPosterSpec(businessOS, '9:16', language === 'ms'), businessOS.businessName, language === 'ms')
  );

  const [studioTab, setStudioTab] = useState<'poster' | 'video' | 'copy'>('poster');
  const [customBgUrl, setCustomBgUrl] = useState<string>('');
  const [bgImageEl, setBgImageEl] = useState<HTMLImageElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const posterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load optional custom background image
  useEffect(() => {
    if (!customBgUrl) {
      setBgImageEl(null);
      return;
    }
    const img = new Image();
    img.onload = () => setBgImageEl(img);
    img.onerror = () => setBgImageEl(null);
    img.src = customBgUrl;
  }, [customBgUrl]);

  // Render live Poster canvas whenever poster spec or background changes
  useEffect(() => {
    if (!posterCanvasRef.current) return;
    renderPosterToCanvas(posterCanvasRef.current, {
      businessName: businessOS.businessName,
      spec: posterSpec,
      backgroundImage: bgImageEl,
    });
  }, [businessOS.businessName, posterSpec, bgImageEl, studioTab]);

  // Animate live Short Video canvas when viewing video preview
  useEffect(() => {
    if (studioTab !== 'video') return;
    const totalSec = getTotalVideoDurationSec(videoScenes);
    let rafId = 0;
    let lastTs = performance.now();

    const drawLoop = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setVideoElapsedSec((prev) => {
        const next = videoPlaying ? (prev + dt) % totalSec : prev;
        if (videoCanvasRef.current) {
          renderVideoFrame(videoCanvasRef.current, {
            businessName: businessOS.businessName,
            spec: posterSpec,
            scenes: videoScenes,
            elapsedSec: next,
            backgroundImage: bgImageEl,
          });
        }
        return next;
      });
      if (videoPlaying) {
        rafId = window.requestAnimationFrame(drawLoop);
      }
    };

    if (videoCanvasRef.current) {
      renderVideoFrame(videoCanvasRef.current, {
        businessName: businessOS.businessName,
        spec: posterSpec,
        scenes: videoScenes,
        elapsedSec: videoElapsedSec,
        backgroundImage: bgImageEl,
      });
    }

    if (videoPlaying) {
      rafId = window.requestAnimationFrame(drawLoop);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [studioTab, videoPlaying, videoScenes, posterSpec, businessOS.businessName, bgImageEl]);

  const handlePlatformChange = (nextPlatform: OpsSocialPlatform) => {
    setPlatform(nextPlatform);
    const nextAspect: OpsMediaAspect =
      nextPlatform === 'TikTok' ? '9:16' : nextPlatform === 'Instagram' ? '4:5' : '1:1';
    setAspectRatio(nextAspect);
    setPosterSpec((prev) => ({ ...prev, aspectRatio: nextAspect }));
  };

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const highlights = businessOS.catalog
        .slice(0, 6)
        .map((c) => `${c.name} (${businessOS.currency} ${c.price})`)
        .join(', ');
      const contactInfo =
        businessOS.whatsappBusinessPhone || businessOS.publicSite?.whatsappPhone || businessOS.businessName;

      const res = await generateSocialCampaignPost({
        businessName: businessOS.businessName,
        industrySubtitle: businessOS.industrySubtitle,
        platform,
        topic: topic.trim() || (isMs ? 'Promosi perkhidmatan minggu ini' : 'Weekly service promo'),
        catalogHighlights: highlights,
        contactInfo,
        preferredAspect: aspectRatio,
        language,
      });

      setDraftTitle(res.title || '');
      setDraftCaption(res.caption || '');
      setDraftHashtags(res.hashtags || '');
      setVoiceoverScript(res.voiceoverScript || '');

      const nextPoster: OpsPosterSpec = {
        badgeText: res.posterSpec?.badgeText || (isMs ? 'PROMO MINGGU INI' : 'SPECIAL PROMO'),
        headline: res.posterSpec?.headline || res.title || topic.trim() || businessOS.businessName,
        subheadline: res.posterSpec?.subheadline || businessOS.industrySubtitle,
        priceTag: res.posterSpec?.priceTag || (isMs ? 'TAWARAN HEBAT' : 'HOT DEAL'),
        ctaText: res.posterSpec?.ctaText || (isMs ? 'Tempah / WhatsApp Sekarang' : 'Book / WhatsApp Now'),
        footerContact: res.posterSpec?.footerContact || contactInfo,
        bullets:
          Array.isArray(res.posterSpec?.bullets) && res.posterSpec.bullets.length > 0
            ? res.posterSpec.bullets.slice(0, 3)
            : businessOS.catalog.slice(0, 3).map((c) => `${c.name} (${businessOS.currency} ${c.price})`),
        theme: res.posterSpec?.theme || 'ocean-blue',
        motif: res.posterSpec?.motif || guessDefaultMotif(businessOS.industryId),
        aspectRatio: res.posterSpec?.aspectRatio || aspectRatio,
      };
      setPosterSpec(nextPoster);

      const nextScenes: OpsVideoScene[] =
        Array.isArray(res.videoScenes) && res.videoScenes.length > 0
          ? res.videoScenes.map((s, idx) => ({
              id: s.id || `scene-${idx + 1}`,
              label: s.label || `Babak ${idx + 1}`,
              headline: s.headline || nextPoster.headline,
              subtext: s.subtext || nextPoster.subheadline,
              highlightBadge: s.highlightBadge || nextPoster.badgeText,
              durationSec: Math.max(2, Math.min(6, Number(s.durationSec) || 3)),
            }))
          : buildDefaultScenes(nextPoster, businessOS.businessName, isMs);
      setVideoScenes(nextScenes);
      setVideoElapsedSec(0);
      setVideoPlaying(true);

      onNotify(
        isMs
          ? 'Kapsyen, Poster PNG & Video Pendek berjaya dijana daripada penerangan ringkas anda!'
          : 'Caption, Poster & Short Video storyboard auto-generated!'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate social campaign.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPoster = () => {
    const offscreen = document.createElement('canvas');
    renderPosterToCanvas(offscreen, {
      businessName: businessOS.businessName,
      spec: posterSpec,
      backgroundImage: bgImageEl,
    });
    offscreen.toBlob(
      (blob) => {
        if (!blob) {
          onError(isMs ? 'Gagal mengeksport gambar poster.' : 'Failed to export poster PNG.');
          return;
        }
        const safeName = (draftTitle || posterSpec.headline || 'poster-promosi')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 40);
        triggerBlobDownload(blob, `${safeName || 'poster'}.png`);
        onNotify(isMs ? 'Poster PNG resolusi tinggi dimuat turun.' : 'High-res Poster PNG downloaded.');
      },
      'image/png',
      0.98
    );
  };

  const handleDownloadVideo = async () => {
    if (exportingVideo) return;
    setExportingVideo(true);
    setExportProgressPct(0);
    try {
      const { blob, ext } = await exportShortVideoBlob({
        businessName: businessOS.businessName,
        spec: posterSpec,
        scenes: videoScenes,
        backgroundImage: bgImageEl,
        onProgress: (pct) => setExportProgressPct(pct),
      });
      const safeName = (draftTitle || posterSpec.headline || 'video-pendek')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      triggerBlobDownload(blob, `${safeName || 'short-video'}.${ext}`);
      onNotify(
        isMs
          ? `Video pendek (.${ext}) berjaya dirender & dimuat turun!`
          : `Short video (.${ext}) rendered and downloaded!`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export video.');
    } finally {
      setExportingVideo(false);
      setExportProgressPct(0);
    }
  };

  const handleSpeakVoiceover = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onError(isMs ? 'Pelayar ini tidak menyokong pratonton suara.' : 'Speech synthesis unavailable in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const text =
      voiceoverScript.trim() ||
      videoScenes.map((s) => `${s.headline}. ${s.subtext}`).join('. ');
    if (!text) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isMs ? 'ms-MY' : 'en-US';
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  const handleUploadBgPhoto = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCustomBgUrl(String(reader.result || ''));
      onNotify(isMs ? 'Foto latar dipasang pada poster & video.' : 'Background photo applied to poster & video.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim() || posterSpec.headline.trim();
    const cleanCaption = draftCaption.trim() || `${posterSpec.headline}\n${posterSpec.subheadline}`;
    if (!cleanTitle || !cleanCaption) return;
    const item: OpsSocialCampaign = {
      id: `cmp-${Date.now()}`,
      platform,
      title: cleanTitle,
      caption: cleanCaption,
      hashtags: draftHashtags.trim(),
      scheduledDate: schedDate || today,
      status: 'Scheduled',
      linkedPromo: topic.trim() || undefined,
      posterSpec,
      videoScenes,
      voiceoverScript: voiceoverScript.trim() || undefined,
    };
    setDraftTitle('');
    setDraftCaption('');
    setDraftHashtags('');
    setTopic('');
    await onUpdateState(
      { campaigns: [item, ...campaigns] },
      isMs ? 'Kempen, reka bentuk poster & papan cerita video disimpan ke kalendar.' : 'Campaign & media specs saved to calendar.'
    );
  };

  const handleLoadCampaignIntoStudio = (cmp: OpsSocialCampaign) => {
    setPlatform(cmp.platform);
    setDraftTitle(cmp.title);
    setDraftCaption(cmp.caption);
    setDraftHashtags(cmp.hashtags);
    setVoiceoverScript(cmp.voiceoverScript || '');
    if (cmp.posterSpec) {
      setPosterSpec(cmp.posterSpec);
      setAspectRatio(cmp.posterSpec.aspectRatio || '9:16');
    }
    if (cmp.videoScenes && cmp.videoScenes.length > 0) {
      setVideoScenes(cmp.videoScenes);
    }
    setStudioTab('poster');
    onNotify(isMs ? `Kempen "${cmp.title}" dimuatkan ke Studio Poster & Video.` : `Loaded "${cmp.title}" into studio.`);
  };

  const handleCycleStatus = async (cmp: OpsSocialCampaign) => {
    const next = STATUSES[(STATUSES.indexOf(cmp.status) + 1) % STATUSES.length];
    await onUpdateState({
      campaigns: campaigns.map((c) => (c.id === cmp.id ? { ...c, status: next } : c)),
    });
  };

  const handleCopyCampaign = async (cmp: OpsSocialCampaign) => {
    const fullText = `${cmp.caption}\n\n${cmp.hashtags}`.trim();
    await navigator.clipboard.writeText(fullText);
    setCopiedId(cmp.id);
    onNotify(isMs ? 'Kapsyen & hashtag disalin.' : 'Caption & hashtags copied.');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const totalVideoSec = getTotalVideoDurationSec(videoScenes);

  return (
    <div className="space-y-6">
      {/* AI Media & Social Generator */}
      <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EFEDFF] dark:bg-[#5B52EC]/15 flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#5B52EC] dark:text-[#A5A0FF]" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isOwnerSession
                ? isMs
                  ? 'Studio Kandungan Media, Poster & Video Pendek'
                  : 'Social Copy, Poster & Short Video Studio'
                : isMs
                ? 'Jadual Siaran & Kempen Media'
                : 'Media & Social Campaign Scheduler'}
            </h2>
            <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5 leading-relaxed">
              {isOwnerSession
                ? isMs
                  ? 'Masukkan satu penerangan ringkas — sistem auto-jana kapsyen bertulis, reka bentuk Poster PNG resolusi tinggi, dan Video Pendek animasi (TikTok / Reels / WhatsApp Status) untuk dimuat turun terus.'
                  : 'Enter one short description — auto-generates written copy, a high-res PNG Poster, and an animated Short Video (TikTok / Reels / WhatsApp Status) ready for download.'
                : isMs
                ? 'Rekod dan jadualkan kapsyen promosi untuk kalendar siaran pasukan.'
                : 'Log and schedule promotional posts into the team campaign calendar.'}
            </p>
          </div>
        </div>

        {/* Prompt & Target Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <select
            value={platform}
            onChange={(e) => handlePlatformChange(e.target.value as OpsSocialPlatform)}
            className="lg:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs font-medium min-h-[42px]"
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {isOwnerSession && (
            <select
              value={aspectRatio}
              onChange={(e) => {
                const next = e.target.value as OpsMediaAspect;
                setAspectRatio(next);
                setPosterSpec((prev) => ({ ...prev, aspectRatio: next }));
              }}
              className="lg:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs font-medium min-h-[42px]"
            >
              {ASPECTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {isMs ? a.labelMs : a.labelEn}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={
              isMs
                ? 'Penerangan ringkas (cth: Promo cuci snow wash RM18 + percuma wax minggu ini)'
                : 'Short description (e.g. Weekend RM18 snow wash promo + free wax)'
            }
            className={`${isOwnerSession ? 'lg:col-span-4' : 'lg:col-span-6'} rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs min-h-[42px] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30`}
          />

          <input
            type="date"
            value={schedDate}
            onChange={(e) => setSchedDate(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 text-xs font-mono min-h-[42px]"
          />

          {isOwnerSession && (
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold min-h-[42px] whitespace-nowrap shadow-sm transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {generating
                  ? isMs
                    ? 'Menjana...'
                    : 'Generating...'
                  : isMs
                  ? 'Jana Teks + Poster + Video'
                  : 'Generate All'}
              </span>
            </button>
          )}
        </div>

        {/* Owner-Only Live Poster & Short Video Studio */}
        {isOwnerSession && (
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E5F1] dark:border-[#262634] pb-3.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStudioTab('poster')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                    studioTab === 'poster'
                      ? 'bg-[#5B52EC] text-white shadow-xs'
                      : 'bg-white dark:bg-[#191923] border border-[#E8E5F1] dark:border-[#262634] text-[#4E4D5D] dark:text-[#C5C4D4]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{isMs ? 'Poster PNG' : 'Poster PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('video')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                    studioTab === 'video'
                      ? 'bg-[#5B52EC] text-white shadow-xs'
                      : 'bg-white dark:bg-[#191923] border border-[#E8E5F1] dark:border-[#262634] text-[#4E4D5D] dark:text-[#C5C4D4]'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{isMs ? `Video Pendek (${totalVideoSec}s)` : `Short Video (${totalVideoSec}s)`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('copy')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                    studioTab === 'copy'
                      ? 'bg-[#5B52EC] text-white shadow-xs'
                      : 'bg-white dark:bg-[#191923] border border-[#E8E5F1] dark:border-[#262634] text-[#4E4D5D] dark:text-[#C5C4D4]'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{isMs ? 'Skrip Suara & Teks' : 'Voiceover & Copy'}</span>
                </button>
              </div>

              {/* Optional Custom Photo Overlay */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3.5 py-2 text-xs font-medium cursor-pointer hover:border-[#5B52EC]/50 min-h-[38px] transition-colors">
                  <Upload className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#A5A0FF]" />
                  <span>{isMs ? 'Latar Foto Sendiri' : 'Upload Photo BG'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleUploadBgPhoto(file);
                    }}
                  />
                </label>
                {customBgUrl && (
                  <button
                    type="button"
                    onClick={() => setCustomBgUrl('')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-2 text-xs text-[#6B6A7A] dark:text-[#A4A3B5] min-h-[38px]"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isMs ? 'Buang Foto' : 'Clear BG'}</span>
                  </button>
                )}
              </div>
            </div>

            {studioTab === 'poster' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-5 flex flex-col items-center gap-3">
                  <div className="w-full max-w-[320px] rounded-2xl overflow-hidden border border-[#E8E5F1] dark:border-[#262634] bg-[#191923] shadow-sm">
                    <canvas ref={posterCanvasRef} className="w-full h-auto block" />
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadPoster}
                    className="w-full max-w-[320px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px] shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isMs ? 'Muat Turun Poster PNG (HD)' : 'Download Poster PNG (HD)'}</span>
                  </button>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Lencana Atas' : 'Top Badge'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.badgeText}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, badgeText: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Harga / Tawaran Menonjol' : 'Price / Offer Tag'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.priceTag}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, priceTag: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs font-bold min-h-[38px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Tajuk Besar Poster' : 'Poster Headline'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.headline}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, headline: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs font-semibold min-h-[38px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Penerangan Ringkas Poster' : 'Subheadline'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.subheadline}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, subheadline: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Tema Warna' : 'Color Theme'}
                    </label>
                    <select
                      value={posterSpec.theme}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, theme: e.target.value as OpsPosterTheme }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs min-h-[38px]"
                    >
                      {Object.values(POSTER_THEMES).map((t) => (
                        <option key={t.id} value={t.id}>
                          {isMs ? t.labelMs : t.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Ikon Latar Industri' : 'Visual Motif'}
                    </label>
                    <select
                      value={posterSpec.motif}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, motif: e.target.value as OpsVisualMotif }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs min-h-[38px]"
                    >
                      {MOTIFS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {isMs ? m.labelMs : m.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'Ajakan Tindakan (CTA)' : 'Call to Action'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.ctaText}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, ctaText: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs min-h-[38px]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? 'No. WhatsApp / Lokasi Bawah' : 'Footer Contact'}
                    </label>
                    <input
                      type="text"
                      value={posterSpec.footerContact}
                      onChange={(e) => setPosterSpec((p) => ({ ...p, footerContact: e.target.value }))}
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs font-mono min-h-[38px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#6B6A7A] dark:text-[#A4A3B5] block mb-1">
                      {isMs ? '3 Poin Kelebihan (satu per baris)' : '3 Selling Points (one per line)'}
                    </label>
                    <textarea
                      rows={3}
                      value={posterSpec.bullets.join('\n')}
                      onChange={(e) =>
                        setPosterSpec((p) => ({
                          ...p,
                          bullets: e.target.value.split('\n').slice(0, 3),
                        }))
                      }
                      className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {studioTab === 'video' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-5 flex flex-col items-center gap-3">
                  <div className="w-full max-w-[280px] rounded-2xl overflow-hidden border border-[#E8E5F1] dark:border-[#262634] bg-[#191923] shadow-sm">
                    <canvas ref={videoCanvasRef} className="w-full h-auto block" />
                  </div>
                  <div className="w-full max-w-[280px] flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setVideoPlaying((p) => !p)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{videoPlaying ? (isMs ? 'Jeda' : 'Pause') : isMs ? 'Main' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSpeakVoiceover}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#A5A0FF]" />
                      <span>{isMs ? 'Dengar Suara' : 'Voice'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={exportingVideo}
                    onClick={() => void handleDownloadVideo()}
                    className="w-full max-w-[280px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px] shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {exportingVideo
                        ? isMs
                          ? `Merakam Video... ${exportProgressPct}%`
                          : `Rendering Video... ${exportProgressPct}%`
                        : isMs
                        ? 'Jana & Muat Turun Video'
                        : 'Render & Download Video'}
                    </span>
                  </button>
                </div>

                <div className="lg:col-span-7 space-y-2.5">
                  <div className="text-xs font-semibold text-[#4E4D5D] dark:text-[#C5C4D4]">
                    {isMs
                      ? `Papan Cerita Video Pendek (${videoScenes.length} Babak · ${totalVideoSec} saat)`
                      : `Short Video Storyboard (${videoScenes.length} Scenes · ${totalVideoSec}s)`}
                  </div>
                  {videoScenes.map((sc, idx) => (
                    <div
                      key={sc.id}
                      className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#5B52EC] dark:text-[#A5A0FF]">
                          {isMs ? `BABAK ${idx + 1}:` : `SCENE ${idx + 1}:`} {sc.label}
                        </span>
                        <span className="text-[11px] font-mono text-[#6B6A7A] dark:text-[#A4A3B5]">{sc.durationSec}s</span>
                      </div>
                      <input
                        type="text"
                        value={sc.headline}
                        onChange={(e) =>
                          setVideoScenes((prev) =>
                            prev.map((x) => (x.id === sc.id ? { ...x, headline: e.target.value } : x))
                          )
                        }
                        className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-1.5 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={sc.subtext}
                        onChange={(e) =>
                          setVideoScenes((prev) =>
                            prev.map((x) => (x.id === sc.id ? { ...x, subtext: e.target.value } : x))
                          )
                        }
                        className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {studioTab === 'copy' && (
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-[#4E4D5D] dark:text-[#C5C4D4] block">
                  {isMs ? 'Skrip Voiceover / Rakaman Suara (12 saat)' : 'Voiceover Script (12 seconds)'}
                </label>
                <textarea
                  rows={3}
                  value={voiceoverScript}
                  onChange={(e) => setVoiceoverScript(e.target.value)}
                  placeholder={isMs ? 'Skrip bacaan suara untuk TikTok/Reels...' : 'Spoken script for TikTok/Reels...'}
                  className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3.5 py-2.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSpeakVoiceover}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3.5 py-2 text-xs font-semibold min-h-[38px]"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#A5A0FF]" />
                  <span>{isMs ? 'Dengar Pratonton Suara' : 'Preview Voiceover'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSaveCampaign(e)} className="space-y-2.5 pt-3 border-t border-[#E8E5F1] dark:border-[#262634]">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={isMs ? 'Tajuk kempen' : 'Campaign title'}
            className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
          />
          <textarea
            rows={3}
            value={draftCaption}
            onChange={(e) => setDraftCaption(e.target.value)}
            placeholder={isMs ? 'Kapsyen / skrip ringkas...' : 'Caption / short script...'}
            className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2.5 text-xs"
          />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={draftHashtags}
              onChange={(e) => setDraftHashtags(e.target.value)}
              placeholder="#hashtags"
              className="flex-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs min-h-[40px]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shadow-sm transition-colors"
            >
              {isMs ? 'Simpan ke Kalendar' : 'Save to Calendar'}
            </button>
          </div>
        </form>
      </div>

      {/* Scheduled Content Calendar */}
      <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
          {isMs ? `Kalendar Kempen & Siaran (${campaigns.length})` : `Campaign & Broadcast Calendar (${campaigns.length})`}
        </h3>
        <div className="divide-y divide-[#E8E5F1] dark:divide-[#262634]">
          {campaigns.length === 0 ? (
            <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] py-3">
              {isMs ? 'Belum ada kempen dijadualkan.' : 'No campaigns scheduled yet.'}
            </p>
          ) : (
            campaigns.map((cmp) => (
              <div key={cmp.id} className="py-4 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">{cmp.title}</div>
                    <div className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] font-mono">
                      {cmp.platform} · {cmp.scheduledDate} · {cmp.status}
                      {cmp.posterSpec ? ` · Poster (${cmp.posterSpec.aspectRatio})` : ''}
                      {cmp.videoScenes?.length ? ` · Video (${cmp.videoScenes.length} babak)` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isOwnerSession && (cmp.posterSpec || (cmp.videoScenes && cmp.videoScenes.length > 0)) && (
                      <button
                        type="button"
                        onClick={() => handleLoadCampaignIntoStudio(cmp)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#5B52EC]/30 bg-[#EFEDFF] dark:bg-[#5B52EC]/15 text-[#5B52EC] dark:text-[#C5C1FF] px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap"
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>{isMs ? 'Buka Poster & Video' : 'Open Poster & Video'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCycleStatus(cmp)}
                      className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap"
                    >
                      {isMs ? 'Tukar Status' : 'Cycle Status'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCampaign(cmp)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap"
                    >
                      {copiedId === cmp.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                      <span>{isMs ? 'Salin' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void shareContent(cmp.title, `${cmp.caption}\n\n${cmp.hashtags}`)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Kongsi' : 'Share'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-[#4E4D5D] dark:text-[#C5C4D4] whitespace-pre-wrap">{cmp.caption}</p>
                {cmp.hashtags && <div className="text-xs text-[#5B52EC] dark:text-[#A5A0FF]">{cmp.hashtags}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
