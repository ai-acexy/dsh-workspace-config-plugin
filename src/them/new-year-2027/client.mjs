import { createScenes } from './parade.mjs'
export { createScenes }

// All strings and artwork are plugin-owned. Only the locale and measured bounds
// come from the panel. SVG references are scoped to one conversation.
export function mount(host, locale, artwork, { hero, staticOnly } = {}, scenes = createScenes()) {
  const line = host.parentElement
  const summary = line.querySelector('.summary')
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  root.innerHTML = artwork
  const $ = selector => root.querySelector(selector)
  const set = (el, key, value) => el.setAttribute(key, value)
  const move = (el, transform) => set(el, 'transform', transform)
  const visible = (el, show) => el.style.display = show ? '' : 'none'
  const repeat = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join('')
  const clamp = (x, max=1) => Math.min(max, Math.max(0,x))
  const pi = Math.PI

  const copy = {
    'zh-CN': {
      button: '点小羊，闪出 2027 并放烟花',
      parade: ['中间走马灯', '关闭走马灯', '开启走马灯'],
      wishes: [
        '新年快乐', '所愿皆成', '万事如意', '平安喜乐',
        '心想事成', '喜气洋洋', '岁岁安康', '福星高照',
        '阖家幸福', '吉祥如意', '前程似锦', '好运连连',
        '顺风顺水', '金玉满堂', '福气满满', '花开富贵',
        '一帆风顺', '万事胜意', '岁岁欢愉', '如愿以偿',
        '三阳开泰', '大吉大利', '笑口常开', '新岁顺遂',
      ],
    },
    'en': {
      button: 'Tap the lamb for 2027 fireworks',
      parade: ['Festive parade', 'Turn off the parade', 'Turn on the parade'],
      wishes: [
        'Happy New Year!', 'Here’s to new beginnings!', 'May 2027 bring you joy!', 'Good luck!',
        'Wishing you peace', 'Love and laughter', 'Dream big!', 'Health and happiness',
        'A year of wonder', 'Shine on!', 'All the best!', 'May your wishes come true!',
      ],
    },
    'ja': {
      button: '子羊をタップして2027年の花火を上げる',
      parade: ['お正月のアニメーション', 'アニメーションをオフにする', 'アニメーションをオンにする'],
      wishes: [
        'あけましておめでとう！', '笑顔の一年に', 'すてきな一年を！', '幸せいっぱいの一年に',
        '願いがかないますように', '今年もよろしく！', '今年も元気に！', '福が来ますように',
        '幸多き一年に', 'よい一年を！', '心おだやかな一年に', '楽しい一年に！',
      ],
    },
    'es': {
      button: 'Toca el corderito para lanzar los fuegos artificiales de 2027',
      parade: ['Desfile de Año Nuevo', 'Desactivar el desfile', 'Activar el desfile'],
      wishes: [
        '¡Feliz Año Nuevo!', '¡Por nuevos comienzos!', '¡Que 2027 te traiga alegría!', '¡Mucha suerte!',
        '¡Paz y alegría!', '¡Salud y amor!', '¡Felices fiestas!', '¡Que se cumplan tus sueños!',
        '¡Un año de sonrisas!', '¡Todo lo mejor!', '¡Felicidad y prosperidad!', '¡Por un año inolvidable!',
      ],
    },
    'fr': {
      button: 'Touchez l’agneau pour lancer le feu d’artifice de 2027',
      parade: ['Défilé du Nouvel An', 'Désactiver le défilé', 'Activer le défilé'],
      wishes: [
        'Bonne année !', 'Meilleurs vœux !', 'Plein de joie pour 2027 !', 'Bonne santé !',
        'Que du bonheur !', 'Paix et joie !', 'Bonne chance !', 'Tous mes vœux !',
        'Que tes rêves se réalisent !', 'Amour et bonheur !', 'Une année pleine de rires !', 'À de nouvelles aventures !',
      ],
    },
    'de': {
      button: 'Auf das Lamm tippen und das Feuerwerk für 2027 zünden',
      parade: ['Neujahrsumzug', 'Umzug ausblenden', 'Umzug einblenden'],
      wishes: [
        'Frohes neues Jahr!', 'Auf neue Anfänge!', 'Viel Glück für 2027!', 'Alles Gute!',
        'Viel Erfolg!', 'Glück und Gesundheit!', 'Frieden und Freude!', 'Ein Jahr voller Wunder!',
        'Viel Freude!', 'Mögen Wünsche wahr werden!', 'Auf ein gutes Jahr!', 'Viele schöne Momente!',
      ],
    },
    'ru': {
      button: 'Нажмите на ягнёнка, чтобы запустить фейерверк в честь 2027 года',
      parade: ['Новогоднее шествие', 'Выключить шествие', 'Включить шествие'],
      wishes: [
        'С Новым годом!', 'Счастья в 2027 году!', 'Пусть мечты сбываются!', 'Здоровья и радости!',
        'Мира и добра!', 'Счастья и любви!', 'Удачи во всём!', 'Тепла и уюта!',
        'Побольше улыбок!', 'Чудес в новом году!', 'Светлых дней!', 'Всего наилучшего!',
      ],
    },
    'pt': {
      button: 'Toque no cordeirinho para lançar os fogos de artifício de 2027',
      parade: ['Desfile de Ano Novo', 'Desativar o desfile', 'Ativar o desfile'],
      wishes: [
        'Feliz Ano Novo!', 'A novos começos!', 'Muita alegria em 2027!', 'Boa sorte!',
        'Paz e amor!', 'Saúde e alegria!', 'Tudo de bom!', 'Um ano de sorrisos!',
        'Que os seus sonhos se realizem!', 'Amor e felicidade!', 'Muita prosperidade!', 'Um ano de paz!',
      ],
    },
  }

  // One motif can travel from a tiny card to a full-window burst.
  const motifs=[
    ['Kaiti SC, STKaiti, KaiTi', 'YuKyokasho, YuMincho', 'Palatino, Georgia, serif', 800, '#fff5c9'],
    ['Xingkai SC, STXingkai, Kaiti SC, STKaiti', 'Hiragino Mincho ProN, YuMincho', 'Snell Roundhand, Apple Chancery, Georgia, serif', 600, '#632023'],
    ['Songti SC, STSong, SimSun', 'Hiragino Mincho ProN, YuMincho', 'Baskerville, Times New Roman, serif', 800, '#ffedb5'],
    ['PingFang SC, Microsoft YaHei', 'Hiragino Sans, YuGothic', 'Avenir Next, Trebuchet MS, system-ui, sans-serif', 800, '#ffefb0'],
    ['Wawati SC, Hannotate SC, Yuanti SC, YouYuan', 'Hiragino Maru Gothic ProN, YuGothic', 'Chalkboard SE, Comic Sans MS, ui-rounded, sans-serif', 800, '#ac2a3c'],
    ['Songti SC, STSong, SimSun', 'YuMincho, Hiragino Mincho ProN', 'Georgia, Times New Roman, serif', 600, '#fff1c8'],
    ['Weibei SC, Baoli SC, STHeiti, SimHei', 'Hiragino Kaku Gothic ProN, YuGothic', 'Impact, Arial Black, system-ui, sans-serif', 900, '#fff5df'],
    ['HanziPen SC, Kaiti SC, STKaiti', 'YuKyokasho, YuMincho', 'Marker Felt, Optima, Trebuchet MS, sans-serif', 700, '#075559']
  ]
  const styles=motifs.map((_,i)=>i)
  function face(style,lang,year=false) {
    const [zh,ja,western,weight,color]=motifs[style]
    const serif=[0,1,2,5,7].includes(style)
    const local=lang==='zh-CN'?zh:lang==='ja'?ja:''
    const family=year||!local ? western : local+(serif?', Noto Serif CJK SC, serif':', Noto Sans CJK SC, sans-serif')
    const slant=(year||!local) && [1,5,7].includes(style) ? 'italic':'normal'
    return {family,weight,color,slant}
  }
  const fontString=(f,px)=>`${f.slant} ${f.weight} ${px}px ${f.family}`

  // Draw without replacement from the phrases that fit this particular surface.
  const decks=new Map()
  function nextWish(channel,pool) {
    let deck=decks.get(channel)
    const signature=pool.join('|')
    if(!deck || deck.signature!==signature || !deck.left.length) {
      const left=pool.slice()
      for(let i=left.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1))
        const old=left[i]
        left[i]=left[j]
        left[j]=old
      }
      if(left.length>1 && left.at(-1)===deck?.last)left.unshift(left.pop())
      deck={left,signature}
      decks.set(channel,deck)
    }
    return deck.last=deck.left.pop()
  }

  const language = locale?.startsWith('zh') ? 'zh-CN' : Object.hasOwn(copy, locale) ? locale : 'en'
  const hug = $('.hug'), gilt = $('.gilt'), backdrop = $('.backdrop')
  const pathArea = $('#area'), stage = $('.stage')
  const trigger=$('button.mark'), stamp=$('span.mark'), greeting=$('#greeting')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const sprites={packet:$('#packet'),lamp:$('#lanterns'),wish:greeting}
  let clip = 'packet', elapsed = 0, playing = false
  let frame = 0, timer = 0, startAt = 0, lastPaint = 0
  let space = 0, wishWidth = 0, wishes = [], currentWish = '', previous = ''
  let allowed = false, canDecorate = false, played = false
  let night = false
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
    const fade=soft(clamp(Math.min(ms,duration-ms)/320))
    move(parade,`translate(${x} 13)`)
    set(art,'opacity',fade)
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

  // A single transparent surface for every in-flight shell in this window.
  const forms=['peony','willow','rings','heart','stars']
  const festivalColors=[
    ['#e01c38','#ff5379','#ffbb2b'], ['#00799e','#10d1d0','#0259ed'],
    ['#8828e6','#d954ff','#ff4195'], ['#f37808','#ef2b25','#ffc536'],
    ['#146ae2','#2bb8ff','#9269ee'], ['#038858','#00d194','#e7b619']
  ]
  const golden=['#d67a10','#ffbd25','#ffe68b']
  const bright=['#ffdf35','#ff5522','#ff336d','#c65aff','#3373ff','#13d4e1','#0fd673']
  const rand=(a,b)=>a+Math.random()*(b-a)
  const pick=items=>items[Math.floor(Math.random()*items.length)]
  let sky=null, ctx=null, skyFrame=0, shots=[], cols=0, rows=0, lastForm=''
  let untilText=1, untilYear=0, colorIndex=0, shotIndex=0, wordIndex=0
  const totalLimit=16
  function resizeSky() {
    if(!sky)return
    cols=window.innerWidth
    rows=window.innerHeight
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(4200000/(cols*rows)))
    sky.width=Math.ceil(cols*ratio)
    sky.height=Math.ceil(rows*ratio)
    ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  function mountSky() {
    const canvas=document.createElement('canvas')
    const brush=canvas.getContext('2d')
    if(!brush)return false
    sky=canvas
    ctx=brush
    sky.dataset.workspaceFireworks = ''
    sky.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646'
    night = getComputedStyle(summary).colorScheme === 'dark'
    window.addEventListener('keydown', escape)
    set(sky,'aria-hidden','true')
    document.body.append(sky)
    resizeSky()
    window.addEventListener('resize',resizeSky)
    return true
  }
  function stopSky() {
    clearYear()
    window.removeEventListener('keydown', escape)
    cancelAnimationFrame(skyFrame)
    window.removeEventListener('resize',resizeSky)
    sky?.remove()
    sky=ctx=null
    skyFrame=0
    shots.length=0
  }

  function nextForm() {
    if(untilText--===0) {
      untilText=pick([1,2,3])
      if(untilYear--===0) {
        untilYear=pick([2,3,4])
        return 'year'
      }
      return 'wish'
    }
    lastForm=pick(forms.filter(form=>form!==lastForm))
    return lastForm
  }

  function particleOrnaments(ink,x,y,style,w) {
    ink.lineCap='round'
    for (const side of [-1,1]) {
      ink.save()
      ink.translate(x+side*(w/2+10), y)
      ink.scale(side,1)
      ink.lineWidth=4.2
      ink.beginPath()
      if(style===0){
        ink.moveTo(10,-44)
        ink.lineTo(10,44)
        ink.moveTo(0,-36)
        ink.lineTo(17,-36)
        ink.moveTo(0,36)
        ink.lineTo(17,36)
        ink.moveTo(12,-7)
        ink.bezierCurveTo(24,-17,32,0,47,-7)
        ink.lineTo(37,5)
        ink.lineTo(44,14)
        ink.quadraticCurveTo(26,9,12,9)
      } else if(style===1){
        ink.moveTo(2,31)
        ink.quadraticCurveTo(36,19,37,-22)
        for(const [cx,cy,r] of [[14,0,11],[35,-21,8],[37,20,6]]){
          for(let i=0;i<5;i++){
            const a=2*pi*i/5
            const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r
            ink.moveTo(px+r*.45,py)
            ink.arc(px,py,r*.45,0,2*pi)
          }
        }
      } else if(style===2){
        ink.moveTo(0,13)
        ink.lineTo(36,13)
        ink.bezierCurveTo(64,13,47,-17,33,-6)
        ink.bezierCurveTo(11,-40,-1,9,20,3)
        ink.quadraticCurveTo(31,-5,20,-6)
        ink.moveTo(13,22)
        ink.lineTo(44,22)
      } else if(style===4) {
        ink.moveTo(26,17)
        ink.bezierCurveTo(-22,-14,13,-39,26,-17)
        ink.bezierCurveTo(42,-40,72,-14,26,17)
        ink.moveTo(14,30)
        ink.lineTo(9,38)
      } else if(style===5 && side===-1) {
        ink.moveTo(28,-31)
        ink.bezierCurveTo(74,-12,39,52,4,18)
        ink.bezierCurveTo(29,28,47,-5,28,-31)
      } else if(style===6) {
        ink.moveTo(0,-56)
        ink.lineTo(32,-56)
        ink.lineTo(32,56)
        ink.lineTo(0,56)
        ink.moveTo(45,-39)
        ink.lineTo(45,39)
      } else if(style===7) {
        ink.moveTo(4,18)
        ink.bezierCurveTo(31,36,24,-16,51,-28)
        ink.quadraticCurveTo(3,-17,4,18)
        ink.moveTo(10,33)
        ink.quadraticCurveTo(26,25,43,34)
        ink.moveTo(14,9)
        ink.arc(12,9,2,0,2*pi)
      } else {
        for(const [cx,cy,r] of [[16,0,17],[38,-28,6],[33,24,4]]){
          ink.moveTo(cx,cy-r)
          ink.quadraticCurveTo(cx,cy,cx+r,cy)
          ink.quadraticCurveTo(cx,cy,cx,cy+r)
          ink.quadraticCurveTo(cx,cy,cx-r,cy)
          ink.quadraticCurveTo(cx,cy,cx,cy-r)
        }
      }
      ink.stroke()
      ink.restore()
    }
  }

  // Fit long phrases on two balanced lines without breaking words.
  function splitWish(label,ink) {
    if(ink.measureText(label).width<=535)return [label]
    const glyphs=Array.from(label)
    let cut=0, best=Infinity
    for(let i=1;i<glyphs.length;i++) {
      if(language==='ja' ? /[！。、]/.test(glyphs[i]) : glyphs[i]!==' ')continue
      const width=Math.max(...[glyphs.slice(0,i),glyphs.slice(i)].map(a=>ink.measureText(a.join('').trim()).width))
      if(width<best) {best=width;cut=i}
    }
    return cut?[glyphs.slice(0,cut).join('').trim(),glyphs.slice(cut).join('').trim()]:[label]
  }

  const brushDigits='M16 36C34 -4 118 -10 81 37C59 64 19 75 2 105Q36 86 88 100C97 102 105 82 116 65M165 9C128 0 87 105 123 106C161 108 204 1 166 8Q147 12 145 38M210 36C232 -4 314 -10 277 37C254 63 216 77 198 104Q239 85 287 100M302 25Q354 -2 416 8Q350 53 336 103'
  const brushSwash='M301 65L392 51M54 136Q237 104 376 119Q390 122 367 128'
  // A single continuous-looking brush stroke for the year.
  function scriptYear(ink) {
    ink.save()
    ink.translate(-208,-55)
    ink.lineWidth=12
    ink.lineJoin=ink.lineCap='round'
    ink.stroke(new Path2D(brushDigits))
    ink.lineWidth=5.6
    ink.stroke(new Path2D(brushSwash))
    ink.restore()
  }
  // Bevel the seven strokes so the year also reads at small sizes.
  function digitalYear(ink) {
    const bar=new Path2D('M-32 0L-25-7H25L32 0L25 7H-25Z')
    const segments=[[0,-64,0],[34,-32,1],[34,32,1],[0,64,0],[-34,32,1],[-34,-32,1],[0,0,0]]
    const year=['01346','012345','01346','012']
    year.forEach((digits,i)=>{
      for(const index of digits) {
        const [x,y,vertical]=segments[index]
        ink.save()
        ink.translate((i-1.5)*112+x,y)
        if(vertical) {
          ink.rotate(pi/2)
          ink.scale(.88,1)
        }
        ink.fill(bar)
        ink.restore()
      }
    })
  }
  function paintLetter(ink,str,f,size,x,y,angle,style,outline) {
    ink.save()
    ink.translate(x,y)
    ink.rotate(angle*pi/180)
    ink.font=fontString(f,size)
    const m=ink.measureText(str)
    const left=(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2
    const base=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2
    ink.lineJoin='round'
    ink.lineWidth=outline?5.2:Math.max(1.8,size*[.022,.032,.016,.013,.03,.018,.012,.026][style])
    if(!outline)ink.fillText(str,left,base)
    ink.strokeText(str,left,base)
    ink.restore()
  }

  // Draw type and gold trim into separate channels of one local sampling mask.
  function glyphPoints(label,style) {
    const mask=document.createElement('canvas')
    const ink=mask.getContext('2d',{willReadFrequently:true})
    if(!ink)return null
    const year=label==='2027'
    const four=year||language==='zh-CN'
    const seal=style===6&&four&&!year
    const f=face(style,language,year)
    mask.width=seal?294:612
    mask.height=seal?284:246
    ink.translate(mask.width/2,mask.height/2)
    ink.lineCap='round'
    let w=476
    if(year && style===1)scriptYear(ink)
    else if(year && style===6)digitalYear(ink)
    else if(four) {
      const step=seal?106:112
      w=step*4
      Array.from(label).forEach((ch,i)=>{
        const side=i-1.5
        const tilt=[0,-7,0,0,[-12,7,-7,11][i],side*11,0,-6][style]
        const x=seal ? (i%2-.5)*step : side*step
        const y=seal ? (Math.floor(i/2)-.5)*step : [0,-side*11,0,Math.abs(side)===.5?11:-5,i%2?14:-14,side*side*19-22,0,Math.sin(i*2.3)*15][style]
        const size=year ? [140,0,148,96,138,131,0,142][style] : [99,103,96,78,95,94,91,93][style]
        paintLetter(ink,ch,f,size,x,y,tilt,style,year&&style===2)
        if(style===3) {
          ink.save()
          ink.translate(x,y)
          ink.strokeStyle='#f00'
          ink.lineWidth=3.7
          ink.beginPath()
          ink.ellipse(0,0,53,55,0,0,2*pi)
          ink.moveTo(-18,-55)
          ink.lineTo(18,-55)
          ink.moveTo(0,-55)
          ink.lineTo(0,-82)
          ink.moveTo(-17,55)
          ink.lineTo(17,55)
          ink.moveTo(0,55)
          ink.lineTo(0,74)
          ink.stroke()
          ink.restore()
        }
      })
    } else {
      ink.font=fontString(f,79)
      const lines=splitWish(label,ink)
      const max=Math.max(...lines.map(line=>{
        const m=ink.measureText(line)
        return Math.max(m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight)
      }))
      const size=Math.min(84,Math.floor(79*464/max))
      w=Math.ceil(max*size/79)
      lines.forEach((line,i)=>paintLetter(ink,line,f,size,0,(i-(lines.length-1)/2)*size*1.17,
        [0,-4,0,0,3,0,0,-3][style],style,false))
    }
    ink.strokeStyle='#f00'
    if(seal) {
      ink.lineWidth=5
      ink.strokeRect(-119,-119,238,238)
      ink.lineWidth=3
      for(let i=0;i<4;i++){
        ink.rotate(pi/2)
        ink.stroke(new Path2D('M-84-130H-130V-84M-106-119V-106H-119'))
      }
    } else particleOrnaments(ink,0,0,style,w)
    const pixels=ink.getImageData(0,0,mask.width,mask.height).data
    const dots=[]
    const step=2.75
    for(let y=1;y<mask.height;y+=step) {
      for(let x=1;x<mask.width;x+=step) {
        const at=4*(Math.floor(y)*mask.width+Math.floor(x))
        if(pixels[at+3]<86)continue
        dots.push({
          x:x-mask.width/2+rand(-.76,.76),y:y-mask.height/2+rand(-.76,.76),
          vx:rand(-23,23),vy:rand(-26,19),seed:Math.random(),phase:rand(0,2*pi),
          gold:pixels[at]>130
        })
      }
    }
    if(!dots.length)return null
    return {dots,width:mask.width,height:mask.height,style,seal}
  }

  // The little lamb at the end of the row has its own blink and a single reusable year display.
  const sparkFace=$('#spark-face'), sparkEyes=$('#spark-eyes'), sparkLids=$('#spark-lids')
  const yearSpot=$('#spark-year')
  const yearKinds=['lanterns','ink','clouds','candy','seals','stars']
  let blinkTimer=0, closed=false, flash=null
  function squint(value) {
    if(value===closed)return
    closed=value
    set(sparkEyes,'opacity',closed?0:1)
    set(sparkLids,'opacity',closed?1:0)
  }
  function watchLamb(suspend=false) {
    if(suspend||!allowed||document.hidden||sky) {
      clearTimeout(blinkTimer)
      blinkTimer=0
      if(!flash)squint(false)
      return
    }
    if(blinkTimer)return
    blinkTimer=setTimeout(()=>{
      blinkTimer=0
      squint(!closed)
      watchLamb()
    },closed?155:rand(2050,4050))
  }

  function yearArt(kind) {
    const stars=`<g class="twinkles" fill="#f1a21e">
      <use href="#shine" transform="translate(-27 -4) scale(2.8)"/>
      <use href="#shine" transform="translate(27 2) scale(2.5)"/>
      <circle cx="-26" cy="4" r=".9"/><circle cx="25" cy="-5" r="1.15"/>
    </g>`
    if(kind==='ink')return `<g transform="rotate(-6)" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-25-4Q-10-10 24-6L21-4 26-4 23 0 25 4Q0 5-27 7L-23 4-26 3-23 0-25-1" fill="#b42622" stroke="#e9983e" stroke-width=".65"/>
      <g transform="translate(-20 -5.4) scale(.094)" fill="none" stroke="#fff1ba">
        <path d="${brushDigits}" stroke-width="16"/>
        <path d="${brushSwash}" stroke="#ffb727" stroke-width="10"/>
      </g></g>${stars}`
    if(kind==='clouds')return `<g fill="#075655" stroke="#dfa64c" stroke-width=".85">
      <path d="M-16-8H16Q16-4 21-4V4Q16 4 16 8H-16Q-16 4-21 4V-4Q-16-4-16-8Z"/>
      <text y="4.6" fill="#ffefa8" stroke="none" font-weight="bold" text-anchor="middle" font-size="14" font-family="Georgia,serif">2027</text>
      <g color="#dda134"><use href="#cloud" transform="translate(-30 0) scale(.28 .43)"/><use href="#cloud" transform="translate(30 0) scale(-.28 .43)"/></g>
      </g>${stars}`
    let art=''
    if(kind==='lanterns')art='<path d="M-27-10Q0-3 27-10" stroke="#d59b32" stroke-width=".94" fill="none"/>'
    if(kind==='stars')art='<path d="M-24 5Q-26-10 0-10Q26-10 24 5L19 9Q0 4-19 9Z" fill="#373364" stroke="#e6b44f" stroke-width=".8"/>'
    const step=kind==='stars'?9:11.7
    return art+repeat(4,i=>{
      const side=i-1.5, outer=Math.abs(side)>1
      const y=kind==='stars'?(outer?1.4:-1.6):kind==='lanterns'?(outer?-1:1):i%2?1:-1
      const angle=kind==='stars'?side*11:kind==='lanterns'?0:(i%2?8:-8)
      let tile='', fill='#fff1b5', size=12, family='Georgia,serif', stroke='none'
      if(kind==='lanterns') {
        tile=`<rect x="-2.4" y="-7.4" width="4.8" height="14.8" rx="1" fill="url(#foil)" stroke="#bd701a" stroke-width=".55"/>
          <path d="M0 7v2" stroke="#de4720" stroke-width="1.6"/>
          <ellipse rx="5.55" ry="6.3" fill="url(#vermilion)" stroke="#a72014" stroke-width=".5"/>`
        size=10.4
      } else if(kind==='seals') {
        tile=`<rect x="-5.3" y="-6.7" width="10.6" height="13.4" rx="1.45" fill="${i%2?'#fff3d3':'#bb2318'}" stroke="#c9301c" stroke-width=".86"/>`
        fill=i%2?'#bf2316':'#fff3d3'
        family='American Typewriter,Georgia,serif'
        size=11.6
      } else if(kind==='candy') {
        family='Chalkboard SE,Arial Rounded MT Bold,system-ui,sans-serif'
        size=14.5
        stroke='#fff5da'
        fill=['#cd3842','#d17319','#087d6f','#a33d75'][i]
      }
      return `<g transform="translate(${side*step} ${y}) rotate(${angle})"><g class="year-digit">${tile}
        <text y="${size*.336}" font-size="${size}" fill="${fill}" font-family="${family}" text-anchor="middle" font-weight="900" stroke="${stroke}" stroke-width="2.1" paint-order="stroke fill">${'2027'[i]}</text></g></g>`
    })+stars
  }

  function lightYear(start) {
    const kind=nextWish('head',yearKinds)
    yearSpot.innerHTML=yearArt(kind)
    flash={kind,start,digits:[...yearSpot.querySelectorAll('.year-digit')],stars:yearSpot.querySelector('.twinkles')}
    drawYear(start)
  }
  function clearYear() {
    if(!flash)return
    flash=null
    yearSpot.replaceChildren()
    set(yearSpot,'opacity',0)
    sparkFace.removeAttribute('transform')
    squint(false)
  }
  // Share the fireworks clock. Repeated clicks replace the local flourish, never an earlier shell.
  function drawYear(now) {
    if(!flash)return
    const {kind,start,digits,stars}=flash
    const ms=Math.max(0,now-start)
    if(ms>=1490)return clearYear()
    const hop=Math.sin(pi*clamp(ms/390))
    squint(ms<185)
    move(sparkFace,`translate(0 ${-1.65*hop}) rotate(${6*hop})`)
    const t=clamp(ms/360), rise=1-(1-t)**3
    const out=soft(clamp((ms-1110)/380))
    const scale=.55+.45*rise+.12*Math.sin(pi*t)
    const x=kind==='ink'?-11*(1-rise):0
    const twist=(kind==='seals'?16:kind==='stars'?-17:0)*(1-rise)
    set(yearSpot,'opacity',clamp(ms/90)*(1-out))
    move(yearSpot,`translate(${x} ${-18-7*rise-4*out}) rotate(${twist}) scale(${kind==='clouds'?rise:scale} ${scale})`)
    set(stars,'opacity',.67+.33*Math.sin(ms*.016))
    digits.forEach((digit,i)=>{
      const u=clamp((ms-i*56)/330)
      const wave=Math.sin(pi*u)
      const swing=kind==='lanterns'?Math.sin(ms*.012+i)*6*(1-out):0
      const y=kind==='lanterns'?-4*(1-u):kind==='candy'?-3*wave:2*(1-u)
      move(digit,`translate(0 ${y}) rotate(${swing}) scale(${.5+.5*soft(u)+.24*wave})`)
    })
  }

  function launch() {
    if(!allowed||document.hidden)return
    if(!sky&&!mountSky())return
    watchLamb(true)
    const kind = nextForm()
    const label = kind === 'year' ? '2027' : kind === 'wish' ? nextWish('sky', phrases) : ''
    const glyph=label ? glyphPoints(label,nextWish('lettering',styles)) : null
    const id=shotIndex++
    const tint=kind==='willow' ? golden : kind==='heart' ? festivalColors[0] : festivalColors[colorIndex++%festivalColors.length]
    const pos=glyph ? [[.537,.431],[.266,.3],[.732,.57],[.55,.32]][wordIndex++%4]
      : [[.28,.32],[.72,.23],[.78,.48],[.43,.23],[.2,.45],[.57,.42],[.6,.19]][id%7]
    const start=performance.now()
    const arrival=rand(520,790)
    const x=pos[0]+rand(-.04,.04), y=pos[1]+rand(-.02,.02)
    const radius=rand(.135,.208)
    const stars=glyph ? [] : sparks(kind,tint)
    const end=glyph ? 2570 : kind==='willow' ? 2680 : 2140
    if(shots.length>=totalLimit) shots.shift()
    shots.push({start,arrival,end,x,y,radius,kind,glyph,stars,tint,wind:rand(-27,27),launchX:clamp(x+rand(-.18,.18)),tone:id%3})
    lightYear(start)
    if(!skyFrame)skyFrame=requestAnimationFrame(drawSky)
  }

  // Distribute sparks in concentric shells, a parametric heart or a group of smaller bursts.
  function sparks(kind,tint) {
    const list=[]
    const add=(x,y,c,g,delay=0,fromX=0,fromY=0)=>{
      list.push({x,y,c,g,delay,fromX,fromY,seed:Math.random(),phase:rand(0,2*pi)})
    }
    const n=kind==='willow'?72:kind==='heart'?108:132
    for(let i=0;i<n;i++){
      const angle=i*2*pi/n
      if(kind==='heart') {
        const x=Math.sin(angle)**3
        const y=-(13*Math.cos(angle)-5*Math.cos(2*angle)-2*Math.cos(3*angle)-Math.cos(4*angle))/16
        const r=i%2 ? .94 : .77
        add(x*r,y*r,tint[i%2],.14)
      }else if(kind==='rings'){
        const ring=i%2
        const r=ring ? .6 : 1
        const x=r*Math.cos(angle), y=r*Math.sin(angle)*(ring ? .65 : .88)
        const tilt=ring ? -.52 : .42
        add(x*Math.cos(tilt)-y*Math.sin(tilt),y*Math.cos(tilt)+x*Math.sin(tilt),bright[Math.floor(i*7/n)],.2)
      }else if(kind==='stars') {
        const branch=Math.floor(i/22)*pi/3
        const rad=rand(.14,.38)
        add(Math.cos(angle*6)*rad,Math.sin(angle*6)*rad,pick(tint),.29,300+(i%3)*42,
          .72*Math.cos(branch),.62*Math.sin(branch))
      }else{
        const willow=kind==='willow'
        const rad=willow ? rand(.63,1.03) : i%4===0 ? rand(.19,.56) : rand(.64,1.07)
        const a=angle+rand(-.019,.019)
        const x=Math.cos(a)*rad
        const y=willow ? Math.sin(a)*rad*.74-.32 : Math.sin(a)*rad
        add(x,y,willow ? pick(golden) : i%4===0 ? tint[2] : pick(tint.slice(0,2)),willow ? rand(.73,1.54) : rand(.21,.46))
      }
    }
    return list
  }

  function glimmer(x,y,r,color,opacity) {
    if(opacity<=0)return
    ctx.fillStyle=color
    ctx.globalAlpha=clamp(opacity*.16)
    ctx.fillRect(x-r,y-r,2*r,2*r)
    ctx.globalAlpha=clamp(opacity)
    ctx.fillRect(x-r*.53,y-r*.53,r*1.06,r*1.06)
  }
  function star(x,y,r,color,opacity) {
    ctx.globalAlpha=clamp(opacity)
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.moveTo(x,y-r)
    ctx.lineTo(x+.17*r,y-.15*r)
    ctx.lineTo(x+.86*r,y)
    ctx.lineTo(x+.17*r,y+.15*r)
    ctx.lineTo(x,y+r)
    ctx.lineTo(x-.17*r,y+.15*r)
    ctx.lineTo(x-.86*r,y)
    ctx.lineTo(x-.17*r,y-.15*r)
    ctx.closePath()
    ctx.fill()
  }
  function segment(x,y,tx,ty,w,color,alpha) {
    ctx.lineWidth=w
    ctx.strokeStyle=color
    ctx.globalAlpha=clamp(alpha)
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(tx,ty)
    ctx.stroke()
  }
  function rocket(shell,x,y,u) {
    const start=shell.launchX*cols
    const px=t=>start+(x-start)*t+shell.wind*Math.sin(t*pi)
    const py=t=>y+(rows+8-y)*(1-t)**1.55
    const shade=shell.glyph ? '#ef9e24':shell.tint[0]
    for(let i=0;i<17;i++){
      const t=u-i*.009
      if(t<0)break
      const a=(1-i/17)**1.4
      segment(px(t),py(t),px(t-.01),py(t-.01),.65+1.6*a,shade,a)
      if(i%2)glimmer(px(t)+Math.cos(40*t)*3,py(t)+1,1.5,'#ffbd4a',a)
    }
    glimmer(px(u),py(u),3.6,shade,1)
    star(px(u),py(u),3.8,'#fff6ad',1)
  }


  const colorsByStyle=[
    ['#b71813','#de4a0c','#ba240c', '#ff6845','#ffd45e','#ff9440'],
    ['#84103c','#c41d50','#e25353', '#ff87ae','#ffe2ba','#ff737d'],
    ['#00524e','#0b8463','#03697b', '#5be4e0','#88ffcf','#c5ff96'],
    ['#a11223','#d32909','#ed6519', '#ff6469','#ffb82f','#ff8363'],
    ['#b41152','#d03243','#922483', '#ff7ad1','#ffd0a1','#ff838d'],
    ['#49369d','#724fd3','#284eb2', '#b29dff','#ffa6ef','#76e9ff'],
    ['#921311','#d5391b','#b11c17', '#ff716b','#ffb276','#ff8a5d'],
    ['#066891','#16835d','#084885', '#5beaff','#8fffab','#92adff']
  ]
  function constellation(shell,x,y,age,scale,night) {
    const {dots,style,width,height,seal}=shell.glyph
    const p=age/shell.end
    const fall=clamp((age-1570)/1000)
    const tail=fall*fall, gravity=tail*63
    const opacity=clamp(age/140)*clamp((1-p)*2.75)
    const haze=clamp((age-220)/425)*clamp((2130-age)/550)
    if(haze>0) {
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(width*scale*(seal?1.03:.79),Math.max(35,height*scale*(seal?1.03:.68)))
      const halo=ctx.createRadialGradient(0,0,0,0,0,1)
      halo.addColorStop(0,night?'#160f1af5':'#fffaf1fa')
      halo.addColorStop(.57,night?'#160f1ae3':'#fffaf1e0')
      halo.addColorStop(1,night?'#160f1a00':'#fffaf100')
      ctx.fillStyle=halo
      ctx.globalAlpha=haze
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    const colors=colorsByStyle[style]
    const trim=night?'#ffdf7d':'#c27508'
    const step=shots.length>8?2:1
    const size=Math.max(.78,scale*2.29)*Math.sqrt(step)
    const sweep=style===1||style===7
    const spin=style===2||style===5
    const turn=spin?1.65*(1-clamp(age/700))**2:0
    const cos=Math.cos(turn),sin=Math.sin(turn)
    for(let i=0;i<dots.length;i+=step) {
      const d=dots[i]
      const delay=sweep?330*(.5+d.x/width):seal?190*(.5+d.y/height):0
      if(age<delay)continue
      const settle=1-(1-clamp((age-delay)/(sweep?475:675)))**3
      const r=settle*(1+(1-settle)*d.seed*.68)
      const spread=Math.sin(pi*settle)
      const px=x+scale*((cos*d.x-sin*d.y)*r+d.vx*(tail+spread*1.4))+tail*shell.wind
      const py=y+scale*((sin*d.x+cos*d.y)*r+d.vy*(tail+spread*1.6)-(style===3?spread*75:0))+gravity*(.45+d.seed)
      const flicker=.81+.19*Math.sin(age*.016+d.phase)
      const band=clamp(Math.floor(3*(.5+d.x/width)+d.seed*.64-.32),2)
      const c=d.gold?trim:colors[(night?3:0)+band]
      glimmer(px,py,size*(.74+d.seed*.49),c,opacity*flicker)
      if(i%34===0&&age>400&&flicker>.87)star(px,py,1.6+size*1.2,night?'#fffdd3':'#ffb317',opacity*.9)
    }
    for(let i=0;i<38;i++) {
      const a=i*2.4
      const dx=(width*.52+(i%6)*6)*scale*Math.cos(a)
      const dy=(height*(seal ? .57 : .37)+(i%4)*9)*scale*Math.sin(a)
      const d=1-(1-clamp(age/1600))**3
      glimmer(x+d*dx,y+d*dy+gravity,1.9,colors[(night?3:0)+i%3],opacity*(.54+.28*Math.sin(age*.014+i)))
    }
  }

  function blossom(shell,x,y,age,r,night) {
    const willow=shell.kind==='willow'
    const rich=shots.length<7
    const tint=shell.tint
    if(age<250) {
      star(x,y,13*(1-age/250),tint[1],.68)
      glimmer(x,y,11*(1-age/290),tint[2],.62)
    }
    if(shell.kind==='stars'&&age<420) {
      for(let k=0;k<6;k++){
        const a=k*pi/3, t=clamp(age/372)
        const dx=.72*r*Math.cos(a), dy=.62*r*Math.sin(a)
        segment(x+dx*t,y+dy*t,x+dx*t*t,y+dy*t*t,1.8,tint[k%3],1-t*.7)
      }
    }
    for(let i=0;i<shell.stars.length;i++){
      const s=shell.stars[i]
      const p=(age-s.delay)/(shell.end-s.delay)
      if(p<0)continue
      const life=.71+s.seed*.29
      const fade=clamp((life-p)*3.1)
      if(!fade)continue
      const startX=x+r*s.fromX,startY=y+r*s.fromY
      const dx=t=>r*s.x*(1-(1-t)**3.9)+shell.wind*t*t
      const dy=t=>r*(s.y*(1-(1-t)**3.9)+s.g*t*t)
      const tx=startX+dx(p), ty=startY+dy(p)
      const sparkle=.77+.23*Math.cos(s.phase+age*.021)
      const a=fade*sparkle
      const width=(willow?1.8:1.52)*(.7+s.seed*.56)*Math.min(1.3,r/105)
      const trail=willow ? .185 : shell.kind==='heart'||shell.kind==='rings' ? .044 : .091
      const count=rich ? willow?6:3 : 1
      if(p<.62||willow){
        let ox=tx,oy=ty
        for(let j=1;j<=count;j++) {
          const t=Math.max(0,p-trail*j/count)
          const sx=startX+dx(t),sy=startY+dy(t)
          const strength=1-(j-.4)/count
          segment(ox,oy,sx,sy,Math.max(.42,width*strength),s.c,a*strength*.88)
          ox=sx
          oy=sy
        }
      }
      glimmer(tx,ty,1.35+width*.64,s.c,a)
      if(i%9===0 && sparkle>.9)star(tx,ty,3.5,night?'#fff7b2':tint[0],a)
      if(rich && (willow||i%3===0)) {
        const t=Math.max(0,p-(i%8+1)*.012)
        glimmer(startX+dx(t)+3*Math.cos(i),startY+dy(t)+5*Math.sin(i),1.5,s.c,a*.78)
      }
    }
  }

  function drawSky(now) {
    skyFrame=0
    drawYear(now)
    ctx.clearRect(0,0,cols,rows)
    ctx.lineCap='round'
    shots=shots.filter(s=>now-s.start<s.arrival+s.end)
    for(const shell of shots) {
      const age=Math.max(0,now-shell.start)-shell.arrival
      const r=Math.min(212,cols*.235,rows*shell.radius)
      const g=shell.glyph
      const scale=g ? Math.min(1.08,cols*.91/g.width,rows*.36/g.height,Math.min(570,Math.max(cols*.43,370))/g.width) : 1
      const margin=g ? g.width*scale/2+12 : r*1.04
      const x=margin+clamp(shell.x*cols-margin,Math.max(0,cols-margin*2))
      const y=Math.max(shell.y*rows,g ? g.height*scale*.54+12:r+12)
      if(age<0)rocket(shell,x,y,1+age/shell.arrival)
      else if(g)constellation(shell,x,y,age,scale,night)
      else blossom(shell,x,y,age,r,night)
    }
    if (shots.length)skyFrame=requestAnimationFrame(drawSky)
    else stopFireworks()
  }

  // Leave room for strokes and ornaments on both ends of the lettering.
  function wishCard(label,width,style,lang) {
    const b=width/2+9
    const {family,weight,color,slant}=face(style,lang)
    const four=lang==='zh-CN'
    const pair=art=>[-1,1].map(s=>`<g transform="translate(${s*b} 0) scale(${s} 1)">${art}</g>`).join('')
    const shine=(x,y,r,fill='#f6b139')=>`<use href="#shine" transform="translate(${x} ${y}) scale(${r})" fill="${fill}"/>`
    let backing=''
    if(style===0) {
      backing=`<rect x="${-b}" y="-10" width="${2*b}" height="20" fill="url(#vermilion)" rx="1" stroke="#97210d" stroke-width=".6"/>
        <path d="M${-b} -8.3H${b}M${-b} 8.3H${b}" stroke="#ffce60" stroke-width=".6"/>
        ${pair(`<path d="M0 0Q6-5 11-1L9 2 11 4Q6 1 0 3" fill="#d93014"/>
          <rect x="-2" y="-12" width="4" height="24" rx="1.5" fill="url(#foil)" stroke="#ba6420" stroke-width=".55"/>
          <path d="M-1.6-9H1.6M-1.6 9H1.6" stroke="#bc4617" stroke-width="1.35"/>
          ${shine(8,-6,2.4)}`)}`
    } else if(style===1) {
      backing=`<path d="M${-b-9} -5l5-2-3-2L${b+5} -10l-2 3 6 1-4 3 5 2-6 3 4 3-7 1 4 2L${-b-8} 10l4-3-5-1 4-3-6-1 6-4Z" fill="#ffebce" stroke="#e7ab6a" stroke-width=".5"/>
        <g transform="translate(${-b} 0)">
          <path d="M-13 8C-6 4 1 6 5-10M-3 5L-8-7M-6-1L-1-4" stroke="#763428" fill="none" stroke-width="1.1"/>
          <use href="#plum" transform="translate(-7 -4) scale(.8)" color="#b52231"/>
          <use href="#plum" transform="translate(1 2) scale(.58)" color="#ee6856"/>
          <circle cx="5" cy="-9" r="1.8" fill="#bb2627"/>
        </g>
        <g transform="translate(${b+1} 1) rotate(8)">
          <rect x="-3.4" y="-6" width="6.8" height="12" rx="1" fill="#b33325"/>
          <path d="M-2-4H2V-1H-2ZM0-4V0M-2 1H2V4H-2V2H0V5" fill="none" stroke="#ffe0ae" stroke-width=".6"/>
          <use href="#plum" transform="translate(8 -7) scale(.45)" color="#ee6553"/>
          <path d="M6 9q2-6 6-4q-2 5-6 4" fill="#dd5142"/>
        </g>`
    } else if(style===2) {
      backing=`<path d="M${-b} -10H${b}q1 5 6 6v8q-5 1-6 6H${-b}q-1-5-6-6v-8q5-1 6-6Z" fill="#084e50" stroke="#caa34e" stroke-width=".9"/>
        <path d="M${-b+2} -8.1H${b-2}M${-b+2} 8.1H${b-2}" stroke="#ebc67a" stroke-width=".55"/>
        ${pair(`<path d="M-2 4Q3 1 1-3M-1 6H10Q14 6 12 3Q11 1 9 3" fill="none" stroke="#efb458"/>
          <use href="#cloud" transform="translate(14 0) scale(-.29 .38)" color="#ffdc86"/>
          ${shine(7,-6,2.4)}`)}`
    } else if(style===3) {
      backing=four ? `<path d="M-47-12Q0-2 47-12" fill="none" stroke="#b36920" stroke-width=".8"/>
        ${pair(shine(9,0,3.4)+shine(6,7,1.6))}`
        : `<rect x="${-b}" y="-9.5" width="${b*2}" height="19" rx="8" fill="#a4152d"/>
          ${pair('<use href="#lamp" transform="translate(5 1) scale(.43 .35)"/>')}`
    } else if(style===4) {
      const puffs=Math.ceil((2*b-4)/9)
      backing=`<g fill="#dc8580">${repeat(2,i=>`<g transform="translate(0 ${i?0:-.85})" fill="${i?'#fff9eb':'#df9594'}">
          <rect x="${-b}" y="-8" width="${2*b}" height="17" rx="8"/>
          ${repeat(puffs,k=>`<circle cx="${(k+.5)*((2*b-4)/puffs)-b+2}" cy=".5" r="10.5"/>`)}
        </g>`)}</g>
        <use href="#cuddle" transform="translate(${-b-2} 1.5) rotate(-12) scale(.19)"/>
        <path d="M-4-1C-5-6 0-6 0-3C3-7 7-4 4 0L0 4Z" transform="translate(${b+4} -4) rotate(16)" fill="#fa5570"/>
        ${shine(b+9,4,2.7)}`
    } else if(style===5) {
      backing=`<path d="M${-b-5} 6Q${-b-10} -3 ${-b+2} -8Q0 -16 ${b-2} -8Q${b+10} -3 ${b+5} 6L${b-5} 11Q0 6 ${-b+5} 11Z" fill="#353368" stroke="#e3ad63" stroke-width=".8"/>
        <g transform="translate(${-b-1} 0)">
          <path d="M2-7A7 7 0 1 0 6 4Q-4 5 2-7" fill="#ffda80"/>
          ${shine(-11,-6,2.1)}${shine(4,-3,2.3,'#ffeba2')}
        </g>${shine(b,-1,6,'#ffe191')}${shine(b+8,-7,2.6)}${shine(b+9,5,1.8)}
        <path d="M${b-7} 8q12-2 18-7" fill="none" stroke="#f3ae69" stroke-width=".6"/>`
    } else if(style===6) {
      backing=four ? pair(shine(10,-4,2.8,'#da4421')+shine(9,5,1.6)) :
        `<path d="M${-b}-7L${-b+4}-10H${b-3}l3 4v13l-3 3H${-b+4}l-4-4Z" fill="#af261c"/>
         ${pair(`<path d="M-3-8L5 0-3 8Z" fill="#ffd87b"/>${shine(9,0,3,'#cf2911')}`)}`
    } else {
      backing=`<path d="M${-b-4} 5Q${-b-8} -11 ${-b+4} -9L${b-3} -10Q${b+8} -7 ${b+5} 3Q${b+1} 11 ${b-5} 10H${-b+2}Z" fill="#e4f8ea" stroke="#4daca7" stroke-width=".65"/>
        <path d="M${-b-6} 5Q${-b} 11 ${-b+14} 8T0 9T${b-14} 8T${b+7} 5Q${b} 15 0 11T${-b-6} 5" fill="#32a6ac"/>
        ${pair(`<g transform="rotate(24)">
          <path d="M3 1Q11 2 11-6L7-5Q9 1 3 1M-1 1Q9-8 8-11L5-7Z" fill="#ff9652"/>
          <path d="M-6 4C-6-3 4-7 8-7Q2-4 2 1Q2 8-6 4" fill="#ed4921"/>
          <path d="M-5 0Q-2 2 2 1L1 3Q-3 5-5 0M0-4L2-2 4-5Z" fill="#fff2cd"/>
          <circle cx="-4.3" cy="2.6" r=".8" fill="#4d2928"/>
        </g><circle cx="9" cy="6" r="1.1" fill="#72cecd"/>`)}`
    }
    const size=four?[14.4,15.3,13.5,12.4,13.8,13.6,13.5,14.1][style]:12
    const text=(str,y)=>`<text text-anchor="middle" y="${y}" fill="${color}" font-size="${size}" font-family="${family}" font-style="${slant}" font-weight="${weight}">${str}</text>`
    if(!four)return backing+text(label,lang==='ja'?4.3:4)
    const letters=Array.from(label,(ch,i)=>{
      const x=(i-1.5)*[14.6,14.9,15,21.6,15,14.5,21.2,14.7][style]
      const y=[0,[.8,.4,-.4,-.8][i],0,i===1||i===2?1.2:-1.2,i%2?1:-1,i===1||i===2?-1.8:.5,i%2?.8:-.8,Math.sin(2*i)][style]
      const turn=[0,-5,0,0,[-7,5,-4,7][i],(i-1.5)*5,i%2?4:-4,-3][style]
      let tile=''
      if(style===3)tile=`<path d="M0 8v2.7m-1.5-2v1.6m3-1.6v1.6" stroke="#d69226" stroke-width="1.2"/>
        <rect x="-4" y="-9.5" width="8" height="18.7" rx="1.3" fill="#f8ae35" stroke="#bb541e" stroke-width=".55"/>
        <ellipse rx="10" ry="8.6" fill="url(#vermilion)" stroke="#a61516" stroke-width=".6"/>
        <path d="M-5-7Q-11 0-5 7M5-7Q11 0 5 7" fill="none" stroke="#ffd073" stroke-width=".5"/>`
      if(style===6)tile=`<rect x="-9" y="-9" width="18" height="18" rx="2" fill="${i%2?'#fff4d7':'#c93422'}" stroke="#be2b1c" stroke-width="1.1"/>
        <rect x="-7.7" y="-7.7" width="15.4" height="15.4" rx="1" stroke="${i%2?'#b82718':'#ffdd9e'}" fill="none" stroke-width=".45"/>`
      const letter=text(ch,size*.335).replace(color,style===6&&i%2?'#b32717':color)
      const glyph=tile ? `<g class="tile">${tile}${letter}</g>` : letter
      return `<g transform="translate(${x} ${y}) rotate(${turn})">${glyph}</g>`
    })
    return backing+letters.join('')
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
    visible(art,false)
    playing=false
  }

  // The center has its own clock. Lighting the lantern must not cancel live shells.
  function stopFireworks() {
    stopSky()
    watchLamb()
  }

  function escape(event) {
    if (event.key === 'Escape') stopFireworks()
  }

  function choices() {
    if (space < sceneWidth) return wishes.length ? ['packet','lamp','wish'] : ['packet','lamp']
    return Object.keys(scenes.duration).filter(key => key !== 'wish' || wishes.length)
  }

  function drawStage(ms) {
    if (fullScene) vignette.innerHTML=scenes.render(space,clip,ms,currentWish)
    else paint(ms)
  }

  function scenery() {
    vignette.innerHTML=enabled && space>=360 ? scenes.render(space) : ''
  }

  function idle() {
    clearTasks()
    scenery()
    if (!awake() || !enabled || !canDecorate) return
    timer=setTimeout(() => begin(),played ? rand(120000,240000) : rand(45000,75000))
  }

  function begin(kind) {
    if (!awake() || !enabled || !canDecorate) return
    const pool=choices()
    if (!kind) kind=pick(pool.filter(key => key!==previous))
    if (!pool.includes(kind)) return
    clearTasks()
    previous=clip=kind
    played=playing=true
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
    if (elapsed>=duration) return idle()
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

  function layout() {
    const rect = line.getBoundingClientRect()
    const button = summary.getBoundingClientRect()
    const gap = parseFloat(getComputedStyle(line).columnGap) || 0
    const stop = line.querySelector('.disable')
    const end = stop ? stop.getBoundingClientRect().left - gap : rect.right
    const remaining = end - button.right
    const active = remaining >= gap+26 && button.height > 0
    const mini = remaining < gap+40
    const wasAllowed = allowed
    const oldSpace = space
    allowed = active && !staticOnly && !reduced.matches
    const room = remaining - (mini ? 26 : 40)
    const headroom = active && button.top >= 24 && button.width >= 80
    const hang = headroom && room >= 18
    // The charm extends 13px. Reclaim 3px in compact rows before dropping a translated card.
    const inset = hang ? Math.max(15,Math.min(18,room-120)) : gap
    space = Math.max(0,Math.round(room-inset))
    canDecorate = space >= 30
    animated = allowed && canDecorate && headroom

    if ((root.activeElement===trigger && !allowed || root.activeElement===switcher && !animated) && summary.isConnected)
      summary.focus({preventScroll:true})
    line.toggleAttribute('data-skin',active)
    // The sticky composer scrolls over replies. Reserve the 24px switch and its focus ring
    // inside the dock. The picker already leaves 8px and standalone previews own their spacing.
    line.style.marginTop = active && hero !== undefined ? (hero ? '18px' : '28px') : oldMargin
    backdrop.hidden = !active || hero !== false
    stage.hidden = !active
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
      stage.style.width = remaining - inset + 'px'
      for (const mark of [trigger,stamp]) mark.classList.toggle('mini',mini)
      trigger.hidden = !allowed
      stamp.hidden = allowed
      set(pathArea,'width',space)
    }
    if (allowed && canDecorate) {
      if (!artFor.size) buildCards()
      wishes = phrases.filter(label => fits(label).length)
    } else wishes = []

    if (!allowed || wasAllowed!==allowed) return reset()
    if (oldSpace===space) return
    // Opening the tool list or resizing should not restart a running countdown.
    if (!playing && timer && canDecorate) return scenery()
    if (!playing || !canDecorate || !choices().includes(clip)) return idle()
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
  function dispose() {
    resize.disconnect()
    changes.disconnect()
    document.removeEventListener('visibilitychange', reset)
    reduced.removeEventListener('change', layout)
    trigger.onclick = switcher.onclick = null
    allowed = enabled = false
    reset()
    if (root.activeElement && summary.isConnected) summary.focus({ preventScroll: true })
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
    resize.observe(line)
    resize.observe(summary)
    changes.observe(line, { childList: true })
    reduced.addEventListener('change', layout)
    document.addEventListener('visibilitychange', reset)
    layout()
    return { dispose, begin }
  } catch (error) {
    dispose()
    throw error
  }
}
