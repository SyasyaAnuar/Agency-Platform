import {
  OpsMediaAspect,
  OpsPosterSpec,
  OpsPosterTheme,
  OpsVideoScene,
  OpsVisualMotif,
} from '../types/agency';

export interface PosterThemePalette {
  id: OpsPosterTheme;
  labelMs: string;
  labelEn: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  accentSoft: string;
  badgeBg: string;
  badgeText: string;
  textPrimary: string;
  textMuted: string;
  cardBg: string;
  ctaBg: string;
  ctaText: string;
}

export const POSTER_THEMES: Record<OpsPosterTheme, PosterThemePalette> = {
  'ocean-blue': {
    id: 'ocean-blue',
    labelMs: 'Biru Korporat',
    labelEn: 'Ocean Blue',
    bgTop: '#0B1F44',
    bgBottom: '#103B73',
    accent: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    badgeBg: '#FACC15',
    badgeText: '#0F172A',
    textPrimary: '#FFFFFF',
    textMuted: '#CBD5E1',
    cardBg: 'rgba(15, 23, 42, 0.45)',
    ctaBg: '#38BDF8',
    ctaText: '#082F49',
  },
  'emerald-fresh': {
    id: 'emerald-fresh',
    labelMs: 'Hijau Segar',
    labelEn: 'Emerald Fresh',
    bgTop: '#062C22',
    bgBottom: '#0F5E48',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    badgeBg: '#FDE047',
    badgeText: '#064E3B',
    textPrimary: '#FFFFFF',
    textMuted: '#D1FAE5',
    cardBg: 'rgba(6, 78, 59, 0.45)',
    ctaBg: '#34D399',
    ctaText: '#022C22',
  },
  'sunset-promo': {
    id: 'sunset-promo',
    labelMs: 'Oren Promosi',
    labelEn: 'Sunset Promo',
    bgTop: '#3B0A1E',
    bgBottom: '#9A3412',
    accent: '#FB923C',
    accentSoft: 'rgba(251, 146, 60, 0.18)',
    badgeBg: '#FEF08A',
    badgeText: '#7C2D12',
    textPrimary: '#FFFFFF',
    textMuted: '#FED7AA',
    cardBg: 'rgba(67, 20, 7, 0.46)',
    ctaBg: '#FB923C',
    ctaText: '#431407',
  },
  'midnight-gold': {
    id: 'midnight-gold',
    labelMs: 'Emas Mewah',
    labelEn: 'Midnight Gold',
    bgTop: '#09090B',
    bgBottom: '#1F1B12',
    accent: '#FBBF24',
    accentSoft: 'rgba(251, 191, 36, 0.14)',
    badgeBg: '#FBBF24',
    badgeText: '#18181B',
    textPrimary: '#FAFAFA',
    textMuted: '#E4E4E7',
    cardBg: 'rgba(24, 24, 27, 0.62)',
    ctaBg: '#FBBF24',
    ctaText: '#09090B',
  },
  'crimson-urgent': {
    id: 'crimson-urgent',
    labelMs: 'Merah Kilat',
    labelEn: 'Crimson Flash',
    bgTop: '#450A0A',
    bgBottom: '#991B1B',
    accent: '#FDE047',
    accentSoft: 'rgba(253, 224, 71, 0.16)',
    badgeBg: '#FFFFFF',
    badgeText: '#7F1D1D',
    textPrimary: '#FFFFFF',
    textMuted: '#FECACA',
    cardBg: 'rgba(69, 10, 10, 0.5)',
    ctaBg: '#FDE047',
    ctaText: '#450A0A',
  },
};

export function getDimensionsForAspect(
  aspectRatio: OpsMediaAspect,
  mode: 'poster' | 'video'
): { width: number; height: number } {
  if (mode === 'poster') {
    switch (aspectRatio) {
      case '9:16':
        return { width: 1080, height: 1920 };
      case '4:5':
        return { width: 1080, height: 1350 };
      case '16:9':
        return { width: 1920, height: 1080 };
      case '1:1':
      default:
        return { width: 1080, height: 1080 };
    }
  }
  switch (aspectRatio) {
    case '1:1':
      return { width: 720, height: 720 };
    case '4:5':
      return { width: 720, height: 900 };
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
    default:
      return { width: 720, height: 1280 };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word);
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function drawIndustryMotif(
  ctx: CanvasRenderingContext2D,
  motif: OpsVisualMotif,
  cx: number,
  cy: number,
  scale: number,
  accent: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.2;

  if (motif === 'carwash' || motif === 'workshop') {
    // Sleek car silhouette + shine bubbles/gear accent
    ctx.beginPath();
    ctx.moveTo(-140, 30);
    ctx.lineTo(-125, -12);
    ctx.lineTo(-75, -55);
    ctx.lineTo(45, -55);
    ctx.lineTo(105, -12);
    ctx.lineTo(145, 5);
    ctx.lineTo(145, 42);
    ctx.lineTo(-140, 42);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-80, 46, 26, 0, Math.PI * 2);
    ctx.arc(85, 46, 26, 0, Math.PI * 2);
    ctx.stroke();

    if (motif === 'carwash') {
      ctx.beginPath();
      ctx.arc(-95, -95, 16, 0, Math.PI * 2);
      ctx.arc(-40, -118, 10, 0, Math.PI * 2);
      ctx.arc(95, -88, 18, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Wrench accent
      ctx.beginPath();
      ctx.moveTo(95, -110);
      ctx.lineTo(140, -65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(85, -118, 18, 0.6, Math.PI * 2 - 0.3);
      ctx.stroke();
    }
  } else if (motif === 'clinic') {
    // Medical cross inside shield circle
    ctx.beginPath();
    ctx.arc(0, 0, 105, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(-18, -58, 36, 116);
    ctx.fillRect(-58, -18, 116, 36);
  } else if (motif === 'food') {
    // Serving dome / cloche
    ctx.beginPath();
    ctx.arc(0, 20, 105, Math.PI, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -95, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(-125, 30, 250, 14);
  } else {
    // Starburst / megaphone promo rings
    ctx.beginPath();
    ctx.arc(0, 0, 115, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.moveTo(Math.cos(ang) * 130, Math.sin(ang) * 130);
      ctx.lineTo(Math.cos(ang) * 155, Math.sin(ang) * 155);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export interface RenderPosterOptions {
  businessName: string;
  spec: OpsPosterSpec;
  backgroundImage?: HTMLImageElement | null;
}

export function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderPosterOptions
): void {
  const { businessName, spec, backgroundImage } = options;
  const dims = getDimensionsForAspect(spec.aspectRatio || '1:1', 'poster');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = POSTER_THEMES[spec.theme] || POSTER_THEMES['ocean-blue'];
  const W = dims.width;
  const H = dims.height;
  const isLandscape = W > H;
  const pad = Math.round(Math.min(W, H) * 0.068);

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Optional user photo background with readability scrim
  if (backgroundImage && backgroundImage.complete && backgroundImage.naturalWidth > 0) {
    ctx.save();
    drawCoverImage(ctx, backgroundImage, 0, 0, W, H);
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, 'rgba(6, 12, 24, 0.72)');
    scrim.addColorStop(0.5, 'rgba(6, 12, 24, 0.56)');
    scrim.addColorStop(1, 'rgba(6, 12, 24, 0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else {
    // Decorative radial spotlights & geometric grid dots
    const glow = ctx.createRadialGradient(W * 0.82, H * 0.18, 20, W * 0.82, H * 0.18, Math.max(W, H) * 0.55);
    glow.addColorStop(0, palette.accentSoft);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    drawIndustryMotif(
      ctx,
      spec.motif || 'promo',
      isLandscape ? W * 0.8 : W * 0.78,
      isLandscape ? H * 0.48 : H * 0.27,
      Math.min(W, H) / 760,
      palette.accent
    );
  }

  // Outer sleek frame line
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, pad * 0.45, pad * 0.45, W - pad * 0.9, H - pad * 0.9, 32);
  ctx.stroke();
  ctx.restore();

  // Top Header Row: Business Name + Promo Badge
  let cursorY = pad;
  const brandFontSize = Math.round(Math.min(W, H) * 0.032);
  ctx.font = `700 ${brandFontSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.textMuted;
  ctx.textBaseline = 'top';
  ctx.fillText((businessName || 'Perniagaan Anda').toUpperCase().slice(0, 34), pad, cursorY);

  if (spec.badgeText.trim()) {
    const badgeFont = Math.round(Math.min(W, H) * 0.026);
    ctx.font = `800 ${badgeFont}px system-ui, -apple-system, sans-serif`;
    const badgeLabel = spec.badgeText.trim().toUpperCase();
    const tw = ctx.measureText(badgeLabel).width;
    const bw = Math.min(W - pad * 2, tw + 44);
    const bh = badgeFont + 24;
    const bx = W - pad - bw;
    const by = cursorY - 4;
    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, bx, by, bw, bh, 999);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.textAlign = 'center';
    ctx.fillText(badgeLabel, bx + bw / 2, by + 11, bw - 20);
    ctx.textAlign = 'left';
  }

  cursorY += Math.round(Math.min(W, H) * 0.088);

  // Main Headline
  const contentWidth = isLandscape ? W * 0.62 : W - pad * 2;
  const headlineSize = Math.round(Math.min(W, H) * (isLandscape ? 0.078 : 0.068));
  ctx.font = `900 ${headlineSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.textPrimary;
  const headlineLines = wrapTextLines(ctx, spec.headline || 'Promosi Istimewa Hari Ini', contentWidth, 3);
  for (const line of headlineLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += Math.round(headlineSize * 1.14);
  }

  cursorY += Math.round(Math.min(W, H) * 0.018);

  // Subheadline
  const subSize = Math.round(Math.min(W, H) * 0.033);
  ctx.font = `500 ${subSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.textMuted;
  const subLines = wrapTextLines(ctx, spec.subheadline || '', contentWidth, 3);
  for (const line of subLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += Math.round(subSize * 1.32);
  }

  cursorY += Math.round(Math.min(W, H) * 0.032);

  // Price / Offer Highlight Card
  if (spec.priceTag.trim()) {
    const priceFont = Math.round(Math.min(W, H) * 0.052);
    ctx.font = `900 ${priceFont}px system-ui, -apple-system, sans-serif`;
    const priceLabel = spec.priceTag.trim();
    const pw = Math.min(contentWidth, ctx.measureText(priceLabel).width + 64);
    const ph = priceFont + 34;
    ctx.fillStyle = palette.accent;
    drawRoundedRect(ctx, pad, cursorY, pw, ph, 20);
    ctx.fill();
    ctx.fillStyle = palette.ctaText;
    ctx.fillText(priceLabel, pad + 32, cursorY + 16, pw - 40);
    cursorY += ph + Math.round(Math.min(W, H) * 0.032);
  }

  // Feature Bullets Card
  const cleanBullets = (spec.bullets || []).filter((b) => b.trim()).slice(0, 3);
  if (cleanBullets.length > 0) {
    const bulletFont = Math.round(Math.min(W, H) * 0.028);
    ctx.font = `600 ${bulletFont}px system-ui, -apple-system, sans-serif`;
    const lineGap = Math.round(bulletFont * 1.65);
    const cardPad = 24;
    const cardHeight = cleanBullets.length * lineGap + cardPad * 1.6;
    const cardWidth = isLandscape ? W * 0.58 : W - pad * 2;
    const maxAllowedY = H - pad - Math.round(Math.min(W, H) * 0.16);
    if (cursorY + cardHeight < maxAllowedY) {
      ctx.fillStyle = palette.cardBg;
      drawRoundedRect(ctx, pad, cursorY, cardWidth, cardHeight, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      let by = cursorY + cardPad;
      for (const bullet of cleanBullets) {
        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.arc(pad + 28, by + bulletFont * 0.48, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = palette.textPrimary;
        ctx.fillText(bullet.trim().slice(0, 56), pad + 52, by, cardWidth - 76);
        by += lineGap;
      }
    }
  }

  // Bottom CTA Bar + Contact Info
  const ctaHeight = Math.round(Math.min(W, H) * 0.105);
  const footerY = H - pad - ctaHeight;
  ctx.fillStyle = palette.ctaBg;
  drawRoundedRect(ctx, pad, footerY, W - pad * 2, ctaHeight, 24);
  ctx.fill();

  const ctaFont = Math.round(Math.min(W, H) * 0.032);
  ctx.font = `800 ${ctaFont}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.ctaText;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    (spec.ctaText || 'Tempah / WhatsApp Sekarang').slice(0, 38),
    pad + 32,
    footerY + ctaHeight * 0.38,
    W - pad * 2 - 64
  );

  if (spec.footerContact.trim()) {
    const contactFont = Math.round(Math.min(W, H) * 0.024);
    ctx.font = `600 ${contactFont}px ui-monospace, monospace`;
    ctx.fillText(
      spec.footerContact.trim().slice(0, 52),
      pad + 32,
      footerY + ctaHeight * 0.72,
      W - pad * 2 - 64
    );
  }
}

export interface RenderVideoFrameOptions {
  businessName: string;
  spec: OpsPosterSpec;
  scenes: OpsVideoScene[];
  elapsedSec: number;
  backgroundImage?: HTMLImageElement | null;
}

export function getTotalVideoDurationSec(scenes: OpsVideoScene[]): number {
  const sum = scenes.reduce((acc, s) => acc + Math.max(2, Number(s.durationSec) || 3), 0);
  return Math.max(4, sum);
}

export function renderVideoFrame(
  canvas: HTMLCanvasElement,
  options: RenderVideoFrameOptions
): void {
  const { businessName, spec, scenes, elapsedSec, backgroundImage } = options;
  const dims = getDimensionsForAspect(spec.aspectRatio || '9:16', 'video');
  if (canvas.width !== dims.width) canvas.width = dims.width;
  if (canvas.height !== dims.height) canvas.height = dims.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = POSTER_THEMES[spec.theme] || POSTER_THEMES['ocean-blue'];
  const W = dims.width;
  const H = dims.height;
  const pad = Math.round(Math.min(W, H) * 0.075);

  const safeScenes: OpsVideoScene[] =
    scenes.length > 0
      ? scenes
      : [
          {
            id: 's1',
            label: 'Tawaran',
            headline: spec.headline || businessName,
            subtext: spec.subheadline || 'Promosi terbaik untuk anda',
            highlightBadge: spec.priceTag || spec.badgeText,
            durationSec: 4,
          },
        ];

  const totalDur = getTotalVideoDurationSec(safeScenes);
  const tLoop = ((elapsedSec % totalDur) + totalDur) % totalDur;

  let acc = 0;
  let activeIdx = 0;
  let sceneTime = 0;
  let sceneDur = 3;
  for (let i = 0; i < safeScenes.length; i++) {
    const d = Math.max(2, Number(safeScenes[i].durationSec) || 3);
    if (tLoop >= acc && tLoop < acc + d) {
      activeIdx = i;
      sceneTime = tLoop - acc;
      sceneDur = d;
      break;
    }
    acc += d;
  }
  const activeScene = safeScenes[activeIdx] || safeScenes[0];
  const progress = Math.min(1, sceneTime / Math.max(0.1, sceneDur));
  const easeIn = Math.min(1, sceneTime / 0.42);
  const easeOut = sceneTime > sceneDur - 0.28 ? Math.max(0, (sceneDur - sceneTime) / 0.28) : 1;
  const alpha = Math.min(easeIn, easeOut);
  const slideOffset = (1 - easeIn) * 38;

  // Animated background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (backgroundImage && backgroundImage.complete && backgroundImage.naturalWidth > 0) {
    ctx.save();
    const zoom = 1 + (tLoop / totalDur) * 0.08; // subtle Ken Burns zoom
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H / 2);
    drawCoverImage(ctx, backgroundImage, 0, 0, W, H);
    ctx.restore();

    ctx.fillStyle = 'rgba(6, 12, 24, 0.64)';
    ctx.fillRect(0, 0, W, H);
  }

  // Animated floating spotlight ring & motif
  const orbitX = W * 0.5 + Math.cos(elapsedSec * 0.9) * (W * 0.14);
  const orbitY = H * 0.28 + Math.sin(elapsedSec * 1.1) * (H * 0.05);
  const glow = ctx.createRadialGradient(orbitX, orbitY, 10, orbitX, orbitY, Math.max(W, H) * 0.48);
  glow.addColorStop(0, palette.accentSoft);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  drawIndustryMotif(
    ctx,
    spec.motif || 'promo',
    W * 0.5,
    H * 0.26 + Math.sin(elapsedSec * 2) * 8,
    Math.min(W, H) / 680,
    palette.accent
  );

  // Top progress story bars
  const barGap = 10;
  const totalBarsW = W - pad * 2 - barGap * Math.max(0, safeScenes.length - 1);
  const singleBarW = totalBarsW / Math.max(1, safeScenes.length);
  for (let i = 0; i < safeScenes.length; i++) {
    const bx = pad + i * (singleBarW + barGap);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    drawRoundedRect(ctx, bx, pad * 0.6, singleBarW, 7, 4);
    ctx.fill();
    const fillRatio = i < activeIdx ? 1 : i === activeIdx ? progress : 0;
    if (fillRatio > 0) {
      ctx.fillStyle = palette.accent;
      drawRoundedRect(ctx, bx, pad * 0.6, singleBarW * fillRatio, 7, 4);
      ctx.fill();
    }
  }

  // Brand top label
  const brandFont = Math.round(Math.min(W, H) * 0.032);
  ctx.font = `700 ${brandFont}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.textMuted;
  ctx.textBaseline = 'top';
  ctx.fillText((businessName || 'Perniagaan Anda').toUpperCase().slice(0, 32), pad, pad * 0.95);

  // Kinetic Scene Content
  ctx.save();
  ctx.globalAlpha = alpha;
  let cy = H * 0.38 + slideOffset;

  // Scene Badge / Tag
  const badgeStr = (activeScene.highlightBadge || activeScene.label || '').trim().toUpperCase();
  if (badgeStr) {
    const bf = Math.round(Math.min(W, H) * 0.028);
    ctx.font = `800 ${bf}px system-ui, -apple-system, sans-serif`;
    const bw = Math.min(W - pad * 2, ctx.measureText(badgeStr).width + 44);
    const bh = bf + 22;
    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, pad, cy, bw, bh, 999);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.fillText(badgeStr, pad + 22, cy + 10, bw - 28);
    cy += bh + 24;
  }

  // Scene Headline
  const hFont = Math.round(Math.min(W, H) * 0.072);
  ctx.font = `900 ${hFont}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.textPrimary;
  const hLines = wrapTextLines(ctx, activeScene.headline, W - pad * 2, 3);
  for (const line of hLines) {
    ctx.fillText(line, pad, cy);
    cy += Math.round(hFont * 1.15);
  }

  cy += 16;

  // Scene Subtext card
  if (activeScene.subtext.trim()) {
    const sFont = Math.round(Math.min(W, H) * 0.035);
    ctx.font = `600 ${sFont}px system-ui, -apple-system, sans-serif`;
    const sLines = wrapTextLines(ctx, activeScene.subtext, W - pad * 2 - 36, 4);
    const boxH = sLines.length * Math.round(sFont * 1.35) + 32;
    ctx.fillStyle = palette.cardBg;
    drawRoundedRect(ctx, pad, cy, W - pad * 2, boxH, 20);
    ctx.fill();

    ctx.fillStyle = palette.textMuted;
    let sy = cy + 18;
    for (const line of sLines) {
      ctx.fillText(line, pad + 20, sy);
      sy += Math.round(sFont * 1.35);
    }
  }
  ctx.restore();

  // Persistent Bottom CTA Strip
  const ctaH = Math.round(Math.min(W, H) * 0.095);
  const ctaY = H - pad - ctaH;
  ctx.fillStyle = palette.ctaBg;
  drawRoundedRect(ctx, pad, ctaY, W - pad * 2, ctaH, 20);
  ctx.fill();

  const ctaFont = Math.round(Math.min(W, H) * 0.031);
  ctx.font = `800 ${ctaFont}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = palette.ctaText;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    (spec.ctaText || 'WhatsApp Kami Sekarang').slice(0, 36),
    pad + 24,
    ctaY + ctaH * 0.36,
    W - pad * 2 - 48
  );

  if (spec.footerContact.trim()) {
    const cf = Math.round(Math.min(W, H) * 0.023);
    ctx.font = `600 ${cf}px ui-monospace, monospace`;
    ctx.fillText(
      spec.footerContact.trim().slice(0, 48),
      pad + 24,
      ctaY + ctaH * 0.72,
      W - pad * 2 - 48
    );
  }
}

export async function exportShortVideoBlob(params: {
  businessName: string;
  spec: OpsPosterSpec;
  scenes: OpsVideoScene[];
  backgroundImage?: HTMLImageElement | null;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; mimeType: string }> {
  const { businessName, spec, scenes, backgroundImage, onProgress } = params;
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Pelayar ini tidak menyokong rakaman video automatik. Cuba Chrome atau Edge terkini.');
  }

  const offscreen = document.createElement('canvas');
  const dims = getDimensionsForAspect(spec.aspectRatio || '9:16', 'video');
  offscreen.width = dims.width;
  offscreen.height = dims.height;

  const stream = offscreen.captureStream(30);
  const candidateMimes = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const supportedMime =
    candidateMimes.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    }) || '';

  const recorder = supportedMime
    ? new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 3_500_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const totalSec = getTotalVideoDurationSec(scenes);
  const fps = 30;
  const frameMs = 1000 / fps;

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Gagal merakam video pendek.'));
    recorder.onstop = () => {
      const mimeType = recorder.mimeType || supportedMime || 'video/webm';
      const ext: 'mp4' | 'webm' = mimeType.includes('mp4') ? 'mp4' : 'webm';
      resolve({ blob: new Blob(chunks, { type: mimeType }), ext, mimeType });
    };

    recorder.start(250);
    const startMs = performance.now();

    const step = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      renderVideoFrame(offscreen, {
        businessName,
        spec,
        scenes,
        elapsedSec: Math.min(elapsedSec, totalSec - 0.01),
        backgroundImage,
      });
      if (onProgress) {
        onProgress(Math.min(99, Math.round((elapsedSec / totalSec) * 100)));
      }
      if (elapsedSec >= totalSec) {
        if (onProgress) onProgress(100);
        window.setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
          stream.getTracks().forEach((tr) => tr.stop());
        }, 120);
        return;
      }
      window.setTimeout(step, frameMs);
    };

    step();
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
