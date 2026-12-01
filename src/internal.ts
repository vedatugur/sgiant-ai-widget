/**
 * `sgiant-ai-widget/internal` — what sgiant's own hosts read, and nobody else
 * should: everything in `./internal-entry`, and the assistant page's preview.
 * No compatibility promise (see `./internal-entry`).
 */
export * from "./internal-entry";

// A business's assistant page as its owner sets it up: drawn from the
// answer being edited, never sending (sgiant-platform#725).
export { createSitePagePreview } from "./page-view";
