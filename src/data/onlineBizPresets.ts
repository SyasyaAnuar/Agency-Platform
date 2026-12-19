import {
  OnlineBusinessProfile,
  PersonalOnlineBizHub,
} from '../types/agency';

export function createDefaultOnlineBizHub(): PersonalOnlineBizHub {
  const now = new Date().toISOString();
  const teegaProfile: OnlineBusinessProfile = {
    id: 'biz-teega',
    brandName: 'Teega House of Snack',
    tagline: 'Snek rangup kegemaran ramai — order terus ke HQ (tak pegang stok)',
    mode: 'hybrid',
    fulfillmentMode: 'direct-hq',
    hqWebsiteUrl: 'https://teega.my',
    agentCode: 'TEEGA-EJEN-01',
    defaultAffiliateUrl: '',
    brandTone: 'Mesra, santai, selera Malaysia, padat & senang tutup jualan di WhatsApp',
    activeTargetMonthlyRm: 100,
    payment: {
      bankName: 'Maybank',
      accountNo: 'ISI-NO-AKAUN-ANDA',
      accountHolder: 'NAMA PEMILIK',
      duitNowNote: 'QR DuitNow — hantar resit bayaran di WhatsApp selepas transfer',
      ownerWhatsapp: '0123456789',
      postageSm: 8,
      postageSs: 15,
    },
  };

  const affiliateProfile: OnlineBusinessProfile = {
    id: 'biz-affiliate',
    brandName: 'Affiliate Shopee & TikTok',
    tagline: 'Bagi link produk sahaja — AI olah video 9:16, caption & jawapan komen',
    mode: 'affiliate',
    fulfillmentMode: 'direct-hq',
    hqWebsiteUrl: 'https://shopee.com.my',
    agentCode: '',
    defaultAffiliateUrl: '',
    brandTone: 'Review jujur, gaya santai kawan rekomen barang padu, CTA tekan beg kuning / link',
    activeTargetMonthlyRm: 0,
    payment: {
      bankName: 'Bayaran Terus Melalui Link Affiliate',
      accountNo: '-',
      accountHolder: 'Komisen dikreditkan terus oleh platform',
      duitNowNote: 'Pelanggan checkout terus melalui link affiliate anda',
      ownerWhatsapp: '0123456789',
      postageSm: 0,
      postageSs: 0,
    },
  };

  return {
    activeBusinessId: teegaProfile.id,
    profiles: [teegaProfile, affiliateProfile],
    orders: [],
    localStock: [
      {
        id: 'ols-tg-1',
        businessId: teegaProfile.id,
        name: 'Teega Crispy Macho Cheese (Pek Besar)',
        costPrice: 10,
        sellPriceSm: 16,
        sellPriceSs: 19,
        quantity: 0,
        minLevel: 5,
      },
      {
        id: 'ols-tg-2',
        businessId: teegaProfile.id,
        name: 'Teega Baby Macho Cheese (Pek Mini)',
        costPrice: 6.5,
        sellPriceSm: 10,
        sellPriceSs: 12,
        quantity: 0,
        minLevel: 10,
      },
      {
        id: 'ols-tg-3',
        businessId: teegaProfile.id,
        name: 'Teega Mama Brownies Crispy',
        costPrice: 12,
        sellPriceSm: 18,
        sellPriceSs: 21,
        quantity: 0,
        minLevel: 5,
      },
      {
        id: 'ols-tg-4',
        businessId: teegaProfile.id,
        name: 'Teega Salted Egg Crispy',
        costPrice: 11,
        sellPriceSm: 17,
        sellPriceSs: 20,
        quantity: 0,
        minLevel: 5,
      },
    ],
    vendorPlacements: [],
    affiliateLinks: [
      {
        id: 'aff-demo-1',
        businessId: teegaProfile.id,
        title: 'Katalog Rasmi / Web Order Teega',
        platform: 'Web Rasmi HQ',
        url: 'https://teega.my',
        commissionNote: 'Order direct HQ selepas pelanggan bayar kepada anda',
        rawNotes: 'Snek Teega House of Snack: Macho Cheese, Baby Macho, Brownies Crispy, Salted Egg.',
        postsCreated: 0,
        createdAt: now,
      },
    ],
    savedDrafts: [],
    updatedAt: now,
  };
}

export function normalizeOnlineBizHub(raw?: Partial<PersonalOnlineBizHub> | null): PersonalOnlineBizHub {
  const fallback = createDefaultOnlineBizHub();
  if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length === 0) {
    return fallback;
  }
  const activeExists = raw.profiles.some((p) => p.id === raw.activeBusinessId);
  return {
    activeBusinessId: activeExists && raw.activeBusinessId ? raw.activeBusinessId : raw.profiles[0].id,
    profiles: raw.profiles,
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    localStock: Array.isArray(raw.localStock) ? raw.localStock : [],
    vendorPlacements: Array.isArray(raw.vendorPlacements) ? raw.vendorPlacements : [],
    affiliateLinks: Array.isArray(raw.affiliateLinks) ? raw.affiliateLinks : [],
    savedDrafts: Array.isArray(raw.savedDrafts) ? raw.savedDrafts : [],
    publishQueue: Array.isArray(raw.publishQueue) ? raw.publishQueue : [],
    hqChecks: Array.isArray(raw.hqChecks) ? raw.hqChecks : [],
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
