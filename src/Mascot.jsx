import React from "react";
// Six original vector masks. Appearance is independent of gender and lifestyle.
export default function Mascot({ alias, size }) {
  const kind = alias.split(" ")[0];
  const panda = kind === "Panda",
    koala = kind === "Koala",
    fox = kind === "Fox",
    cat = kind === "Cat",
    bunny = kind === "Bunny";
  const [bg, fur, shirt] = {
    Panda: ["#ccebdc", "#fffdf5", "#188260"],
    Fox: ["#ffe5c4", "#f18341", "#356693"],
    Koala: ["#e6dfff", "#a7b4ca", "#7461b0"],
    Bunny: ["#ffdede", "#fffcf6", "#b84b64"],
    Cat: ["#dbecff", "#edb85e", "#3768a0"],
    Bear: ["#fff0ba", "#bf8152", "#568253"],
  }[kind];
  const ink = "#2c3031";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      style={{
        width: size,
        height: size,
        display: "block",
        flexShrink: 0,
        borderRadius: "50%",
      }}
    >
      <rect width="100" height="100" fill={bg} />
      <g
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M14 105 Q18 77 50 76 Q82 77 86 105" fill={shirt} />
        <path
          d="M32 82 Q50 99 68 82"
          fill="none"
          stroke="#fff8df"
          strokeWidth="4"
        />
        <g transform={bunny ? "translate(0 5)" : undefined}>
          {[false, true].map((m) => (
            <g
              key={String(m)}
              transform={m ? "translate(100 0) scale(-1 1)" : undefined}
            >
              {bunny ? (
                <>
                  <ellipse
                    cx="34"
                    cy="23"
                    rx="10"
                    ry="23"
                    transform="rotate(-14 34 23)"
                    fill={fur}
                  />
                  <ellipse
                    cx="34"
                    cy="22"
                    rx="4"
                    ry="15"
                    transform="rotate(-14 34 22)"
                    fill="#ffbcb5"
                    stroke="none"
                  />
                </>
              ) : fox || cat ? (
                <>
                  <path d="M18 50 Q11 24 16 14 Q28 17 40 31" fill={fur} />
                  <path
                    d="M21 39 L20 22 L33 31"
                    fill={fox ? ink : "#ec8c70"}
                    stroke="none"
                  />
                </>
              ) : (
                <>
                  <circle
                    cx={koala ? 22 : 27}
                    cy={koala ? 39 : 30}
                    r={koala ? 18 : 13}
                    fill={panda ? ink : fur}
                  />
                  {!panda && (
                    <circle
                      cx={koala ? 22 : 27}
                      cy={koala ? 39 : 30}
                      r={koala ? 11 : 7}
                      fill={koala ? "#ffdfd0" : "#90513b"}
                      stroke="none"
                    />
                  )}
                </>
              )}
            </g>
          ))}
          <path
            d={
              fox
                ? "M17 49 Q24 24 50 24 Q76 24 83 49 L89 56 Q87 74 50 83 Q13 74 11 56Z"
                : "M15 57 C15 36 30 24 50 24 C70 24 85 36 85 57 C85 74 70 82 50 82 C30 82 15 74 15 57Z"
            }
            fill={fur}
          />
          {fox && (
            <path
              d="M13 57 Q29 46 50 60 Q71 46 87 57 Q82 74 50 81 Q18 74 13 57"
              fill="#fff7db"
              stroke="none"
            />
          )}
          {cat && (
            <path
              d="M41 28l2 8m7-10v11m9-9-2 8"
              stroke="#b77535"
              strokeWidth="4"
            />
          )}
          {!panda && !koala && !fox && !bunny && (
            <ellipse
              cx="50"
              cy="65"
              rx="15"
              ry="11"
              fill="#ffedcd"
              stroke="none"
            />
          )}
          {[false, true].map((m) => (
            <g
              key={String(m)}
              transform={m ? "translate(100 0) scale(-1 1)" : undefined}
            >
              {panda && (
                <ellipse
                  cx="33"
                  cy="52"
                  rx="10"
                  ry="13"
                  transform="rotate(30 33 52)"
                  fill={ink}
                  stroke="none"
                />
              )}
              <ellipse
                cx="35"
                cy="52"
                rx="3.6"
                ry="4.7"
                fill={ink}
                stroke="none"
              />
              <circle
                cx="34"
                cy="50.5"
                r={panda ? 2.8 : 1.35}
                stroke="none"
                fill="white"
              />
              <ellipse
                cx="27"
                cy="62"
                rx="5.2"
                ry="3"
                fill="#f39789"
                opacity=".82"
                stroke="none"
              />
              {cat && <path d="M23 59l-12 -3m12 8-11 2" />}
            </g>
          ))}
          {koala ? (
            <ellipse cx="50" cy="57" rx="6" ry="9" fill={ink} />
          ) : (
            <>
              <path
                d="M46 59 Q50 57 54 59 Q50 65 46 59Z"
                fill={bunny ? "#e9928c" : ink}
              />
              <path d="M50 62v3 q-4 5-8 1m8-1q4 5 8 1" fill="none" />
            </>
          )}
          {koala && <path d="M45 69q5 4 10 0" fill="none" />}
        </g>
      </g>
    </svg>
  );
}
