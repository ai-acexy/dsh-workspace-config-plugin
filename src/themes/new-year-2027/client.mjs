import { createFireworks } from './fireworks.mjs'
import { copy, createWishPicker, face, fontString, styles, wishCard } from './greetings.mjs'
import { clamp, pick, rand } from './motion.mjs'
import { createScenes } from './parade.mjs'
import { mountLetter } from './letter.mjs'

// All strings and artwork are plugin-owned. Only the locale and measured bounds
// come from the panel. SVG references are scoped to one conversation.
/** @param {{ hero?: boolean, staticOnly?: boolean, composer?: object }} [options] */
export function mount(host, locale, artwork, options = {}) {
  const { hero, staticOnly, composer } = options
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (composer) return { dispose: mountLetter(host, composer, reduced) }
  const scenes = createScenes()
  const line = host.parentElement
  let summary = line.firstElementChild
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = artwork
  const $ = selector => root.querySelector(selector)
  const set = (el, key, value) => el.setAttribute(key, value)
  const move = (el, transform) => set(el, 'transform', transform)
  const visible = (el, show) => el.style.display = show ? '' : 'none'
  const pi = Math.PI
  const nextWish = createWishPicker()
  const language = locale?.startsWith('zh') ? 'zh-CN' : Object.hasOwn(copy, locale) ? locale : 'en'
  const hug = $('.hug'), gilt = $('.gilt'), backdrop = $('.backdrop')
  const pathArea = $('#area'), stage = $('.stage')
  const trigger=$('button.mark'), stamp=$('span.mark'), greeting=$('#greeting')
  const sprites={packet:$('#packet'),lamp:$('#lanterns'),wish:greeting}
  let clip = 'packet', elapsed = 0, playing = false
  let frame = 0, timer = 0, startAt = 0, lastPaint = 0
  let space = 0, wishWidth = 0, wishes = [], currentWish = '', previous = ''
  let allowed = false
  const { button: buttonLabel, wishes: phrases } = copy[language]
  set(trigger, 'aria-label', buttonLabel)
  trigger.title = buttonLabel

  const art=$('#art'), parade=$('#parade')
  const envelope=$('#envelope'), lining=$('#lining'), flap=$('#flap'), prize=$('#prize')
  const spares=$('#spares'), chaser=$('#chaser'), petal=$('#petal')
  const garland=$('#garland'), lead=$('#lead-lamp'), tail=$('#lead-tail')
  const little=$('#little-lamp'), fringe=$('#little-tail')
  const flecks=[...$('#dust').children]
  const soft=t=>t*t*(3-2*t)
  const cardScale=language==='zh-CN' ? .84 : .92
  let travel=0, hold=0, duration=0, paired=false

  // Keep the artwork small. Extra room lengthens the path, not the ornaments.
  function arrange() {
    paired=space>=92
    visible(spares,paired)
    visible(garland,paired)
    const span=clip==='wish' ? Math.ceil(wishWidth*cardScale) : paired ? 60 : 28
    travel=Math.max(0,space-span)
  }

  function redPacket(ms,fromCenter) {
    const beat=ms/175
    const open=soft(clamp((910-fromCenter)/320))
    const lift=soft(clamp((590-fromCenter)/440))
    const y=(1-open)*Math.sin(beat)*2.1+open*3.6
    const angle=(1-open)*(-9+Math.cos(beat)*10)
    move(envelope,`translate(${paired ? -13:0} ${y}) rotate(${angle})`)
    // The flap folds behind the coin before the coin clears the pocket.
    move(flap,`translate(0 -6) scale(1 ${1-open})`)
    move(lining,`translate(0 -6) scale(1 ${-.78*open})`)
    const toss=1-(1-lift)**2
    move(prize,`translate(0 ${-11.25*toss}) rotate(${(1-lift)*32}) scale(${.18+.82*Math.abs(Math.cos(pi*lift))} 1)`)
    set(prize,'opacity',clamp(lift*5))
    if(!paired)return
    move(chaser,`translate(6 ${Math.sin(beat-1.7)*4}) rotate(${ms*.095})`)
    move(petal,`translate(22 ${Math.sin(beat-3.4)*3}) rotate(${ms*.056}) scale(.47)`)
  }

  function lanterns(ms) {
    // Swing around each knot. The silk tassel follows the body with a short lag.
    const phase=ms/330
    const angle=-3+Math.sin(phase)*8
    move(lead,`translate(${paired ? -11:0} -7.5) rotate(${angle})`)
    move(tail,`translate(0 13.5) rotate(${11*Math.sin(phase-.85)})`)
    if(!paired)return
    move(little,`translate(11 -7.5) rotate(${-4+10*Math.sin(phase-1.1)}) scale(.81)`)
    move(fringe,`translate(0 13.5) rotate(${14*Math.sin(phase-2)})`)
  }

  function paint(ms) {
    // Keep the trip continuous across a resize, including the reading pause.
    const middle=ms-duration/2
    const dist=Math.abs(middle)
    const t=clamp((dist-hold/2)/((duration-hold)/2))
    const step=clip==='lamp' ? t : t*t*(2-t)
    const x=(space-Math.sign(middle)*travel*step)/2
    const enter=soft(clamp(ms/320)), exit=soft(clamp((ms-duration+320)/320))
    move(parade,`translate(${x} 13)`)
    set(art,'opacity',enter*(1-exit))
    if (space>=360) set(vignette,'opacity',enter*(1-.9*exit))
    if(clip==='packet')redPacket(ms,dist)
    if(clip==='lamp')lanterns(ms)
    if(clip==='wish') {
      const drift=t*Math.sin(ms/440)
      move(greeting,`translate(0 ${drift}) scale(${cardScale})`)
      // Before the reading pause, the four seal or lantern tiles settle in turn.
      const settle=middle+hold/2+620
      if(tiles.length && settle>=0) {
        tiles.forEach((tile,i)=>{
          const p=clamp((settle-i*96)/320)
          const bounce=Math.sin(pi*p)
          move(tile,wishStyle===3 ? `rotate(${bounce*8} 0 -9)` : `translate(0 ${-2.1*bounce})`)
        })
        if(settle>=620)tiles=[]
      }
    }
    const edge=clip==='wish' ? wishWidth*cardScale/2 : paired ? 25 : 9
    flecks.forEach((el,i)=>{
      const p=(ms/1400+i*.39)%1
      const pulse=Math.sin(pi*p)**2
      const sx=(i%2 ? -1:1)*(edge+2+p*8)
      const sy=(i<2 ? -4:8)-5*p
      set(el,'opacity',pulse)
      move(el,`translate(${sx} ${sy}) rotate(${p*60}) scale(${(i%3?2:3)*pulse})`)
    })
  }

  const artFor=new Map()
  function buildCards() {
    const lettering = language === 'zh-CN' ? null : document.createElement('canvas').getContext('2d')
    phrases.forEach(value => {
      const widths=styles.map(style=>{
        if(language==='zh-CN')return 105
        if(!lettering)return 48+value.length*13
        lettering.font=fontString(face(style,language),12)
        const m=lettering.measureText(value)
        return 48+Math.ceil(Math.max(m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight))
      })
      artFor.set(value,widths)
    })
  }
  let wishStyle=0, tiles=[]
  const fits=label=>styles.filter(i=>artFor.get(label)[i]*cardScale<=space)
  function writeWish(next,keep=false) {
    const choices=fits(next)
    if(!choices.length)return
    if(!(keep&&choices.includes(wishStyle)))wishStyle=nextWish('ribbon',choices)
    currentWish=next
    wishWidth=artFor.get(next)[wishStyle]
    greeting.innerHTML=wishCard(next,wishWidth-48,wishStyle,language)
    tiles=[...greeting.querySelectorAll('.tile')]
  }

  const rim=$('.rim'), charm=$('#charm'), firecrackers=$('#cracker-string')
  const year=$('#packet-year'), packet=$('#red-envelope'), outline=$('#speech')
  const switcher=$('#lamp-toggle'), vignette=$('#vignette')
  const scene=$('#scene'), palettes=['gold','jade','rose','iris','blue']
  const [switchLabel,turnOff,turnOn]=copy[language].parade
  set(switcher,'aria-label',switchLabel)
  $('#scene-palette').innerHTML=scenes.defs
  // The widest pose spans two children and the unrolled scroll.
  const sceneWidth=110
  let enabled=true, animated=false, fullScene=false

  // Each view references the same SVG. Rotate the head about the neck, never the hooves.
  const head=$('#lamb-head'), eyes=$('#lamb-eyes'), lids=$('#lamb-lids')
  const leftEar=$('#ear-left'), rightEar=$('#ear-right')
  const gestures=['blink','ears','blink','shake','double','ears','shake']
  let gestureIndex=0, gestureTimer=0, gestureFrame=0
  const awake=()=>allowed && !document.hidden
  const { launch, stopFireworks } = createFireworks(root, language, nextWish, awake,
    () => getComputedStyle(summary).colorScheme === 'dark')

  function lambPose(blink, angle, left, right, dip) {
    move(head,`translate(0 ${dip}) rotate(${angle} 0 26) rotate(-4)`)
    move(leftEar,`rotate(${left} -36 -2)`)
    move(rightEar,`rotate(${right} 36 -2)`)
    const openness=1-.91*blink
    move(eyes,`translate(0 ${5*(1-openness)}) scale(1 ${openness})`)
    const closed=soft(clamp((blink-.55)/.4))
    set(eyes,'opacity',1-closed)
    set(lids,'opacity',closed)
  }
  function stopLamb() {
    clearTimeout(gestureTimer)
    cancelAnimationFrame(gestureFrame)
    gestureFrame=gestureTimer=0
    move(firecrackers,'rotate(-3) scale(.96)')
    lambPose(0,0,0,0,0)
  }
  function scheduleLamb() {
    if(!awake())return stopLamb()
    if(gestureTimer || gestureFrame)return
    const delay=gestureIndex===0 ? 1350 : rand(3150,5250)
    gestureTimer=setTimeout(()=>perform(gestures[gestureIndex++%gestures.length]),delay)
  }

  function perform(kind) {
    stopLamb()
    if(!awake())return
    const duration={blink:260, double:575, ears:810, shake:1340}[kind]
    const start=performance.now()
    const blink=t=>soft(clamp(t/76))*soft(clamp((256-t)/125))
    const flick=t=>{
      const u=clamp(t/540)
      return 23*Math.sin(2*pi*u)*Math.sin(pi*u)*(1.25-u)
    }
    function draw(now) {
      const t=Math.max(0,now-start)
      if(!awake() || t>=duration){
        stopLamb()
        scheduleLamb()
        return
      }
      if(kind==='shake' || kind==='ears') {
        const u=t/duration
        move(firecrackers,`rotate(${-3+6*Math.sin(3*pi*u)*Math.sin(pi*u)}) scale(.96)`)
      }
      const earTime=kind==='ears' ? t : -1
      const shakeTime=kind==='shake' ? t : -1
      const u=clamp(shakeTime/1340)
      const sway=12*Math.sin(pi*u)*Math.sin(3*pi*u)
      const lag=2.8*Math.sin(pi*u)*Math.sin(3*pi*u-.65)
      const closing=Math.max(
        kind==='blink' || kind==='double' ? blink(t) : 0,
        kind==='double' ? blink(t-310) : 0,
        blink(shakeTime-550))
      lambPose(closing,sway,flick(earTime)+lag,-flick(earTime-135)+lag,closing*1.4+Math.sin(pi*u)*.65)
      gestureFrame=requestAnimationFrame(draw)
    }
    gestureFrame=requestAnimationFrame(draw)
  }
  function clearTasks() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    timer=frame=0
    vignette.removeAttribute('data-fading')
    vignette.removeAttribute('opacity')
    visible(art,false)
    playing=false
  }

  // The center has its own clock. Lighting the lantern must not cancel live shells.
  function choices() {
    if (space < sceneWidth) return wishes.length ? ['packet','lamp','wish'] : ['packet','lamp']
    return Object.keys(scenes.duration).filter(key => key !== 'wish' || wishes.length)
  }

  function drawStage(ms) {
    if (fullScene) vignette.innerHTML=scenes.render(space,clip,ms,currentWish)
    else paint(ms)
  }

  function scenery() {
    const fading=vignette.hasAttribute('data-fading')
    if (!enabled || space<360 || !(playing || fading || staticOnly || reduced.matches)) {
      vignette.replaceChildren()
      return
    }
    // Keep the last frame's faint clouds instead of redrawing the static, full-strength motif.
    if (fading && !fullScene) set(vignette,'opacity',.1)
    vignette.innerHTML=fading && fullScene ? scenes.render(space,clip,duration) : scenes.render(space)
  }

  function idle() {
    clearTasks()
    scenery()
    if (!animated || !enabled || document.hidden) return
    timer=setTimeout(() => begin(),rand(6000,8000))
  }

  function finish() {
    if (space<360) return idle()
    // The quiet interval starts only once the last trace of the scenery is gone.
    clearTasks()
    set(vignette,'data-fading','')
    scenery()
  }

  function begin(kind) {
    if (!animated || !enabled || document.hidden) return
    const pool=choices()
    if (!kind) kind=pick(pool.filter(key => key!==previous))
    if (!pool.includes(kind)) return
    clearTasks()
    previous=clip=kind
    set(scene,'data-palette',nextWish('scenery',palettes))
    playing=true
    fullScene=space>=sceneWidth && (clip!=='wish' || language==='zh-CN')
    if (fullScene) {
      if (clip==='wish') currentWish=nextWish('scroll',scenes.blessings)
      duration=scenes.duration[clip]
    } else {
      // Use measured local lettering for wider translations and compact sprites in tight spaces.
      if (clip==='wish') writeWish(nextWish('line',wishes))
      for (const [key, group] of Object.entries(sprites)) visible(group,clip===key)
      visible(art,true)
      arrange()
      hold=clip==='wish' ? 1800 : clip==='packet' ? 420 : 0
      duration=Math.max(3200,Math.min(6800,travel*12))+hold
      scenery()
    }
    startAt=performance.now()
    lastPaint=startAt
    elapsed=0
    drawStage(0)
    frame=requestAnimationFrame(tick)
    return true
  }

  function tick(now) {
    if (!playing) return
    elapsed=clamp(now-startAt,duration)
    if (elapsed>=duration) return finish()
    if (now-lastPaint>=1000/(fullScene?30:60)-1) {
      drawStage(elapsed)
      lastPaint=now
    }
    frame=requestAnimationFrame(tick)
  }

  function light() {
    set(switcher,'aria-checked',enabled && animated)
    switcher.disabled=!animated
    switcher.inert=!animated
    switcher.title=animated ? (enabled ? turnOff : turnOn) : ''
  }

  function toggle() {
    enabled=!enabled
    light()
    if (!enabled || !begin()) idle()
  }

  function reset() {
    stopFireworks()
    scheduleLamb()
    idle()
  }

  function focusPanel() {
    line.querySelector('button:enabled')?.focus({preventScroll:true})
  }

  function layout() {
    // The same panel can switch between a service button and a read-only settings label.
    if (summary !== line.firstElementChild) {
      resize.unobserve(summary)
      summary = line.firstElementChild
      resize.observe(summary)
    }
    const rect = line.getBoundingClientRect()
    const button = summary.getBoundingClientRect()
    const gap = parseFloat(getComputedStyle(line).columnGap) || 0
    const action = line.querySelector('.action')
    const end = action ? action.getBoundingClientRect().left - gap : rect.right
    const remaining = end - button.right
    const active = button.height > 0
    const showStage = active && remaining >= gap+26
    const mini = remaining < gap+40
    const wasAllowed = allowed
    const wasAnimated = animated
    const oldSpace = space
    allowed = showStage && !staticOnly && !reduced.matches
    const room = remaining - (mini ? 26 : 40)
    const headroom = active && button.top >= 24 && button.width >= 80
    const hang = headroom && room >= 18
    // The charm extends 13px. Reclaim 3px in compact rows before dropping a translated card.
    const inset = hang ? Math.max(15,Math.min(18,room-120)) : gap
    space = Math.max(0,Math.round(room-inset))
    animated = allowed && space >= 30 && headroom

    if (root.activeElement===trigger && !allowed || root.activeElement===switcher && !animated) focusPanel()
    line.toggleAttribute('data-skin',active)
    // The sticky composer scrolls over replies. Reserve the 24px switch and its focus ring
    // inside the dock. The picker already leaves 8px and standalone previews own their spacing.
    line.style.marginTop = active && hero !== undefined ? (hero ? '18px' : '28px') : oldMargin
    backdrop.hidden = !active || hero !== false
    stage.hidden = !showStage
    visible(gilt,active)
    visible(rim,active)
    visible(hug,headroom)
    switcher.hidden = !headroom
    light()
    if (active) {
      const top = button.top - rect.top
      const left = button.left - rect.left
      const box = { left: left + 'px', top: top + 'px', width: button.width + 'px', height: button.height + 'px' }
      Object.assign(gilt.style, box)
      Object.assign(rim.style, box)
      set(outline,'width',button.width-1.7)
      set(outline,'height',button.height-1.7)
      visible(packet,button.left>=9)
      visible(year,headroom && button.left>=9)
      // Leave a gap between the lettering and the lantern at the compact breakpoint.
      const scale = Math.min(.25,(button.width-61)/208)
      move(year,`translate(-7 ${-88*scale}) scale(${scale})`)
      visible(charm,hang)
      move(charm,`translate(${button.width-26} 0)`)
      hug.style.top = top - 22.41 + 'px'
      hug.style.left = left + button.width - 41.1 + 'px'
      switcher.style.top = top - 24 + 'px'
      switcher.style.left = left + button.width - 66 + 'px'
      stage.style.left = button.right - rect.left + inset + 'px'
      stage.style.width = Math.max(0,remaining-inset) + 'px'
      for (const mark of [trigger,stamp]) mark.classList.toggle('mini',mini)
      const interactive = allowed && typeof host.showPopover === 'function'
      trigger.hidden = !interactive
      stamp.hidden = interactive
      set(pathArea,'width',space)
    }
    if (animated && (!wasAnimated || oldSpace !== space)) {
      if (!artFor.size) buildCards()
      wishes = phrases.filter(label => fits(label).length)
    } else if (!animated) wishes = []

    if (!allowed || wasAllowed!==allowed) return reset()
    // A hidden switch must not leave an uncontrollable parade running.
    if (wasAnimated !== animated) return idle()
    if (oldSpace===space) return
    // Opening the tool list or resizing should not restart a running countdown.
    if (!playing && animated && (timer || space>=360 && vignette.hasAttribute('data-fading'))) return scenery()
    if (!playing || !animated || !choices().includes(clip)) return idle()
    if (!fullScene) {
      if (clip==='wish') {
        if (!wishes.includes(currentWish)) return idle()
        writeWish(currentWish,true)
      }
      arrange()
      scenery()
    } else if (space<sceneWidth) return idle()
    drawStage(elapsed)
  }

  const oldPosition = line.style.position
  const oldMargin = line.style.marginTop
  const resize = new ResizeObserver(layout)
  const changes = new MutationObserver(layout)
  let releaseLetter
  function dispose() {
    releaseLetter?.()
    resize.disconnect()
    changes.disconnect()
    document.removeEventListener('visibilitychange', reset)
    reduced.removeEventListener('change', layout)
    trigger.onclick = switcher.onclick = null
    vignette.onanimationend = null
    allowed = enabled = animated = false
    reset()
    if (root.activeElement) focusPanel()
    line.style.position = oldPosition
    line.removeAttribute('data-skin')
    line.style.marginTop = oldMargin
    root.replaceChildren()
  }

  try {
    line.style.position = 'relative'
    line.setAttribute('data-skin','')
    trigger.onclick = launch
    switcher.onclick = toggle
    vignette.onanimationend = event => {
      if (event.animationName !== 'recede' || !vignette.hasAttribute('data-fading')) return
      idle()
    }
    resize.observe(line)
    resize.observe(summary)
    changes.observe(line, { childList: true })
    reduced.addEventListener('change', layout)
    document.addEventListener('visibilitychange', reset)
    layout()
    releaseLetter = mountLetter(host)
    return { dispose, begin }
  } catch (error) {
    dispose()
    throw error
  }
}
