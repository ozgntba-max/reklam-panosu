"use client";

import { useState } from "react";
import { formatMoney, formatNumber, formatPercent, formatRoas, formatUnitMoney } from "@/lib/format";
import { manualPreview } from "@/lib/ads/present";
import type { AccountView, AdSetView, AdView, CampaignView } from "@/lib/ads/view";
import { ConfirmDialog } from "./confirm-dialog";

function MetricLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Metrics({
  currency,
  metrics,
}: {
  currency: string;
  metrics: CampaignView["metrics"];
}) {
  const result = metrics.resultBreakdown[0];
  return (
    <dl className="rp-metrics">
      <MetricLine label="Harcama" value={formatMoney(metrics.spend, currency)} />
      <MetricLine label="Sonuç" value={result ? `${formatNumber(result.results)} ${result.label}` : "—"} />
      <MetricLine label="Sonuç maliyeti" value={metrics.cpr == null ? "—" : formatUnitMoney(metrics.cpr, currency)} />
      <MetricLine label="CTR" value={formatPercent(metrics.ctr)} />
      <MetricLine label="CPC" value={metrics.cpc == null ? "—" : formatMoney(metrics.cpc, currency, 2)} />
      <MetricLine label="CPM" value={metrics.cpm == null ? "—" : formatUnitMoney(metrics.cpm, currency)} />
      <MetricLine label="Gösterim" value={formatNumber(metrics.impressions)} />
      {metrics.frequency != null ? <MetricLine label="Sıklık" value={formatNumber(metrics.frequency, 1)} /> : null}
      {metrics.roas != null ? <MetricLine label="ROAS" value={formatRoas(metrics.roas)} /> : null}
    </dl>
  );
}

function BudgetBox({
  account,
  entityType,
  entityId,
  entityName,
  entityLabel,
  status,
  dailyBudget,
  budgetShared,
}: {
  account: AccountView;
  entityType: "campaign" | "adset";
  entityId: string;
  entityName: string;
  entityLabel: string;
  status: "ACTIVE" | "PAUSED";
  dailyBudget: number;
  budgetShared?: boolean;
}) {
  const [value, setValue] = useState(String(Math.round(dailyBudget)));
  const [open, setOpen] = useState(false);
  const next = Number(value.replace(",", "."));
  const invalid = !Number.isFinite(next) || next <= 0 || next > 1_000_000;
  return (
    <>
      <label className="rp-field">
        Yeni günlük bütçe
        <input inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} />
      </label>
      <button type="button" className="rp-btn" disabled={invalid} onClick={() => setOpen(true)}>
        Bütçeyi değiştir
      </button>
      {open && !invalid ? (
        <ConfirmDialog
          preview={manualPreview({
            account,
            entityType,
            entityId,
            entityName,
            entityLabel,
            action: "set_budget",
            status,
            dailyBudget,
            nextBudget: Math.round(next),
            budgetShared,
          })}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function StatusButton({
  account,
  entityType,
  entityId,
  entityName,
  entityLabel,
  status,
  context,
}: {
  account: AccountView;
  entityType: "campaign" | "adset" | "ad";
  entityId: string;
  entityName: string;
  entityLabel: string;
  status: "ACTIVE" | "PAUSED";
  context?: string;
}) {
  const [open, setOpen] = useState(false);
  const action = status === "ACTIVE" ? "pause" : "resume";
  return (
    <>
      <button type="button" className={action === "pause" ? "rp-btn danger" : "rp-btn primary"} onClick={() => setOpen(true)}>
        {action === "pause" ? "Duraklat" : "Yeniden başlat"}
      </button>
      {open ? (
        <ConfirmDialog
          preview={manualPreview({
            account,
            entityType,
            entityId,
            entityName,
            entityLabel,
            context,
            action,
            status,
            dailyBudget: null,
          })}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function AdRow({ account, ad, context }: { account: AccountView; ad: AdView; context: string }) {
  return (
    <article className="rp-node">
      <div className="rp-row">
        <strong>{ad.name}</strong>
        <span className={`rp-pill ${ad.status === "ACTIVE" ? "is-on" : "is-off"}`}>
          {ad.status === "ACTIVE" ? "Yayında" : "Duraklatıldı"}
        </span>
      </div>
      <Metrics currency={account.currency} metrics={ad.metrics} />
      <div className="rp-actions">
        <StatusButton
          account={account}
          entityType="ad"
          entityId={ad.id}
          entityName={ad.name}
          entityLabel="Reklam"
          status={ad.status}
          context={context}
        />
      </div>
    </article>
  );
}

function AdSetRow({ account, adSet, campaignName }: { account: AccountView; adSet: AdSetView; campaignName: string }) {
  const [open, setOpen] = useState(false);
  const label = account.platform === "google" ? "Reklam grubu" : "Reklam seti";
  return (
    <article className="rp-node">
      <header>
        <button type="button" className="expander" aria-expanded={open} aria-label={open ? `${adSet.name} reklamlarını gizle` : `${adSet.name} reklamlarını göster`} onClick={() => setOpen((value) => !value)}>
          {open ? "−" : "+"}
        </button>
        <div>
          <strong>{adSet.name}</strong>
          <div className="rp-pills">
            <span className="rp-pill">{label}</span>
            <span className={`rp-pill ${adSet.status === "ACTIVE" ? "is-on" : "is-off"}`}>
              {adSet.status === "ACTIVE" ? "Yayında" : "Duraklatıldı"}
            </span>
          </div>
        </div>
      </header>
      <Metrics currency={account.currency} metrics={adSet.metrics} />
      <div className="rp-actions">
        <StatusButton
          account={account}
          entityType="adset"
          entityId={adSet.id}
          entityName={adSet.name}
          entityLabel={label}
          status={adSet.status}
          context={campaignName}
        />
        {adSet.dailyBudget != null ? (
          <BudgetBox
            account={account}
            entityType="adset"
            entityId={adSet.id}
            entityName={adSet.name}
            entityLabel={label}
            status={adSet.status}
            dailyBudget={adSet.dailyBudget}
          />
        ) : null}
      </div>
      {open ? (
        <div className="rp-children">
          {adSet.ads.map((ad) => (
            <AdRow key={ad.id} account={account} ad={ad} context={`${campaignName} · ${adSet.name}`} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function CampaignRow({ account, campaign }: { account: AccountView; campaign: CampaignView }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="rp-node">
      <header>
        <button type="button" className="expander" aria-expanded={open} aria-label={open ? `${campaign.name} altını gizle` : `${campaign.name} altını göster`} onClick={() => setOpen((value) => !value)}>
          {open ? "−" : "+"}
        </button>
        <div>
          <strong>{campaign.name}</strong>
          <div className="rp-pills">
            <span className="rp-pill">{campaign.objectiveLabel}</span>
            <span className={`rp-pill ${campaign.status === "ACTIVE" ? "is-on" : "is-off"}`}>
              {campaign.status === "ACTIVE" ? "Yayında" : "Duraklatıldı"}
            </span>
            {campaign.dailyBudget != null ? (
              <span className="rp-pill">Günlük {formatMoney(campaign.dailyBudget, account.currency)}</span>
            ) : null}
            {!campaign.trackedResults ? <span className="rp-pill is-bad">Ölçüm yok</span> : null}
          </div>
        </div>
      </header>
      <Metrics currency={account.currency} metrics={campaign.metrics} />
      <div className="rp-actions">
        <StatusButton
          account={account}
          entityType="campaign"
          entityId={campaign.id}
          entityName={campaign.name}
          entityLabel="Kampanya"
          status={campaign.status}
        />
        {campaign.dailyBudget != null ? (
          <BudgetBox
            account={account}
            entityType="campaign"
            entityId={campaign.id}
            entityName={campaign.name}
            entityLabel="Kampanya"
            status={campaign.status}
            dailyBudget={campaign.dailyBudget}
            budgetShared={campaign.budgetShared}
          />
        ) : null}
      </div>
      {open ? (
        <div className="rp-children">
          {campaign.adSets.map((adSet) => (
            <AdSetRow key={adSet.id} account={account} campaignName={campaign.name} adSet={adSet} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function CampaignTree({ account }: { account: AccountView }) {
  if (!account.metricsLoaded || account.campaigns.length === 0) {
    return <p className="rp-lead">Bu hesapta gösterilecek kampanya yok.</p>;
  }
  return (
    <div>
      {account.campaigns.map((campaign) => (
        <CampaignRow key={campaign.id} account={account} campaign={campaign} />
      ))}
    </div>
  );
}
