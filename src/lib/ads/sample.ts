import { addDays } from "../dates";
import type { Account, Ad, AdSet, Campaign, Daily, Objective } from "./types";

const HISTORY = 200;

type DayBase = {
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
  value: number;
};

type AdSpec = { name: string; weight?: number; frequency?: number };
type SetSpec = { name: string; ads: AdSpec[] };
type CampSpec = {
  id: string;
  name: string;
  objective: Objective;
  dailyBudget: number;
  trackedResults: boolean;
  frequency?: number;
  profile: DayBase | ((daysAgo: number) => DayBase);
  adSets: SetSpec[];
};

type AccountSpec = {
  id: string;
  platform: "meta" | "google";
  name: string;
  client: string;
  currency: string;
  campaigns: CampSpec[];
};

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function splitInt(total: number, weights: number[]): number[] {
  const raw = weights.map((weight) => total * weight);
  const floors = raw.map((value) => Math.floor(value));
  let left = total - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - floors[index] }))
    .sort((a, b) => b.frac - a.frac);
  for (const item of order) {
    if (left <= 0) break;
    floors[item.index] += 1;
    left -= 1;
  }
  return floors;
}

function materialize(yesterday: string, id: string, profile: CampSpec["profile"]): DayBase[] & { date?: undefined } {
  const rows: DayBase[] = [];
  for (let ago = HISTORY - 1; ago >= 0; ago -= 1) {
    const base = typeof profile === "function" ? profile(ago) : profile;
    const date = addDays(yesterday, -ago);
    const factor = 0.96 + (hash(`${id}:${date}`) % 9) * 0.01;
    rows.push({
      spend: base.spend * factor,
      impressions: Math.round(base.impressions * factor),
      clicks: Math.round(base.clicks * factor),
      results: base.results * factor,
      value: base.value * factor,
    });
  }
  return rows as DayBase[] & { date?: undefined };
}

function dated(yesterday: string, rows: DayBase[]): { date: string; base: DayBase }[] {
  return rows.map((base, index) => ({
    date: addDays(yesterday, -(HISTORY - 1 - index)),
    base,
  }));
}

function buildCampaign(accountId: string, spec: CampSpec, yesterday: string): Campaign {
  const rows = dated(yesterday, materialize(yesterday, `${accountId}:${spec.id}`, spec.profile));
  const flatAds = spec.adSets.flatMap((set) => set.ads);
  const weightSum = flatAds.reduce((sum, ad) => sum + (ad.weight ?? 1), 0) || 1;
  const weights = flatAds.map((ad) => (ad.weight ?? 1) / weightSum);
  let cursor = 0;
  const adSets: AdSet[] = spec.adSets.map((set, setIndex) => {
    const ads: Ad[] = set.ads.map((ad, adIndex) => {
      const weight = weights[cursor];
      const frequency = ad.frequency ?? spec.frequency ?? 0;
      cursor += 1;
      const daily: Daily[] = rows.map(({ date, base }) => {
        const impressions = splitInt(base.impressions, weights)[cursor - 1];
        const clicks = splitInt(base.clicks, weights)[cursor - 1];
        return {
          date,
          spend: base.spend * weight,
          impressions,
          clicks,
          results: base.results * weight,
          value: base.value * weight,
          reach: frequency > 0 ? impressions / frequency : 0,
        };
      });
      return {
        id: `${accountId}-${spec.id}-a${setIndex}${adIndex}`,
        name: ad.name,
        status: "ACTIVE",
        daily,
      };
    });
    return {
      id: `${accountId}-${spec.id}-s${setIndex}`,
      name: set.name,
      status: "ACTIVE",
      dailyBudget: null,
      ads,
    };
  });
  return {
    id: `${accountId}-${spec.id}`,
    name: spec.name,
    objective: spec.objective,
    status: "ACTIVE",
    dailyBudget: spec.dailyBudget,
    budgetShared: false,
    trackedResults: spec.trackedResults,
    adSets,
  };
}

function account(spec: AccountSpec, yesterday: string): Account {
  return {
    id: spec.id,
    platform: spec.platform,
    name: spec.name,
    client: spec.client,
    currency: spec.currency,
    sample: true,
    tracked: true,
    metricsLoaded: true,
    loginCustomerId: null,
    externalId: spec.id,
    campaigns: spec.campaigns.map((campaign) => buildCampaign(spec.id, campaign, yesterday)),
  };
}

const sets = (left: SetSpec, right: SetSpec): SetSpec[] => [left, right];

function displayDrop(daysAgo: number): DayBase {
  if (daysAgo < 7) return { spend: 330, impressions: 7000, clicks: 35, results: 0, value: 0 };
  return { spend: 250, impressions: 15500, clicks: 70, results: 0, value: 0 };
}

function specs(): AccountSpec[] {
  return [
    {
      id: "sample-meta-luna",
      platform: "meta",
      name: "Luna Estetik",
      client: "Luna Estetik Kliniği",
      currency: "TRY",
      campaigns: [
        {
          id: "msg",
          name: "Randevu mesajları — İstanbul",
          objective: "messages",
          dailyBudget: 900,
          trackedResults: true,
          frequency: 1.6,
          profile: { spend: 700, impressions: 26000, clicks: 480, results: 30, value: 0 },
          adSets: sets(
            {
              name: "25-45 kadın, İstanbul",
              ads: [{ name: "Öncesi sonrası, doğal" }, { name: "Doktora sor" }],
            },
            {
              name: "Benzer kitle",
              ads: [{ name: "Ücretsiz ön görüşme" }, { name: "WhatsApp'tan yazın" }],
            },
          ),
        },
        {
          id: "video",
          name: "Video — Doğal güzellik",
          objective: "video",
          dailyBudget: 650,
          trackedResults: true,
          profile: { spend: 580, impressions: 90000, clicks: 520, results: 1500, value: 0 },
          adSets: sets(
            {
              name: "Geniş kitle, Türkiye",
              ads: [
                { name: "Reels 15 sn, klinik turu", weight: 0.58, frequency: 5.1 },
                { name: "Doktor anlatıyor", weight: 0.18, frequency: 1.7 },
              ],
            },
            {
              name: "İlgili ilgi alanları",
              ads: [
                { name: "Hasta yorumu", weight: 0.14, frequency: 2 },
                { name: "Altyazılı klip", weight: 0.1, frequency: 1.5 },
              ],
            },
          ),
        },
        {
          id: "traffic",
          name: "Site trafiği — Tedaviler",
          objective: "traffic",
          dailyBudget: 480,
          trackedResults: false,
          frequency: 1.35,
          profile: { spend: 450, impressions: 40000, clicks: 150, results: 0, value: 0 },
          adSets: sets(
            {
              name: "Soğuk kitle, site hariç",
              ads: [{ name: "Dudak dolgusu sayfası" }, { name: "Cilt bakımı sayfası" }],
            },
            {
              name: "Benzer ziyaretçiler",
              ads: [{ name: "Fiyat rehberi" }, { name: "Blog: iyileşme süreci" }],
            },
          ),
        },
        {
          id: "cold",
          name: "Genel mesaj — soğuk kitle",
          objective: "messages",
          dailyBudget: 500,
          trackedResults: true,
          frequency: 1.45,
          profile: { spend: 480, impressions: 17000, clicks: 190, results: 2, value: 0 },
          adSets: sets(
            {
              name: "Türkiye, geniş",
              ads: [{ name: "Genel estetik mesajı" }, { name: "Kampanya görseli" }],
            },
            {
              name: "İlgi alanı, güzellik",
              ads: [{ name: "Kısa vaat" }, { name: "Soru sor" }],
            },
          ),
        },
      ],
    },
    {
      id: "sample-google-luna",
      platform: "google",
      name: "Luna Estetik",
      client: "Luna Estetik Kliniği",
      currency: "TRY",
      campaigns: [
        {
          id: "nose",
          name: "Arama — burun ve yüz",
          objective: "conversions",
          dailyBudget: 1200,
          trackedResults: true,
          profile: { spend: 1000, impressions: 8000, clicks: 380, results: 8, value: 4200 },
          adSets: sets(
            {
              name: "Burun estetiği",
              ads: [{ name: "Burun estetiği | Luna" }, { name: "Doğal sonuç | Randevu" }],
            },
            {
              name: "Yüz estetiği",
              ads: [{ name: "Yüz gençleştirme" }, { name: "Ön görüşme al" }],
            },
          ),
        },
        {
          id: "broad",
          name: "Arama — genel estetik",
          objective: "conversions",
          dailyBudget: 750,
          trackedResults: true,
          profile: { spend: 640, impressions: 5000, clicks: 140, results: 0, value: 0 },
          adSets: sets(
            {
              name: "Genel terimler",
              ads: [{ name: "Estetik klinik" }, { name: "Güzellik merkezi" }],
            },
            {
              name: "Şehir",
              ads: [{ name: "İstanbul estetik" }, { name: "Yakınımdaki klinik" }],
            },
          ),
        },
        {
          id: "display",
          name: "Görüntülü — marka",
          objective: "awareness",
          dailyBudget: 380,
          trackedResults: true,
          profile: displayDrop,
          adSets: sets(
            {
              name: "İlgi alanları",
              ads: [{ name: "Banner, klinik" }, { name: "Banner, doktor" }],
            },
            {
              name: "Yeniden pazarlama",
              ads: [{ name: "Ziyaretçi banner" }, { name: "Kısa video" }],
            },
          ),
        },
      ],
    },
    {
      id: "sample-meta-nora",
      platform: "meta",
      name: "Nora Beauty",
      client: "Nora Beauty Studio",
      currency: "TRY",
      campaigns: [
        {
          id: "wa",
          name: "WhatsApp — cilt bakımı",
          objective: "messages",
          dailyBudget: 600,
          trackedResults: true,
          frequency: 1.5,
          profile: { spend: 500, impressions: 18000, clicks: 340, results: 22, value: 0 },
          adSets: sets(
            { name: "Kadın, 25-40", ads: [{ name: "Cilt bakımı öncesi" }, { name: "Randevu hattı" }] },
            { name: "Benzer müşteriler", ads: [{ name: "Yorum kartı" }, { name: "Kısa teklif" }] },
          ),
        },
        {
          id: "broad",
          name: "WhatsApp — genel kitle",
          objective: "messages",
          dailyBudget: 420,
          trackedResults: true,
          frequency: 1.7,
          profile: { spend: 360, impressions: 14000, clicks: 160, results: 2, value: 0 },
          adSets: sets(
            { name: "Geniş yaş", ads: [{ name: "Genel görsel" }, { name: "Soru kutusu" }] },
            { name: "İlgi alanı", ads: [{ name: "Bakım rutini" }, { name: "Stüdyo fotoğrafı" }] },
          ),
        },
        {
          id: "traffic",
          name: "Trafik — profil ziyareti",
          objective: "traffic",
          dailyBudget: 220,
          trackedResults: false,
          frequency: 1.3,
          profile: { spend: 200, impressions: 28000, clicks: 80, results: 0, value: 0 },
          adSets: sets(
            { name: "Profil hedefi", ads: [{ name: "Profil kapak" }, { name: "Öne çıkanlar" }] },
            { name: "Keşfet", ads: [{ name: "Kare görsel" }, { name: "Alıntı" }] },
          ),
        },
      ],
    },
    {
      id: "sample-google-atlas",
      platform: "google",
      name: "Atlas Diş",
      client: "Atlas Diş Kliniği",
      currency: "TRY",
      campaigns: [
        {
          id: "implant",
          name: "Arama — implant",
          objective: "conversions",
          dailyBudget: 1500,
          trackedResults: true,
          profile: { spend: 1250, impressions: 6500, clicks: 300, results: 7, value: 8000 },
          adSets: sets(
            { name: "İmplant", ads: [{ name: "İmplant tedavisi" }, { name: "Ücretsiz muayene" }] },
            { name: "All-on-4", ads: [{ name: "All-on-4 bilgi" }, { name: "Hekim kadrosu" }] },
          ),
        },
        {
          id: "white",
          name: "Arama — diş beyazlatma",
          objective: "conversions",
          dailyBudget: 700,
          trackedResults: true,
          profile: { spend: 620, impressions: 8000, clicks: 190, results: 1.2, value: 400 },
          adSets: sets(
            { name: "Beyazlatma", ads: [{ name: "Ofis tipi beyazlatma" }, { name: "Fiyat sor" }] },
            { name: "Leke", ads: [{ name: "Leke tedavisi" }, { name: "Öncesi sonrası" }] },
          ),
        },
      ],
    },
    {
      id: "sample-google-bloom",
      platform: "google",
      name: "Bloom Atelier",
      client: "Bloom Atelier",
      currency: "EUR",
      campaigns: [
        {
          id: "search",
          name: "Arama — cilt stüdyosu",
          objective: "conversions",
          dailyBudget: 70,
          trackedResults: true,
          profile: { spend: 55, impressions: 1800, clicks: 80, results: 2, value: 220 },
          adSets: sets(
            { name: "Cilt bakımı", ads: [{ name: "Skin studio" }, { name: "Book a visit" }] },
            { name: "Şehir", ads: [{ name: "Near me" }, { name: "Facial" }] },
          ),
        },
        {
          id: "display",
          name: "Görüntülü — marka",
          objective: "awareness",
          dailyBudget: 30,
          trackedResults: true,
          profile: { spend: 22, impressions: 18000, clicks: 16, results: 0, value: 0 },
          adSets: sets(
            { name: "İlgi alanı", ads: [{ name: "Banner sade" }, { name: "Banner ürün" }] },
            { name: "Yeniden pazarlama", ads: [{ name: "Geri dön" }, { name: "Hatırlatma" }] },
          ),
        },
      ],
    },
    {
      id: "sample-meta-ozgun",
      platform: "meta",
      name: "Özgün Dijital",
      client: "Özgün Dijital",
      currency: "TRY",
      campaigns: [
        {
          id: "msg",
          name: "Danışmanlık mesajları",
          objective: "messages",
          dailyBudget: 280,
          trackedResults: true,
          frequency: 1.4,
          profile: { spend: 220, impressions: 8000, clicks: 140, results: 6, value: 0 },
          adSets: sets(
            { name: "İşletme sahipleri", ads: [{ name: "Reklam hesabın dağınık mı" }, { name: "Tek panel" }] },
            { name: "Benzer kitlen", ads: [{ name: "Kısa anlatım" }, { name: "Yorum kartı" }] },
          ),
        },
        {
          id: "traffic",
          name: "Site trafiği — hizmetler",
          objective: "traffic",
          dailyBudget: 160,
          trackedResults: false,
          frequency: 1.25,
          profile: { spend: 140, impressions: 16000, clicks: 55, results: 0, value: 0 },
          adSets: sets(
            { name: "Site tıklaması", ads: [{ name: "Hizmet sayfası" }, { name: "Hakkımda" }] },
            { name: "Geniş", ads: [{ name: "Alıntı görsel" }, { name: "Soru" }] },
          ),
        },
      ],
    },
  ];
}

let cache: { today: string; accounts: Account[] } | null = null;

export function buildSampleAccounts(today: string): Account[] {
  if (cache?.today === today) return cache.accounts;
  const yesterday = addDays(today, -1);
  const accounts = specs().map((spec) => account(spec, yesterday));
  cache = { today, accounts };
  return accounts;
}

export const SAMPLE_MCC_LABEL = "Özgün Firmalar";
export const SAMPLE_MCC_DISPLAY = "336-294-0425";
