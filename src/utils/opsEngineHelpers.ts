import { BusinessOSState, IndustryBlueprintId, OpsMoneyAccount } from '../types/agency';

export const DEFAULT_MONEY_ACCOUNTS: OpsMoneyAccount[] = [
  { id: 'acc-cash', name: 'Tunai Kaunter / Laci', type: 'cash', openingBalance: 0 },
  { id: 'acc-bank', name: 'Akaun Bank Syarikat', type: 'bank', openingBalance: 0 },
  { id: 'acc-ewallet', name: 'E-Wallet / DuitNow QR', type: 'ewallet', openingBalance: 0 },
  { id: 'acc-savings', name: 'Tabung Simpanan & Cukai', type: 'savings', openingBalance: 0 },
];

export function deriveUnitCodePrefix(businessName: string, industryId?: IndustryBlueprintId): string {
  const cleanWords = businessName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['SDN', 'BHD', 'DAN', 'THE', 'AND'].includes(w));

  const unitCode = (cleanWords[0] || 'SYR').slice(0, 3).padEnd(3, 'X');
  let divCode = (cleanWords[1] || '').slice(0, 3);

  if (!divCode) {
    switch (industryId) {
      case 'automotive-car':
      case 'automotive-moto':
        divCode = 'BKL';
        break;
      case 'carwash-detailing':
      case 'carwash-roadtax-cafe':
        divCode = 'CUC';
        break;
      case 'clinic-wellness':
        divCode = 'KLN';
        break;
      case 'agriculture-agro':
        divCode = 'AGR';
        break;
      case 'warehouse-logistics':
        divCode = 'GDG';
        break;
      case 'fnb-retail-vendor':
        divCode = 'KAF';
        break;
      default:
        divCode = 'OPS';
    }
  }
  return `${unitCode}-${divCode.padEnd(3, 'X')}`;
}

export function allocateNextTaskCode(
  state: Pick<BusinessOSState, 'businessName' | 'industryId' | 'unitCodePrefix' | 'taskSequenceCounter' | 'tasks'>,
  count = 1
): { codes: string[]; nextCounter: number; prefix: string } {
  const prefix = (state.unitCodePrefix || deriveUnitCodePrefix(state.businessName, state.industryId))
    .toUpperCase()
    .trim();
  const baseSeq = Math.max(state.taskSequenceCounter || 0, state.tasks.length);
  const codes: string[] = [];
  for (let i = 1; i <= count; i++) {
    codes.push(`${prefix}-${String(baseSeq + i).padStart(4, '0')}`);
  }
  return {
    codes,
    nextCounter: baseSeq + count,
    prefix,
  };
}

export type OfficeDeadlineRule = 'today-shift' | '1-working-day' | '3-working-days' | '7-working-days';

export function computeBusinessHoursDeadline(
  rule: OfficeDeadlineRule,
  fridayBreakEnabled = true
): { date: string; note: string } {
  const d = new Date();
  if (rule === 'today-shift') {
    const isFriday = d.getDay() === 5;
    const hour = d.getHours();
    // If after 6pm or during Friday break transition near closing, push to next morning
    if (hour >= 19) {
      d.setDate(d.getDate() + 1);
      return {
        date: d.toISOString().slice(0, 10),
        note: 'Dijadualkan ikut syif pagi esok (luar waktu kaunter)',
      };
    }
    return {
      date: d.toISOString().slice(0, 10),
      note:
        isFriday && fridayBreakEnabled
          ? 'Ikut waktu operasi (kecuali rehat Jumaat 12:45–14:45)'
          : 'Ikut syif kerja hari ini',
    };
  }

  const targetDays = rule === '1-working-day' ? 1 : rule === '3-working-days' ? 3 : 7;
  let added = 0;
  while (added < targetDays) {
    d.setDate(d.getDate() + 1);
    // Keep Saturday open for SME retail/workshop, skip Sunday as standard off-day unless 7d
    if (d.getDay() !== 0) {
      added += 1;
    }
  }
  return {
    date: d.toISOString().slice(0, 10),
    note: `Auto +${targetDays} hari bekerja (tidak termasuk hari Ahad)`,
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 640,
  quality = 0.65
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca fail gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak disokong.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak disokong oleh pelayar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
