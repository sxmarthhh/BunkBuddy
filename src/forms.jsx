import React, { useState } from "react";
import { Camera, Check, Trash2, ShieldCheck } from "lucide-react";
import {
  years,
  rooms,
  genders,
  blocks,
  factors,
  defaultProfile,
} from "./matching";
import { programs } from "./privacy.js";
import { Avatar, Select } from "./ui";
import { ApartmentFields, FlatFilters } from "./apartment.jsx";
import { emptyFlat, publicTextError, costs, portalOf } from "./apartment.js";
export function Editor({ ctx, mode }) {
  const { d, act, close, toast, open } = ctx;
  const apartment = ctx.portal === "apartment";
  const [gallery, setGallery] = useState(d.me ? undefined : []);
  const [busy, setBusy] = useState(false);
  const [p, set] = useState(() => {
    if (d.me) return d.me;
    const initial = { ...defaultProfile, ...d.seed };
    if (apartment) {
      const { room, block, listing, ...base } = initial;
      return { ...base, flat: { ...emptyFlat } };
    }
    return initial;
  });
  const setFlat = (patch) =>
    set((prev) => ({ ...prev, flat: { ...prev.flat, ...patch } }));
  const update = (k, v) => set((prev) => ({ ...prev, [k]: v }));
  const edit = mode === "My profile" || !d.me,
    prefs = mode === "Edit preferences" || !d.me;
  async function photo(file) {
    if (!file) return;
    try {
      if (
        file.size > 8000000 ||
        !["image/jpeg", "image/webp", "image/png"].includes(file.type)
      )
        throw Error();
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 240;
      const side = Math.min(image.width, image.height);
      canvas
        .getContext("2d")
        .drawImage(
          image,
          (image.width - side) / 2,
          (image.height - side) / 2,
          side,
          side,
          0,
          0,
          240,
          240,
        );
      image.close();
      const raw = canvas.toDataURL("image/jpeg", 0.78);
      if (raw.length > 87000) throw Error();
      update("photo", raw);
    } catch {
      toast("Use a JPG, WebP or PNG under 8 MB.");
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!p.name.trim() || !p.branch.trim())
      return toast("Enter a name and branch.");
    const payload = { ...p, name: p.name.trim(), branch: p.branch.trim() };
    if (apartment) {
      payload.flat = {
        ...p.flat,
        area: p.flat.area.trim(),
        wants: p.flat.wants
          .trim()
          .replace(/[‘’]/g, "'")
          .replace(/[–—]/g, "-")
          .replace(/\s+/g, " "),
        building: p.flat.building.trim(),
      };
      if (payload.flat.status === "Looking together")
        Object.assign(payload.flat, { building: "", rent: "" });
      for (const key of ["rent", "budget", ...Object.keys(costs)]) {
        if (payload.flat[key] !== "")
          payload.flat[key] = String(Number(payload.flat[key]));
      }
      const error = publicTextError(payload.flat);
      if (error) return toast(error);
      if (gallery !== undefined) payload.gallery = gallery;
    } else payload.listing = p.listing.trim();
    if (await act("profile", null, payload, "Changes saved")) close();
  }
  return (
    <form onSubmit={submit} className="stack">
      {edit && (
        <>
          <p className="note">
            {ctx.demo
              ? "This demo stays in this browser. Use sample information only."
              : "Anyone with Gmail can join, including people outside MIT Manipal."}{" "}
            Your name, profile photo and bio stay hidden until you both connect.
            {apartment
              ? " Your area, costs, requirements and habits appear on your anonymous card."
              : " Your hostel preferences and habits appear on your anonymous card."}
            {d.seed &&
              " We copied your basics and habits to get you started. Changes here only affect this portal."}
          </p>
          <div className="line">
            <Avatar person={p} size={70} />
            <label className="button">
              <Camera />
              Upload photo
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => photo(e.target.files[0])}
              />
            </label>
            {p.photo && (
              <button
                className="icon"
                type="button"
                aria-label="Remove photo"
                onClick={() => update("photo", "")}
              >
                <Trash2 />
              </button>
            )}
          </div>
          <div className="fields">
            {[
              ["Full name", "name", 40],
              ["Branch", "branch", 24],
            ].map(([t, k, n]) => (
              <label key={k} className="field">
                {t}
                <input
                  required
                  maxLength={n}
                  value={p[k]}
                  onChange={(e) => {
                    update(k, e.target.value);
                    if (k === "branch") update("shareBranch", false);
                  }}
                />
              </label>
            ))}
            <Select
              title="Year"
              value={p.year}
              options={years}
              set={(v) => update("year", v)}
            />
            <Select
              title="Gender"
              value={p.gender}
              options={genders}
              set={(v) => update("gender", v)}
            />
          </div>
          {programs.includes(p.branch) && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!p.shareBranch}
                onChange={(e) => update("shareBranch", e.target.checked)}
              />
              Show {p.branch} on my anonymous card
            </label>
          )}
          <label className="field">
            About me
            <textarea
              maxLength="360"
              value={p.bio}
              onChange={(e) => update("bio", e.target.value)}
              placeholder="What would a roommate like to know about you?"
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={p.visible}
              onChange={(e) => update("visible", e.target.checked)}
            />
            Show my anonymous card in {apartment ? "Apartment" : "Hostel"}{" "}
            Discover
          </label>
          <p className="hint">
            When hidden, only accepted connections can see your profile. Keep
            contact details and your exact room number private.
          </p>
          {d.me && (
            <button type="button" onClick={() => open("Privacy & account")}>
              <ShieldCheck />
              Privacy & account
            </button>
          )}
        </>
      )}
      {apartment && prefs && (
        <ApartmentFields
          {...{ ctx, gallery, setGallery, busy, setBusy, setFlat }}
          f={p.flat}
        />
      )}
      {!apartment && (prefs || mode === "My hostel listing") && (
        <>
          <div className="fields">
            <Select
              title="Hostel block"
              options={blocks}
              value={p.block}
              set={(v) => update("block", v)}
            />
            <Select
              title="Room type"
              value={p.room}
              options={rooms}
              set={(v) => update("room", v)}
            />
          </div>
        </>
      )}
      {mode === "My hostel listing" && (
        <>
          <label className="field">
            Vacancy details
            <textarea
              maxLength="240"
              placeholder="How many bunks are available? What should a roommate know?"
              value={p.listing}
              onChange={(e) => update("listing", e.target.value)}
            />
          </label>
          <p className="hint">
            Others see only that a bunk is available until you connect. Clear
            this text and save to remove the listing. Hostel details update
            across your profile. Listings are student posts and do not reserve a
            room.
          </p>
          {!p.visible && (
            <p>Your listing is hidden while your profile is private.</p>
          )}
        </>
      )}
      {prefs && (
        <>
          <h3>Lifestyle & deal breakers</h3>
          <p className="hint">
            Choose your own habits. Tick “Required” to only match with people
            who give the same answer. Monthly spending excludes{" "}
            {apartment ? "rent" : "hostel fees"}.
          </p>
          {factors.map(([name, w, opts], i) => (
            <div className="preference" key={name}>
              <div className="line between">
                <strong>
                  {name} <small>· {w}%</small>
                </strong>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.hard.includes(i)}
                    onChange={(e) =>
                      update(
                        "hard",
                        e.target.checked
                          ? [...p.hard, i]
                          : p.hard.filter((j) => i !== j),
                      )
                    }
                  />
                  Required
                </label>
              </div>
              <div className="line wrap">
                {opts.map((o, j) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={p.prefs[i] === j}
                    className={p.prefs[i] === j ? "active" : ""}
                    onClick={() =>
                      update(
                        "prefs",
                        p.prefs.map((v, k) => (k === i ? j : v)),
                      )
                    }
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
      {apartment && prefs && (
        <label className="field">
          Additional roommate requirements
          <textarea
            value={p.flat.wants}
            maxLength={320}
            placeholder="I’d love to share cooking and keep the living room quiet after dinner."
            onChange={(e) => setFlat({ wants: e.target.value })}
          />
          <span className="hint">
            Visible before connecting. Leave out names, addresses, phone
            numbers, links and social handles.
          </span>
        </label>
      )}
      <div className="formFoot">
        <button disabled={busy} className="primary">
          <Check />
          {d.me ? "Save changes" : "Create profile"}
        </button>
      </div>
    </form>
  );
}
export function Filters({ ctx }) {
  const { filters, setFilters, close, d } = ctx;
  const [f, set] = useState(filters);
  const apartment = ctx.portal === "apartment";
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.high && f.low && +f.low > +f.high)
          return ctx.toast("Maximum rent must be at least the minimum.");
        setFilters(f);
        close();
      }}
    >
      <p className="hint">
        {apartment
          ? "Rent filters use the monthly rent per person, or the maximum budget for people searching together. Prices and locality don’t affect your match score."
          : "Only hostel profiles are shown. Branch filters include students who shared it with you."}
      </p>
      <div className="fields">
        {apartment && (
          <FlatFilters
            f={f}
            set={set}
            people={d.people}
            localities={ctx.directory.areas}
          />
        )}
        {[
          [
            "Branch",
            "branch",
            d.paged
              ? programs
              : [
                  ...new Set(
                    d.people
                      .filter((p) => portalOf(p) === ctx.portal)
                      .map((p) => p.branch)
                      .filter(Boolean),
                  ),
                ].sort(),
          ],
          ["Year", "year", years],
          ["Gender", "gender", genders],
          ...(apartment
            ? []
            : [
                ["Block", "block", blocks],
                ["Room type", "room", rooms],
              ]),
          ["Cooling", 9, factors[9][2]],
          ["Sleep", 0, factors[0][2]],
          ["Smoking", 2, factors[2][2]],
          ["Monthly spending", 5, factors[5][2]],
          ["Food", 4, factors[4][2]],
        ].map(([t, k, opts]) => (
          <Select
            key={k}
            title={t}
            options={opts}
            value={f[k] || ""}
            empty="Any"
            set={(v) => set({ ...f, [k]: v })}
          />
        ))}
      </div>
      <label className="field">
        Minimum compatibility · {f.min || 0}%
        <input
          type="range"
          min="0"
          max="100"
          value={f.min || 0}
          onChange={(e) => set({ ...f, min: +e.target.value })}
        />
      </label>
      <div className="actions">
        <button type="button" onClick={() => set({})}>
          Reset
        </button>
        <button className="primary">Apply filters</button>
      </div>
    </form>
  );
}
export function Agreement({ me, people }) {
  const [names, set] = useState(
    [me.name, ...people.map((p) => p.name)].join(", "),
  );
  const [rules, change] = useState({
    "Quiet hours": "10 pm to 7 am. Use headphones and take calls outside.",
    Chores: "Alternate sweeping and bin duty each week.",
    Expenses:
      "Agree before buying shared items. Split equally and settle every Sunday.",
    Visitors: "Ask before inviting anyone. Follow house rules.",
  });
  return (
    <>
      <p className="hint">
        A shared checklist for your room. Edit the draft together and save a
        copy locally.
      </p>
      <label className="field">
        Roommates
        <input value={names} onChange={(e) => set(e.target.value)} />
      </label>
      {Object.entries(rules).map(([k, v]) => (
        <label className="field" key={k}>
          {k}
          <textarea
            value={v}
            onChange={(e) => change({ ...rules, [k]: e.target.value })}
          />
        </label>
      ))}
      <button
        className="primary"
        onClick={() => {
          const a = document.createElement("a");
          a.download = "BunkBuddy-agreement.txt";
          a.href = URL.createObjectURL(
            new Blob(
              [
                [
                  "BunkBuddy · MIT Manipal",
                  "Roommate agreement",
                  new Date().toLocaleDateString("en-IN"),
                  names,
                  ...Object.entries(rules).map((pair) => pair.join("\n")),
                  "Signatures\n" +
                    names
                      .split(",")
                      .map((n) => n.trim() + " ___________________")
                      .join("\n"),
                ].join("\n\n"),
              ],
              { type: "text/plain;charset=utf-8" },
            ),
          );
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }}
      >
        Download agreement
      </button>
    </>
  );
}
