import "server-only";
import { earliestNeeded, istanbulToday, resolveRange, type ResolvedRange } from "../dates";
import { currentViewer, type Viewer } from "../viewer";
import { buildSuggestions, type Suggestion } from "./rules";
import { decisionIds, rejectedCount } from "./store";
import { weeklyReports } from "./summary";
import { groupByCurrency, presentAccounts, toSuggestionViews } from "./present";
import type { AccountView, CurrencyGroup, SuggestionView, WeeklyReport } from "./view";
import { loadFor, type Workspace } from "./workspace";

export type PageData = {
  viewer: Viewer;
  range: ResolvedRange;
  workspace: Workspace;
  views: AccountView[];
  groups: CurrencyGroup[];
  suggestions: SuggestionView[];
  rawSuggestions: Suggestion[];
  weekly: WeeklyReport[];
  hiddenCount: number;
};

type Query = Record<string, string | string[] | undefined>;

function one(params: Query, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

export async function loadPage(params: Query): Promise<PageData | null> {
  const viewer = await currentViewer();
  if (!viewer) return null;
  const today = istanbulToday();
  const range = resolveRange(
    {
      range: one(params, "range"),
      from: one(params, "from"),
      to: one(params, "to"),
      compare: one(params, "compare"),
    },
    today,
  );
  const workspace = await loadFor(viewer, earliestNeeded(today, range), range.to);
  const hidden = await decisionIds(viewer);
  const rejected = await rejectedCount(viewer);
  const rawSuggestions = buildSuggestions(workspace.accounts, today).filter((item) => !hidden.has(item.id));
  const views = presentAccounts(workspace.accounts, range, today, rawSuggestions);
  return {
    viewer,
    range,
    workspace,
    views,
    groups: groupByCurrency(views, range),
    suggestions: toSuggestionViews(rawSuggestions),
    rawSuggestions,
    weekly: weeklyReports(workspace.accounts, today, rawSuggestions),
    hiddenCount: rejected,
  };
}
