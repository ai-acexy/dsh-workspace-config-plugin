// Self-contained SVG backgrounds avoid fragment collisions between conversation instances.
function image(viewBox, body) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '">' + body + '</svg>'
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'
}

export const coin = image('-16 -16 32 32', `
<defs>
  <linearGradient id="bronzeEdge" x1=".18" y1="0" x2=".76" y2="1">
    <stop stop-color="#d78321"/><stop offset=".26" stop-color="#a3530d"/>
    <stop offset=".5" stop-color="#e29028"/><stop offset=".78" stop-color="#9f470a"/><stop offset="1" stop-color="#823e11"/>
  </linearGradient>
  <linearGradient id="bronzeLip" x1=".27" y1=".03" x2=".61" y2="1">
    <stop stop-color="#ffe6a0"/><stop offset=".22" stop-color="#ffcf59"/><stop offset=".47" stop-color="#ffe291"/>
    <stop offset=".78" stop-color="#e78c12"/><stop offset="1" stop-color="#ffcb5d"/>
  </linearGradient>
  <linearGradient id="bronzeFace" x1=".24" y1="0" x2=".72" y2="1">
    <stop stop-color="#d67610"/><stop offset=".28" stop-color="#ffb52f"/><stop offset=".54" stop-color="#ffcd59"/>
    <stop offset=".78" stop-color="#f5a11c"/><stop offset="1" stop-color="#cf6212"/>
  </linearGradient>
  <linearGradient id="squareWell" x1="0" y1="0" x2=".16" y2="1">
    <stop stop-color="#5e270b"/><stop offset=".34" stop-color="#883907"/><stop offset="1" stop-color="#a34b0d"/>
  </linearGradient>
  <g id="mint">
    <path d="M-4.1-10.25h1.35l.95-.95M4.1-10.25H2.75l-.95-.95" fill="none" stroke="#ac580b" stroke-linejoin="round" stroke-width=".94" stroke-linecap="round"/>
    <path d="M-4.1-9.46h1.55l.85-.84m5.8.84H2.55L1.7-10.3" fill="none" stroke="#ffef9a" stroke-width=".6"/>
    <path d="m0-12.5 1.78 1.69L0-9.14l-1.78-1.67Z" fill="#ae5009"/>
    <path d="m0-11.88 1.06 1.05L0-9.85l-1.06-.98Z" fill="#fff4b4"/>
  </g>
  <clipPath id="squareCut" clipPathUnits="userSpaceOnUse">
    <path clip-rule="evenodd" d="M-16-16H16V16H-16Z M-4.8-4.8V4.8H4.8V-4.8Z"/>
  </clipPath>
</defs>
    <g clip-path="url(#squareCut)">
      <circle r="16" fill="url(#bronzeEdge)"/>
      <circle cy="-.5" r="14.98" fill="url(#bronzeLip)" stroke="#ffdf80" stroke-width=".36"/>
      <circle cy="-.33" r="13.27" fill="url(#bronzeFace)" stroke="#a6570c" stroke-width=".84"/>
      <path d="M-13.25-.4A13.25 13.25 0 0 0 13.25-.4" fill="none" stroke="#ffe98a" stroke-width=".76"/>
      <path d="M-13.9-4A14.6 14.6 0 0 1 4.1-14.3" fill="none" stroke="#fff9be" stroke-linecap="round" stroke-width=".92"/>
      <g transform="translate(0 -.14)">
        <use href="#mint"/><use href="#mint" transform="rotate(90)"/><use href="#mint" transform="rotate(180)"/><use href="#mint" transform="rotate(270)"/>
        <rect x="-7.2" y="-6.68" width="14.4" height="14.4" rx="1.35" fill="#aa4c0b"/>
        <rect x="-7.13" y="-7.05" width="14.26" height="14.26" rx="1.2" fill="url(#bronzeLip)" stroke="#ab5609" stroke-width=".65"/>
        <rect x="-6.54" y="-6.57" width="13.08" height="13.08" rx=".8" fill="none" stroke="#fff4a1" stroke-width=".77"/>
        <rect x="-5.99" y="-5.9" width="11.98" height="12.2" rx=".75" fill="url(#squareWell)"/>
        <path d="M-6 6.3l1.2-1.8H4.9L6 6.3Z" fill="#e8972d"/>
        <path d="M-5.97-5.7v11.9l1.33-1.47V-4.6Z" fill="#ac520c"/>
      </g>
      <g fill="#a14d0d" stroke="#ffe383" stroke-width=".36">
        <path d="M-8-6l-1.3-2.9 2.9 1ZM8-6l1.3-2.9-2.9 1ZM-8 6l-1.3 2.9 2.9-1ZM8 6l1.3 2.9-2.9-1Z"/>
      </g>
    </g>`)

export const packet = image('0 0 32 32', `
<defs>
  <linearGradient id="packetSilk" x1=".2" y1="0" x2=".7" y2="1">
    <stop stop-color="#ff6c3c"/><stop offset=".46" stop-color="#f6391e"/>
    <stop offset=".85" stop-color="#d51e10"/><stop offset="1" stop-color="#bb160b"/>
  </linearGradient>
  <linearGradient id="packetFold" x1=".1" y1=".1" x2=".93" y2=".35">
    <stop stop-color="#ff8051"/><stop offset=".35" stop-color="#ff5632"/><stop offset="1" stop-color="#ed301d"/>
  </linearGradient>
  <linearGradient id="thread" x1=".16" y1="0" x2=".86" y2="1">
    <stop stop-color="#fff19c"/><stop offset=".55" stop-color="#ffb43e"/><stop offset="1" stop-color="#ffe084"/>
  </linearGradient>
  <radialGradient id="goldStud" cx=".34" cy=".24" r=".84">
    <stop stop-color="#fffbd0"/><stop offset=".51" stop-color="#ffd456"/><stop offset="1" stop-color="#eb8509"/>
  </radialGradient>
</defs>
    <g stroke-linejoin="round" stroke-linecap="round">
      <rect x="3.83" y=".95" width="24.34" height="30.2" rx="4.22" fill="url(#packetSilk)" stroke="#aa210f" stroke-width="1.05"/>
      <rect x="5.25" y="2.34" width="21.5" height="27.25" rx="3.04" fill="none" stroke="url(#thread)" stroke-width=".8"/>
      <path d="M4.1 6Q16 19.7 27.9 6V4.5H4.1Z" fill="#af1c0b" opacity=".7"/>
      <path d="M4.23 5.56V4.7Q4.55 1.34 8 1.34H24Q27.76 1.43 27.77 5.56Q16 16.22 4.23 5.56Z" fill="url(#packetFold)"/>
      <path d="M5.5 4.53Q5.83 2.4 8 2.4H24Q26 2.4 26.48 4.45" stroke="#ffb67a" stroke-width=".87" fill="none"/>
      <path d="M4.49 5.78Q16 16.38 27.51 5.78" fill="none" stroke="#ffdf7c" stroke-width="1.35"/>
      <circle cx="16" cy="11.16" r="3.05" fill="#ae240b"/>
      <circle cx="16" cy="10.64" r="2.77" fill="url(#goldStud)" stroke="#ffed9b" stroke-width=".54"/>
      <path d="M7.52 25.06v2.27h2.33m12.3 0h2.33v-2.27" stroke="#ffc55e" stroke-width="1" fill="none"/>
    </g>`)

const spark = `<g id="spark"><path d="M0-5Q.6-.65 4.5 0Q.6.6 0 5Q-.6.6-4.5 0Q-.6-.65 0-5" fill="currentColor"/></g>`
export const lift = image('-4 -6 44 46', `
<defs>${spark}</defs>
  <g id="lift">
    <use href="#spark" transform="translate(2 7) scale(.82)" color="#ffab19"/>
    <use href="#spark" transform="translate(30 0) scale(1.04)" color="#ffbf29"/>
    <use href="#spark" transform="translate(33 6) scale(.46)" color="#ff7a26"/>
    <path d="M10 33v2.6m6-2.6v5.2m6-5.2v2.6" fill="none" stroke="#fba61b" stroke-linecap="round" stroke-width="1.45"/>
  </g>`)

export function clouds(color) {
  return image('0 0 292 72', `
<defs>
  <g id="petal"><path d="M0 0C-9-3-6-13-1-10.5Q0-9.9 1-10.5C6-13 9-3 0 0" fill="currentColor"/></g>
  <g id="blossom"><use href="#petal"/><use href="#petal" transform="rotate(72)"/><use href="#petal" transform="rotate(144)"/><use href="#petal" transform="rotate(216)"/><use href="#petal" transform="rotate(288)"/><circle r="3.1" fill="#f8c855"/><circle r="1.35" fill="#ffefb3"/></g>
  ${spark}
</defs>
<g color="${color}">
  <g fill="none" stroke="currentColor" stroke-width=".92" stroke-linejoin="round" stroke-linecap="round">
    <path opacity=".62" d="M2 59c45 1 48-21 84-15s42 21 83 7c49-17 73-41 121-29"/>
    <path opacity=".44" d="M22 59c35-6 38-18 67-12s51 25 93 5c27-13 66-39 109-26"/>
    <path opacity=".6" d="M80 60h40m-24 3h12m21-22h45m-34 3h14M216 50h51m-34 3h22"/>
    <path d="M200 48h67c10 0 11-12 2-12-4 0-6 3-5 5 1 2 4 2 4 0m-6 2c-5-3-7-8-5-12-2-14-25-12-23 1-11-4-15 10-6 10h25c9 0 8-13 1-14-8-1-10 8-5 9 4 1 5-3 3-4m-28 5c-10-5-13 7-5 7h32"/>
    <path d="M141 38h30c7 0 7-8 2-8-4 0-6 6-2 5m-5-1c-1-2-3-3-5-3-2-11-17-7-13 0-8-2-9 5-3 5h12c6 0 5-8 0-7-3 0-3 4-1 4"/>
    <path stroke-width="1.15" d="M294 5c-22-1-37 5-59 9-11 2-24-2-35 3m69-9c-10 0-17-6-23-5m-6 10c-14-1-24-10-37-9m10 10-14 9-14 3"/>
    <path stroke-width=".7" d="M292 7c-17-1-31 4-44 6M227 11l-4-6-6-1"/>
  </g>
  <g color="#e25b36" opacity=".78">
    <use href="#blossom" transform="translate(264 8) rotate(15) scale(.62)"/>
    <use href="#blossom" transform="translate(230 13) rotate(-17) scale(.48)"/>
    <use href="#blossom" transform="translate(197 23) scale(.31)"/>
    <path fill="currentColor" d="M205 5q-9-6-9-1 3 4 9 1M244 3q-6-4-8 0 0 4 8 0M115 37q-10-4-7-7 4-2 7 7M73 53q-8-2-6 2 2 2 6-2"/>
  </g>
  <use href="#spark" transform="translate(59 34) scale(.7)"/><use href="#spark" transform="translate(184 44) scale(.9)"/>
  <use href="#spark" transform="translate(91 22) scale(.42)"/><use href="#spark" transform="translate(286 33) scale(.65)"/>
  <circle cx="120" cy="51" r="1.6" fill="currentColor"/><circle cx="218" cy="24" r="1" fill="currentColor"/>
</g>`)
}
