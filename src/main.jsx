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
  Building2,
} from "lucide-react";
import { Home, Switch, titles } from "./home";
import { db, portalRpc, emailEnabled } from "./api";
import { directoryCache } from "./directory";
import { eligible } from "./matching";
import { demoAction, startDemo, restoreDemo } from "./demo";
import { Logo, Avatar, Modal } from "./ui";
import { Editor, Agreement, Filters } from "./forms";
import { Discover, Profile, Group, Compare } from "./discover";
import { Admin, AccountModal, Messages, Connections } from "./social";
import "./style.css";
import livingRoom from "./sample-0.webp";
import bedroom from "./sample-1.webp";
import kitchen from "./sample-2.webp";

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
function loadDemo(portal) {
  const saved = read(key, null);
  if (!saved) return restoreDemo(startDemo(), portal);
  // Upgrade older fictional snapshots so saved searches and pending requests use masks.
  const next = restoreDemo(saved, portal);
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
function Access({ enter, session, error, refresh, leave, portal, choose }) {
  const [msg, status] = useState(""),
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
      const { error } = await db.auth.signInWithPassword(credentials);
      if (error) throw error;
    } catch (ex) {
      status(ex.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        titles[portal] +
        (portal === "hostel" ? " · On Campus" : " · Off Campus")
      }
      close={() => choose(null)}
    >
      <div className={"scene is-" + portal} />
      {session ? (
        <>
          <p>
            {error ||
              "We couldn’t open this account. Sign out and choose a personal @gmail.com address with Google."}
          </p>
          <small>{session.user.email}</small>
          <button onClick={refresh}>Check access</button>
          <button onClick={() => leave(false)}>Sign out</button>
          {!error?.includes("Apartment setup") && (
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
          )}
        </>
      ) : (
        <>
          <p>
            Anyone with a Gmail account can join. BunkBuddy doesn’t verify MIT
            Manipal enrollment.
          </p>
          <button
            className="primary"
            onClick={async () => {
              try {
                sessionStorage.setItem("bb.return", portal);
              } catch {}
              const { error } = await db.auth.signInWithOAuth({
                provider: "google",
                options: {
                  redirectTo: location.origin,
                  queryParams: { prompt: "select_account" },
                },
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
                  autoComplete="current-password"
                />
              </label>
              <button disabled={busy}>Sign in</button>
            </form>
          )}
          {(msg || error) && <p role="status">{msg || error}</p>}
        </>
      )}
      <button onClick={() => enter(portal)}>
        Explore demo <ArrowRight />
      </button>
    </Modal>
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
function route() {
  const params = new URLSearchParams(location.search);
  let portal = params.get("portal");
  if (!["hostel", "apartment"].includes(portal)) portal = null;
  return { portal, demo: !db || params.has("demo") };
}
function App() {
  const [r, setRoute] = useState(route);
  function navigate(portal, demo = r.demo, replace = false) {
    const query = new URLSearchParams();
    if (demo && db) query.set("demo", "");
    if (portal) query.set("portal", portal);
    const url =
      location.pathname +
      (query.size ? "?" + query.toString().replace("demo=", "demo") : "");
    history[replace ? "replaceState" : "pushState"](null, "", url);
    setRoute({ portal, demo: demo || !db });
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const back = () => setRoute(route());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  return (
    <Workspace key={String(r.demo) + r.portal} {...r} navigate={navigate} />
  );
}
function Workspace({ demo, portal, navigate }) {
  const choose = (k) => navigate(k);
  const snapshot = useRef(null);
  const needsFullRead = useRef(false);
  const [directory, setDirectory] = useState(directoryCache);
  const rpc = (type, id, value) =>
    portalRpc(portal, type, id, value, !!snapshot.current?.paged);
  const [session, sessionSet] = useState(null),
    [d, update] = useState(() => (demo && portal ? loadDemo(portal) : null));
  const [loading, load] = useState(!!db && !demo),
    [error, fail] = useState(""),
    [dark, theme] = useState(() => read("bb.theme", false));
  const [page, pageSet] = useState("Discover"),
    [modal, show] = useState(null),
    [menu, drop] = useState(false),
    [filters, setFilters] = useState({}),
    [selected, pick] = useState(null);
  const [chosen, setChosen] = useState([]),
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
      show({
        title,
        p: p?.id && title !== "Suspend account" ? { id: p.id } : p,
      });
  };
  const find = (id) =>
    d.people.find((p) => p.id === id) || directory.cards.get(id);
  function reset() {
    snapshot.current = null;
    needsFullRead.current = false;
    setDirectory(directoryCache());
    close();
    drop(false);
    pageSet("Discover");
    setChosen([]);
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
      setChosen(chosen.filter((x) => x !== id));
      return;
    }
    if (chosen.length >= 3) return toast("Compare up to three profiles.");
    setChosen([...chosen, id]);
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
      if (s && !portal) {
        let dest;
        try {
          dest = sessionStorage.getItem("bb.return");
          sessionStorage.removeItem("bb.return");
        } catch {}
        if (["hostel", "apartment"].includes(dest)) {
          navigate(dest, false, true);
          return;
        }
      }
      if (s?.user.id !== currentId.current) fail("");
      sessionSet(s);
      if (s && currentId.current !== s.user.id) {
        seq.current++;
        update(null);
        reset();
        load(Boolean(portal));
      }
      if (!portal) load(false);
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
  async function refresh(activity = false) {
    if (!portal || !session || demo || currentId.current !== session.user.id)
      return;
    const n = ++seq.current;
    try {
      const base = snapshot.current;
      if (activity !== true) needsFullRead.current = true;
      const data =
        !needsFullRead.current && base?.paged && base.me
          ? await rpc("activity", null, { version: base.version })
          : await rpc();
      if (n === seq.current) {
        needsFullRead.current = false;
        if (data.partial) {
          snapshot.current = {
            ...snapshot.current,
            revision: data.revision,
            chats: data.chats,
            events: data.events,
          };
          update(snapshot.current);
          return;
        }
        if (!data.allowed) reset();
        else {
          snapshot.current = data;
          // Do not preserve cached cards across a change to relationship permissions.
          if (base?.version !== data.version) setChosen([]);
          if (data.paged)
            setDirectory((old) => {
              const next = directoryCache();
              if (
                base?.me &&
                base.me.id === data.me?.id &&
                data.version === base.version
              )
                next.cards = new Map(old.cards);
              return next;
            });
        }
        update(data.allowed ? data : null);
        fail(
          data.suspended
            ? "This account has been suspended. Contact the BunkBuddy moderator if you think this is a mistake."
            : "",
        );
      }
    } catch (e) {
      if (n === seq.current) {
        update(null);
        reset();
        fail(e.message);
        if (!e.message?.includes("Apartment setup"))
          toast("Could not sync. Check your connection.");
      }
    } finally {
      if (n === seq.current) load(false);
    }
  }
  useEffect(() => {
    if (!portal || !session || demo || currentId.current !== session.user.id)
      return;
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
      if (
        !error &&
        data &&
        (snapshot.current?.revision ?? revision) !== data.revision
      ) {
        revision = data.revision;
        refresh(true);
      }
    }, 60000);
    function resume() {
      if (!document.hidden) refresh();
    }
    document.addEventListener("visibilitychange", resume);
    let pending;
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
        () => {
          clearTimeout(pending);
          pending = setTimeout(() => refresh(true), 150);
        },
      )
      .subscribe();
    return () => {
      seq.current++;
      clearInterval(interval);
      clearTimeout(pending);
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
        const owner = currentId.current;
        await rpc(type, id, value);
        if (owner !== currentId.current) return false;
        if (d.paged && type === "save" && snapshot.current?.me) {
          const state = snapshot.current;
          const saved = value
            ? [...new Set([...state.saved, id])]
            : state.saved.filter((x) => x !== id);
          snapshot.current = { ...state, saved };
          update(snapshot.current);
          directory.pages.clear();
          if (page === "Saved") setDirectory(directoryCache());
        } else if (d.paged && type === "seen" && snapshot.current?.me) {
          snapshot.current = { ...snapshot.current, seen: Date.now() };
          update(snapshot.current);
        } else await refresh(type === "message");
      }
      if (type === "block" || type === "disconnect")
        setChosen(chosen.filter((item) => item !== id));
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
          const fresh = restoreDemo(startDemo(), portal);
          save(key, fresh);
          update(fresh);
        } else {
          navigate(null, false, true);
        }
      } else {
        if (remove) await rpc("delete");
        await db.auth.signOut({ scope: "local" });
        sessionSet(null);
        navigate(null, false, true);
        update(null);
      }
      reset();
    } catch (e) {
      toast(e.message);
    }
  }
  function enter(k) {
    navigate(k, true);
  }
  const home = (
    <Home
      {...{ choose, dark, theme, demo, enter, session, leave }}
      offline={!db}
    />
  );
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
  if (!portal) return home;
  if (!d)
    return (
      <>
        {home}
        <Access
          {...{ enter, session, error, refresh, leave, portal, choose }}
        />
        {alert}
      </>
    );
  const ctx = {
    directory,
    rpc,
    portal,
    getPhotos: async (id) => {
      if (!demo) return rpc("gallery", id);
      if (!id) return d.gallery || [];
      return id === "d13" &&
        d.origins[id] === "apartment" &&
        d.links[id] === "connected"
        ? [livingRoom, bedroom, kitchen]
        : [];
    },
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
          <Switch portal={portal} choose={choose} />
          <button onClick={() => leave()}>Sign out</button>
        </div>
        <h2>Create your {titles[portal].toLowerCase()} profile</h2>
        <Editor ctx={ctx} />
        {alert}
      </main>
    );
  const unseen = d.events.some(
    (v) => v.at > d.seen && !d.blocked.includes(v.id),
  );
  const title = modal?.title;
  const p =
    modal?.p?.id && title !== "Suspend account" ? find(modal.p.id) : modal?.p;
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
          <div className="line brandGroup">
            <button
              className="brand"
              aria-label="BunkBuddy home"
              onClick={() => choose(null)}
            >
              <Logo />
              {demo && <span className="demoMark">Demo</span>}
            </button>
            <Switch portal={portal} choose={choose} />
          </div>
          <nav>
            {Object.entries(pages)
              .filter(([k]) => portal === "hostel" || k !== "Hostels")
              .map(([name, Icon]) => (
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
                    ...(portal === "hostel"
                      ? [[Building2, "My hostel listing"]]
                      : []),
                    [ArrowLeftRight, "Switch portal", () => choose(null)],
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
              setChosen([]);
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
