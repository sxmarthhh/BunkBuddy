import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  Bookmark,
  Users,
  MessageCircle,
  Bell,
  ChevronDown,
  Moon,
  Sun,
  SlidersHorizontal,
  UserRound,
  ShieldCheck,
  LogOut,
  ArrowLeftRight,
  X,
  Shield,
  Info,
  ArrowRight,
  Sparkles,
  Building2,
  LockKeyhole,
} from "lucide-react";
import { db, rpc, emailEnabled } from "./api";
import { eligible } from "./matching";
import { demoAction, startDemo, restoreDemo } from "./demo";
import { Logo, Avatar, Modal } from "./ui";
import { Editor, Agreement, Filters } from "./forms";
import { Discover, Profile, Group, Compare, Hero } from "./discover";
import { Admin, AccountModal, Messages, Connections } from "./social";
import "./style.css";

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const key = "bunkbuddy.v1";
function loadDemo() {
  const saved = read(key, null);
  if (!saved) return startDemo();
  // Upgrade older fictional snapshots so saved searches and pending requests use masks.
  const next = restoreDemo(saved);
  save(key, next);
  return next;
}
const pages = {
  Discover: Compass,
  Saved: Bookmark,
  Connections: Users,
  Messages: MessageCircle,
  Hostels: Building2,
};
function Access({ enter, session, error, refresh, leave }) {
  const [create, signup] = useState(false),
    [msg, status] = useState(""),
    [busy, setBusy] = useState(false);
  async function login(e) {
    e.preventDefault();
    setBusy(true);
    status("");
    try {
      const form = new FormData(e.currentTarget);
      const credentials = {
        email: form.get("email").trim(),
        password: form.get("password"),
      };
      const { error } = create
        ? await db.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: location.origin },
          })
        : await db.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (create) status("Check your email for a confirmation link.");
    } catch (ex) {
      status(ex.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        <div className="container bar">
          <Logo />
          <button onClick={enter}>
            Explore demo
            <ArrowRight />
          </button>
        </div>
      </header>
      <main className="container">
        <Hero landing>
          <button className="primary" onClick={enter}>
            Explore demo
            <ArrowRight />
          </button>
        </Hero>
        <div className="landing">
          <section className="stack">
            <h2>Made for hostel life</h2>
            {[
              [
                Sparkles,
                "See what you have in common",
                "Compare ten habits, from sleep schedules to study routines.",
              ],
              [
                Users,
                "Find your people",
                "Save profiles, compare roommates or look for a group.",
              ],
              [
                LockKeyhole,
                "Connect by mutual choice",
                "Only an accepted request reveals names and photos and unlocks chat.",
              ],
            ].map(([Icon, t, body]) => (
              <div className="line feature" key={t}>
                <Icon />
                <div>
                  <h3>{t}</h3>
                  <p>{body}</p>
                </div>
              </div>
            ))}
          </section>
          <section className="panel stack">
            <h2>Student access</h2>
            {!db ? (
              <>
                <p>
                  This build runs entirely on your device with fictional
                  students. Live sign-in is not connected.
                </p>
                <button className="primary" onClick={enter}>
                  Open demo
                </button>
              </>
            ) : session ? (
              <>
                <p>
                  {error ||
                    "Access is limited to approved MIT Manipal students. Ask the campus moderator to verify your affiliation and approve your sign-in email."}
                </p>
                <small>{session.user.email}</small>
                <button onClick={refresh}>Check access</button>
                <button onClick={() => leave(false)}>Sign out</button>
                <button
                  className="plain danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Permanently delete this sign-in and any connected profile data?",
                      )
                    )
                      leave(true);
                  }}
                >
                  Delete account
                </button>
              </>
            ) : (
              <>
                <p>
                  Use the email approved by your MIT Manipal student moderator.
                </p>
                <button
                  onClick={async () => {
                    const { error } = await db.auth.signInWithOAuth({
                      provider: "google",
                      options: { redirectTo: location.origin },
                    });
                    if (error) status(error.message);
                  }}
                >
                  Continue with Google
                </button>
                {emailEnabled && (
                  <form onSubmit={login} className="stack">
                    <label className="field">
                      Email
                      <input
                        type="email"
                        required
                        name="email"
                        autoComplete="email"
                      />
                    </label>
                    <label className="field">
                      Password
                      <input
                        type="password"
                        name="password"
                        required
                        minLength="8"
                        autoComplete={
                          create ? "new-password" : "current-password"
                        }
                      />
                    </label>
                    <button disabled={busy} className="primary">
                      {create ? "Sign up" : "Sign in"}
                    </button>
                    <button
                      type="button"
                      className="plain"
                      onClick={() => signup(!create)}
                    >
                      {create
                        ? "I already have an account"
                        : "Create an account"}
                    </button>
                  </form>
                )}
                <p role="status">{msg || error}</p>
              </>
            )}
          </section>
        </div>
        <Footer />
      </main>
    </>
  );
}
function Footer({ demo }) {
  return (
    <footer>
      <span>BunkBuddy · Independent student project at MIT Manipal</span>
      {demo && <span>Demo mode · Fictional profiles</span>}
    </footer>
  );
}
function App() {
  const [demo, setDemo] = useState(!db || location.search === "?demo"),
    [session, sessionSet] = useState(null),
    [d, update] = useState(() =>
      !db || location.search === "?demo" ? loadDemo() : null,
    );
  const [loading, load] = useState(!!db && !demo),
    [error, fail] = useState(""),
    [dark, theme] = useState(() => read("bb.theme", false));
  const [page, pageSet] = useState("Discover"),
    [modal, show] = useState(null),
    [menu, drop] = useState(false),
    [filters, setFilters] = useState({}),
    [selected, pick] = useState(null);
  const [chosen, choose] = useState([]),
    [comparing, compare] = useState(false),
    [notice, say] = useState("");
  const currentId = useRef(null);
  const timer = useRef(),
    seq = useRef(0),
    busy = useRef(false),
    menuRef = useRef();
  const toast = (text) => {
    say(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 2800);
  };
  const close = () => show(null);
  const open = (title, p) => {
    drop(false);
    // Hold references, never snapshots of other students' personal data.
    if (title === "Roommate agreement")
      show({ title, ids: (p || []).map((person) => person.id) });
    else
      show({ title, p: p?.id && title !== "Revoke access" ? { id: p.id } : p });
  };
  const find = (id) => d.people.find((p) => p.id === id);
  function reset() {
    close();
    drop(false);
    pageSet("Discover");
    choose([]);
    compare(false);
    setFilters({});
    pick(null);
    say("");
    window.scrollTo(0, 0);
  }
  function go(name) {
    drop(false);
    close();
    pageSet(name);
    setFilters({});
    pick(null);
    window.scrollTo(0, 0);
  }
  function chat(p) {
    go("Messages");
    pick(p.id);
  }
  function toggle(id) {
    if (chosen.includes(id)) {
      choose(chosen.filter((x) => x !== id));
      return;
    }
    if (chosen.length >= 3) return toast("Compare up to three profiles.");
    choose([...chosen, id]);
    compare(true);
    close();
  }
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    save("bb.theme", dark);
  }, [dark]);
  useEffect(() => {
    function off(e) {
      if (!menuRef.current?.contains(e.target) || e.key === "Escape")
        drop(false);
    }
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", off);
    return () => {
      document.removeEventListener("pointerdown", off);
      document.removeEventListener("keydown", off);
    };
  }, []);
  useEffect(() => {
    if (!db || demo) return;
    const { data } = db.auth.onAuthStateChange((event, s) => {
      sessionSet(s);
      if (s && currentId.current !== s.user.id) {
        seq.current++;
        update(null);
        reset();
        load(true);
      }
      currentId.current = s?.user.id;
      if (!s) {
        seq.current++;
        update(null);
        load(false);
        reset();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [demo]);
  async function refresh() {
    if (!session || demo || currentId.current !== session.user.id) return;
    const n = ++seq.current;
    try {
      const data = await rpc();
      if (n === seq.current) {
        if (!data.allowed) reset();
        update(data.allowed ? data : null);
        fail("");
      }
    } catch (e) {
      if (n === seq.current) {
        update(null);
        reset();
        fail(e.message);
        toast("Could not sync. Check your connection.");
      }
    } finally {
      if (n === seq.current) load(false);
    }
  }
  useEffect(() => {
    if (!session || demo || currentId.current !== session.user.id) return;
    refresh();
    // Check the small per-user revision as a fallback if realtime is interrupted.
    let revision = null;
    const interval = setInterval(async () => {
      if (document.hidden) return;
      const { data, error } = await db
        .from("buddy_signal")
        .select("revision")
        .eq("id", session.user.id)
        .maybeSingle();
      if (!error && data && revision !== data.revision) {
        revision = data.revision;
        refresh();
      }
    }, 60000);
    function resume() {
      if (!document.hidden) refresh();
    }
    document.addEventListener("visibilitychange", resume);
    const channel = db
      .channel("changes-" + session.user.id)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "buddy_signal",
          filter: "id=eq." + session.user.id,
        },
        () => refresh(),
      )
      .subscribe();
    return () => {
      seq.current++;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
      db.removeChannel(channel);
    };
  }, [session, demo]);
  async function act(type, id = null, value = null, msg) {
    if (busy.current) return false;
    busy.current = true;
    try {
      if (demo) {
        if (type === "request" && !d.me.visible)
          throw Error("Make your profile visible to send requests.");
        if (type === "request" && !eligible(d.me, find(id)))
          throw Error("Required preferences differ.");
        const next = demoAction(d, type, id, value);
        update(next);
        if (!save(key, next)) msg = "Changes available for this tab only.";
      } else {
        await rpc(type, id, value);
        await refresh();
      }
      if (type === "block" || type === "disconnect")
        choose(chosen.filter((item) => item !== id));
      if (msg) toast(msg);
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    } finally {
      busy.current = false;
    }
  }
  async function leave(remove = false) {
    try {
      if (demo) {
        if (remove) {
          const fresh = startDemo();
          save(key, fresh);
          update(fresh);
        } else {
          setDemo(false);
          update(null);
        }
      } else {
        if (remove) await rpc("delete");
        await db.auth.signOut({ scope: "local" });
        sessionSet(null);
        update(null);
      }
      reset();
    } catch (e) {
      toast(e.message);
    }
  }
  function enter() {
    seq.current++;
    reset();
    update(loadDemo());
    setDemo(true);
    load(false);
  }
  const alert = notice ? (
    <div className="toast" role="status">
      {notice}
    </div>
  ) : null;
  if (loading)
    return (
      <div className="empty">
        <Logo />
        <p>Loading your matches…</p>
      </div>
    );
  if (!d)
    return (
      <>
        <Access {...{ enter, session, error, refresh, leave }} />
        {alert}
      </>
    );
  const ctx = {
    d,
    act,
    find,
    chat,
    go,
    open,
    close,
    toast,
    leave,
    demo,
    filters,
    setFilters,
    chosen,
    toggle,
    compare,
    comparing,
  };
  if (!d.me)
    return (
      <main className="onboard container">
        <div className="line between">
          <Logo />
          <button onClick={() => leave()}>Sign out</button>
        </div>
        <h2>Create your profile</h2>
        <Editor ctx={ctx} />
        {alert}
      </main>
    );
  const unseen = d.events.some(
    (v) => v.at > d.seen && !d.blocked.includes(v.id),
  );
  const title = modal?.title;
  const p =
    modal?.p?.id && title !== "Revoke access" ? find(modal.p.id) : modal?.p;
  function content() {
    if (modal.p && !p) return <p>Profile unavailable.</p>;
    switch (title) {
      case "Profile":
        return <Profile p={p} ctx={ctx} />;
      case "Filters":
        return <Filters ctx={ctx} />;
      case "Compare profiles":
        return <Compare ctx={ctx} />;
      case "Group matches":
        return <Group ctx={ctx} />;
      case "Roommate agreement": {
        const group = modal.ids
          .map(find)
          .filter((person) => person && !d.blocked.includes(person.id));
        return (
          <Agreement
            key={JSON.stringify(
              group.map((person) => [person.id, person.masked]),
            )}
            me={d.me}
            people={group}
          />
        );
      }
      case "My hostel listing":
      case "Edit preferences":
      case "My profile":
        return <Editor ctx={ctx} mode={title} />;
      case "Admin dashboard":
        return <Admin ctx={ctx} />;
      default:
        return <AccountModal ctx={ctx} title={title} p={p} />;
    }
  }
  return (
    <>
      <header>
        <div className="bar container">
          <button className="brand" onClick={() => go("Discover")}>
            <Logo />
            {demo && <span className="demoMark">Demo</span>}
          </button>
          <nav>
            {Object.entries(pages).map(([name, Icon]) => (
              <button
                key={name}
                className={page === name ? "current" : ""}
                aria-current={page === name ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="userbar">
            <button
              className="icon theme"
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon bell"
              aria-label="Notifications"
              onClick={() => {
                open("Notifications");
                if (unseen) act("seen");
              }}
            >
              <Bell />
              {unseen && <i />}
            </button>
            <div className="account" ref={menuRef}>
              <button
                className="avatarButton"
                aria-label="Account menu"
                aria-expanded={menu}
                onClick={() => drop(!menu)}
              >
                <Avatar person={d.me} size={39} />
                <ChevronDown size={16} />
              </button>
              {menu && (
                <div className="menu">
                  <div className="menuHead">
                    <strong>{d.me.name}</strong>
                    <small>
                      {demo ? "Demo mode · Fictional students" : "MIT Manipal"}
                    </small>
                  </div>
                  {[
                    [UserRound, "My profile"],
                    [SlidersHorizontal, "Edit preferences"],
                    [Shield, "Privacy & account"],
                    [
                      ArrowLeftRight,
                      "Compare profiles",
                      () => {
                        drop(false);
                        go("Discover");
                        compare(true);
                      },
                    ],
                    [Users, "Group matches"],
                    [Building2, "My hostel listing"],
                    [Info, "Roommate agreement"],
                    ...(d.admin ? [[ShieldCheck, "Admin dashboard"]] : []),
                    [
                      dark ? Sun : Moon,
                      dark ? "Light mode" : "Dark mode",
                      () => {
                        theme(!dark);
                        drop(false);
                      },
                    ],
                    [LogOut, demo ? "Exit demo" : "Sign out", () => leave()],
                  ].map(([Icon, t, fn]) => (
                    <button key={t} onClick={fn || (() => open(t))}>
                      <Icon />
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main className="container">
        {error && !demo && (
          <button onClick={refresh}>Sync failed · Retry</button>
        )}
        {page === "Connections" ? (
          <Connections ctx={ctx} />
        ) : page === "Messages" ? (
          <Messages ctx={ctx} selected={selected} pick={pick} />
        ) : (
          <Discover key={page} ctx={ctx} page={page} />
        )}
        <Footer demo={demo} />
      </main>
      {comparing && (
        <div className="tray">
          <strong>{chosen.length}/3 selected</strong>
          <button
            disabled={chosen.length < 2}
            onClick={() => open("Compare profiles")}
          >
            Compare
          </button>
          <button
            className="icon"
            aria-label="Stop comparing"
            onClick={() => {
              choose([]);
              compare(false);
            }}
          >
            <X />
          </button>
        </div>
      )}
      {modal ? (
        <Modal
          key={title}
          title={title === "Profile" && p?.masked ? "Anonymous match" : title}
          close={close}
          wide={title === "Compare profiles"}
        >
          {content()}
          {alert}
        </Modal>
      ) : (
        alert
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
