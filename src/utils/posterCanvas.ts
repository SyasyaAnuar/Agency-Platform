/**
 * Renders a crisp 1080x1350 boutique social media poster PNG directly in the browser
 * using HTML5 Canvas — zero external tools required.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export async function renderBoutiquePosterPngBlob(params: {
  brandName: string;
  posterCopy: string;
  affiliateOrWebUrl?: string;
  imageDataUrl?: string;
  accentColor?: string;
}): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not available on this device.');
  }

  const accent = params.accentColor || '#5B52EC';

  // Soft daylight boutique background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#FAF8FF');
  grad.addColorStop(0.55, '#F0EDFA');
  grad.addColorStop(1, '#E6E1F8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 16);

  // Outer card frame
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(29, 28, 36, 0.08)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  ctx.beginPath();
  ctx.roundRect(64, 68, width - 128, height - 136, 44);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Brand tag
  ctx.fillStyle = accent;
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.fillText(params.brandName.toUpperCase().slice(0, 38), 116, 152);

  // Split poster copy into headline + bullets/body
  const rawLines = params.posterCopy
    .split('\n')
    .map((l) => l.replace(/^[#*\-•\d.)\s]+/, '').trim())
    .filter(Boolean);
  const headline = rawLines[0] || params.brandName;
  const bodyLines = rawLines.slice(1, 5);

  // Headline
  ctx.fillStyle = '#1D1C24';
  ctx.font = '800 58px Inter, system-ui, sans-serif';
  const wrappedHead = wrapText(ctx, headline, width - 232, 3);
  let y = 236;
  for (const line of wrappedHead) {
    ctx.fillText(line, 116, y);
    y += 70;
  }

  // Optional product photo slot
  if (params.imageDataUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = params.imageDataUrl!;
      });
      const boxX = 116;
      const boxY = Math.max(y + 16, 360);
      const boxW = width - 232;
      const boxH = 420;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 32);
      ctx.clip();
      const scale = Math.max(boxW / img.width, boxH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, boxX + (boxW - drawW) / 2, boxY + (boxH - drawH) / 2, drawW, drawH);
      ctx.restore();
      y = boxY + boxH + 56;
    } catch {
      y += 40;
    }
  } else {
    // Decorative divider line when no photo
    ctx.fillStyle = '#EAE6F5';
    ctx.fillRect(116, y + 8, 160, 8);
    y += 68;
  }

  // Body bullet points
  ctx.fillStyle = '#3C3B4D';
  ctx.font = '500 34px Inter, system-ui, sans-serif';
  for (const item of bodyLines) {
    if (y > 1060) break;
    const wrapped = wrapText(ctx, `• ${item}`, width - 240, 2);
    for (const wl of wrapped) {
      if (y > 1060) break;
      ctx.fillText(wl, 116, y);
      y += 48;
    }
    y += 14;
  }

  // Bottom CTA pill block
  const ctaY = height - 236;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(116, ctaY, width - 232, 112, 28);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const ctaText =
    params.affiliateOrWebUrl && params.affiliateOrWebUrl.startsWith('http')
      ? `ORDER SEKARANG · ${params.affiliateOrWebUrl.replace(/^https?:\/\//, '').slice(0, 34)}`
      : 'WHATSAPP / ORDER SEKARANG';
  ctx.fillText(ctaText, width / 2, ctaY + 68);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate poster PNG.'));
    }, 'image/png');
  });
}
