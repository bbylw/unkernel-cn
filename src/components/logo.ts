/**
 * The site's mark, drawn once for the social cards (src/pages/og/_card.ts).
 * The docs header and landing page use the full-colour public/unkernel-logo.svg
 * instead. A rounded terminal square with a prompt carved out, so the card
 * can fill it with a single colour.
 */
export const logo = {
  width: 32,
  height: 32,
  paths: [
    [
      "M7 0h18a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V7a7 7 0 0 1 7-7Z",
      "M8.6 9.2 15 16l-6.4 6.8 2.6 2.2L19.8 16 11.2 7Z",
      "M17.4 20.6H25v2.8h-7.6Z",
    ].join(""),
  ],
};