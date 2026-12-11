// Deterministic, dependency-free editorial infographics.
// Run: node scripts/generate-infographics.mjs
import { mkdir, writeFile } from "node:fs/promises";

const paper = "#f3f5f4";
const ink = "#0b1210";
const ink2 = "#25312c";
const mute = "#5d6b64";
const hair = "#c3cdc8";
const teal = "#0a7c5a";
const deep = "#065c43";
const terra = "#c24a1e";
const terraText = "#8f3412";
const quiet = "#eaf0ed";
const surface = "#ffffff";
const yes = "#dff3ea";
const swap = "#fbeadf";
const skip = "#f8e3e1";
const sans = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const mono = "ui-monospace, SFMono-Regular, Menlo, monospace";

const escape = (value) =>
  String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const MIN_LABEL_SIZE = 13;
const text = (x, y, value, size = 13, fill = ink, weight = 500, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${Math.max(size, MIN_LABEL_SIZE)}" font-weight="${weight}" fill="${fill}"${extra}>${escape(value)}</text>`;
const title = (heading, sub) =>
  [text(8, 24, heading, 18, ink, 600), sub ? text(8, 44, sub, 13.5, mute, 400) : ""].join("");
const rule = (x1, y1, x2, y2, stroke = hair, width = 1) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}"/>`;
const svg = (width, height, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="${sans}" role="img">${body}</svg>`;

/* Horizontal editorial bar chart with an ink zero axis and hairline grid. */
function barChart({
  width = 620,
  heading,
  sub,
  items,
  max,
  labelW = 176,
  plotW = 340,
  rowH = 50,
  top = 72,
}) {
  const height = top + items.length * rowH + 26;
  const x0 = labelW;
  const x1 = labelW + plotW;
  const grid = Array.from({ length: 6 }, (_, index) => {
    const x = x0 + (plotW / 5) * index;
    return (
      rule(x, top - 10, x, height - 28) +
      text(
        x,
        height - 12,
        `${Math.round((max / 5) * index)}%`,
        12,
        mute,
        400,
        ' text-anchor="middle" font-family="' + mono + '"',
      )
    );
  }).join("");
  const bars = items
    .map(({ label, note, value, fill, data }, index) => {
      const y = top + index * rowH;
      const barW = Math.max(3, (value / max) * plotW);
      return (
        text(8, y + 13, label, 13.5, ink, 600) +
        text(8, y + 30, note, 12, mute, 400) +
        `<rect x="${x0}" y="${y + 4}" width="${barW}" height="16" rx="2.5" fill="${fill}"/>` +
        text(x1 + 12, y + 17, data, 12.5, ink, 500, ` font-family="${mono}"`)
      );
    })
    .join("");
  return svg(
    width,
    height,
    title(heading, sub) + grid + rule(x0, top - 10, x0, height - 28, ink, 1.5) + bars,
  );
}

const cholesterol = svg(
  680,
  300,
  title(
    "Modern cholesterol plate and fat quality",
    "Build the pattern daily; no single meal decides your LDL.",
  ) +
    [
      [
        "ADD DAILY",
        8,
        teal,
        deep,
        ["Oats, barley, beans", "Leafy greens, soy", "Unsalted nuts", "Oily fish 1–2×/wk"],
      ],
      [
        "SMART SWAP",
        236,
        terra,
        terraText,
        [
          "Butter → olive oil",
          "Luncheon meat → fish",
          "Coconut cream → broth",
          "Refined carbs → whole grains",
        ],
      ],
      [
        "LIMIT",
        464,
        mute,
        ink2,
        ["Deep-fried snacks", "Palm-oil pastries", "Processed meats", "Daily coconut curry"],
      ],
    ]
      .map(
        ([label, x, accent, inkColor, rows]) =>
          rule(x, 62, x + 216, 62, ink, 1.5) +
          text(x, 82, label, 12, accent, 600, ` font-family="${mono}"`) +
          rows
            .map(
              (row, index) =>
                `<circle cx="${x + 6}" cy="${112 + index * 42}" r="3" fill="${accent}"/>` +
                text(x + 18, 117 + index * 42, row, 12.5, inkColor, 500),
            )
            .join(""),
      )
      .join(""),
);

const fiber = svg(
  620,
  190,
  title("How soluble fibre pulls LDL out of your blood", "A three-step mechanism, not a mystery.") +
    [
      ["01", "Viscous gel in gut", ["Oats, barley, beans and", "psyllium form a gel."]],
      ["02", "Traps bile acids", ["Bile acids are made", "from cholesterol."]],
      ["03", "Liver clears blood LDL", ["The liver pulls LDL from", "blood to make new bile."]],
    ]
      .map(([num, heading, body], index) => {
        const x = 8 + index * 205;
        return (
          text(x, 84, num, 12, mute, 500, ` font-family="${mono}"`) +
          rule(x, 68, x + 186, 68) +
          text(x, 106, heading, 14, ink, 600) +
          body
            .map((line, lineIndex) => text(x, 128 + lineIndex * 19, line, 12, mute, 400))
            .join("") +
          (index < 2
            ? `<path d="M${x + 192} 112h8m-3-4 4 4-4 4" stroke="${teal}" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
            : "")
        );
      })
      .join(""),
);

const upf = svg(
  620,
  156,
  title("NOVA processing spectrum", "Most everyday choices should sit at the left.") +
    [
      ["NOVA 1", "Whole foods", "Choose often", teal],
      ["NOVA 2", "Oils, flour, salt", "Everyday basics", teal],
      ["NOVA 3", "Combined foods", "Compare the panel", terra],
      ["NOVA 4", "Ultra-processed", "Less often", terra],
    ]
      .map(([num, label, note, accent], index) => {
        const x = 8 + index * 153;
        return (
          rule(x, 64, x + 141, 64, accent, 2.5) +
          text(x, 84, num, 12, mute, 500, ` font-family="${mono}"`) +
          text(x, 106, label, 15, ink, 600) +
          text(x, 126, note, 12, mute, 400)
        );
      })
      .join(""),
);

const lipids = svg(
  620,
  186,
  title(
    "Reference-range orientation, not a diagnosis",
    "Your target depends on overall cardiovascular risk.",
  ) +
    [
      [
        "LDL-C by risk",
        "<2.6 · <1.8 · <1.4",
        "Borderline · high · very high; lower is better.",
        0.52,
        teal,
      ],
      [
        "HbA1c",
        "4.0–5.6%",
        "5.7–6.4% suggests higher risk; confirm with a clinician.",
        0.38,
        terra,
      ],
      [
        "Blood pressure",
        "< 130/80",
        "International goal; local ACE treats lower-risk to <140/90.",
        0.46,
        teal,
      ],
    ]
      .map(([label, range, note, fill, color], index) => {
        const y = 72 + index * 42;
        return (
          text(8, y, label, 12.5, ink, 600) +
          `<rect x="140" y="${y - 11}" width="260" height="14" rx="7" fill="${quiet}"/>` +
          `<rect x="140" y="${y - 11}" width="${260 * fill}" height="14" rx="7" fill="${color}"/>` +
          text(412, y, range, 12.5, ink, 500, ` font-family="${mono}"`) +
          text(8, y + 16, note, 12, mute, 400)
        );
      })
      .join(""),
);

const scorecard = svg(
  620,
  372,
  title(
    "Cholesterol supplements: evidence scorecard",
    "Verdicts reflect LDL evidence and safety, not marketing claims.",
  ) +
    [
      ["Psyllium husk", "YES", yes, deep, 0.86],
      ["Plant sterols", "CONSIDER", swap, terraText, 0.78],
      ["Omega-3 EPA/DHA", "NOT PREVENTION", quiet, ink2, 0.42],
      ["Red yeast rice", "SKIP", skip, "#8a1f24", 0.2],
      ["High-dose niacin", "SKIP", skip, "#8a1f24", 0.14],
      ["Berberine", "SKIP FOR NOW", skip, "#8a1f24", 0.24],
      ["Citrus bergamot", "SKIP FOR NOW", skip, "#8a1f24", 0.18],
      ["Garlic pills", "SKIP", skip, "#8a1f24", 0.1],
    ]
      .map(([name, verdict, fill, inkColor, evidence], index) => {
        const y = 64 + index * 37;
        const pillW = Math.max(96, 16 + String(verdict).length * 7.4);
        return (
          text(8, y + 18, name, 12.5, ink, 600) +
          `<rect x="202" y="${y + 3}" width="${pillW}" height="21" rx="10.5" fill="${fill}"/>` +
          text(
            202 + pillW / 2,
            y + 17,
            verdict,
            12,
            inkColor,
            600,
            ' text-anchor="middle" font-family="' + mono + '"',
          ) +
          `<rect x="382" y="${y + 9}" width="148" height="9" rx="4.5" fill="${quiet}"/>` +
          `<rect x="382" y="${y + 9}" width="${Math.round(148 * evidence)}" height="9" rx="4.5" fill="${evidence >= 0.7 ? teal : evidence >= 0.3 ? terra : "#8a1f24"}"/>` +
          text(
            536,
            y + 18,
            evidence >= 0.7 ? "Consistent" : evidence >= 0.3 ? "Limited" : "Not proven",
            12.5,
            mute,
            500,
            ` font-family="${mono}"`,
          ) +
          rule(8, y + 30, 612, y + 30)
        );
      })
      .join(""),
);

const skincare = svg(
  620,
  214,
  title("Morning and evening", "AM: protect. PM: repair. Keep it short.") +
    [
      ["AM", 82, ["Cleanse gently", "Moisturise damp skin", "Sunscreen SPF 30+"], teal],
      ["PM", 158, ["Cleanse off the day", "Moisturise again"], terra],
    ]
      .map(([label, y, steps, color]) => {
        return (
          rule(8, y - 34, 612, y - 34) +
          text(8, y - 12, label, 12, color, 600, ` font-family="${mono}"`) +
          steps
            .map((step, index) => {
              const x = 60 + index * 184;
              return (
                text(
                  x,
                  y - 12,
                  String(index + 1).padStart(2, "0"),
                  12,
                  mute,
                  500,
                  ` font-family="${mono}"`,
                ) +
                text(x + 24, y - 12, step, 12.5, ink, 500) +
                (index < steps.length - 1
                  ? `<path d="M${x + 168} ${y - 17}h8m-3-4 4 4-4 4" stroke="${teal}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
                  : "")
              );
            })
            .join("")
        );
      })
      .join(""),
);

const glucoseBands = svg(
  620,
  308,
  title(
    "HbA1c bands and the post-meal curve",
    "Orientation only: your targets depend on your clinical risk.",
  ) +
    /* HbA1c band axis: 4.0% to 9.0% */
    text(8, 76, "HbA1c", 13.5, ink, 600) +
    [4, 5, 6, 7, 8, 9]
      .map((value, index) => {
        const x = 8 + ((value - 4) / 5) * 604;
        return (
          rule(x, 94, x, 238) +
          text(x, 258, `${value}%`, 13, mute, 400, ` font-family="${mono}" text-anchor="middle"`)
        );
      })
      .join("") +
    `<rect x="8" y="90" width="${((5.7 - 4) / 5) * 604}" height="22" rx="3" fill="${teal}"/>` +
    `<rect x="${8 + ((5.7 - 4) / 5) * 604}" y="90" width="${((6.5 - 5.7) / 5) * 604}" height="22" fill="#d9a07f"/>` +
    `<rect x="${8 + ((6.5 - 4) / 5) * 604}" y="90" width="${((9 - 6.5) / 5) * 604}" height="22" rx="3" fill="#d49795"/>` +
    text(8, 130, "Optimal < 5.7%", 13.5, deep, 600) +
    text(248, 130, "Borderline 5.7–6.4%", 13.5, terraText, 600) +
    text(452, 130, "Elevated ≥ 6.5%", 13.5, "#8a1f24", 600) +
    /* Post-meal curves */
    rule(8, 158, 612, 158) +
    text(8, 182, "Post-meal glucose", 13.5, ink, 600) +
    rule(48, 196, 48, 288, ink, 1.5) +
    text(42, 200, "10", 12, mute, 400, ' text-anchor="end" font-family="' + mono + '"') +
    text(42, 242, "7", 12, mute, 400, ' text-anchor="end" font-family="' + mono + '"') +
    text(42, 286, "5", 12, mute, 400, ' text-anchor="end" font-family="' + mono + '"') +
    text(330, 306, "Minutes after the meal", 12.5, mute, 400, ' text-anchor="middle"') +
    `<path d="M48 284 C 78 282, 92 214, 122 206 C 164 196, 206 226, 262 250 C 330 272, 400 280, 604 282" fill="none" stroke="${terra}" stroke-width="2.5"/>` +
    `<path d="M48 284 C 88 282, 108 246, 142 238 C 196 226, 276 254, 348 270 C 436 282, 520 283, 604 283" fill="none" stroke="${teal}" stroke-width="2.5"/>` +
    `<circle cx="122" cy="206" r="4" fill="${terra}"/>` +
    `<circle cx="142" cy="238" r="4" fill="${teal}"/>` +
    text(8, 300, "● Peak without the walk", 12.5, terra, 500) +
    text(208, 300, "● Flatter with fibre first and a short walk", 12.5, deep, 500),
);

const strengthTiers = svg(
  620,
  280,
  title(
    "Three tiers, one repeatable week",
    "Start where you are; progress only when the last set feels controlled.",
  ) +
    ["Beginner", "Standard", "Progression"]
      .map((label, index) =>
        text(
          196 + index * 140,
          72,
          label,
          13.5,
          index === 1 ? deep : ink,
          600,
          ` font-family="${mono}"`,
        ),
      )
      .join("") +
    ["Push", "Squat", "Hinge", "Pull", "Carry"]
      .map((move, index) => {
        const y = 98 + index * 34;
        const cells = [
          ["Incline push-up", "Knee push-up", "Full push-up"],
          ["Sit-to-stand", "Bodyweight squat", "Split squat"],
          ["Hip bridge", "Single-leg bridge", "Romanian hinge"],
          ["Towel row", "Table row", "Pull-up negative"],
          ["Farmer hold", "Suitcase carry", "Single-arm carry"],
        ][index];
        return (
          rule(8, y - 12, 612, y - 12) +
          text(8, y + 6, move, 13.5, ink, 600) +
          cells
            .map((cell, cellIndex) => text(196 + cellIndex * 140, y + 6, cell, 12.5, mute, 400))
            .join("")
        );
      })
      .join("") +
    rule(8, 98 + 5 * 34 - 12, 612, 98 + 5 * 34 - 12),
);

const circadian = svg(
  680,
  236,
  title(
    "The 24-hour circadian anchors",
    "Fix the wake time first; light, caffeine and dimness do the rest.",
  ) +
    rule(18, 128, 602, 128, hair, 2) +
    [
      ["07:00", "Wake + light", "10–20 min", "up"],
      ["12:00", "Last caffeine", "8–10 h before bed", "down"],
      ["17:30", "End hard exercise", "2–3 h before bed", "up"],
      ["20:00", "Dim the room", "Warm, low light", "down"],
      ["22:30", "Sleep window", "Same time", "up"],
    ]
      .map(([time, label, note, side], index) => {
        const x = 54 + index * 140;
        const above = side === "up";
        const y = above ? 106 : 150;
        const lineEnd = above ? 128 : 128;
        return (
          `<circle cx="${x}" cy="128" r="4.5" fill="${teal}"/>` +
          rule(x, Math.min(y + 8, lineEnd), x, Math.max(y + 8, lineEnd)) +
          text(x, y, time, 13, deep, 600, ` font-family="${mono}" text-anchor="middle"`) +
          text(x, above ? y - 26 : y + 26, label, 12.5, ink, 600, ' text-anchor="middle"') +
          text(x, above ? y - 10 : y + 42, note, 12, mute, 400, ' text-anchor="middle"')
        );
      })
      .join(""),
);

const sickDay = svg(
  680,
  220,
  title(
    "Sick-day triage and recovery",
    "Red flags override the timeline: breathing trouble or chest pain means urgent care.",
  ) +
    [
      ["Day 0", "First symptom", ["Saline spray now", "Rest and fluids"], teal],
      ["Day 1–3", "Fever or GI bug", ["ORS in small sips", "Paracetamol if needed"], terra],
      ["Day 4+", "Not improving", ["Reassess with a GP", "Check dengue risk"], terra],
      ["Any time", "Red flags", ["Breathing trouble", "Call 995 now"], "#8a1f24"],
    ]
      .map(([day, heading, lines, color], index) => {
        const x = 8 + index * 166;
        return (
          rule(x, 66, x + 150, 66, color, 3) +
          text(x, 90, day, 13, color, 600, ` font-family="${mono}"`) +
          text(x, 112, heading, 13.5, ink, 600) +
          lines
            .map((line, lineIndex) => text(x, 136 + lineIndex * 20, line, 12.5, mute, 400))
            .join("") +
          (index < 3
            ? `<path d="M${x + 156} 76h6m-3-3 3 3-3 3" stroke="${teal}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
            : "")
        );
      })
      .join(""),
);

const sugarScale = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 72" width="200" height="72"><rect x="0" y="9" width="200" height="18" rx="4" fill="${quiet}"/><rect x="0" y="9" width="40" height="18" rx="4" fill="${teal}"/><rect x="0" y="45" width="200" height="18" rx="4" fill="${quiet}"/><rect x="0" y="45" width="200" height="18" rx="4" fill="${terra}"/></svg>`;

const mealPlate = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300" width="300" height="300"><circle cx="0" cy="0" r="148" fill="${surface}" stroke="${hair}" stroke-width="1.5"/><path d="M0,-138A138,138 0 0 1 0,138L0,90A90,90 0 0 0 0,-90Z" fill="${teal}" stroke="${paper}" stroke-width="3"/><path d="M0,138A138,138 0 0 1 -138,0L-90,0A90,90 0 0 0 0,90Z" fill="${terra}" stroke="${paper}" stroke-width="3"/><path d="M-138,0A138,138 0 0 1 0,-138L0,-90A90,90 0 0 0 -90,0Z" fill="#7fbfa8" stroke="${paper}" stroke-width="3"/></svg>`;

const walkingWeek = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 54" width="400" height="54">${Array.from(
  { length: 5 },
  (_, index) => {
    const x = 22 + index * 80;
    return [0, 1, 2]
      .map(
        (row) =>
          `<rect x="${x}" y="${8 + row * 14}" width="36" height="10" rx="3" fill="${teal}"/>`,
      )
      .join("");
  },
).join("")}</svg>`;

const reportPair = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect x="1" y="1" width="62" height="62" rx="15" fill="${quiet}" stroke="${hair}"/><rect x="16" y="11" width="31" height="42" rx="4" fill="${surface}" stroke="${teal}" stroke-width="2"/><path d="M22 21h19m-19 7h19" stroke="${teal}" stroke-width="2" stroke-linecap="round"/><rect x="22" y="35" width="8" height="9" rx="2" fill="${teal}"/><rect x="33" y="35" width="8" height="9" rx="2" fill="${terra}"/></svg>`;

const crm = barChart({
  heading: "Singapore cardio-renal-metabolic cluster",
  sub: "MOH NPHS 2024 · adults aged 18–74 · % of adults",
  max: 50,
  items: [
    {
      label: "Abdominal obesity",
      note: "22.8% high-risk BMI ≥27.5",
      value: 43.6,
      fill: teal,
      data: "43.6%",
    },
    {
      label: "Hypertension",
      note: "51.2% previously undiagnosed",
      value: 33.8,
      fill: terra,
      data: "33.8%",
    },
    {
      label: "Hyperlipidaemia",
      note: "41.3% previously undiagnosed",
      value: 30.5,
      fill: terra,
      data: "30.5%",
    },
    {
      label: "Chronic kidney disease",
      note: "47.4% in diabetes + hypertension",
      value: 14.9,
      fill: teal,
      data: "14.9%",
    },
    {
      label: "Diabetes mellitus",
      note: "66.5% of known diabetics above HbA1c 7%",
      value: 9.1,
      fill: terra,
      data: "9.1%",
    },
  ],
});

const drains = barChart({
  heading: "Major longevity and healthspan drains",
  sub: "MOH and GBD 2023 · share of deaths or DALYs",
  max: 30,
  items: [
    {
      label: "Cancers",
      note: "26.6% of deaths · 14.9% of DALYs",
      value: 26.6,
      fill: teal,
      data: "26.6%",
    },
    {
      label: "Ischaemic heart disease",
      note: "Driven by the silent three highs",
      value: 21.2,
      fill: terra,
      data: "21.2%",
    },
    {
      label: "Musculoskeletal decline",
      note: "14.2% of DALYs · #3 disability cause",
      value: 14.2,
      fill: teal,
      data: "14.2%",
    },
    {
      label: "Mental disorders",
      note: "8.6% of DALYs · worsens metabolic control",
      value: 8.6,
      fill: teal,
      data: "8.6%",
    },
    {
      label: "Neurological and stroke",
      note: "6.3% of DALYs · 5.6% of deaths",
      value: 6.3,
      fill: terra,
      data: "6.3%",
    },
  ],
});

const mortality = svg(
  680,
  349,
  title(
    "Human mortality risk reductions",
    "Observational associations sit beside randomised causal evidence.",
  ) +
    text(8, 66, "●", 10, teal, 400) +
    text(22, 66, "Prospective cohort or meta-analysis (association)", 12, mute, 400) +
    text(8, 84, "●", 10, terra, 400) +
    text(22, 84, "Randomised trial (causal)", 12, mute, 400) +
    [0, 1, 2, 3, 4, 5]
      .map((index) => {
        const x = 220 + (340 / 5) * index;
        return (
          rule(x, 98, x, 313) +
          text(
            x,
            329,
            `${index * 20}%`,
            12,
            mute,
            400,
            ` text-anchor="middle" font-family="${mono}"`,
          )
        );
      })
      .join("") +
    rule(220, 98, 220, 313, ink, 1.5) +
    [
      ["Cardiorespiratory fitness", "Elite vs. low · HR 0.20", 80, teal, "80% lower"],
      ["Systolic BP <120 vs <140", "SPRINT · HR 0.73 · RCT", 27, terra, "27% lower"],
      ["High dietary fibre intake", "Meta-analysis · HR 0.77", 23, teal, "23% lower"],
      ["Strength 30–60 min/wk", "Momma 2022 · cohort", 17, teal, "10–17% lower"],
      ["7–8 hours sleep per night", "Vs. ≤6h · RR 1.12", 11, teal, "~11% lower"],
    ]
      .map(([label, note, value, fill, data], index) => {
        const y = 112 + index * 41;
        return (
          text(8, y + 12, label, 13, ink, 600) +
          text(8, y + 28, note, 12, mute, 400) +
          `<rect x="220" y="${y + 2}" width="${(value / 100) * 340}" height="14" rx="2.5" fill="${fill}"/>` +
          text(570, y + 14, data, 12, ink, 500, ` font-family="${mono}"`)
        );
      })
      .join(""),
);

const destination = new URL("../images/infographics/", import.meta.url);
await mkdir(destination, { recursive: true });
for (const [name, markup] of Object.entries({
  "cholesterol-swaps": cholesterol,
  "ldl-fiber-mechanism": fiber,
  "upf-spectrum": upf,
  "lipid-targets-band": lipids,
  "cholesterol-supplements-scorecard": scorecard,
  "skincare-routine-flow": skincare,
  "glucose-bands": glucoseBands,
  "strength-tiers": strengthTiers,
  "circadian-day": circadian,
  "sick-day-timeline": sickDay,
  "sugar-scale": sugarScale,
  "meal-plate": mealPlate,
  "walking-week": walkingWeek,
  "report-pair": reportPair,
  "sg-crm-prevalence": crm,
  "sg-healthspan-drains": drains,
  "mortality-risk-reduction": mortality,
})) {
  await writeFile(new URL(`${name}.svg`, destination), `${markup}\n`);
}
