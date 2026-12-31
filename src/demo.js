import { emptyFlat, areas, layouts, furnishings } from "./apartment.js";
import { defaultProfile, years, rooms } from "./matching.js";
import { privacyView } from "./privacy.js";
const seeds = [
  [
    "Aarav Sharma",
    "CSE",
    1,
    14,
    "2200021000",
    "Late-night coder, badminton regular and fan of a tidy desk. I use headphones after ten.",
  ],
  [
    "Ananya Rao",
    "ECE",
    1,
    13,
    "2201031010",
    "Into sketching, beach walks and early study sessions before exams. Happy to share a kettle.",
  ],
  [
    "Rohan Mehta",
    "IT",
    2,
    16,
    "1200021110",
    "I play guitar with headphones and spend most afternoons at the library.",
  ],
  [
    "Kabir Joshi",
    "Mech",
    1,
    15,
    "2100021110",
    "Football, Formula One and the occasional Sunday trek.",
  ],
  [
    "Isha Nair",
    "CSE",
    0,
    7,
    "0200021010",
    "Usually up early for a run. Looking for a quiet, organised space.",
  ],
  [
    "Dev Kapoor",
    "CCE",
    2,
    14,
    "2100120010",
    "Film club member who likes to keep things relaxed during the week.",
  ],
  [
    "Nisha Patel",
    "IT",
    1,
    13,
    "1100031010",
    "Love trying recipes and studying with friends.",
  ],
  [
    "Arjun Menon",
    "EEE",
    1,
    16,
    "2000221010",
    "I spend weekends exploring Udupi with my camera.",
  ],
  [
    "Aditya Shah",
    "CSE",
    3,
    15,
    "2201242110",
    "Into gaming and group study sessions.",
  ],
  [
    "Meera Iyer",
    "CSE",
    2,
    6,
    "0200000011",
    "I like reading, classical music and a quiet room at night.",
  ],
  [
    "Yash Verma",
    "ECE",
    0,
    17,
    "1010222121",
    "I am on the basketball team and enjoy meeting new people.",
  ],
  [
    "Diya Das",
    "Biotech",
    2,
    7,
    "1201121201",
    "Plant lover. Usually in the lab on weekdays.",
  ],
  [
    "Neel Roy",
    "IT",
    1,
    14,
    "2100021010",
    "Usually in the library or playing table tennis.",
  ],
  [
    "Tara Singh",
    "CCE",
    1,
    13,
    "2200031010",
    "I prefer a quiet room and a clean desk.",
  ],
  [
    "Kunal Jain",
    "CSE",
    1,
    14,
    "2200021010",
    "Looking for a roommate who enjoys coding and cricket.",
  ],
];
function fictionalPeople() {
  const people = seeds.map(([name, branch, year, block, answers, bio], i) => ({
    ...defaultProfile,
    name,
    branch,
    year: years[year],
    block: "Block " + block,
    bio,
    prefs: answers.split("").map(Number),
    id: "d" + i,
    portrait: i,
    gender: [1, 4, 6, 9, 11, 13].includes(i) ? "Woman" : "Man",
    room: rooms[[3, 6, 7, 11].includes(i) ? 1 : [8, 9, 10].includes(i) ? 2 : 0],
    listing:
      {
        0: "One bunk open. Looking for someone who likes a quiet study space.",
        4: "One spot available. Early risers welcome!",
        6: "Two spots open for a friendly trio.",
        7: "We need one more person to share a triple.",
      }[i] || "",
  }));
  return people;
}
const needs = [
  "I like to cook dinner at home and split groceries. Happy to share a weekly cleaning rota.",
  "Looking for someone who enjoys a quiet home and the occasional movie night.",
  "Let’s find a place within walking distance of campus. I prefer a separate desk for studying.",
  "I’d love a flat with good light and room for plants.",
  "An early riser who likes keeping shared spaces clean.",
  "We could share cooking duties and take turns buying groceries.",
];
function flatPerson(p, i) {
  const { room, block, listing, ...basic } = p;
  const have = i % 3 !== 2;
  return {
    ...basic,
    flat: {
      ...emptyFlat,
      status: have ? "Have a flat" : "Looking together",
      area: areas[i % 8],
      bhk: layouts[(i + 1) % 5],
      rent: have ? String(7500 + i * 500) : "",
      budget: have ? "" : String(9500 + i * 500),
      mates: String([1, 2, 3][i % 3]),
      move: "2027-0" + (6 + (i % 4)) + "-01",
      furnishing: furnishings[i % 3],
      bedroom: i % 4 ? "Private" : "Shared",
      wants: needs[i % needs.length],
      building: have ? "Palm Gardens" : "",
      deposit: have ? "15000" : "",
      wifi: "350",
      electricity: "600",
    },
  };
}
// Both demo portals share account-level links, conversations, blocks and reports.
// Real property photos never enter this demo. Its optional sample uploads stay local.
export function restoreDemo(data, portal = data.portal || "hostel") {
  const homes = { ...data.homes, [data.portal || "hostel"]: data.me };
  const bookmarks = {
    ...data.bookmarks,
    [data.portal || "hostel"]: data.saved,
  };
  const origins = data.origins || {
    d12: "hostel",
    d13: "apartment",
    d14: "hostel",
  };
  if (!homes.apartment) homes.apartment = flatPerson(homes.hostel, 0);
  if (!bookmarks.apartment) bookmarks.apartment = ["d3"];
  const people = fictionalPeople().map((p, i) => {
    const from = data.links[p.id] ? origins[p.id] || "hostel" : portal;
    return from === "apartment" ? flatPerson(p, i) : p;
  });
  return privacyView({
    ...data,
    portal,
    origins,
    homes,
    bookmarks,
    me: homes[portal],
    saved: bookmarks[portal],
    people,
  });
}
export function startDemo() {
  return restoreDemo({
    me: {
      ...defaultProfile,
      id: "me",
      name: "Samir Sen",
      gender: "Man",
      portrait: 15,
      bio: "CSE student at MIT Manipal. I like coding, cricket and a tidy space.",
    },
    saved: ["d5"],
    links: { d12: "incoming", d13: "incoming", d14: "connected" },
    blocked: [],
    reports: [],
    admin: true,
    chats: {
      d14: [
        {
          mine: false,
          text: "Hey Samir! Are you looking at Block 14 too?",
          at: Date.now() - 120000,
        },
      ],
    },
    seen: 0,
    events: [
      {
        id: "d12",
        text: "sent you a connection request",
        at: Date.now() - 60000,
      },
      {
        id: "d13",
        text: "sent you a connection request",
        at: Date.now() - 100000,
      },
    ],
  });
}
export function demoAction(d, type, id, value) {
  const next = structuredClone(d);
  switch (type) {
    case "save":
      next.saved = value
        ? [...new Set([...d.saved, id])]
        : d.saved.filter((x) => x !== id);
      break;
    case "profile":
      next.me = { ...value };
      if (value.gallery) next.gallery = value.gallery;
      if (value.flat?.status === "Looking together") next.gallery = [];
      delete next.me.gallery;
      if (!value.visible)
        for (const [key, status] of Object.entries(next.links))
          if (
            status !== "connected" &&
            (next.origins[key] || "hostel") === next.portal
          )
            delete next.links[key];
      break;
    case "request":
      if (!d.links[id]) {
        next.links[id] = "outgoing";
        next.origins[id] = d.portal;
      }
      break;
    case "accept":
      if (d.links[id] === "incoming") next.links[id] = "connected";
      break;
    case "disconnect":
      delete next.links[id];
      delete next.chats[id];
      break;
    case "message":
      if (d.links[id] === "connected")
        (next.chats[id] ??= []).push({
          mine: true,
          text: value,
          at: Date.now(),
        });
      break;
    case "block":
      next.blocked.push(id);
      delete next.links[id];
      delete next.chats[id];
      next.saved = next.saved.filter((x) => x !== id);
      for (const k of Object.keys(next.bookmarks))
        next.bookmarks[k] = next.bookmarks[k].filter((x) => x !== id);
      break;
    case "unblock":
      next.blocked = next.blocked.filter((x) => x !== id);
      break;
    case "report":
      next.reports.push({ id, reason: value, key: crypto.randomUUID() });
      break;
    case "resolve":
      next.reports = next.reports.filter((r) => r.key !== id);
      break;
    case "seen":
      next.seen = Date.now();
      break;
  }
  if (["disconnect", "block"].includes(type))
    next.events = next.events.filter((e) => e.id !== id);
  return restoreDemo(next);
}
