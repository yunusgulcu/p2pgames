// The CSS's rules (bun run lint). Layout flows: a box takes its place in
// its parent's grid or flex cell, sized by its content and the room it's
// given. Every size is a token (src/tokens.css), named for its job, its
// reason beside it. Two layouts: wide, and upright (UPRIGHT, constants.js).
// No check is switched off to pass it (ignoreDisables).

const lengths = [
  ...["px", "rem", "em", "ex", "ch", "lh", "rlh"],
  ...["vw", "vh", "vi", "vb", "vmin", "vmax"],
  ...["svw", "svh", "lvw", "lvh", "dvw", "dvh"],
  ...["cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax"],
  ...["cm", "mm", "q", "in", "pt", "pc"],
];

// a fraction of a tile (calc(var(--t) * 0.17)) is a size too: a token;
// and a step in tiles (--s3, --tile-edge: plain numbers) is one only
// multiplied by the tile where it's used, alone the browser drops it
const fractions = [
  "/\\d*\\.\\d+\\s*\\*/",
  "/[*/]\\s*-?\\d*\\.\\d/",
  "/(?<!var\\(--t\\)\\s*\\*\\s*)var\\(--(s\\d|tile-edge)\\)/",
];

// Mistakes the browser says nothing about: a name mistyped or never set, a
// value it can't read, the same thing said twice, one part going over
// another without meaning to. All stylelint's own.
const mistakes = [
  "annotation-no-unknown",
  "at-rule-descriptor-no-unknown",
  "at-rule-descriptor-value-no-unknown",
  "at-rule-no-deprecated",
  "at-rule-no-unknown",
  "at-rule-prelude-no-invalid",
  "block-no-empty",
  "block-no-redundant-nested-style-rules",
  "color-no-invalid-hex",
  "comment-no-empty",
  "custom-property-no-missing-var-function",
  "declaration-block-no-duplicate-custom-properties",
  "declaration-block-no-duplicate-properties",
  "declaration-block-no-redundant-longhand-properties",
  "declaration-block-no-shorthand-property-overrides",
  "declaration-no-important",
  "declaration-property-value-keyword-no-deprecated",
  "declaration-property-value-no-unknown",
  "font-family-no-duplicate-names",
  "font-family-no-missing-generic-family-keyword",
  "function-calc-no-unspaced-operator",
  "function-no-unknown",
  "keyframe-block-no-duplicate-selectors",
  "keyframe-declaration-no-important",
  "length-zero-no-unit",
  "media-feature-name-no-unknown",
  "media-feature-name-value-no-unknown",
  "media-query-no-invalid",
  "named-grid-areas-no-invalid",
  "no-duplicate-at-import-rules",
  "no-duplicate-selectors",
  "no-empty-source",
  "no-invalid-double-slash-comments",
  "no-invalid-position-at-import-rule",
  "no-invalid-position-declaration",
  "no-irregular-whitespace",
  "no-unknown-animations",
  "no-unknown-custom-properties",
  "property-no-deprecated",
  "property-no-unknown",
  "selector-anb-no-unmatchable",
  "selector-no-deprecated",
  "selector-no-invalid",
  "selector-no-unmatchable",
  "selector-pseudo-class-no-unknown",
  "selector-pseudo-element-no-unknown",
  "selector-type-no-unknown",
  "shorthand-property-no-redundant-values",
  "string-no-newline",
  "syntax-string-no-invalid",
  "unit-no-unknown",
  "value-no-invalid",
];

export default {
  ignoreDisables: true,
  // where a token, an animation or what a script sets may be named
  referenceFiles: ["src/**/*.css", "stylelint.scripted.css"],
  // The CSS from before these rules, left as it is: a rule of it that
  // changes moves to a new file, under them.
  // And what isn't ours.
  ignoreFiles: [
    "src/vendor/**",
    "src/index.css",
    "src/Components/Backgammon/backgammon.css",
    "src/Components/Batak/batak.css",
    "src/Components/Cards/cards.css",
    "src/Components/Checkers/checkers.css",
    "src/Components/FourInARow/fourinarow.css",
    "src/Components/Go/go.css",
    "src/Components/Layer.css",
    "src/Components/menu.css",
    "src/Components/Okey/rack.css",
    "src/Components/Okey/slot.css",
    "src/Components/Okey/tile.css",
    "src/Components/ReadyCheck.css",
    "src/Components/saves.css",
    "src/Components/ScoreSheet.css",
    "src/Components/Stats/stats.css",
    "src/Components/Table/table.css",
    "src/Components/TicTacToe/tictactoe.css",
    "src/Components/TopRow.css",
  ],
  rules: {
    ...Object.fromEntries(mistakes.map((rule) => [rule, true])),
    // a token of nothing keeps its unit: a bare 0 breaks the sums it's in
    "length-zero-no-unit": [true, { ignore: ["custom-properties"] }],
    "color-hex-length": "short",
    "font-weight-notation": "numeric",
    "keyframe-selector-notation": "keyword",
    "selector-pseudo-element-colon-notation": "double",
    "declaration-property-value-disallowed-list": {
      // nothing put anywhere by position, but what floats (*.float.css)
      position: ["absolute", "relative", "fixed", "sticky"],
      "/.*/": fractions,
    },
    "unit-disallowed-list": [
      lengths,
      { ignoreMediaFeatureNames: { px: ["max-width"] } },
    ],
    "media-feature-name-allowed-list": [
      "orientation",
      "max-width",
      "prefers-color-scheme",
      "prefers-reduced-motion",
      "hover",
      "pointer",
    ],
    "media-feature-name-value-allowed-list": { "max-width": ["1100px"] },
  },
  overrides: [
    // the scales themselves
    {
      files: ["src/tokens.css"],
      rules: {
        "unit-disallowed-list": null,
        "declaration-property-value-disallowed-list": null,
      },
    },
    // dev only, over whatever outline is there already
    {
      files: ["src/Components/Okey/outlines.css"],
      rules: { "declaration-no-important": null },
    },
    // What floats over the table or its rows, positioned (and the box it's
    // placed by): a menu, a popover, a dialog, a label, a drop zone, a
    // dragged or flying tile, what comes and goes (Take, Call!, Sit, the
    // badges, the tea glass) so its row never shifts, and a decoration drawn
    // past its box that takes no room (the name tab's corners). Only the
    // file's name is checked, so what's in one is for review to keep to
    // that (foot.float.css says so at its top). Sizes still tokens.
    {
      files: ["**/*.float.css"],
      rules: {
        "declaration-property-value-disallowed-list": { "/.*/": fractions },
      },
    },
  ],
};
