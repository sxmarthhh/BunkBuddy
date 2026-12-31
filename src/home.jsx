import React from "react";
import {
  MapPin,
  ArrowRight,
  Moon,
  Sun,
  LockKeyhole,
  ChevronDown,
  House,
  Building2,
} from "lucide-react";
import { Logo } from "./ui";
export const titles = { hostel: "Hostel", apartment: "Apartment" };
export function Switch({ portal, choose }) {
  const Icon = portal === "hostel" ? Building2 : House;
  return (
    <button
      className="portalSwitch"
      aria-label={"Switch portal · " + titles[portal]}
      onClick={() => choose(null)}
    >
      <Icon />
      {titles[portal]}
      <ChevronDown />
    </button>
  );
}
export function Home({
  choose,
  dark,
  theme,
  demo,
  enter,
  session,
  leave,
  offline,
}) {
  return (
    <>
      <header>
        <div className="container bar homeBar">
          <Logo />
          <div className="line">
            <button
              className="icon"
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {offline ? (
              <span className="demoMark">Demo</span>
            ) : demo || session ? (
              <button onClick={() => leave()}>
                {demo ? "Exit demo" : "Sign out"}
              </button>
            ) : (
              <button className="demoAction" onClick={() => enter(null)}>
                Explore demo <ArrowRight />
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="container portalHome">
        <div className="place">
          <MapPin size={17} />
          {demo ? "Demo · Fictional profiles" : "MIT Manipal"}
        </div>
        <h1>
          Where are you planning to{" "}
          <span>
            live?
            <svg viewBox="0 0 120 12" aria-hidden="true">
              <path
                d="M2 10 Q48 -5 117 8 Q119 11 114 11 Q57 6 4 12Z"
                fill="#f3b331"
              />
            </svg>
          </span>
        </h1>
        <p>Find someone who shares your habits, wherever you call home.</p>
        <div className="portalGrid">
          {Object.keys(titles).map((k) => (
            <button
              key={k}
              aria-label={
                titles[k] + (k === "hostel" ? " · On Campus" : " · Off Campus")
              }
              className={"portalCard is-" + k}
              onClick={() => choose(k)}
            >
              <span className="scene" />
              <span className="portalText">
                <span className="labelWrap">
                  <strong>{titles[k]}</strong>
                  <span>{k === "hostel" ? "On Campus" : "Off Campus"}</span>
                </span>
                <span className="portalDescription">
                  {k === "hostel"
                    ? "Find a roommate for your hostel block."
                    : "Share a flat or look for one together."}
                </span>
                <span className="roundArrow">
                  <ArrowRight />
                </span>
              </span>
            </button>
          ))}
        </div>
        <div className="portalNote">
          <LockKeyhole size={16} />
          <span>
            Names and profile photos stay hidden until you both connect.
          </span>
        </div>
        <footer>
          <span>BunkBuddy · Independent student project at MIT Manipal</span>
        </footer>
      </main>
    </>
  );
}
