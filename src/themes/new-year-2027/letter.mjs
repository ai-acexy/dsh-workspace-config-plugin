import { clouds, coin, lift, packet } from './letter-art.mjs'

// Scoping to the live renderer also works in the offline reviewer's shadow root.
const panel = `
.dsh-workspace-mcp:has(> .line[data-skin] > [data-spring-panel]) {
  --spring-ink: light-dark(#4b2f23,#fae9d8);
  --spring-note: light-dark(#86512b,#ffd395);
  --spring-edge: light-dark(#e8bb77,#956338);
  --spring-paper: light-dark(#fffefb,#302725);
  --spring-gold: light-dark(#fff7e9,#392c25);

  & > .line .disable:not(:hover) {
    color: var(--spring-note); border-color: var(--spring-edge); background: var(--spring-gold);
  }
  & > .panel {
    --line: light-dark(#f1dabc,#5c4232);
    --hover: light-dark(#fff1d6,#4a3323);
    --edge: var(--spring-edge);
    color: var(--spring-ink); border-color: var(--spring-edge);
    background: linear-gradient(107deg,var(--spring-gold),var(--spring-paper) 33% 62%,var(--spring-gold));
    box-shadow: inset 0 1px 0 light-dark(#fffdf6,#ffe9be12),0 2px 6px light-dark(#974c0710,#0002);
  }
  & .review > .muted, & .review-list > .muted { color: var(--spring-note); }
  & .review .choices .action:not(.once):not(:hover) { background: var(--spring-paper); }
  & .tools button::after { color: var(--spring-note); }
  & .service-info button.muted {
    color: var(--spring-note); background: light-dark(#fff0d4,#4c3425); border-radius: 99px;
    box-shadow: inset 0 0 0 1px light-dark(#f4d6a0,#885a32);
  }
  & .service-info button.muted:is(:hover,[aria-expanded=true]) {
    background: light-dark(#ffe3af,#624029); box-shadow: inset 0 0 0 1px var(--spring-edge);
  }
  & .service-info button.muted .icon-chevron { color: light-dark(#a45b17,#eeba73); }
  @container (min-width: 381px) {
    & .panel:not(.review) > .service + .service {
      position: relative;
      &::before, &::after {
        content: ''; position: absolute; pointer-events: none; left: 50%; top: -.5px;
        transform: translate(-50%,-50%) rotate(45deg); border-radius: 1px;
      }
      &::before {
        width: 7px; height: 7px; box-sizing: border-box; background: var(--spring-paper);
        box-shadow: 0 0 0 2px var(--spring-paper); border: 1px solid var(--spring-edge);
      }
      &::after {
        width: 3px; height: 3px; background: light-dark(#eaaf56,#bf7f41);
        box-shadow: 6px -6px var(--spring-edge),-6px 6px var(--spring-edge);
      }
    }
  }
}
`

// Only decorate the stock DSH card and its own input trigger overlay.
const card = '[data-composer-card]:has(> [data-composer-overlay] [data-spring-letter])'
const row = '> div:last-child:has(> div > input[type=file])'
const send = 'button[aria-busy]:is([data-sending],:has(> svg:not([class]) > path:only-child[fill=currentColor]))'
const stationery = `
${card} {
  --spring-start: light-dark(#eac993,#986137);
  --spring-gold: light-dark(#eaaf56,#bf7f41);
  --spring-end: light-dark(#e69661,#bc5939);
  background: radial-gradient(ellipse 49% 102% at 98% 52%,light-dark(#fff5e4,#3b2c26),transparent 98%),
    light-dark(#fffdf9,#302827);
  box-shadow: 0 4px 18px light-dark(#a05f1510,#0002),0 1px 3px light-dark(#bc78230d,#0002);
  &::before {
    content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none;
    background: linear-gradient(117deg,var(--spring-start),var(--spring-gold) 55%,var(--spring-start) 70%,var(--spring-end));
    mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude;
  }
  &:focus-within {
    --spring-start: light-dark(#da9130,#deb36a); --spring-gold: light-dark(#f4c465,#eeab50); --spring-end: #da4d2a;
    box-shadow: 0 0 0 3px light-dark(#ffdc8d38,#ffbe6018),0 4px 19px light-dark(#af58111c,#0002);
  }
  & [data-composer-input] { caret-color: light-dark(#a72f1b,#ffb592); }
  & [data-composer-placeholder] { color: light-dark(#a28b78,#b8a599); }
  &:has([data-spring-pattern]):has([data-composer-placeholder]):not(:has(button[aria-busy] > svg > rect))::after {
    content: ''; position: absolute; bottom: 39px; right: 1px; width: min(44%,292px);
    aspect-ratio: 292/72; max-height: calc(100% - 40px); pointer-events: none; opacity: .56;
    background: ${clouds('#df9933')} center/contain no-repeat;
  }
  &:focus-within::after { opacity: .26; }
  & > [data-composer-overlay] [data-trigger-menu] {
    --spring-menu-paper: light-dark(#fffdf8,#302826);
    --spring-menu-edge: light-dark(#edc68d,#916039);
    --spring-menu-gold: light-dark(#e5ad57,#bc7840);
    --dsw-alias-label-primary: light-dark(#472e23,#fae9d8);
    --dsw-alias-label-tertiary: light-dark(#896b56,#c8ad97);
    --dsw-alias-label-caption: light-dark(#88542d,#edc498);
    --dsw-alias-menu-icon: currentColor;
    --dsw-alias-interactive-bg-hover: light-dark(#ffefd3,#553821);
    box-shadow: 0 0 0 1px var(--spring-menu-edge),0 4px 17px light-dark(#8b490f19,#0004),0 1px 4px #712f0809;

    /* MenuSurface paints the material separately from its scrolling list. */
    & > div[aria-hidden=true]:first-child {
      background: linear-gradient(110deg,light-dark(#fff8eb,#352a24),var(--spring-menu-paper) 32% 74%,light-dark(#fffaf1,#332721));
      backdrop-filter: none;
    }
    &[data-overflow-below]::after { background: linear-gradient(transparent,var(--spring-menu-paper)); }
    & > [role=listbox] > [role=presentation] {
      display: flex; align-items: center; color: light-dark(#985327,#ecba80);
      &::before {
        content: ''; order: 1; margin-inline: 9px 6px; width: 3px; height: 3px;
        transform: rotate(45deg); background: var(--spring-menu-gold);
      }
      &::after {
        content: ''; order: 2; flex: 0 1 76px; height: 1px;
        background: linear-gradient(90deg,var(--spring-menu-edge),transparent);
      }
    }
    /* Mouse and keyboard share the Host's single highlighted option. */
    & > [role=listbox] > [role=option][aria-selected=true] {
      --dsw-alias-label-primary: light-dark(#98361b,#ffd3a7);
      --dsw-alias-label-tertiary: light-dark(#805230,#efc99d);
      position: relative;
      background: linear-gradient(95deg,light-dark(#ffe6c1,#603521),var(--dsw-alias-interactive-bg-hover) 42%,light-dark(#fff2db,#493121));
      box-shadow: inset 0 0 0 1px light-dark(#f8cd8d,#966039);
      &::before {
        content: ''; position: absolute; inset-block: 9px; inset-inline-start: 2px;
        width: 2px; border-radius: 2px; background: light-dark(#c44622,#ff8e53); pointer-events: none;
      }
      & kbd {
        color: light-dark(#9c391c,#ffbf89); background: light-dark(#fffaf0,#382618);
        box-shadow: inset 0 0 0 1px var(--spring-menu-gold);
      }
    }
  }
  & ${row} {
    --dsw-alias-label-secondary: light-dark(#79503a,#e5cbb7);
    --dsw-alias-label-tertiary: light-dark(#9a7960,#c1a591);
    & > div > button[aria-haspopup=listbox]:has(+ input[type=file]) {
      background: ${coin} center/contain no-repeat;
      box-shadow: 0 1px 3px #79360438;
      & > svg { opacity: 0; }
      &:is(:enabled:hover,[aria-expanded=true]) {
        filter: brightness(1.08); box-shadow: 0 0 0 2px light-dark(#fffbdd,#ffc272),0 0 0 3px var(--spring-gold);
      }
    }
    & > div > ${send} {
      position: relative; border-radius: 6px; background: ${packet} center/contain no-repeat;
      color: #fff8ce; filter: drop-shadow(0 1px 1px #9f2c102b);
      & > svg { translate: 0 5px; scale: .84; }
      &:disabled:not([data-sending]) { opacity: light-dark(.48,.57); }
      &:enabled:hover { filter: brightness(1.07) drop-shadow(0 1px 3px #f8882b47); }
    }
    & > div > button:has(> svg > rect[width="10"][height="10"]) {
      background: #c93c22; color: white; box-shadow: inset 0 0 0 2px #b52815,inset 0 0 0 3px #ffce74;
      &:enabled:hover { background: #ac2115; }
    }
  }
}
@media (prefers-reduced-motion: no-preference) {
  ${card}:has([data-spring-delivery]) ${row} {
    position: relative;
    &::after {
      content: ''; position: absolute; bottom: 0; left: 20px; width: min(25%,156px); height: 2px;
      pointer-events: none; background: linear-gradient(90deg,transparent,#e59c25 48%,#ffa219 82%,#fff8bb);
      filter: drop-shadow(0 0 3px #ffc52b); animation: spring-letter-ray 560ms both;
    }
    & > div > ${send}:disabled {
      animation: spring-letter-send 560ms both;
      &::after {
        content: ''; position: absolute; inset: -6px -8px -8px -4px; pointer-events: none;
        background: ${lift} center/contain no-repeat; animation: spring-letter-lift 560ms both;
      }
    }
  }
}
@keyframes spring-letter-ray {
  0%,14% { opacity: 0; transform: scaleX(0); transform-origin: left; }
  47% { opacity: 1; }
  77%,100% { opacity: 0; left: calc(100% - 24px - min(25%,156px)); }
}
@keyframes spring-letter-send {
  16% { transform: scale(.895); }
  32%,59% { transform: none; }
  78% { transform: translateY(-7px) rotate(8deg); }
}
@keyframes spring-letter-lift { 0%,59%,100% { opacity: 0; } 78% { opacity: 1; } }
`

// Keep only visual state. A new phase, never a click or a keystroke, starts the delivery animation.
export function decorateInput(composer, reduced) {
  const { host, session } = composer
  const card = host.closest('[data-composer-card]')
  if (!card || card.getAttribute('data-composer-session') !== session || !card.querySelector('[data-composer-input]')) return
  const state = composer.state()
  if (!state) return
  const doc = host.ownerDocument
  let timer, unsubscribe, sending
  const clear = () => {
    clearTimeout(timer)
    host.removeAttribute('data-spring-delivery')
  }
  const update = () => {
    const snapshot = state.getSnapshot()
    const next = snapshot.phase === 'sending'
    const empty = snapshot.phase === 'plain' && !snapshot.draft && !snapshot.attachmentIds.length
    host.toggleAttribute('data-spring-pattern', empty && card.clientWidth > 370)
    if (next && !sending && !reduced.matches && !doc.hidden) {
      clear()
      host.setAttribute('data-spring-delivery', '')
      timer = setTimeout(clear, 560)
    }
    sending = next
  }
  const resize = new doc.defaultView.ResizeObserver(update)
  const dispose = () => {
    clear()
    host.removeAttribute('data-spring-letter')
    host.removeAttribute('data-spring-pattern')
    resize.disconnect()
    doc.removeEventListener('visibilitychange', clear)
    reduced.removeEventListener('change', clear)
    unsubscribe?.()
  }
  try {
    sending = state.getSnapshot().phase === 'sending'
    unsubscribe = state.subscribe(update)
    resize.observe(card)
    doc.addEventListener('visibilitychange', clear)
    reduced.addEventListener('change', clear)
    update()
    host.setAttribute('data-spring-letter', '')
    return dispose
  } catch (error) {
    dispose()
    throw error
  }
}

export function mountLetter(host, composer, reduced) {
  const style = host.ownerDocument.createElement('style')
  const release = composer && decorateInput(composer, reduced)
  if (composer && !release) return () => {}
  style.textContent = composer ? stationery : panel
  host.append(style)
  if (!composer) host.setAttribute('data-spring-panel', '')
  return () => {
    if (!composer) host.removeAttribute('data-spring-panel')
    style.remove()
    release?.()
  }
}
