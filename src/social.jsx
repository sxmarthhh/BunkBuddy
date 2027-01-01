import { portalOf } from "./apartment.js";
import { aliasFor } from "./privacy.js";
import React, { useState, useEffect, useRef } from "react";
import { Avatar, Empty, Connect, Match } from "./ui";
import {
  ChevronRight,
  LockKeyhole,
  ShieldCheck,
  Send,
  ChevronLeft,
  Users,
  FileText,
  Trash2,
} from "lucide-react";
export function Connections({ ctx }) {
  const { d, open, act } = ctx;
  const [tab, set] = useState(
    Object.values(d.links).includes("incoming") ? "Requests" : "Connected",
  );
  const tabs = {
    Requests: "incoming",
    Connected: "connected",
    Sent: "outgoing",
  };
  const list = (t) => d.people.filter((p) => d.links[p.id] === tabs[t]);
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Connections</h1>
          <p>
            Pending requests are anonymous. Accept to share profiles and chat.
          </p>
        </div>
        <div className="line wrap">
          <button onClick={() => open("Roommate agreement", [])}>
            <FileText />
            Agreement
          </button>
          <button className="primary" onClick={() => open("Group matches")}>
            <Users />
            Group matches
          </button>
        </div>
      </div>
      <div className="tabs">
        {Object.keys(tabs).map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => set(t)}
          >
            {t} · {list(t).length}
          </button>
        ))}
      </div>
      <div className="stack">
        {list(tab).map((p) => (
          <div className="panel between line wrap" key={p.id}>
            <button className="personRow" onClick={() => open("Profile", p)}>
              <Avatar person={p} size={50} />
              <span>
                {p.name}
                <small>
                  {p.gender} · {p.year} ·{" "}
                  {p.flat ? "Apartment · " + p.flat.area : p.block}
                </small>
              </span>
            </button>
            <div className="line">
              {portalOf(p) === ctx.portal && <Match p={p} me={d.me} />}
              {tab === "Requests" && (
                <button
                  onClick={() =>
                    act("disconnect", p.id, null, "Request declined")
                  }
                >
                  Decline
                </button>
              )}
              {tab === "Sent" ? (
                <button
                  onClick={() =>
                    act("disconnect", p.id, null, "Request cancelled")
                  }
                >
                  Cancel request
                </button>
              ) : (
                <Connect ctx={ctx} p={p} />
              )}
            </div>
          </div>
        ))}
        {!list(tab).length && (
          <Empty title="Nothing here yet">
            <button onClick={() => ctx.go("Discover")}>
              Discover roommates
            </button>
          </Empty>
        )}
      </div>
    </>
  );
}
export function Messages({ ctx, selected, pick }) {
  const { d, open, act } = ctx;
  const list = d.people.filter((p) => d.links[p.id] === "connected");
  const who = list.find((p) => p.id === selected) || list[0];
  const [draft, set] = useState("");
  const end = useRef();
  const preview = d.chats[who?.id] || [];
  const latest = preview.at(-1)?.id;
  const [thread, showThread] = useState(null);
  const [again, retry] = useState(0);
  const history = useRef(null);
  const peer = who?.id;
  const current =
    thread?.peer === peer && thread?.version === d.version ? thread : null;
  const items = d.paged ? current?.rows || [] : preview;
  useEffect(() => {
    if (!d.paged || !peer) {
      history.current = null;
      showThread(null);
      return;
    }
    let active = true;
    const before =
      history.current?.peer === peer && history.current?.version === d.version
        ? history.current.rows
        : [];
    const after = before.at(-1)?.id;
    ctx
      .rpc("thread", peer, { after: after || "0" })
      .then((rows) => {
        if (!active) return;
        const next = {
          peer,
          version: d.version,
          rows: [...before, ...rows].slice(-100),
        };
        history.current = next;
        showThread(next);
      })
      .catch((err) => {
        if (active) {
          history.current = null;
          showThread({
            peer,
            version: d.version,
            rows: [],
            error: err.message,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [d.paged, peer, latest, again, d.version]);

  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [items.length, items.at(-1)?.id, who?.id]);
  useEffect(() => set(""), [who?.id]);
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Messages</h1>
          <p>
            {ctx.demo
              ? "Demo conversations stay on this device."
              : "Only accepted connections can send you messages."}
          </p>
        </div>
      </div>
      {!who ? (
        <Empty title="No conversations yet">
          <button onClick={() => ctx.go("Connections")}>
            View connections
          </button>
        </Empty>
      ) : (
        <section className={"inbox " + (selected ? "reading" : "")}>
          <aside>
            {list.map((p) => (
              <button
                key={p.id}
                className={"personRow " + (who === p ? "active" : "")}
                onClick={() => pick(p.id)}
              >
                <Avatar person={p} />
                <span>
                  {p.name}
                  <small>
                    {d.chats[p.id]?.at(-1)?.text || "Start chatting"}
                  </small>
                </span>
              </button>
            ))}
          </aside>
          <div className="conversation">
            <div className="line chatHead">
              <button
                className="icon mobile"
                onClick={() => pick(null)}
                aria-label="Conversations"
              >
                <ChevronLeft />
              </button>
              <button
                className="personRow"
                onClick={() => open("Profile", who)}
              >
                <Avatar person={who} />
                {who.name}
                <ChevronRight />
              </button>
            </div>
            <div className="history" ref={end}>
              {d.paged && !current ? (
                <p role="status">Loading messages…</p>
              ) : current?.error ? (
                <p role="alert">
                  {current.error}{" "}
                  <button onClick={() => retry((x) => x + 1)}>Retry</button>
                </p>
              ) : (
                !items.length && (
                  <p className="hint">
                    Ask about room preferences or study routines.
                  </p>
                )
              )}
              {items.map((item, i) => (
                <div key={i} className={"bubble " + (item.mine ? "mine" : "")}>
                  {item.text}
                  <small>
                    {new Date(item.at).toLocaleString("en-IN", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                </div>
              ))}
            </div>
            <form
              className="line send"
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  draft.trim() &&
                  (await act("message", who.id, draft.trim()))
                )
                  set("");
              }}
            >
              <input
                maxLength={1500}
                aria-label="Message"
                placeholder="Write a message…"
                value={draft}
                onChange={(e) => set(e.target.value)}
              />
              <button
                className="primary"
                disabled={!draft.trim()}
                aria-label="Send message"
              >
                <Send />
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
export function Admin({ ctx }) {
  const { d, act, demo, open } = ctx;
  const [email, set] = useState("");
  const suspended = d.suspendedProfiles || [];
  return (
    <>
      <p className="note">
        {demo
          ? "Demo admin · Reports stay on this device."
          : "Gmail users can join automatically. Suspend a reported account by its alias or use the exact sign-in email below."}
      </p>
      {!demo && (
        <>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              open("Suspend account", { email: email.trim() });
            }}
          >
            <label className="field">
              Sign-in email
              <input
                required
                type="email"
                autoComplete="off"
                placeholder="Email used for sign-in"
                value={email}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <div className="line wrap">
              <button className="danger" disabled={!email.trim()}>
                Suspend account
              </button>
              <button
                type="button"
                disabled={!email.trim()}
                onClick={async () => {
                  if (
                    await act(
                      "restore",
                      null,
                      email.trim(),
                      "Suspension lifted",
                    )
                  )
                    set("");
                }}
              >
                Restore access
              </button>
            </div>
          </form>
          <h3>Suspended profiles · {suspended.length}</h3>
          {suspended.map((id) => (
            <div className="line between" key={id}>
              <span>{aliasFor(id)}</span>
              <button
                onClick={() => act("restore", id, null, "Suspension lifted")}
              >
                Restore access
              </button>
            </div>
          ))}
        </>
      )}
      <h3>Open reports · {d.reports.length}</h3>
      {d.reports.map((r) => (
        <div className="panel stack" key={r.key}>
          <strong>{aliasFor(r.id)}</strong>
          <p>{r.reason}</p>
          <div className="line">
            <button
              onClick={() => act("resolve", r.key, null, "Report resolved")}
            >
              Resolve
            </button>
            {!demo && !suspended.includes(r.id) && (
              <button
                className="danger"
                onClick={() =>
                  ctx.open("Suspend account", {
                    id: r.id,
                    name: aliasFor(r.id),
                  })
                }
              >
                Suspend account
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
export function AccountModal({ ctx, title, p }) {
  const { d, act, demo, close, open, leave, find } = ctx;
  const [reason, set] = useState("");
  async function run(type, id, value, msg) {
    if (await act(type, id, value, msg)) close();
  }
  switch (title) {
    case "Send request":
    case "Accept request": {
      const accepting = title === "Accept request";
      if (accepting ? d.links[p.id] !== "incoming" : d.links[p.id])
        return (
          <p>
            This request has changed. Check Connections for its current status.
          </p>
        );
      const confirm = async () => {
        const result = await act(
          accepting ? "accept" : "request",
          p.id,
          null,
          accepting
            ? "Connected · Profiles unlocked"
            : "Request sent to " + p.name,
        );
        if (result) accepting ? open("Profile", p) : close();
      };
      return (
        <>
          <div className="line">
            <Avatar person={p} size={58} />
            <div>
              <h3>{p.name}</h3>
              <p>
                {p.gender} · {p.year} ·{" "}
                {p.flat ? "Apartment · " + p.flat.area : p.block}
              </p>
            </div>
          </div>
          <div className="privacyNote">
            {accepting ? <ShieldCheck size={21} /> : <LockKeyhole size={20} />}
            <div>
              <strong>
                {accepting
                  ? "Accepting reveals both profiles"
                  : "Your request stays anonymous"}
              </strong>
              <p>
                {accepting
                  ? "You’ll both see"
                  : "Only if they accept, you’ll both see"}{" "}
                each other’s name, profile photo, branch, bio and{" "}
                {p.flat
                  ? "any apartment name and property photos"
                  : "vacancy notes"}{" "}
                for this {p.flat ? "apartment" : "hostel"} profile. You can then
                message each other. Your sign-in email stays private.
              </p>
            </div>
          </div>
          <p className="hint">
            BunkBuddy doesn’t verify student status. Disconnecting hides
            profiles again, but can’t erase what someone has already seen or
            saved.
          </p>
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button className="primary" onClick={confirm}>
              {accepting ? "Accept & reveal" : "Send request"}
            </button>
          </div>
        </>
      );
    }
    case "Notifications":
      return (
        <>
          {!d.events.length && <Empty title="All caught up" />}
          {d.events.map((v, i) => {
            const person = find(v.id);
            if (!person || d.blocked.includes(v.id)) return null;
            return (
              <button
                className="personRow"
                key={i}
                onClick={() =>
                  v.text === "sent you a message" &&
                  d.links[v.id] === "connected"
                    ? ctx.chat(person)
                    : open("Profile", person)
                }
              >
                <Avatar person={person} />
                <span>
                  {person.name} {v.text}
                  <small>{new Date(v.at).toLocaleString("en-IN")}</small>
                </span>
                <ChevronRight />
              </button>
            );
          })}
        </>
      );
    case "Privacy & account":
      return (
        <>
          <p className="note">
            {demo
              ? "Fictional profiles. Changes are saved in this browser. Avoid entering personal information in the demo."
              : "Anyone with Gmail can join. When visible, your card shows an alias, gender, year, room preferences, vacancy status and habits. Sharing your branch is optional. Apartment preferences, costs, locality and written requirements are visible before connecting. Only accepted connections see your full profile from the portal where you connected. Chats and blocks are shared across portals. Your sign-in email stays off profiles. A suspension can retain your email even after account deletion."}
          </p>
          <button onClick={() => open("My profile")}>
            Edit profile & visibility
          </button>
          <h3>Blocked students</h3>
          {!d.blocked.length ? (
            <p className="hint">No one is blocked.</p>
          ) : (
            d.blocked.map((id, i) => (
              <div key={id} className="line between">
                {aliasFor(id)}
                <button
                  onClick={() => act("unblock", id, null, "Student unblocked")}
                >
                  Unblock
                </button>
              </div>
            ))
          )}
          <button
            className="danger"
            onClick={() => open(demo ? "Reset demo" : "Delete account")}
          >
            <Trash2 />
            {demo ? "Reset demo" : "Delete account"}
          </button>
        </>
      );
    case "Report profile":
      return (
        <>
          <p>
            Tell the moderator what happened with {p.name}.{" "}
            {demo ? "Demo reports are local only." : ""}
          </p>
          <textarea
            maxLength={500}
            value={reason}
            placeholder="Reason for reporting"
            onChange={(e) => set(e.target.value)}
          />
          <button
            className="primary"
            disabled={!reason.trim()}
            onClick={() =>
              run("report", p.id, reason.trim(), "Report recorded")
            }
          >
            Submit report
          </button>
        </>
      );
    case "Disconnect":
    case "Block student":
      return (
        <>
          <p>
            This removes the conversation and connection with {p.name}.{" "}
            {title === "Block student"
              ? "You will also stop seeing one another."
              : ""}
          </p>
          <button
            className="danger"
            onClick={() =>
              run(
                title === "Disconnect" ? "disconnect" : "block",
                p.id,
                null,
                "Updated connections",
              )
            }
          >
            {title}
          </button>
        </>
      );
    case "Reset demo":
    case "Delete account":
      return (
        <>
          <p>
            {demo
              ? "Reset all demo edits, chats and bookmarks on this device?"
              : "Permanently remove both profiles, property photos, login, chats, listings and connections? This cannot be undone."}
          </p>
          <button className="danger" onClick={() => leave(true)}>
            {title}
          </button>
        </>
      );
    case "Suspend account":
      return (
        <>
          <p>
            Suspend {p.email || p.name}? Their profile will be hidden and they
            won’t be able to use BunkBuddy until you restore access.
          </p>
          <button
            className="danger"
            onClick={() => run("suspend", p.id, p.email, "Account suspended")}
          >
            Suspend
          </button>
        </>
      );
  }
}
