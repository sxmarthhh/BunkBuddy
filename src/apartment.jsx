import { Photo } from "./photo";
import React, { useState, useEffect } from "react";
import {
  Camera,
  LockKeyhole,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  areas,
  statuses,
  layouts,
  furnishings,
  bedrooms,
  mateCounts,
  costs,
  rupees,
} from "./apartment.js";
import { Select } from "./ui";

const moneyFields = Object.entries(costs);
async function compress(file) {
  if (
    file.size > 8000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Choose JPG, PNG or WebP files under 8 MB.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const [max, quality] of [
      [960, 0.78],
      [800, 0.68],
      [640, 0.62],
      [480, 0.52],
    ]) {
      const ratio = Math.min(1, max / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      canvas
        .getContext("2d")
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const raw = canvas.toDataURL("image/jpeg", quality);
      if (raw.length <= 120000) return raw;
    }
    throw Error("Try a smaller photo.");
  } finally {
    image.close();
  }
}
function Money({ title, value, set, required = false }) {
  return (
    <label className="field">
      {title} (₹)
      <input
        type="number"
        inputMode="numeric"
        min={required ? 1 : 0}
        max="9999999"
        required={required}
        value={value}
        placeholder={required ? "e.g. 12000" : "Optional"}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function ApartmentFields({
  ctx,
  f,
  setFlat,
  gallery,
  setGallery,
  setBusy,
  busy,
}) {
  const [other, custom] = useState(Boolean(f.area && !areas.includes(f.area)));
  const [failed, fail] = useState(false);
  const [retry, attempt] = useState(0);
  const have = f.status === statuses[0];
  const field = (k) => (v) => setFlat({ [k]: v });
  useEffect(() => {
    if (!ctx.d.me || gallery !== undefined) return;
    let live = true;
    ctx
      .getPhotos(null)
      .then((p) => {
        if (live) setGallery(p);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [retry]);
  async function upload(files) {
    if (!files.length) return;
    if (files.length + gallery.length > 3)
      return ctx.toast("Choose up to three photos in total.");
    setBusy(true);
    try {
      const batch = [];
      for (const file of files) batch.push(await compress(file));
      setGallery([...gallery, ...batch]);
    } catch (e) {
      ctx.toast(e.message || "Photo upload failed. Try a smaller file.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h3>Apartment preferences</h3>
      <div className="choiceSwitch">
        {statuses.map((s) => (
          <button
            type="button"
            key={s}
            disabled={busy}
            aria-pressed={s === f.status}
            className={s === f.status ? "active" : ""}
            onClick={() => field("status")(s)}
          >
            {s === statuses[0] ? "I have a flat" : "Let’s find one"}
          </button>
        ))}
      </div>
      <div className="fields">
        <Select
          title={have ? "Locality" : "Preferred locality"}
          required
          options={areas}
          empty="Choose a locality"
          value={other ? "Other" : f.area}
          set={(v) => {
            custom(v === "Other");
            field("area")(v === "Other" ? "" : v);
          }}
        />
        {other && (
          <label className="field">
            Custom locality
            <input
              required
              maxLength={48}
              placeholder="Area only"
              value={f.area}
              onChange={(e) => field("area")(e.target.value)}
            />
          </label>
        )}
        <Select
          title="Property type"
          options={layouts}
          value={f.bhk}
          set={field("bhk")}
        />
        <Select
          title="Bedroom"
          options={bedrooms}
          value={f.bedroom}
          set={field("bedroom")}
        />
        <Select
          title="Furnishing"
          options={furnishings}
          value={f.furnishing}
          set={field("furnishing")}
        />
        <Select
          title="Flatmates needed"
          options={mateCounts}
          value={f.mates}
          set={field("mates")}
        />
        <label className="field">
          Move-in date
          <input
            required
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            value={f.move}
            onChange={(e) => field("move")(e.target.value)}
          />
        </label>
        {have && (
          <Money
            title="Rent per person / month"
            required
            value={f.rent}
            set={field("rent")}
          />
        )}
        <Money
          title="Max budget / month"
          required={!have}
          value={f.budget}
          set={field("budget")}
        />
      </div>
      <details className="expenseEdit">
        <summary>Additional costs · optional</summary>
        <p className="hint">
          Enter your flatmate’s share. Deposit and brokerage are one-time
          payments. The others are monthly estimates.
        </p>
        <div className="fields">
          {moneyFields.map(([k, title]) => (
            <Money key={k} title={title} value={f[k]} set={field(k)} />
          ))}
        </div>
      </details>
      {have && (
        <>
          <div className="privateFlat stack">
            <strong className="line">
              <LockKeyhole size={17} />
              Shared after you connect
            </strong>
            <label className="field">
              Apartment name (optional)
              <input
                maxLength="80"
                value={f.building}
                onChange={(e) => field("building")(e.target.value)}
                placeholder="Building name only, no flat number"
              />
            </label>
            <div>
              <strong>Property photos</strong>
              <p className="hint">
                Up to three rooms or common areas. Avoid faces, documents, signs
                and door numbers. Photos are resized and re-encoded before
                saving.
              </p>
            </div>
            {gallery === undefined ? (
              failed ? (
                <button
                  type="button"
                  onClick={() => {
                    fail(false);
                    attempt(retry + 1);
                  }}
                >
                  Retry loading photos
                </button>
              ) : (
                <p>Loading photos…</p>
              )
            ) : (
              <div className="line wrap">
                {gallery.map((src, i) => (
                  <div className="photoTile" key={i}>
                    <Photo src={src} alt={"Room " + (i + 1)} />
                    <button
                      type="button"
                      aria-label={"Remove room photo " + (i + 1)}
                      disabled={busy}
                      onClick={() =>
                        setGallery(gallery.filter((_, j) => i !== j))
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                {gallery.length < 3 && (
                  <label className="button photoAdd">
                    <Camera size={18} />
                    {busy ? "Resizing…" : "Add photos"} · {gallery.length}/3
                    <input
                      type="file"
                      aria-label="Property photos"
                      disabled={busy}
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => {
                        upload(Array.from(e.target.files));
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {!have && ctx.d.me?.flat.status === statuses[0] && (
        <p className="note">
          Saving this change clears your existing apartment name, rent and
          photos.
        </p>
      )}
    </>
  );
}

export function FlatFilters({ f, set, people, localities = [] }) {
  const places = [
    ...new Set([
      ...areas.slice(0, -1),
      ...localities,
      ...people.filter((p) => p.flat).map((p) => p.flat.area),
    ]),
  ].sort();
  return (
    <>
      {[
        ["Housing status", "status", statuses],
        ["Locality", "area", places],
        ["Property type", "bhk", layouts],
        ["Bedroom", "bedroom", bedrooms],
        ["Furnishing", "furnishing", furnishings],
        ["Flatmates needed", "mates", mateCounts],
      ].map(([title, k, options]) => (
        <Select
          key={k}
          title={title}
          value={f[k] || ""}
          options={options}
          empty="Any"
          set={(v) => set({ ...f, [k]: v })}
        />
      ))}
      <Money
        title="Minimum rent"
        value={f.low || ""}
        set={(v) => set({ ...f, low: v })}
      />
      <Money
        title="Maximum rent"
        value={f.high || ""}
        set={(v) => set({ ...f, high: v })}
      />
      <label className="field">
        Move in by
        <input
          type="date"
          value={f.move || ""}
          onChange={(e) => set({ ...f, move: e.target.value })}
        />
      </label>
    </>
  );
}
function Photos({ ctx, id }) {
  const [items, set] = useState(null),
    [pos, choose] = useState(0);
  useEffect(() => {
    let live = true;
    ctx
      .getPhotos(id)
      .then((r) => {
        if (live) set(r);
      })
      .catch(() => {
        if (live) set(false);
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (items === false)
    return <p>Photos unavailable. Reopen the profile to try again.</p>;
  if (!items) return <small>Loading photos…</small>;
  if (!items.length) return null;
  return (
    <div className="flatGallery">
      <Photo alt={"Apartment photo " + (pos + 1)} src={items[pos]} />
      {items.length > 1 && (
        <div className="line between">
          <button
            className="icon"
            aria-label="Previous photo"
            onClick={() => choose((pos + items.length - 1) % items.length)}
          >
            <ChevronLeft />
          </button>
          <small>
            {pos + 1} / {items.length}
          </small>
          <button
            className="icon"
            aria-label="Next photo"
            onClick={() => choose((pos + 1) % items.length)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
export function FlatDetails({ p, ctx }) {
  const f = p.flat;
  const extra = moneyFields.filter(([k]) => f[k] !== "");
  return (
    <>
      {f.wants && (
        <div>
          <h3>What I’m looking for</h3>
          <p className="bio">{f.wants}</p>
        </div>
      )}
      {(extra.length > 0 || (f.rent && f.budget)) && (
        <div className="flatCosts">
          <strong>Per person</strong>
          {f.rent && f.budget && (
            <p>
              Maximum budget <b>{rupees(f.budget)}/mo</b>
            </p>
          )}
          {extra.map(([k, label]) => (
            <p key={k}>
              {label}
              <b>
                {rupees(f[k])}
                {["deposit", "brokerage"].includes(k) ? " once" : "/mo"}
              </b>
            </p>
          ))}
        </div>
      )}
      {!p.masked && f.status === "Have a flat" && (
        <>
          {f.building && (
            <p>
              <strong>{f.building}</strong>
            </p>
          )}
          <Photos key={p.id} ctx={ctx} id={p.id} />
        </>
      )}
    </>
  );
}
