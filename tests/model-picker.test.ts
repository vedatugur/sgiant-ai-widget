import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// The BUILT module, like the other logic tests: the source imports its
// siblings without extensions, which node's own TypeScript loading refuses.
import {
  groupModels,
  initialModel,
  type ModelOption,
} from "../dist/model-picker.js";
import { WIDGET_LABELS } from "../dist/labels.js";
import { widgetSrc } from "./aiw-source.ts";
import { SKIP_WITHOUT_CHROME, withBrowser } from "./aiw-browser.ts";

/**
 * THE MODEL PICKER SENDS WHAT THE PERSON CHOSE, FROM A LIST THE HOST OWNS
 * (sgiant-platform#465).
 *
 * The widget must never know which models exist: the host passes them as data,
 * and a second vendor is a longer list, not a widget release. These pin the two
 * things that make that safe (a retired model is never sent, and vendors sit
 * apart without any vendor-specific code) and the wiring that sends the choice.
 */

const CLAUDE: ModelOption[] = [
  { id: "claude-haiku-4-5-20251001", label: "Haiku 4.5", cost: "1×" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5", cost: "2×" },
  { id: "claude-opus-5-5", label: "Opus 5.5", cost: "4×" },
];

test("the remembered choice wins, but only while the host still offers it", () => {
  assert.equal(
    initialModel(CLAUDE, "claude-opus-5-5", "claude-sonnet-5-5"),
    "claude-opus-5-5"
  );
  // Retired since last visit: never sent again; the host's default instead.
  assert.equal(
    initialModel(CLAUDE, "claude-opus-4-8", "claude-sonnet-5-5"),
    "claude-sonnet-5-5"
  );
  // No memory, no usable default: the first option.
  assert.equal(
    initialModel(CLAUDE, null, "gpt-nope"),
    "claude-haiku-4-5-20251001"
  );
  assert.equal(initialModel([], "x", "y"), null);
});

test("a second vendor is a longer list: grouped, in the host's order", () => {
  const mixed: ModelOption[] = [
    { id: "claude-sonnet-5-5", label: "Sonnet 5.5", group: "Anthropic" },
    { id: "gpt-x", label: "GPT X", group: "OpenAI" },
    { id: "claude-opus-5-5", label: "Opus 5.5", group: "Anthropic" },
  ];
  assert.deepEqual(
    groupModels(mixed).map((g) => [g.group, g.options.map((o) => o.id)]),
    [
      ["Anthropic", ["claude-sonnet-5-5", "claude-opus-5-5"]],
      ["OpenAI", ["gpt-x"]],
    ]
  );
  // One vendor, no groups: one group with no heading.
  assert.deepEqual(
    groupModels(CLAUDE).map((g) => g.group),
    [null]
  );
});

test("the module has no idea which vendors exist", () => {
  const src = readFileSync("src/model-picker.ts", "utf8").replace(
    /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
    ""
  );
  assert.doesNotMatch(src, /claude|anthropic|openai|gemini|gpt/i);
});

test("the chosen id rides every turn, after extraBody, and only when there is a picker", () => {
  const src = widgetSrc;
  assert.match(
    src,
    /\.\.\.\(opts\.extraBody \?\? \{\}\),\s*\.\.\.\(picker \? \{ model: picker\.value\(\) \} : \{\}\),/
  );
  // No picker unless the host passed models.
  assert.match(src, /const picker =\s*opts\.models\?\.length && firstModel/);
  // Remembered per layout scope, and validated against the list on mount.
  assert.match(
    src,
    /const modelKey = layoutScope \? scoped\(`\$\{ns\}:model:\$\{layoutScope\}`\) : null;/
  );
  assert.match(src, /initialModel\(opts\.models, readItem\(modelKey\), opts\.defaultModel\)/);
  assert.match(src, /opts\.onModelChange\?\.\(id\)/);
});

test("the pill has words for its chrome", () => {
  assert.ok(WIDGET_LABELS.modelPicker);
  assert.match(WIDGET_LABELS.modelPickerAria, /\{model\}/);
});

test("a closed model is never the one to start with", () => {
  const closed = CLAUDE.map((m) =>
    m.id === "claude-opus-5-5" ? { ...m, closed: { reason: "Not yours." } } : m
  );
  assert.equal(
    initialModel(closed, "claude-opus-5-5", "claude-sonnet-5-5"),
    "claude-sonnet-5-5"
  );
  assert.equal(
    initialModel(closed.slice().reverse(), null, "claude-opus-5-5"),
    "claude-sonnet-5-5"
  );
  assert.equal(initialModel([closed[2]!], null, undefined), null);
});

test(
  "in a browser: a closed model says why, offers its link and cannot be chosen",
  { skip: SKIP_WITHOUT_CHROME },
  async () => {
    await withBrowser(async (page) => {
      for (const viewport of [[1280, 800], [320, 640]] as const) {
        await page.open(viewport);
        const s = await page.evaluate<Record<string, unknown>>(`(async () => {
          const changes = [];
          const w = SgiantAiWidget.createAiChatWidget({
            endpoint: "/demo-chat",
            models: [
              { id: "a", label: "A", hint: "Fast" },
              { id: "b", label: "B", hint: "Strong", closed: { reason: "Part of the Big plan.", actionLabel: "Ask for a quote", actionHref: "https://example.com/quote" } },
              { id: "c", label: "C", closed: { reason: "Not yet.", actionLabel: "Go", actionHref: "javascript:alert(1)" } },
            ],
            defaultModel: "b",
            onModelChange: (id) => changes.push(id),
          });
          w.open();
          await new Promise((r) => setTimeout(r, 400));
          const q = (x) => document.querySelector(x);
          const pill = q(".sgiant-aiw-model-btn");
          pill.click();
          await new Promise((r) => setTimeout(r, 300));
          const row = q('[data-model-id="b"]');
          row.click();
          const links = [...document.querySelectorAll(".sgiant-aiw-model-action")];
          const panel = q(".sgiant-aiw-panel").getBoundingClientRect();
          const r = links[0].getBoundingClientRect();
          const menu = q(".sgiant-aiw-model-menu");
          const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
          key("ArrowDown"); key("ArrowDown");
          const out = {
            pill: pill.textContent, open: pill.getAttribute("aria-expanded"), changes,
            off: row.getAttribute("aria-disabled"), checked: row.getAttribute("aria-checked"),
            words: row.querySelector(".sgiant-aiw-model-hint").textContent,
            links: links.map((a) => [a.textContent, a.href, a.target, a.rel]),
            within: r.width > 0 && r.left >= panel.left && r.right <= panel.right && r.bottom <= panel.bottom,
            sideways: menu.scrollWidth - menu.clientWidth,
            walked: document.activeElement.textContent,
          };
          w.destroy();
          return out;
        })()`);
        assert.deepEqual(s, {
          pill: "A", open: "true", changes: [], off: "true", checked: "false",
          words: "Part of the Big plan.",
          links: [["Ask for a quote", "https://example.com/quote", "_blank", "noopener noreferrer"]],
          within: true, sideways: 0, walked: "Ask for a quote",
        });
      }
    });
  }
);
