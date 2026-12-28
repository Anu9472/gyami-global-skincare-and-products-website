import { Search, SlidersHorizontal, X } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Async, Pager } from "./components";
import type { DatePreset, ListState } from "./listFilter";

const DATES: Array<[DatePreset, string]> = [
  ["today", "Today"],
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
  ["month", "This month"],
  ["custom", "Choose dates…"],
];

function countText({ config: { noun }, active, count, loaded, total }: ListState) {
  const name = (amount: number) => noun[amount === 1 ? 0 : 1];
  const number = (amount: number) => amount.toLocaleString("en-IN");
  if (loaded < total) {
    const recent = `latest ${number(loaded)} of ${number(total)} ${name(total)}`;
    return active ? `${number(count)} found in the ${recent}` : `Showing the ${recent}`;
  }
  return active ? `${number(count)} of ${number(total)} ${name(total)}` : `${number(total)} ${name(total)}`;
}

/** The search box and filters shown above every admin list. */
function ListFilterBar({ list }: { list: ListState }) {
  const [open, setOpen] = useState(false);
  const { config, date } = list;
  const hasFilters = config.choices.length > 0 || Boolean(config.date);
  return (
    <section className="list-filter" role="search" aria-label={`Search and filter ${config.noun[1]}`}>
      <div className="list-filter__search">
        <Search aria-hidden="true" />
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={`Search ${config.noun[1]}`}
          placeholder={config.placeholder}
          value={list.search}
          onChange={(event) => list.setSearch(event.target.value)}
        />
        {list.search && (
          <button type="button" aria-label="Clear search" onClick={() => list.setSearch("")}><X /></button>
        )}
      </div>
      {hasFilters && (
        <button
          type="button"
          className={`list-filter__toggle${list.activeFilters ? " is-active" : ""}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal aria-hidden="true" /> Filters{list.activeFilters > 0 && <b>{list.activeFilters}</b>}
        </button>
      )}
      {hasFilters && (
        <div className={`list-filter__choices${open ? " is-open" : ""}`}>
          {config.choices.map((choice, index) => (
            <select
              key={choice.key}
              aria-label={choice.label}
              className={list.selected[choice.key] ? "is-active" : undefined}
              value={list.selected[choice.key] ?? ""}
              onChange={(event) => list.choose(choice.key, event.target.value)}
            >
              <option value="">{choice.all}</option>
              {list.options[index]?.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          ))}
          {config.date && (
            <select
              aria-label={config.date.label}
              className={date.preset ? "is-active" : undefined}
              value={date.preset}
              onChange={(event) => list.chooseDate({ preset: event.target.value as DatePreset })}
            >
              <option value="">Any date</option>
              {DATES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          )}
          {config.date && date.preset === "custom" && (
            <div className="list-filter__dates">
              <label>From<input type="date" value={date.from} max={date.to || undefined} onChange={(event) => list.chooseDate({ from: event.target.value })} /></label>
              <label>To<input type="date" value={date.to} min={date.from || undefined} onChange={(event) => list.chooseDate({ to: event.target.value })} /></label>
            </div>
          )}
        </div>
      )}
      <div className="list-filter__summary">
        <span role="status">{list.ready ? countText(list) : ""}</span>
        {list.active && <button type="button" onClick={list.clear}>Clear all</button>}
      </div>
    </section>
  );
}

/** A list page: the search bar, then the matching records with their pager. */
export function FilteredList({ list, children, ...state }: { list: ListState } & Omit<ComponentProps<typeof Async>, "empty">) {
  return (
    <>
      <ListFilterBar list={list} />
      <Async {...state} empty={list.loaded === 0}>
        {list.count > 0 ? children : (
          <div className="state">
            <strong>No {list.config.noun[1]} match your search</strong>
            <span>Try another word or remove a filter.</span>
            <button type="button" className="secondary" onClick={list.clear}>Clear search and filters</button>
          </div>
        )}
        {list.pages > 1 && <Pager page={list.page} total={list.pages} onChange={list.setPage} />}
      </Async>
    </>
  );
}
