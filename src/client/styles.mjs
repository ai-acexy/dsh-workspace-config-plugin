export const dock = {
  flex: 'none', boxSizing: 'border-box', marginInline: 'auto',
  width: 'calc(100% - 2 * var(--dsh-composer-side-clearance, 16px))',
  maxWidth: 'var(--dsh-composer-card-max-width, 720px)', overflowWrap: 'anywhere',
}

const warning = 'var(--dsw-alias-state-warn-primary, var(--accent))'
const danger = 'var(--dsw-alias-state-error-primary, var(--ink))'
export const tones = {
  ready: 'var(--dsw-alias-state-success-primary, var(--accent))', starting: 'var(--accent)',
  timeout: warning, failed: `color-mix(in srgb, ${danger} 46%, var(--muted))`,
  disconnected: 'var(--dsw-alias-state-done-primary, var(--muted))',
  blocked: danger, fallback: 'var(--muted)', pending: warning, degraded: warning, suspended: warning,
}
export const styles = `
  .dsh-workspace-mcp {
    container-type: inline-size;
    --line: var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 12%, transparent));
    --edge: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 14%, transparent));
    --muted: var(--dsw-alias-label-secondary, color-mix(in srgb, currentColor 68%, transparent));
    --accent: var(--dsw-alias-state-business-primary, Highlight);
    --ink: var(--dsw-alias-label-primary, CanvasText);
    --accent-ink: color-mix(in srgb, var(--accent) 74%, var(--ink));
    --hover: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, currentColor 6%, transparent));
    --surface: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, Canvas));
    font-size: 12px; line-height: 1.5; font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
  .dsh-workspace-mcp button {
    display: inline-flex; align-items: center; gap: 5px; min-width: 0;
    box-sizing: border-box; min-height: 26px;
    background: transparent; color: inherit; font: inherit; cursor: pointer;
    padding: 3px 6px; border: none; border-radius: 6px; text-align: start;
  }
  .dsh-workspace-mcp :is(button, summary):focus-visible {
    outline: 2px solid var(--accent); outline-offset: 1px;
  }
  .dsh-workspace-mcp button:disabled { opacity: .5; cursor: default; }
  .dsh-workspace-mcp [role=tooltip] {
    position: fixed; inset: auto; margin: 0; padding: 5px 9px;
    box-sizing: border-box; max-width: min(260px, 100vw - 16px);
    border: 1px solid var(--edge); border-radius: 7px; box-shadow: 0 2px 8px var(--line);
    background: var(--surface); color: var(--ink); font: inherit;
    white-space: pre-line; overflow-wrap: anywhere; pointer-events: none;
  }
  .dsh-workspace-mcp :is(.action, .summary, .settings) {
    padding: 3px 9px; border-radius: 8px; font-weight: 500;
    border: 1px solid var(--edge); background: var(--surface);
    box-shadow: 0 1px 2px var(--line);
  }
  .dsh-workspace-mcp .action.icon-button {
    flex: none; width: 26px; height: 26px; padding: 0; justify-content: center;
  }
  .dsh-workspace-mcp svg { flex: none; }
  .dsh-workspace-mcp .disable { color: var(--muted); }
  .dsh-workspace-mcp :is(.retry, .enable, .once) {
    color: var(--accent-ink);
    border-color: color-mix(in srgb, var(--accent) 20%, transparent);
    background: color-mix(in srgb, var(--accent) 7%, transparent);
  }
  .dsh-workspace-mcp :is(.summary, .settings) {
    gap: 8px; border-radius: 999px; corner-shape: round; padding: 3px 8px 3px 12px;
  }
  .dsh-workspace-mcp .settings { display: inline-flex; align-items: center; min-width: 0; box-shadow: none; }
  .dsh-workspace-mcp .summary[aria-expanded=true] {
    border-color: color-mix(in srgb, var(--ink) 18%, transparent);
  }
  .dsh-workspace-mcp > .line:not([data-skin]) > :is(button.summary, .settings) {
    position: relative; border-color: transparent;
  }
  .dsh-workspace-mcp > .line:not([data-skin]) > :is(button.summary, .settings)::before {
    content: ''; position: absolute; inset: -1px; padding: 1px;
    pointer-events: none; border-radius: inherit; corner-shape: inherit;
    background: linear-gradient(95deg,var(--edge) 56%,light-dark(#e4c78f,#89734e) 78%,light-dark(#eca336,#cd923b));
    mask: linear-gradient(black 0 0) content-box, linear-gradient(black 0 0);
    mask-composite: exclude;
  }
  .dsh-workspace-mcp .line[data-skin] { isolation: isolate; width: 100%; }
  .dsh-workspace-mcp .line[data-skin] :is(button.summary, .settings) {
    --muted: light-dark(#89501d,#ffd890);
    color: light-dark(#62331f,#fff3d3);
    background: transparent; border-color: transparent; box-shadow: none;
  }
  .dsh-workspace-mcp .line[data-skin] .summary .count {
    background: linear-gradient(125deg,light-dark(#fffdf1b8,#732b27),light-dark(#ffffff6b,#4f251f));
    box-shadow: inset 0 0 0 .56px #e7a04080;
  }
  .dsh-workspace-mcp .count {
    color: var(--muted); font-size: 11px; line-height: 18px; padding: 0 6px;
    background: var(--hover); border-radius: 999px; corner-shape: round;
  }
  .dsh-workspace-mcp .icon-chevron { color: var(--muted); }
  .dsh-workspace-mcp [aria-expanded=true] .icon-chevron { transform: rotate(180deg); }
  .dsh-workspace-mcp .dot {
    position: relative; flex: none; width: 8px; height: 8px; border-radius: 50%; corner-shape: round;
  }
  .dsh-workspace-mcp .dot:not(.starting)::before {
    content: ''; position: absolute; inset: -3px; pointer-events: none;
    border-radius: 50%; corner-shape: round; background: currentColor; opacity: .12;
  }
  .dsh-workspace-mcp .dot .spinner { position: absolute; inset: -3px; }
  .dsh-workspace-mcp .panel {
    box-sizing: border-box; max-width: var(--panel-width); margin-top: 7px; border: 1px solid var(--edge);
    border-radius: 12px; overflow: auto; max-height: min(260px, 32vh);
    background: var(--surface); box-shadow: 0 2px 6px var(--line);
  }
  .dsh-workspace-mcp .service + .service { border-top: 1px solid var(--line); }
  .dsh-workspace-mcp .review { max-height: none; padding: 10px 12px; }
  .dsh-workspace-mcp .review > :is(strong, .muted) { display: block; text-wrap: balance; }
  .dsh-workspace-mcp .review-list {
    margin: 6px 0 9px; overflow: auto; max-height: min(24vh, 180px);
  }
  .dsh-workspace-mcp .review summary { cursor: pointer; padding: 6px; border-radius: 6px; }
  .dsh-workspace-mcp .review summary:focus-visible { outline-offset: -2px; }
  .dsh-workspace-mcp .review summary::marker { color: var(--muted); }
  .dsh-workspace-mcp .review code { font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .dsh-workspace-mcp .review pre {
    font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 6px; padding: 6px 8px;
    background: color-mix(in srgb, currentColor 5%, transparent); border-radius: 6px;
  }
  .dsh-workspace-mcp .choices { flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 8px; }
  .dsh-workspace-mcp .choices button:first-child { margin-inline-end: auto; }
  .dsh-workspace-mcp .choices .once { font-weight: 600; }
  .dsh-workspace-mcp .line { display: flex; gap: 7px; align-items: center; }
  .dsh-workspace-mcp .toolbar { width: fit-content; min-width: min(100%, var(--panel-width)); max-width: 100%; }
  .dsh-workspace-mcp .toolbar:not([data-skin]) .disable,
  .dsh-workspace-mcp .line[data-skin] > :is(.summary, .settings) + .action { margin-inline-start: auto; }
  .dsh-workspace-mcp .summary .compact { display: none; }
  .dsh-workspace-mcp .service > .line { box-sizing: border-box; min-height: 40px; padding: 7px 9px 7px 12px; }
  .dsh-workspace-mcp .state-mark {
    display: inline-flex; flex: none; align-items: center; justify-content: center;
    width: 16px; height: 16px; margin-inline: -4px;
    color: color-mix(in srgb, var(--tone) 75%, var(--ink));
  }
  .dsh-workspace-mcp .service-info { flex: 1; min-width: 0; display: flex; align-items: center; }
  .dsh-workspace-mcp .name { flex: 1; min-width: 0; font-size: 13px; font-weight: 500; }
  .dsh-workspace-mcp .name > * {
    display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .dsh-workspace-mcp .name > span { padding-inline: 6px; box-sizing: border-box; }
  .dsh-workspace-mcp .muted { color: var(--muted); }
  .dsh-workspace-mcp .service-info > .status {
    padding: 1px 6px; border-radius: 6px; font-weight: 500;
    color: color-mix(in srgb, var(--tone) 56%, var(--ink));
    background: color-mix(in srgb, var(--tone) 9%, transparent);
  }
  .dsh-workspace-mcp .service.failed .state-mark { color: var(--tone); }
  .dsh-workspace-mcp .service.failed .status {
    color: color-mix(in srgb, var(--tone) 60%, var(--muted));
    background: color-mix(in srgb, var(--tone) 5%, transparent);
    font-weight: 400;
  }
  .dsh-workspace-mcp :is(.status-short, .tool-total) { display: none; }
  .dsh-workspace-mcp .tools {
    display: grid; margin: 0 9px 8px 15px; padding-inline-start: 10px;
    border-inline-start: 1px solid var(--edge);
  }
  .dsh-workspace-mcp .tools button { font-family: ui-monospace, monospace; text-wrap: balance; }
  .dsh-workspace-mcp .tools button::after { content: '@'; margin-inline-start: auto; opacity: 0; }
  .dsh-workspace-mcp .tools button:is(:hover, :focus-visible)::after { opacity: 1; }
  @container (max-width: 380px) {
    .dsh-workspace-mcp .summary .group { display: none; }
    .dsh-workspace-mcp .summary .compact { display: inline; }
    .dsh-workspace-mcp :is(.summary, .settings) { gap: 6px; padding-inline: 9px 6px; }
    .dsh-workspace-mcp > .line, .dsh-workspace-mcp .service > .line { gap: 4px; }
    .dsh-workspace-mcp .service > .line { padding-inline: 9px 6px; }
    .dsh-workspace-mcp .service-info > .status { padding-inline: 4px; }
    .dsh-workspace-mcp .choices .action { padding-inline: 6px; }
    .dsh-workspace-mcp .tools { margin-inline: 12px 6px; padding-inline-start: 7px; }
  }
  @container (max-width: 319px) {
    .dsh-workspace-mcp .status-short { display: inline; }
    .dsh-workspace-mcp .status-full {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
    }
  }
  @container (max-width: 300px) {
    .dsh-workspace-mcp .settings {
      position: relative; flex-wrap: wrap; row-gap: 0; padding-inline-start: 23px; border-radius: 12px;
    }
    .dsh-workspace-mcp .settings .dot { position: absolute; inset-inline-start: 9px; }
    .dsh-workspace-mcp .choices {
      display: grid; grid-template-columns: repeat(3, auto); gap: 4px; align-items: stretch;
    }
    .dsh-workspace-mcp .choices button:first-child { margin-inline-end: 0; }
    .dsh-workspace-mcp .choices .action {
      justify-content: center; text-align: center; padding-inline: 4px;
      min-width: auto; overflow-wrap: break-word; text-wrap: balance;
    }
  }
  @container (max-width: 270px) {
    .dsh-workspace-mcp .tool-caption { display: none; }
    .dsh-workspace-mcp .tool-total { display: inline-flex; gap: 4px; align-items: center; }
  }
  @container (max-width: 240px) {
    .dsh-workspace-mcp .name { font-size: 12px; }
    .dsh-workspace-mcp .name > :is(button, span) { padding-inline: 4px; }
  }
  @container (width < 220px) {
    .dsh-workspace-mcp .choices { grid-template-columns: minmax(0, 1fr); }
  }
  /* The sidebar can still occupy the frame for a resize cycle. Reserve 80px
     for the summary plus two 26px actions and their 4px gaps. */
  @container (width < 140px) {
    .dsh-workspace-mcp > .line { flex-wrap: wrap; overflow-x: clip; }
    .dsh-workspace-mcp > .line > :is(.summary, .settings) {
      box-sizing: border-box; flex: none; width: 26px; height: 26px;
      justify-content: center; padding: 0; gap: 0; font-size: 0;
    }
    .dsh-workspace-mcp .settings .dot { position: relative; inset-inline-start: auto; }
    .dsh-workspace-mcp .summary :is(.count, .icon-chevron) { display: none; }
    .dsh-workspace-mcp > .line > button:focus-visible { outline-offset: -3px; }
    .dsh-workspace-mcp .review { max-height: min(260px, 32vh); }
  }
  @container (width < 26px) {
    .dsh-workspace-mcp > .panel { border-inline: 0; padding-inline: 0; }
  }
  @media (hover: hover) {
    .dsh-workspace-mcp :is(button:enabled, summary):hover { background: var(--hover); }
    .dsh-workspace-mcp :is(.action, .summary):enabled:hover {
      border-color: color-mix(in srgb, currentColor 22%, transparent);
      box-shadow: 0 2px 5px var(--line);
    }
    .dsh-workspace-mcp :is(.retry, .enable, .once):enabled:hover {
      background: color-mix(in srgb, var(--accent) 14%, transparent);
    }
    .dsh-workspace-mcp .disable:enabled:hover {
      color: ${danger};
      background: var(--dsw-alias-interactive-bg-hover-danger, var(--hover));
    }
    .dsh-workspace-mcp :is(.name, .tools) button:hover { color: var(--accent-ink); }
  }
  .dsh-workspace-mcp button:enabled:active {
    background: var(--dsw-alias-interactive-bg-active, var(--hover)); box-shadow: none;
  }
  @keyframes dsh-workspace-spin { to { stroke-dashoffset: -100; } }
  @keyframes dsh-workspace-breathe {
    from { opacity: .07; transform: scale(.85); }
    to { opacity: .24; transform: scale(1.18); }
  }
  @keyframes dsh-workspace-reveal { from { opacity: 0; transform: translateY(3px); } }
  @media (prefers-reduced-motion: no-preference) {
    .dsh-workspace-mcp :is(button, summary) {
      transition: background-color 150ms, border-color 150ms, color 150ms, box-shadow 150ms, transform 120ms;
    }
    .dsh-workspace-mcp .icon-chevron { transition: transform 180ms ease; }
    .dsh-workspace-mcp .retry svg { transition: transform 220ms ease; }
    .dsh-workspace-mcp .tools button::after { transition: opacity 150ms; }
    .dsh-workspace-mcp :is(.summary, .action):enabled:active { transform: scale(.97); }
    .dsh-workspace-mcp :is(.panel, .tools) { animation: dsh-workspace-reveal 160ms ease-out; }
    .dsh-workspace-mcp .dot:not(.starting)::before {
      box-shadow: 0 0 3px currentColor;
      animation: dsh-workspace-breathe 1.5s ease-in-out infinite alternate;
    }
    .dsh-workspace-mcp .spinner .arc {
      animation: dsh-workspace-spin 1.1s linear infinite;
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .dsh-workspace-mcp .retry:enabled:hover svg { transform: rotate(40deg); }
  }

  /* Keep the default finish local to panels without a mounted activity skin. */
  .dsh-workspace-mcp:where(:not(:has(> .line[data-skin]))) {
    --alloy: light-dark(#dbc18d, #876b42);
    --foil: light-dark(#bd8932, #e1b569);
    --brass: light-dark(#795421, #f2cc8a);
    --mist: light-dark(#f4f5f7, #37373a);
    --warm: light-dark(#fff7e6, #463c2d);
    --seam: light-dark(#e3e5e9, #48484c);
    --gilt: linear-gradient(115deg, var(--seam) 15%, var(--seam) 47%, var(--alloy) 87%, var(--foil));

    & > .line > .summary[aria-expanded=true] {
      background: linear-gradient(105deg, var(--surface) 56%, light-dark(#fffbf3, #37332b));
      box-shadow: 0 1px 3px light-dark(#75532614, #0003);
    }
    & .summary[aria-expanded=true] :is(.count, .icon-chevron) { color: var(--brass); }
    & .summary[aria-expanded=true] .count {
      background: light-dark(#fbefd4, #483e2c);
      box-shadow: inset 0 0 0 1px light-dark(#e6c78d99, #97794c88);
    }
    & .panel {
      border-color: transparent;
      background: linear-gradient(var(--surface), var(--surface)) padding-box, var(--gilt) border-box;
      box-shadow: 0 3px 10px light-dark(#2229330a, #0002), 0 1px 2px light-dark(#47321408, #0001);
    }
    & .service + .service {
      border-image: linear-gradient(90deg, transparent, var(--seam) 9% 88%, transparent) 1;
    }
    & .service-info > button[aria-expanded] {
      background: var(--mist); border-radius: 99px;
      box-shadow: inset 0 0 0 1px var(--seam); color: light-dark(#515761, #e0e1e4);
    }
    & .service-info > button[aria-expanded=true] {
      background: var(--warm); color: var(--brass); box-shadow: inset 0 0 0 1px var(--alloy);
    }
    & .service-info > button[aria-expanded=true] svg { color: var(--brass); }
    & .service:has(> .tools) {
      background: linear-gradient(98deg, light-dark(#f7f8f9, #313134), transparent 74%);
    }
    & .tools { --branch: 11px; border-color: transparent; position: relative; }
    @container (max-width: 380px) {
      & .tools { --branch: 8px; }
    }
    & .tools button {
      position: relative; color: color-mix(in srgb, var(--muted) 72%, var(--ink));
    }
    /* Follow wrapped tool names and terminate the last branch at its midpoint. */
    & .tools button::before {
      content: ''; pointer-events: none; position: absolute; inset-inline-start: calc(-1 * var(--branch)); top: 0;
      width: calc(var(--branch) - 1px); height: 100%; box-sizing: border-box;
      background: linear-gradient(var(--alloy), var(--alloy)) left center/100% 1px no-repeat;
      border-inline-start: 1px solid var(--alloy);
    }
    & .tools button:last-child::before {
      background: none; height: 50%; border-bottom: 1px solid var(--alloy); border-end-start-radius: 5px;
    }
    & .tools button::after { color: var(--brass); opacity: .65; font-family: ui-monospace, monospace; }
    & .tools button:is(:hover, :focus-visible)::after { opacity: 1; color: var(--accent-ink); }

    & .disable:not(:hover) { background: var(--mist); border-color: var(--seam); }
    & .review summary::marker { color: var(--brass); }
    & .review pre { background: var(--mist); box-shadow: inset 2px 0 var(--alloy); color: var(--ink); }
    & .review .choices { border-image: linear-gradient(90deg, var(--seam) 55%, var(--alloy)) 1; }
    & .review .choices .later:not(:hover) { color: var(--muted); box-shadow: none; }
    & .review .choices .once:not(:hover) {
      background: color-mix(in srgb, var(--accent) 10%, var(--surface));
      border-color: color-mix(in srgb, var(--accent) 34%, transparent);
    }
    @media (hover: hover) {
      & > .line > .summary:enabled:hover,
      & .service-info > button[aria-expanded]:enabled:hover {
        background: var(--warm); color: var(--brass); box-shadow: inset 0 0 0 1px var(--foil);
      }
      & .tools button:enabled:hover { background: var(--hover); color: var(--accent-ink); }
    }
  }
`
