import {
  apartmentFilter,
  portalOf,
  price,
  moveDate,
  charge,
} from "./apartment.js";
import { FlatDetails } from "./apartment.jsx";
import { useDirectory } from "./directory";
import React, { useState, useRef, useEffect } from "react";
import {
  SlidersHorizontal,
  LockKeyhole,
  MapPin,
  ChevronDown,
  ArrowUpDown,
  Search,
  Bookmark,
  X,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Users,
  Layers,
  LayoutGrid,
  Plus,
  Flag,
  UserRoundX,
  Check,
} from "lucide-react";
import {
  score,
  breakdown,
  answer,
  factors,
  eligible,
  groups,
} from "./matching";
import {
  Card,
  Connect,
  Empty,
  HousingSummary,
  Identity,
  Save,
  Avatar,
  Select,
} from "./ui";

export function Hero({ open, apartment = false }) {
  return (
    <section className={apartment ? "hero flatHero" : "hero"}>
      <div className="heroArt" />
      <div className="heroCopy">
        <div className="campus">
          <MapPin />
          {apartment ? "Manipal · Off Campus" : "MIT Manipal · On Campus"}
        </div>
        <h1>
          Find your{" "}
          <span>
            {apartment ? "flatmate" : "roommate"}
            <svg
              viewBox="0 0 260 15"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M3 11 Q99 -6 254 7 Q262 9 251 11 Q142 6 6 15Z"
                fill="#f7b535"
              />
            </svg>
          </span>
        </h1>
        <p>
          {apartment
            ? "Share a flat or find one together. Your identity stays private until you connect."
            : "Names and photos stay hidden until you both connect."}
        </p>
        {
          <button className="primary" onClick={() => open("Edit preferences")}>
            <SlidersHorizontal />
            Edit preferences
          </button>
        }
      </div>
    </section>
  );
}
export function Discover({ ctx, page }) {
  const {
    d,
    open,
    filters: f,
    setFilters,
    compare,
    chosen,
    comparing,
    toast,
  } = ctx;
  const [q, search] = useState(""),
    [sort, order] = useState("Best match"),
    [swipe, flip] = useState(false),
    [cursor, move] = useState(0);
  const pointer = useRef();
  const saved = page === "Saved",
    listing = page === "Hostels";
  const apartment = ctx.portal === "apartment";
  const [offset, partition] = useState(0);
  const toolbar = useRef(null);
  const remote = useDirectory(ctx, {
    q: q.trim().slice(0, 100),
    sort,
    filters: f,
    section: page,
    offset,
  });
  useEffect(() => {
    partition(0);
    move(0);
  }, [q, sort, f]);
  const total = remote?.total;
  useEffect(() => {
    if (offset > 0 && total != null && total <= offset)
      partition(Math.max(0, offset - 20));
  }, [offset, total]);
  function turn(delta) {
    partition((prev) => Math.max(0, prev + delta));
    move(0);
    toolbar.current?.scrollIntoView({ block: "start" });
  }
  const list = remote
    ? remote.rows
    : d.people
        .filter(
          (p) =>
            portalOf(p) === ctx.portal &&
            !d.blocked.includes(p.id) &&
            (saved
              ? d.saved.includes(p.id)
              : listing
                ? p.vacancy
                : !d.links[p.id] || d.links[p.id] === "outgoing") &&
            (saved || eligible(d.me, p)) &&
            [
              p.branch,
              p.name,
              p.alias,
              p.block,
              p.year,
              p.gender,
              p.bio,
              p.flat?.area,
              p.flat?.wants,
              p.flat?.bhk,
              p.flat?.status,
            ]
              .join(" ")
              .toLowerCase()
              .includes(q.trim().toLowerCase()) &&
            Object.entries(f).every(
              ([k, v]) =>
                !v ||
                (k === "min"
                  ? score(d.me, p) >= v
                  : p.flat && (k in p.flat || k === "low" || k === "high")
                    ? apartmentFilter(p.flat, k, v)
                    : (isNaN(k) ? p[k] : answer(p, k)) === v),
            ),
        )
        .sort((a, b) =>
          sort === "Alias A–Z"
            ? a.alias.localeCompare(b.alias)
            : sort === "Lowest rent"
              ? +price(a.flat) - price(b.flat)
              : sort === "Move-in date"
                ? a.flat.move.localeCompare(b.flat.move)
                : sort === "Hostel block"
                  ? a.block.localeCompare(b.block, undefined, { numeric: true })
                  : score(d.me, b) - score(d.me, a),
        );
  const active = Object.values(f).filter(Boolean).length;
  const ci = cursor % list.length,
    p = list[ci];
  function next(delta, save = false) {
    if (save && !d.saved.includes(p.id))
      ctx.act("save", p.id, true, "Profile saved");
    if (
      remote &&
      delta > 0 &&
      ci === list.length - 1 &&
      offset + list.length < total
    )
      return turn(20);
    if (remote && delta < 0 && ci === 0 && offset > 0) {
      turn(-20);
      move(19);
      return;
    }
    move((ci + delta + list.length) % list.length);
  }
  return (
    <>
      {saved || listing ? (
        <div className="pageHead">
          <div>
            <h1>{saved ? "Saved profiles" : "Hostel vacancies"}</h1>
            <p>
              {saved
                ? "Your bookmarked roommates, ready to compare."
                : "Open bunks posted by students. Confirm availability and eligibility with the hostel office."}
            </p>
          </div>
          <button
            className="primary"
            onClick={() =>
              listing ? open("My hostel listing") : compare(!comparing)
            }
          >
            {listing ? <Plus /> : <ArrowLeftRight />}
            {listing ? "My listing" : comparing ? "Done" : "Compare profiles"}
          </button>
        </div>
      ) : (
        <Hero open={open} apartment={apartment} />
      )}
      <div className="toolbar" ref={toolbar} style={{ scrollMarginTop: 90 }}>
        <h2>
          {saved ? "Bookmarks" : listing ? "Open listings" : "Your matches"}{" "}
          <span className="count">
            {remote?.loading ? "…" : (total ?? list.length)}
          </span>
        </h2>
        <div className="tools">
          <label className="search">
            <Search />
            <input
              type="search"
              maxLength={100}
              aria-label="Search profiles"
              placeholder="Search profiles"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            onClick={() => open("Filters")}
            className={active ? "active" : ""}
          >
            <SlidersHorizontal />
            Filters {active || ""}
          </button>
          <label className="sort">
            <ArrowUpDown />
            {sort}
            <ChevronDown />
            <select
              aria-label="Sort profiles"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              {[
                "Best match",
                "Alias A–Z",
                ...(apartment
                  ? ["Lowest rent", "Move-in date"]
                  : ["Hostel block"]),
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {!saved && !listing && (
            <button
              className="square"
              aria-label={swipe ? "Grid view" : "Swipe view"}
              title={swipe ? "Grid view" : "Swipe view"}
              onClick={() => flip(!swipe)}
            >
              {swipe ? <LayoutGrid /> : <Layers />}
            </button>
          )}
        </div>
      </div>
      {(active > 0 || q) && (
        <div className="line wrap filterRow">
          {Object.entries(f)
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <button key={k} onClick={() => setFilters({ ...f, [k]: "" })}>
                {k === "min"
                  ? v + "% and above"
                  : ({
                      low: "From ₹",
                      high: "Up to ₹",
                      mates: "Flatmates · ",
                      move: "By ",
                    }[k] || "") + v}
                <X />
              </button>
            ))}
          <button
            className="plain"
            onClick={() => {
              setFilters({});
              search("");
            }}
          >
            Clear all
          </button>
        </div>
      )}
      {remote?.loading ? (
        <p className="empty" role="status">
          Finding matches…
        </p>
      ) : remote?.error ? (
        <Empty title={remote.error}>
          <button onClick={remote.retry}>Retry</button>
        </Empty>
      ) : !list.length ? (
        <Empty
          title={
            active || q
              ? "No profiles match these filters"
              : saved
                ? "No saved profiles yet"
                : listing
                  ? "No open listings yet"
                  : "No new matches yet"
          }
        >
          <p>
            {saved
              ? "Bookmark a profile in Discover to add it here."
              : listing
                ? "Try another filter or post your own vacancy."
                : "Check back later or review your preferences."}
          </p>
          <button
            onClick={() => {
              if (q || active) {
                search("");
                setFilters({});
              } else if (saved) ctx.go("Discover");
              else open(listing ? "My hostel listing" : "Edit preferences");
            }}
          >
            {active || q
              ? "Clear filters"
              : saved
                ? "Discover roommates"
                : listing
                  ? "My listing"
                  : "Edit preferences"}
          </button>
        </Empty>
      ) : swipe ? (
        <div className="swipe stack">
          <p className="hint">
            Swipe right to save or left to skip · {offset + ci + 1} of{" "}
            {total ?? list.length}
          </p>
          <div
            key={p.id}
            style={{ touchAction: "pan-y" }}
            onPointerDown={(e) => {
              if (!e.target.closest("button")) {
                pointer.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={() => (pointer.current = null)}
            onPointerUp={(e) => {
              if (pointer.current == null) return;
              const delta = e.clientX - pointer.current;
              pointer.current = null;
              if (Math.abs(delta) > 55) next(1, delta > 0);
            }}
          >
            <Card p={p} ctx={ctx} />
          </div>
          <div className="actions">
            <button onClick={() => next(-1)}>
              <ChevronLeft />
              Back
            </button>
            <button onClick={() => next(1)}>
              Skip
              <ChevronRight />
            </button>
            <button className="primary" onClick={() => next(1, true)}>
              <Bookmark />
              Save
            </button>
          </div>
        </div>
      ) : (
        <div className="grid">
          {list.map((p) => (
            <Card p={p} key={p.id} ctx={ctx} listing={listing} />
          ))}
        </div>
      )}
      {total > 20 && (
        <div className="line wrap endTools" aria-label="Match pages">
          <button disabled={!offset} onClick={() => turn(-20)}>
            <ChevronLeft />
            Previous
          </button>
          <span role="status">
            {offset + 1}–{offset + list.length} of {total}
          </span>
          <button
            disabled={offset + list.length >= total}
            onClick={() => turn(20)}
          >
            Next
            <ChevronRight />
          </button>
        </div>
      )}
      {!saved && !listing && (
        <div className="line wrap endTools">
          <button onClick={() => compare(!comparing)}>
            <ArrowLeftRight />
            Compare profiles
          </button>
          <button onClick={() => open("Group matches")}>
            <Users />
            Find a group
          </button>
        </div>
      )}
    </>
  );
}
export function Profile({ ctx, p }) {
  const { d, chosen, toggle, open, act } = ctx;
  const same = portalOf(p) === ctx.portal;
  return (
    <>
      <div className="top">
        <Identity p={p} me={same ? d.me : null} />
        {same && <Save p={p} ctx={ctx} />}
      </div>
      {!same && (
        <p className="note">
          This connection is from {p.flat ? "Apartment" : "Hostel"}. Switch
          portals to compare your preferences.
        </p>
      )}
      <HousingSummary p={p} />
      {p.flat && <FlatDetails p={p} ctx={ctx} />}
      {p.masked ? (
        <div className="privacyNote">
          <LockKeyhole size={18} />
          <div>
            <strong>Identity hidden</strong>
            <p>
              You can see each other’s names, photos and bios only after the
              request is accepted.
              {p.vacancy ? " This student has an open bunk." : ""}
            </p>
          </div>
        </div>
      ) : (
        <>
          <p className="hint">Connected · Previously {p.alias}</p>
          <p className="bio">{p.bio}</p>
        </>
      )}
      {p.listing && <p className="note">Vacancy · {p.listing}</p>}
      <div className="actions">
        {same && (
          <button onClick={() => toggle(p.id)}>
            {chosen.includes(p.id) ? <Check /> : <ArrowLeftRight />}
            {chosen.includes(p.id) ? "Selected" : "Compare"}
          </button>
        )}
        <Connect p={p} ctx={ctx} />
      </div>
      {d.links[p.id] === "incoming" && (
        <button
          onClick={() => act("disconnect", p.id, null, "Request declined")}
        >
          Decline request
        </button>
      )}
      {same && (
        <>
          <h3>Compatibility breakdown</h3>
          <p className="hint">
            Each bar shows points earned out of the factor’s weight. Similar
            habits get partial credit. Smoking, food and AC need an exact match.
          </p>
          {breakdown(d.me, p).map(({ label, weight, points }, i) => (
            <div key={label} className="meter">
              <div className="line between">
                <strong>{label}</strong>
                <span>
                  {points} / {weight}
                </span>
              </div>
              <progress max={weight} value={points} />
              <div className="between line hint">
                <span>You · {answer(d.me, i)}</span>
                <span>{answer(p, i)}</span>
              </div>
            </div>
          ))}
        </>
      )}
      <div className="line wrap">
        <button className="plain" onClick={() => open("Report profile", p)}>
          <Flag />
          Report
        </button>
        <button
          className="plain danger"
          onClick={() => open("Block student", p)}
        >
          <UserRoundX />
          Block
        </button>
        {d.links[p.id] === "connected" && (
          <button className="plain" onClick={() => open("Disconnect", p)}>
            Disconnect
          </button>
        )}
      </div>
    </>
  );
}
function meRows(apt) {
  return apt
    ? [
        ["Locality", (p) => p.flat.area],
        ["Status", (p) => p.flat.status],
        ["Rent / budget", (p) => charge(p.flat)],
        ["Move in", (p) => moveDate(p.flat)],
        ["Property", (p) => p.flat.bhk],
        ["Bedroom", (p) => p.flat.bedroom],
        ["Furnishing", (p) => p.flat.furnishing],
        ["Flatmates", (p) => p.flat.mates],
        ["Requirements", (p) => p.flat.wants || "—"],
      ]
    : [
        ["Block", (p) => p.block],
        ["Room", (p) => p.room],
      ];
}
export function Compare({ ctx }) {
  const { d, chosen, open, toggle } = ctx;
  const set = [
    d.me,
    ...chosen
      .map((id) => ctx.find(id))
      .filter((p) => p && portalOf(p) === ctx.portal),
  ];
  const rows = [
    ["Gender", (p) => p.gender],
    ["Year", (p) => p.year],
    ...meRows(ctx.portal === "apartment"),
    ...factors.map(([label], i) => [label, (p) => answer(p, i)]),
  ];
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Profile</th>
              {set.map((p, i) => (
                <th key={p.id}>
                  <Avatar person={p} />
                  <div>{i ? p.name : "You"}</div>
                  {i > 0 && (
                    <button
                      className="plain"
                      onClick={() => open("Profile", p)}
                    >
                      {score(d.me, p)}%
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([t, format]) => (
              <tr key={t}>
                <th>{t}</th>
                {set.map((p) => (
                  <td key={p.id}>{format(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="primary"
        onClick={() => open("Roommate agreement", set.slice(1))}
      >
        Draft agreement
      </button>
    </>
  );
}
export function Group({ ctx }) {
  const [size, setSize] = useState("3");
  const { d, open } = ctx;
  const remote = useDirectory(ctx, { section: "Group", size });
  if (remote?.loading) return <p role="status">Finding groups…</p>;
  if (remote?.error)
    return (
      <Empty title={remote.error}>
        <button onClick={remote.retry}>Retry</button>
      </Empty>
    );
  const candidates = (remote?.rows || d.people).filter(
    (p) =>
      !d.blocked.includes(p.id) &&
      portalOf(p) === ctx.portal &&
      (p.flat
        ? Number(p.flat.mates) === Number(size) - 1
        : p.room === (size === "3" ? "Triple sharing" : "Four sharing")),
  );
  const teams = groups(d.me, candidates, +size);
  return (
    <>
      <Select
        title="Roommates including you"
        value={size}
        options={["3", "4"]}
        set={setSize}
      />
      <p className="hint">
        Average compatibility across every pair, using up to 24 top candidates
        looking for this group size. Check{" "}
        {ctx.portal === "apartment" ? "locality and rent" : "block preferences"}{" "}
        before agreeing.
      </p>
      {teams.length ? (
        teams.map(({ team, total }, i) => (
          <div className="panel stack" key={i}>
            <h3>{total}% group match</h3>
            {team.slice(1).map((p) => (
              <button
                key={p.id}
                className="personRow"
                onClick={() => open("Profile", p)}
              >
                <Avatar person={p} />
                {p.name}
                <small>{p.flat?.area || p.block}</small>
                <ChevronRight />
              </button>
            ))}
            <button onClick={() => open("Roommate agreement", team.slice(1))}>
              Draft agreement
            </button>
          </div>
        ))
      ) : (
        <Empty title="No complete group yet" />
      )}
    </>
  );
}
