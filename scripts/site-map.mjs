// Canonical Macro Longevity section tree.
// The site ships as one document (index.html). Each entry below is a section
// of that document: `route` is the legacy URL it used to live at, `source` is
// the standalone source page the book is assembled from, and `section` is the
// in-document id and hash target. One map keeps the assembler, the search
// index, the contents sheet and the redirect stubs in step.

export const pillars = [
  {
    id: "nutrition",
    label: "Nutrition",
    title: "Nutrition",
    badge: "Pillar 01",
    teaser: "Eat well in Singapore without a rigid diet",
    subs: [
      {
        id: "meals",
        label: "Daily Meals",
        title: "Daily Meals & Eating Out",
        teaser: "Oats, hawker defaults and the hotpot sequence",
      },
      {
        id: "labels",
        label: "Label Audits",
        title: "Supermarket & Label Audits",
        teaser: "Spot hidden sugar, UPF and yogurt traps",
      },
      {
        id: "supplements",
        label: "Supplements",
        title: "Supplements & Timing",
        teaser: "What moves outcomes, and how to space it",
      },
    ],
  },
  {
    id: "movement",
    label: "Movement",
    title: "Movement",
    badge: "Pillar 02",
    teaser: "Cardio capacity, strength and bone loading",
    subs: [
      {
        id: "cardio",
        label: "Cardio",
        title: "Walking & Cardio Fitness",
        teaser: "Steps, post-meal loops and VO₂ max",
      },
      {
        id: "strength",
        label: "Strength",
        title: "Home Strength & Calisthenics",
        teaser: "Three tiers, no gym required",
      },
      {
        id: "bones",
        label: "Bones",
        title: "Bone Density & Loading",
        teaser: "Impact, resistance and the building blocks",
      },
    ],
  },
  {
    id: "sleep",
    label: "Sleep",
    title: "Sleep",
    badge: "Pillar 03",
    teaser: "Fix the clock before the bottle",
    subs: [
      {
        id: "foundations",
        label: "Foundations",
        title: "Circadian & Behavioural Anchors",
        teaser: "Wake time, light, caffeine and CBT-I",
      },
      {
        id: "supplements",
        label: "Sleep Aids",
        title: "Sleep Supplements Audit",
        teaser: "Honest evidence tiers, including what to skip",
      },
      {
        id: "environment",
        label: "Environment",
        title: "Environment & Travel/Shift Recovery",
        teaser: "A Singapore bedroom, jet lag and shift work",
      },
    ],
  },
  {
    id: "biomarkers",
    label: "Biomarkers",
    title: "Biomarkers",
    badge: "Pillar 04",
    teaser: "Measure the silent drivers early",
    subs: [
      {
        id: "lipids",
        label: "Lipids",
        title: "Lipids & ApoB",
        teaser: "LDL-C first, ApoB refine, Lp(a) once",
      },
      {
        id: "glucose",
        label: "Glucose",
        title: "Glucose & HbA1c",
        teaser: "Flatten the post-meal spike",
      },
      {
        id: "tracker",
        label: "Tracker",
        title: "Personal Tracker & SG Screening",
        teaser: "Your results log and Singapore screening",
      },
    ],
  },
  {
    id: "protection",
    label: "Protection",
    title: "Protection",
    badge: "Pillar 05",
    teaser: "Defend against illness, UV and daily exposures",
    subs: [
      {
        id: "illness",
        label: "Illness",
        title: "Illness & Sick-Day Recovery",
        teaser: "Vaccines, saline, ORS and red flags",
      },
      {
        id: "skin",
        label: "Skin",
        title: "Skin & UV Barrier",
        teaser: "Three steps, safer products",
      },
      {
        id: "safety",
        label: "Safety",
        title: "Food & Packaging Safety",
        teaser: "Allergens, heat, mercury and containers",
      },
    ],
  },
];

export const standalonePages = [
  {
    route: "evidence/index.html",
    label: "Evidence",
    title: "Evidence Atlas",
    pillar: null,
    sub: null,
    kind: "atlas",
    navKey: "evidence",
    teaser: "Every claim, graded and sourced",
  },
];

const guidePage = {
  route: "guide/index.html",
  label: "Guide",
  title: "The Guide",
  pillar: null,
  sub: null,
  kind: "guide",
  navKey: "guide",
  teaser: "Five pillars, ranked actions and the daily rhythm",
};

export const pages = [
  {
    route: "index.html",
    label: "Benchmarks",
    title: "Health report benchmarks",
    pillar: null,
    sub: null,
    kind: "benchmarks",
    navKey: "benchmarks",
    teaser: "Gold, watch and act ranges for the numbers that matter",
  },
  guidePage,
  ...pillars.flatMap((pillar) => [
    {
      route: `pages/${pillar.id}/index.html`,
      label: pillar.label,
      title: pillar.title,
      pillar: pillar.id,
      sub: null,
      navKey: "guide",
      teaser: pillar.teaser,
    },
    ...pillar.subs.map((sub) => ({
      route: `pages/${pillar.id}/${sub.id}.html`,
      label: sub.label,
      title: sub.title,
      pillar: pillar.id,
      sub: sub.id,
      navKey: "guide",
      teaser: sub.teaser,
    })),
  ]),
  ...standalonePages,
];

export const sourceOf = (route) => `src/${route}`;

export const sectionIdOf = (page) =>
  page.pillar ? (page.sub ? `${page.pillar}-${page.sub}` : page.pillar) : page.navKey;

for (const page of pages) {
  page.source = sourceOf(page.route);
  page.section = sectionIdOf(page);
}

// Document order follows the primary nav: Benchmarks, Evidence, Guide, then
// the five pillars and their pages.
export const bookSections = [
  pages.find(({ section }) => section === "benchmarks"),
  pages.find(({ section }) => section === "evidence"),
  pages.find(({ section }) => section === "guide"),
  ...pillars.flatMap((pillar) => pages.filter(({ pillar: id }) => id === pillar.id)),
];

// Legacy URLs still resolve: the build writes a redirect stub at each of these
// paths so bookmarks, shared links and search results land on the section.
export const routes = pages.map(({ route }) => route);

export const navItems = [
  { label: "Benchmarks", route: "index.html", key: "benchmarks" },
  { label: "Evidence", route: "evidence/index.html", key: "evidence" },
  { label: "Guide", route: "guide/index.html", key: "guide" },
];

export const byRoute = new Map(pages.map((page) => [page.route, page]));
export const bySection = new Map(pages.map((page) => [page.section, page]));
