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
    id: 'zero-to-one-product',
    name: 'Zero-to-One Product Squad',
    summary: 'Scope a crisp 1-page PRD, build the responsive UI blueprint, and write high-converting launch copy.',
    targetUseCase: 'New SaaS features & solo founder launches',
    agentIds: ['product-strategist', 'frontend-wizard', 'launch-copywriter'],
    sampleBrief:
      'A lightweight client portal where freelancers share milestone links and clients approve deliverables in two taps from WhatsApp on mobile.',
  },
  {
    id: 'growth-community-squad',
    name: 'Organic Growth & Community Squad',
    summary: 'Find an underserved positioning wedge, draft an authentic Reddit post, and turn it into an 8-slide carousel.',
    targetUseCase: 'Bootstrapped launches & organic distribution',
    agentIds: ['competitive-analyst', 'reddit-community-ninja', 'carousel-growth-engine'],
    sampleBrief:
      'We built an AI agency pocket workbench that runs specialized expert agents directly on Android and desktop without needing a CLI.',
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
