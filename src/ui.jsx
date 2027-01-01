import { Photo } from "./photo";
import { charge, moveDate } from "./apartment.js";
import Mascot from "./Mascot";
import React, { useRef, useEffect } from "react";
import {
  X,
  Check,
  Bookmark,
  Sparkles,
  LockKeyhole,
  Moon,
  Sunrise,
  Leaf,
  Headphones,
  BookOpen,
  Brush,
  Music,
  Users,
  Wind,
  CigaretteOff,
  AlarmClock,
  Armchair,
  UserRoundPlus,
  Clock3,
  MessageCircle,
  CalendarDays,
  House,
  MapPin,
  Building2,
  DoorOpen,
} from "lucide-react";
import { score, answer } from "./matching";
export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 44 42" width="40" fill="none" aria-hidden="true">
        <g
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M4 7v30M40 13v24M4 15h36M4 32h36M29 15v17m0-9h11" />
          <path d="M10 14v-3q0-2 2-2h7q2 0 2 2v3m-11 17v-3q0-2 2-2h7q2 0 2 2v3" />
        </g>
        <path fill="#eeac29" d="M31 0q1 5.5 6 6-5 1-6 6-1-5-6-6 5-1 6-6" />
      </svg>
      BunkBuddy
    </span>
  );
}
export function Avatar({ person: p, size = 42 }) {
  if (p.masked) return <Mascot alias={p.alias} size={size} />;
  const i = p.portrait;
  return (
    <span
      className={"avatar " + (i != null ? "seed" : "")}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.33,
        backgroundPosition:
          i != null
            ? ((i % 4) * 100) / 3 + "% " + (Math.floor(i / 4) * 100) / 3 + "%"
            : undefined,
      }}
    >
      {p.photo ? (
        <Photo alt="" src={p.photo} portal={p.flat ? "apartment" : "hostel"} />
      ) : i == null ? (
        p.name
          .trim()
          .split(/\s+/)
          .map((w) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase()
      ) : null}
    </span>
  );
}
export function Modal({ title, children, close, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          let r = e.target.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientY < r.top ||
            e.clientX > r.right ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
      aria-label={title}
    >
      <div className="modalHead">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="modalBody stack">{children}</div>
    </dialog>
  );
}
export function Select({ title, options, value, set, empty, required }) {
  return (
    <label className="field">
      {title}
      <select
        required={required}
        aria-label={title}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {empty && <option value="">{empty}</option>}
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <DoorOpen size={34} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Match({ p, me }) {
  return (
    <span className="match">
      <Sparkles size={14} fill="currentColor" />
      {score(me, p)}% match
    </span>
  );
}
export function Tags({ p }) {
  const tags = [
    [
      [Sunrise, "Early bird", "gold"],
      [AlarmClock, "Flexible", "blue"],
      [Moon, "Night owl", "purple"],
    ][p.prefs[0]],
    [
      [Armchair, "Relaxed", "blue"],
      [Brush, "Tidy", "green"],
      [Sparkles, "Very tidy", "green"],
    ][p.prefs[1]],
    [
      [Leaf, "Veg", "green"],
      [Leaf, "Eggetarian", "gold"],
      [Wind, "Non-veg", "blue"],
    ][p.prefs[4]],
  ];
  if (p.prefs[4] === 2 || p.prefs[7] === 0)
    tags[2] = [
      [Headphones, "Quiet", "gold"],
      [Music, "Music", "gold"],
      [Users, "Lively", "blue"],
    ][p.prefs[7]];
  if (p.prefs[3] === 1 && p.prefs[4] === 0)
    tags.splice(
      1,
      2,
      [BookOpen, "Flexible study", "blue"],
      [Leaf, "Veg", "green"],
    );
  if (p.prefs[0] === 1 && p.prefs[2] === 0)
    tags[1] = [CigaretteOff, "Non-smoker", "green"];
  return (
    <div className="tags">
      {tags.map(([Icon, t, c]) => (
        <span key={t} className={c}>
          <Icon size={15} />
          {t}
        </span>
      ))}
    </div>
  );
}
export function Connect({ p, ctx }) {
  const { d, act, chat } = ctx;
  const status = d.links[p.id];
  if (status === "connected")
    return (
      <button className="primary" onClick={() => chat(p)}>
        <MessageCircle />
        Message
      </button>
    );
  if (status === "incoming")
    return (
      <button className="primary" onClick={() => ctx.open("Accept request", p)}>
        <Check />
        Accept
      </button>
    );
  if (status === "outgoing")
    return (
      <button
        title="Cancel request"
        onClick={() => act("disconnect", p.id, null, "Request cancelled")}
      >
        <Clock3 />
        Requested
      </button>
    );
  return (
    <button className="primary" onClick={() => ctx.open("Send request", p)}>
      <UserRoundPlus />
      Connect
    </button>
  );
}
export function Save({ p, ctx }) {
  const saved = ctx.d.saved.includes(p.id);
  return (
    <button
      className={"icon save " + (saved ? "on" : "")}
      aria-pressed={saved}
      aria-label={(saved ? "Unsave " : "Save ") + p.name}
      onClick={() =>
        ctx.act(
          "save",
          p.id,
          !saved,
          saved ? "Removed from saved" : "Profile saved",
        )
      }
    >
      <Bookmark fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
export function Identity({ p, me }) {
  return (
    <div className="identity">
      <Avatar person={p} size={80} />
      <div>
        <h3>
          {p.name}{" "}
          {p.masked && (
            <LockKeyhole
              className="hiddenIcon"
              size={16}
              aria-label="Identity hidden"
            />
          )}
        </h3>
        <p className="sub">
          {p.gender === "Undisclosed" ? "Gender private" : p.gender} <b>·</b>{" "}
          {p.year}
          {p.branch && (
            <>
              {" "}
              <b>·</b> {p.branch}
            </>
          )}
        </p>
        {me && <Match p={p} me={me} />}
      </div>
    </div>
  );
}
function FlatSummary({ f }) {
  return (
    <div className="flatSummary">
      <div className="line between wrap">
        <strong>
          <MapPin size={16} />
          {f.area}
        </strong>
        <strong>{charge(f)}</strong>
      </div>
      <p>
        <House size={16} />
        {f.bhk} · {f.furnishing} ·{" "}
        {f.bedroom === "Either" ? "Any bedroom" : f.bedroom + " room"}
      </p>
      <p>
        <CalendarDays size={16} />
        {moveDate(f)} · {f.mates} {f.mates === "1" ? "flatmate" : "flatmates"}{" "}
        needed
      </p>
      <span>
        {f.status === "Have a flat" ? "Has a flat" : "Looking together"}
      </span>
    </div>
  );
}
export function HousingSummary({ p }) {
  if (p.flat) return <FlatSummary f={p.flat} />;
  return (
    <div className="hostel">
      <Building2 size={17} />
      {p.block}
      <i />
      {p.room}
      <i />
      {answer(p, 9)}
    </div>
  );
}
export function Card({ p, ctx, listing }) {
  const { d, open, comparing, chosen, toggle } = ctx;
  return (
    <article className={"card " + (chosen.includes(p.id) ? "chosen" : "")}>
      <div className="top">
        <Identity p={p} me={d.me} />
        {comparing ? (
          <input
            type="checkbox"
            aria-label={"Compare " + p.name}
            checked={chosen.includes(p.id)}
            onChange={() => toggle(p.id)}
          />
        ) : (
          <Save p={p} ctx={ctx} />
        )}
      </div>
      <HousingSummary p={p} />
      {p.flat?.wants && <p className="brief">{p.flat.wants}</p>}
      {listing ? (
        <p className="listing">
          {p.masked ? "Bunk available · Details after you connect" : p.listing}
        </p>
      ) : (
        <Tags p={p} />
      )}
      <div className="actions">
        <button onClick={() => open("Profile", p)}>
          {p.masked ? "View match" : "View profile"}
        </button>
        <Connect p={p} ctx={ctx} />
      </div>
    </article>
  );
}
