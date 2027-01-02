import { copy, styles } from './greetings.mjs'
import { glyphPoints } from './glyphs.mjs'
import { clamp, pick, rand } from './motion.mjs'

const pi = Math.PI
const forms=['peony','willow','rings','heart','stars']
const festivalColors=[
  ['#e01c38','#ff5379','#ffbb2b'], ['#00799e','#10d1d0','#0259ed'],
  ['#8828e6','#d954ff','#ff4195'], ['#f37808','#ef2b25','#ffc536'],
  ['#146ae2','#2bb8ff','#9269ee'], ['#038858','#00d194','#e7b619']
]
const golden=['#d67a10','#ffbd25','#ffe68b']
const bright=['#ffdf35','#ff5522','#ff336d','#c65aff','#3373ff','#13d4e1','#0fd673']

// Share one transparent surface across all shots in this panel.
export function createFireworks(root, language, nextWish, awake, isDark) {
  const phrases = copy[language].wishes
  const sparkEyes = root.querySelector('#spark-eyes')
  const sparkLids = root.querySelector('#spark-lids')
  let night = false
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
    // Stay inside the component even when painting across the viewport.
    const canvas = document.createElement('canvas')
    if (!canvas.showPopover) return false
    try {
      const brush = canvas.getContext('2d')
      if (!brush) return false
      sky = canvas
      ctx = brush
      sky.dataset.workspaceFireworks = ''
      sky.popover = 'manual'
      sky.setAttribute('aria-hidden', 'true')
      root.append(sky)
      sky.showPopover()
      night = isDark()
      resizeSky()
      window.addEventListener('keydown', escape)
      window.addEventListener('resize', resizeSky)
      return true
    } catch {
      stopSky()
      return false
    }
  }
  function stopSky() {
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

  let blinkTimer=0, closed=false
  function squint(value) {
    if(value===closed)return
    closed=value
    sparkEyes.setAttribute('opacity',closed?0:1)
    sparkLids.setAttribute('opacity',closed?1:0)
  }
  function watchLamb(suspend=false) {
    if(suspend||!awake()||sky) {
      clearTimeout(blinkTimer)
      blinkTimer=0
      squint(false)
      return
    }
    if(blinkTimer)return
    blinkTimer=setTimeout(()=>{
      blinkTimer=0
      squint(!closed)
      watchLamb()
    },closed?155:rand(2050,4050))
  }

  function launch() {
    if(!awake())return
    if(!sky&&!mountSky())return
    watchLamb(true)
    const kind = nextForm()
    const label = kind === 'year' ? '2027' : kind === 'wish' ? nextWish('sky', phrases) : ''
    const glyph=label ? glyphPoints(label,nextWish('lettering',styles),language) : null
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

  function stopFireworks() {
    stopSky()
    watchLamb()
  }

  function escape(event) {
    if (event.key === 'Escape') stopFireworks()
  }

  return { launch, stopFireworks }
}
