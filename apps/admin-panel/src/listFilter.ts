import { useDeferredValue, useMemo, useState } from "react";
import { api, type Page } from "./api";

/** One dropdown above a list. */
export interface Choice<T> {
  key: string;
  label: string;
  /** Text of the option that turns this filter off. */
  all: string;
  value: (row: T) => string | null | undefined;
  /** Options that are always offered, in this order. Other values in the list are added after them. */
  names?: Record<string, string>;
}
export interface FilterConfig<T> {
  /** Singular and plural, for the result count. */
  noun: [string, string];
  placeholder: string;
  search: (row: T) => unknown[];
  choices: Choice<T>[];
  date?: { label: string; value: (row: T) => string | null | undefined };
}
export type DatePreset = "" | "today" | "7" | "30" | "month" | "custom";
export interface DateChoice {
  preset: DatePreset;
  from: string;
  to: string;
}
const ANY_DATE: DateChoice = { preset: "", from: "", to: "" };
export const PAGE_SIZE = 20;

const API_PAGE = 100;
const MAX_PAGES = 10;
export interface Recent<T> {
  rows: T[];
  /** How many records exist, which can be more than were loaded. */
  total: number;
}
/** Loads the newest records (up to 1,000) so search covers more than one page. */
export async function loadRecent<T extends { id?: unknown }>(path: string): Promise<Recent<T>> {
  const load = (page: number) => api.get<Page<T>>(`${path}?page=${page}&limit=${API_PAGE}`);
  const first = await load(1);
  const pages = Math.min(first.meta.totalPages, MAX_PAGES);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => load(index + 2)));
  // A record added while the pages load moves another one onto the next page too.
  const seen = new Set<unknown>();
  const rows = [first, ...rest].flatMap((page) => page.data).filter((row) => {
    if (row.id === undefined) return true;
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  return { rows, total: first.meta.total };
}

const plain = (value: unknown) =>
  typeof value === "string" || typeof value === "number"
    ? String(value).toLowerCase().replaceAll("_", " ")
    : "";
const digits = (value: string) => value.replace(/\D/g, "");

interface SearchText {
  text: string;
  numbers: string;
}
export function searchText(values: unknown[]): SearchText {
  const fields = values.map(plain).filter(Boolean);
  return { text: fields.join("\n"), numbers: fields.map(digits).join("\n") };
}
/** Every word must appear. A phone number matches with or without +91 and spaces. */
export function matchesSearch(target: SearchText, query: string): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.every((word) => target.text.includes(word))) return true;
  const number = digits(query);
  return /^[+\d\s()-]+$/.test(query) && number.length >= 10 && target.numbers.includes(number.slice(-10));
}

/** The first and last moment of a date choice, in the administrator's own time zone. */
export function dateRange({ preset, from, to }: DateChoice, now = new Date()): [number, number] {
  const startOfDay = (daysAgo: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
  switch (preset) {
    case "today": return [startOfDay(0), Infinity];
    case "7": return [startOfDay(6), Infinity];
    case "30": return [startOfDay(29), Infinity];
    case "month": return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), Infinity];
    case "custom": return [
      from ? new Date(`${from}T00:00:00`).getTime() : -Infinity,
      to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity,
    ];
    default: return [-Infinity, Infinity];
  }
}

/** "RETURN_REQUESTED" becomes "Return requested". */
export function readable(value: string): string {
  const words = value.replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function optionsFor<T>(choice: Choice<T>, rows: T[], selected: string): Array<[string, string]> {
  const order = Object.keys(choice.names ?? {});
  const values = new Set([...order, ...rows.map(choice.value).filter((value): value is string => Boolean(value))]);
  // Keep the chosen option when the last record with it changes.
  if (selected) values.add(selected);
  const rank = (value: string) => (order.includes(value) ? order.indexOf(value) : order.length);
  return [...values]
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .map((value) => [value, choice.names?.[value] ?? readable(value)]);
}

/** Search, dropdowns, dates and paging for a list that is already loaded. */
export function useListFilter<T extends { id?: unknown }>(
  rows: T[] | undefined,
  config: FilterConfig<T>,
  total = rows?.length ?? 0,
) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [date, setDate] = useState<DateChoice>(ANY_DATE);
  const [page, setPage] = useState(1);
  const [kept, setKept] = useState<readonly unknown[]>([]);
  const query = useDeferredValue(search).trim();
  const all = useMemo(() => rows ?? [], [rows]);
  const texts = useMemo(() => all.map((row) => searchText(config.search(row))), [all, config]);
  const matching = useMemo(() => {
    const [from, to] = dateRange(date);
    return all.filter((row, index) => {
      if (row.id !== undefined && kept.includes(row.id)) return true;
      if (config.choices.some((choice) => selected[choice.key] && choice.value(row) !== selected[choice.key])) return false;
      if (config.date && (from !== -Infinity || to !== Infinity)) {
        const time = new Date(config.date.value(row) ?? "").getTime();
        if (!(time >= from && time <= to)) return false;
      }
      const text = texts[index];
      return !query || (text !== undefined && matchesSearch(text, query));
    });
  }, [all, config, date, kept, query, selected, texts]);
  const options = useMemo(
    () => config.choices.map((choice) => optionsFor(choice, all, selected[choice.key] ?? "")),
    [all, config, selected],
  );
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const restart = () => {
    setPage(1);
    setKept([]);
  };
  const activeFilters = Object.values(selected).filter(Boolean).length + (date.preset ? 1 : 0);
  return {
    config,
    options,
    search,
    selected,
    date,
    activeFilters,
    active: activeFilters > 0 || search.trim() !== "",
    ready: rows !== undefined,
    loaded: all.length,
    total,
    count: matching.length,
    rows: matching.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    page: current,
    pages,
    setPage,
    setSearch: (value: string) => { setSearch(value); restart(); },
    choose: (key: string, value: string) => { setSelected((previous) => ({ ...previous, [key]: value })); restart(); },
    chooseDate: (value: Partial<DateChoice>) => { setDate((previous) => ({ ...previous, ...value })); restart(); },
    clear: () => { setSearch(""); setSelected({}); setDate(ANY_DATE); restart(); },
    /** Keeps a record on screen after a change, so its result message can be read. */
    keep: (id: unknown) => setKept((previous) => [...previous, id]),
  };
}
type Everything = ReturnType<typeof useListFilter>;
/** What the filter bar needs; it does not depend on the kind of record. */
export type ListState = Omit<Everything, "config" | "rows"> & {
  config: Pick<FilterConfig<never>, "noun" | "placeholder"> & {
    choices: Array<Pick<Choice<never>, "key" | "label" | "all">>;
    date?: { label: string };
  };
};
