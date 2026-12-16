import assert from "node:assert/strict";
import test from "node:test";
import { resolveRange } from "../dates";
import { confirmationError, budgetError } from "./guards";
import { campaignDays, sumDaily } from "./metrics";
import { groupByCurrency, groupByPlatform, presentAccounts } from "./present";
import { buildSuggestions } from "./rules";
import { buildSampleAccounts } from "./sample";
import { weeklyPlatformWeeks, weeklyReports } from "./summary";

const TODAY = "2026-12-15";

function suggestions() {
  return buildSuggestions(buildSampleAccounts(TODAY), TODAY);
}

test("onay olmadan değişiklik planlanamaz", () => {
  assert.equal(confirmationError(true), null);
  assert.match(confirmationError(false) ?? "", /Onay/);
  assert.match(confirmationError(undefined) ?? "", /Onay/);
  assert.match(budgetError(-5) ?? "", /büyük/);
  assert.equal(budgetError(900), null);
});

test("örnek veride beklenen yorumlar çıkar", () => {
  const items = suggestions();
  const rules = (idPart: string) => items.filter((item) => item.entityId.includes(idPart)).map((item) => item.rule);

  assert.ok(rules("luna-traffic").includes("untracked"));
  assert.ok(rules("nora-traffic").includes("untracked"));
  assert.ok(rules("ozgun-traffic").includes("untracked"));
  assert.ok(rules("luna-broad").includes("zero_results"));
  assert.ok(rules("bloom-display").includes("low_ctr"));
  assert.ok(rules("luna-cold").includes("high_cpr"));
  assert.ok(rules("nora-broad").includes("high_cpr"));
  assert.ok(rules("atlas-white").includes("high_cpr"));
  assert.ok(rules("luna-msg").includes("scale"));
  assert.ok(rules("nora-wa").includes("scale"));
  assert.ok(rules("luna-nose").includes("scale"));
  assert.ok(rules("atlas-implant").includes("scale"));
  assert.ok(rules("bloom-search").includes("scale"));
  assert.ok(rules("luna-display").includes("volume_cpm"));
  assert.ok(rules("luna-video-a00").includes("fatigue"));

  const cold = items.find((item) => item.entityId.endsWith("luna-cold") && item.rule === "high_cpr");
  assert.equal(cold?.action, "pause");
  const white = items.find((item) => item.entityId.endsWith("atlas-white") && item.rule === "high_cpr");
  assert.equal(white?.action, "set_budget");
  assert.equal(white?.nextBudget, 560);

  const scale = items.find((item) => item.entityId.endsWith("luna-msg") && item.rule === "scale");
  assert.equal(scale?.nextBudget, 1080);
  assert.match(scale?.why ?? "", /Son 30 günde/);
  assert.match(scale?.effect ?? "", /1\.080|1080/);

  const fatigue = items.find((item) => item.rule === "fatigue");
  assert.equal(fatigue?.action, "pause");
  assert.match(fatigue?.why ?? "", /5,1|5\.1/);
});

test("para birimleri birbirine karışmaz", () => {
  const accounts = buildSampleAccounts(TODAY);
  const range = resolveRange({ range: "30" }, TODAY);
  const views = presentAccounts(accounts, range, TODAY, suggestions());
  const groups = groupByCurrency(views, range);
  const tryGroup = groups.find((group) => group.currency === "TRY");
  const eurGroup = groups.find((group) => group.currency === "EUR");
  assert.ok(tryGroup);
  assert.ok(eurGroup);
  assert.ok(tryGroup.metrics.spend > 100_000);
  assert.ok(eurGroup.metrics.spend < 20_000);
  assert.ok(eurGroup.accounts.every((account) => account.currency === "EUR"));
  assert.equal(tryGroup.metrics.frequency == null, false);
});

test("meta ve google toplamları ayrı durur", () => {
  const accounts = buildSampleAccounts(TODAY);
  const range = resolveRange({ range: "30" }, TODAY);
  const views = presentAccounts(accounts, range, TODAY, suggestions());
  const blocks = groupByPlatform(views, range, "all");
  const metaTry = blocks.find((block) => block.platform === "meta")?.groups.find((group) => group.currency === "TRY");
  const googleTry = blocks.find((block) => block.platform === "google")?.groups.find((group) => group.currency === "TRY");
  const googleEur = blocks.find((block) => block.platform === "google")?.groups.find((group) => group.currency === "EUR");
  assert.ok(metaTry);
  assert.ok(googleTry);
  assert.ok(googleEur);
  assert.ok(metaTry.accounts.every((account) => account.platform === "meta"));
  assert.ok(googleTry.accounts.every((account) => account.platform === "google"));
  assert.ok(blocks.find((block) => block.platform === "meta")?.groups.every((group) => group.currency !== "EUR"));
  const mixed = groupByCurrency(views, range).find((group) => group.currency === "TRY");
  assert.ok(mixed);
  assert.ok(Math.abs(mixed.metrics.spend - (metaTry.metrics.spend + googleTry.metrics.spend)) < 1);
  const onlyGoogle = groupByPlatform(views, range, "google");
  assert.equal(onlyGoogle.length, 1);
  assert.equal(onlyGoogle[0].platform, "google");
  assert.ok(onlyGoogle[0].groups.every((group) => group.accounts.every((account) => account.platform === "google")));

  const weeks = weeklyPlatformWeeks(accounts, TODAY, "all");
  const metaWeek = weeks.find((week) => week.platform === "meta" && week.currency === "TRY");
  const googleWeek = weeks.find((week) => week.platform === "google" && week.currency === "TRY");
  assert.ok(metaWeek);
  assert.ok(googleWeek);
  assert.ok(metaWeek.spend > 0);
  assert.ok(googleWeek.spend > 0);
  assert.notEqual(Math.round(metaWeek.spend), Math.round(googleWeek.spend));
  assert.equal(weeklyPlatformWeeks(accounts, TODAY, "meta").every((week) => week.platform === "meta"), true);
});

test("haftalık özet dolu", () => {
  const accounts = buildSampleAccounts(TODAY);
  const reports = weeklyReports(accounts, TODAY, suggestions());
  assert.equal(reports.length, accounts.length);
  const luna = reports.find((report) => report.accountId === "sample-meta-luna");
  assert.ok(luna);
  assert.match(luna.copyText, /Luna Estetik/);
  assert.ok(luna.rows.some((row) => row.label === "Harcama" && row.current !== "—"));
});

test("tarih aralığı 90 günü geçmez", () => {
  const range = resolveRange({ range: "custom", from: "2026-01-01", to: "2026-12-14" }, TODAY);
  assert.ok(range.days <= 90);
  assert.ok(range.warning);
});

test("kampanya günleri reklamların toplamıdır", () => {
  const luna = buildSampleAccounts(TODAY).find((account) => account.id === "sample-meta-luna");
  assert.ok(luna);
  const campaign = luna.campaigns.find((item) => item.id.endsWith("-msg"));
  assert.ok(campaign);
  const totals = sumDaily(campaignDays(campaign), "2026-11-15", "2026-12-14");
  assert.ok(totals.results > 800 && totals.results < 1000);
  assert.ok(totals.spend > 18_000 && totals.spend < 24_000);
});
