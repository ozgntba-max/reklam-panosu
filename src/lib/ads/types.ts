export type Platform = "meta" | "google";
export type Status = "ACTIVE" | "PAUSED";
export type Objective = "messages" | "awareness" | "traffic" | "conversions" | "video";
export type EntityType = "campaign" | "adset" | "ad";

export type Daily = {
  date: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  results: number;
  value: number;
};

export type RemoteRef = {
  campaignId: string;
  adGroupId?: string;
  adId?: string;
  budgetResource?: string;
};

export type Ad = {
  id: string;
  name: string;
  status: Status;
  /** Live Meta frequency over the suggestion window. Sample data leaves this empty. */
  periodFrequency?: number | null;
  remote?: RemoteRef;
  daily: Daily[];
};

export type AdSet = {
  id: string;
  name: string;
  status: Status;
  dailyBudget: number | null;
  remote?: RemoteRef;
  ads: Ad[];
};

export type Campaign = {
  id: string;
  name: string;
  objective: Objective;
  status: Status;
  dailyBudget: number | null;
  budgetShared: boolean;
  trackedResults: boolean;
  remote?: RemoteRef;
  adSets: AdSet[];
};

export type Account = {
  id: string;
  platform: Platform;
  name: string;
  client: string;
  currency: string;
  sample: boolean;
  tracked: boolean;
  metricsLoaded: boolean;
  loginCustomerId: string | null;
  externalId: string;
  campaigns: Campaign[];
};
