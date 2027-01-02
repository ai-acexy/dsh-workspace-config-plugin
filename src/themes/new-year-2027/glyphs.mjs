import { face, fontString } from './greetings.mjs'
import { rand } from './motion.mjs'

const pi = Math.PI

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
function splitWish(label,ink,language) {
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
export function glyphPoints(label,style,language) {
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
    const lines=splitWish(label,ink,language)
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
