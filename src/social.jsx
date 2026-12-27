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
                  {p.gender} · {p.year} · {p.block}
                </small>
              </span>
            </button>
            <div className="line">
              <Match p={p} me={d.me} />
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
  const items = d.chats[who?.id] || [];
  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [items.length, who?.id]);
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
              {!items.length && (
                <p className="hint">
                  Ask about room preferences or study routines.
                </p>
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
  const { d, act, demo, find } = ctx;
  const [email, set] = useState("");
  return (
    <>
      <p className="note">
        {demo
          ? "Demo admin · Reports stay on this device."
          : "Only approve students whose MIT Manipal affiliation you have independently checked."}
      </p>
      {!demo && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act("approve", null, email.trim(), "Email approved"))
              set("");
          }}
        >
          <label className="field">
            Verified student email
            <input
              required
              type="email"
              placeholder="Email used for sign-in"
              value={email}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button className="primary">Approve access</button>
          <button
            className="danger"
            type="button"
            disabled={!email.trim()}
            onClick={() => ctx.open("Revoke access", { email: email.trim() })}
          >
            Revoke this email
          </button>
          <p className="hint">
            For privacy, emails are never listed alongside student profiles. Use
            the exact email to manage access.
          </p>
        </form>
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
            {!demo && (
              <button
                className="danger"
                onClick={() =>
                  ctx.open("Revoke access", { id: r.id, name: aliasFor(r.id) })
                }
              >
                Revoke access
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
                {p.gender} · {p.year} · {p.block}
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
                each other’s name, profile photo, branch, bio and vacancy notes.
                You can then message each other. Your sign-in email stays
                private.
              </p>
            </div>
          </div>
          <p className="hint">
            Disconnecting hides profiles again, but can’t erase what someone has
            already seen or saved.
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
              : "Approved students see an alias, your chosen gender, year, room preferences and habits. Your branch is optional before connecting. Only accepted connections see your full profile. Your Google email is used for sign-in and moderator approval. It isn’t included in roommate profiles."}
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
              : "Permanently remove your profile, login, chats, listings and connections? This cannot be undone."}
          </p>
          <button className="danger" onClick={() => leave(true)}>
            {title}
          </button>
        </>
      );
    case "Revoke access":
      return (
        <>
          <p>
            Remove {p.email || p.name} from the approved list and hide their
            profile?
          </p>
          <button
            className="danger"
            onClick={() => run("revoke", p.id, p.email, "Access revoked")}
          >
            Revoke
          </button>
        </>
      );
  }
}
