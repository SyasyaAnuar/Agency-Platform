import React, { useState } from 'react';
import { Check, ClipboardCopy, Megaphone, Share2, Sparkles } from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsSocialCampaign,
  OpsSocialPlatform,
  OpsSocialStatus,
} from '../../types/agency';
import { generateSocialCampaignPost } from '../../utils/aiClient';
import { shareContent } from '../../utils/shareAndExport';

interface OpsMarketingTabProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  today: string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const PLATFORMS: OpsSocialPlatform[] = ['TikTok', 'Instagram', 'Facebook', 'WhatsApp Broadcast'];
const STATUSES: OpsSocialStatus[] = ['Idea', 'Scheduled', 'Published'];

export const OpsMarketingTab: React.FC<OpsMarketingTabProps> = ({
  businessOS,
  language,
  today,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const campaigns = businessOS.campaigns || [];

  const [platform, setPlatform] = useState<OpsSocialPlatform>('TikTok');
  const [topic, setTopic] = useState('');
  const [schedDate, setSchedDate] = useState(today);
  const [generating, setGenerating] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftHashtags, setDraftHashtags] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const highlights = businessOS.catalog
        .slice(0, 6)
        .map((c) => `${c.name} (${businessOS.currency} ${c.price})`)
        .join(', ');
      const res = await generateSocialCampaignPost({
        businessName: businessOS.businessName,
        industrySubtitle: businessOS.industrySubtitle,
        platform,
        topic: topic.trim() || (isMs ? 'Promosi perkhidmatan minggu ini' : 'Weekly service promo'),
        catalogHighlights: highlights,
        language,
      });
      setDraftTitle(res.title || '');
      setDraftCaption(res.caption || '');
      setDraftHashtags(res.hashtags || '');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to generate social campaign.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftCaption.trim()) return;
    const item: OpsSocialCampaign = {
      id: `cmp-${Date.now()}`,
      platform,
      title: draftTitle.trim(),
      caption: draftCaption.trim(),
      hashtags: draftHashtags.trim(),
      scheduledDate: schedDate || today,
      status: 'Scheduled',
      linkedPromo: topic.trim() || undefined,
    };
    setDraftTitle('');
    setDraftCaption('');
    setDraftHashtags('');
    setTopic('');
    await onUpdateState(
      { campaigns: [item, ...campaigns] },
      isMs ? 'Kempen media disimpan ke kalendar.' : 'Campaign saved to content calendar.'
    );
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

  return (
    <div className="space-y-6">
      {/* AI Media & Social Generator */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-blue-600" />
            <span>{isMs ? 'Studio Kandungan Media & Sosial AI' : 'AI Media & Social Content Studio'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMs
              ? 'Jana kapsyen TikTok, Instagram, Facebook & siaran WhatsApp berdasarkan katalog perniagaan anda dan susun dalam kalendar kempen.'
              : 'Generate TikTok, Instagram, Facebook & WhatsApp Broadcast copy from your live catalog and schedule it in your campaign calendar.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as OpsSocialPlatform)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={isMs ? 'Topik / promosi (cth: Diskaun hujung minggu 15%)' : 'Promo topic (e.g. 15% weekend offer)'}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
          />
          <input
            type="date"
            value={schedDate}
            onChange={(e) => setSchedDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
          />
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{generating ? (isMs ? 'Menjana...' : 'Generating...') : isMs ? 'Jana Pos AI' : 'AI Generate Post'}</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveCampaign(e)} className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={isMs ? 'Tajuk kempen' : 'Campaign title'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold min-h-[38px]"
          />
          <textarea
            rows={3}
            value={draftCaption}
            onChange={(e) => setDraftCaption(e.target.value)}
            placeholder={isMs ? 'Kapsyen / skrip ringkas...' : 'Caption / short script...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={draftHashtags}
              onChange={(e) => setDraftHashtags(e.target.value)}
              placeholder="#hashtags"
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
            >
              {isMs ? 'Simpan ke Kalendar' : 'Save to Calendar'}
            </button>
          </div>
        </form>
      </div>

      {/* Scheduled Content Calendar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          {isMs ? `Kalendar Kempen & Siaran (${campaigns.length})` : `Campaign & Broadcast Calendar (${campaigns.length})`}
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {campaigns.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {isMs ? 'Belum ada kempen dijadualkan.' : 'No campaigns scheduled yet.'}
            </p>
          ) : (
            campaigns.map((cmp) => (
              <div key={cmp.id} className="py-3.5 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{cmp.title}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {cmp.platform} · {cmp.scheduledDate} · {cmp.status}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCycleStatus(cmp)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap"
                    >
                      {isMs ? 'Tukar Status' : 'Cycle Status'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCampaign(cmp)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap"
                    >
                      {copiedId === cmp.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                      <span>{isMs ? 'Salin' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void shareContent(cmp.title, `${cmp.caption}\n\n${cmp.hashtags}`)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Kongsi' : 'Share'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{cmp.caption}</p>
                {cmp.hashtags && <div className="text-xs text-blue-600 dark:text-blue-400">{cmp.hashtags}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
