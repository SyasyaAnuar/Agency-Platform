import { SquadPreset } from '../types/agency';

export const SQUAD_PRESETS: SquadPreset[] = [
  {
    id: 'android-launch-squad',
    name: 'Android App Launch Squad',
    summary: 'Architect an Android-ready app, refine one-handed thumb ergonomics, and run a pre-launch Reality Check.',
    targetUseCase: 'Mobile apps, PWAs, & Kotlin/Compose tools',
    agentIds: ['android-architect', 'mobile-thumb-crafter', 'reality-checker'],
    sampleBrief:
      'We are building an offline-capable field inspection app for technicians using mid-range Android phones with one hand. Design the architecture, thumb-zone UI, and flag launch risks.',
  },
  {
    id: 'executive-zero-human-squad',
    name: 'Executive 1-Person Command Squad',
    summary: 'Chief of Staff coordinates today\'s brief, Media & Marketing prepares the full promo pack, and Finance guards cashflow.',
    targetUseCase: 'Boss daily command & lean operations',
    agentIds: ['chief-of-staff-agent', 'media-marketing-agent', 'finance-billing-agent'],
    sampleBrief:
      'Give me today\'s lean operations plan: key cash priorities, one full social media promo pack (caption, poster, 9:16 video script & voiceover), and follow-up actions for pending quotes.',
  },
  {
    id: 'zero-to-one-product',
    name: 'Zero-to-One Product Squad',
    summary: 'Scope a crisp 1-page PRD, build the responsive UI blueprint, and produce the complete media launch pack.',
    targetUseCase: 'New SaaS features & solo founder launches',
    agentIds: ['product-strategist', 'frontend-wizard', 'media-marketing-agent'],
    sampleBrief:
      'A lightweight client portal where freelancers share milestone links and clients approve deliverables in two taps from WhatsApp on mobile.',
  },
  {
    id: 'growth-community-squad',
    name: 'Full Media, Sales & Reviews Squad',
    summary: 'One Media & Marketing agent builds content + video + hooks, Sales follows up leads, and Reviews captures 5-star proof.',
    targetUseCase: 'Lead generation, follow-ups & reputation',
    agentIds: ['media-marketing-agent', 'sales-followup-agent', 'reviews-agent'],
    sampleBrief:
      'We launched a scan-plate service counter that cuts wait times in half. Prepare the complete promo pack, lead follow-up messages, and post-job review request.',
  },
  {
    id: 'hardening-audit-squad',
    name: 'Security & Reliability Squad',
    summary: 'Threat-model trust boundaries, harden API/database contracts, and produce a severity-ranked ship checklist.',
    targetUseCase: 'Pre-production security & backend reviews',
    agentIds: ['security-auditor', 'backend-reliability', 'reality-checker'],
    sampleBrief:
      'Multi-tenant PWA with Google Sign-In, Firestore user subcollections, and Express Gemini API proxy endpoints.',
  },
];
