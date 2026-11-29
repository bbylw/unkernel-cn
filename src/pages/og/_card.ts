/**
 * The site's social cards, 1200 × 630 PNGs rendered at build time.
 *
 * The cards carry the brand's cream/ink palette: a rail of iris at the top,
 * the terminal mark and site name, a mono kicker, the page title and its
 * description. `og/[...slug].ts` draws one per page and `og.png.ts` the
 * site's own. This file is the cards' look; edit it freely.
 *
 * `@cloudflare/nimbus-docs/og` loads the fonts, fits text to its lines by
 * measuring it, and renders the PNG. The subset Noto Sans SC in _fonts keeps
 * the build small; a character outside it logs an [og] warning.
 *
 * The leading underscore keeps Astro from routing this file or `_fonts/`.
 */
import { createCardRenderer, type CardNode, type CardTypography } from "@cloudflare/nimbus-docs/og";
import { root } from "astro:config/server";

import { logo } from "@/components/logo";

// The landing page palette, in hex for Satori.
const INK = "#2e1d52";
const MUTED = "#5a4878";
const IRIS = "#7a68c8";
const MINT = "#6fdc6f";
const CREAM = "#f4eccc";
const HAIRLINE = "rgba(46, 29, 82, 0.16)";
const GRID = "rgba(46, 29, 82, 0.055)";
const SITE_HOST = (() => {
  try {
    return new URL(import.meta.env.SITE).host;
  } catch {
    return "unkernel.ndjp.net";
  }
})();

const WIDTH = 1200;
const HEIGHT = 630;
const LEFT = 76;
const RIGHT = 76;
const COLUMN = WIDTH - LEFT - RIGHT - 130;

const TITLE: CardTypography = { fontFamily: "Inter, Noto Sans SC", fontWeight: 500, letterSpacing: "-0.02em", lineHeight: 1.16, color: INK };
const KICKER: CardTypography = { fontFamily: "Inter, Noto Sans SC", fontWeight: 400, letterSpacing: "0.08em", lineHeight: 1, color: MUTED };
const BODY: CardTypography = { fontFamily: "Inter, Noto Sans SC", fontWeight: 400, lineHeight: 1.5, color: MUTED };

// Fonts sit beside this file, not in public/, so they never ship. Read from
// the project so `astro build --root <site>` finds them.
const font = (file: string) => new URL(`src/pages/og/_fonts/${file}`, root);
const renderer = await createCardRenderer({
  width: WIDTH,
  height: HEIGHT,
  fonts: [
    { name: "Inter", source: font("Inter-Regular.ttf"), weight: 400 },
    { name: "Inter", source: font("Inter-Medium.ttf"), weight: 500 },
    { name: "Noto Sans SC", source: font("NotoSansSC-Regular.otf"), weight: 400 },
    { name: "Noto Sans SC", source: font("NotoSansSC-Regular.otf"), weight: 500 },
  ],
  emoji: "strip",
});

type Style = Record<string, string | number>;
const el = (type: string, style: Style, children?: CardNode | (CardNode | undefined)[] | string): CardNode => ({
  type,
  props: { style, children },
});

const Logo = (height: number): CardNode => ({
  type: "svg",
  props: {
    width: Math.round((height * logo.width) / logo.height),
    height,
    viewBox: `0 0 ${logo.width} ${logo.height}`,
    children: logo.paths.map((d) => ({ type: "path", props: { d, fill: INK, fillRule: "evenodd" } })),
  },
});

async function card({
  section,
  title,
  description,
  sizes,
}: {
  section?: string;
  title: string;
  description?: string;
  sizes: number[];
}): Promise<CardNode> {
  const heading = await renderer.fit(title, { width: COLUMN, sizes, lines: 3, style: TITLE });
  const summary = description
    ? await renderer.fit(description, { width: COLUMN, sizes: [27], lines: 2, style: BODY })
    : undefined;
  const kicker = await renderer.fit(section ?? "文档", {
    width: COLUMN,
    sizes: [20],
    lines: 1,
    style: KICKER,
  });
  const grid = [
    ...Array.from({ length: 15 }, (_, i) =>
      el("div", { position: "absolute", left: 40 + i * 80, top: 0, width: 1, height: HEIGHT, background: GRID }),
    ),
    ...Array.from({ length: 7 }, (_, i) =>
      el("div", { position: "absolute", left: 0, top: 40 + i * 90, width: WIDTH, height: 1, background: GRID }),
    ),
  ];
  return el("div", { width: WIDTH, height: HEIGHT, display: "flex", position: "relative", overflow: "hidden", background: CREAM }, [
    ...grid,
    // Two soft brand shapes fill the space a short title leaves behind.
    el("div", { position: "absolute", width: 460, height: 460, right: -150, top: 92, borderRadius: 230, background: IRIS, opacity: 0.14 }),
    el("div", { position: "absolute", width: 190, height: 190, right: 150, top: 430, borderRadius: 95, background: MINT, opacity: 0.3 }),
    el("div", { position: "absolute", left: 0, top: 0, width: WIDTH, height: 8, background: IRIS }),
    el("div", { position: "absolute", left: LEFT, top: 58, display: "flex", alignItems: "center" }, [
      Logo(32),
      el("div", { display: "flex", marginLeft: 14, fontFamily: "Inter, Noto Sans SC", fontSize: 23, fontWeight: 500, color: INK }, "unkernel 中文"),
    ]),
    el("div", { position: "absolute", right: RIGHT, top: 66, display: "flex", fontFamily: "Inter, Noto Sans SC", fontSize: 18, letterSpacing: "0.04em", color: MUTED }, SITE_HOST),
    el("div", { position: "absolute", left: LEFT, right: RIGHT, top: 128, height: 0, borderTop: `1.5px solid ${HAIRLINE}` }),
    el("div", { position: "absolute", left: LEFT, top: 176, width: COLUMN, display: "flex", flexDirection: "column" }, [
      el("div", { display: "flex", marginBottom: 16 }, kicker.node),
      heading.node,
      summary && el("div", { display: "flex", marginTop: 20 }, summary.node),
    ]),
    el("div", { position: "absolute", left: LEFT, right: RIGHT, bottom: 42, display: "flex", alignItems: "center", fontFamily: "Inter, Noto Sans SC", fontSize: 16, letterSpacing: "0.1em", color: MUTED }, [
      el("div", { display: "flex" }, "中文文档 · 译自 docs.unkernel.dev"),
      el("div", { display: "flex", marginLeft: "auto" }, "MIT · GPL-2.0"),
    ]),
  ]);
}

/** A page card: its section, title and one-line description. */
export const renderPageCard = async (input: { section?: string; title: string; description?: string }) =>
  renderer.png(await card({ ...input, sizes: [62, 54, 46, 40] }));

/** The site card: the site title with its description as the summary. */
export const renderSiteCard = async (input: { title: string; description?: string }) =>
  renderer.png(await card({ section: "Linux 7.x · aarch64", ...input, sizes: [62, 54, 46, 40] }));