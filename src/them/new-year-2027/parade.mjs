// A scene is a pure function of time. One unit is a quarter of a CSS pixel.
export function createScenes() {
  const PI=Math.PI, TAU=2*PI, {sin,cos,abs,max,min}=Math
  const clamp=v=>min(1,max(0,v))
  const lerp=(a,b,k)=>a+(b-a)*k
  const ease=k=>{ k=clamp(k); return k*k*(3-2*k) }
  const band=(t,a,b,r=.25)=>ease((t-a)/r)*ease((b-t)/r)
  const pulse=(t,a,l)=>sin(PI*clamp((t-a)/l))
  const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const fix=v=>Math.round(v*100)/100
  const ink='#602927',scarlet='#e22227',wine='#aa1123',gold='#ffc746',cream='#fff3c8',peach='#ffdfa9',jade='#087678'
  const colors=['#fb3f2f','#ffad1f','#e7384b','#00a99b','#ffcc54']
  const path=(d,fill,stroke='none',w=1.6)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
  const line=(d,c,w=1.6)=>path(d,'none',c,w)
  const oval=(x,y,a,b,f,c='none',w=1.6)=>`<ellipse cx="${fix(x)}" cy="${fix(y)}" rx="${fix(a)}" ry="${fix(b)}" fill="${f}" stroke="${c}" stroke-width="${w}"/>`
  const dot=(x,y,r,f,c,w)=>oval(x,y,r,r,f,c,w)
  const rect=(x,y,w,h,r,f,c='none',s=1.6)=>`<rect x="${fix(x)}" y="${fix(y)}" width="${fix(w)}" height="${fix(h)}" rx="${r}" fill="${f}" stroke="${c}" stroke-width="${s}"/>`
  const group=(svg,x=0,y=0,angle=0,z=1,h=z,opacity=1)=>opacity<.003||abs(z)<.005||abs(h)<.005?'':`<g transform="translate(${fix(x)} ${fix(y)}) rotate(${fix(angle)}) scale(${fix(z)} ${fix(h)})" opacity="${fix(opacity)}">${svg}</g>`
  const twin=fn=>fn(-1)+fn(1)
  const gradient=(name,c1,c2)=>`<linearGradient id="${name}" x2=".23" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`
  const palette=gradient('nyRed','#ff6040','#ce1024')+gradient('nyGold','#fff7ab','#ffb531')+gradient('nySkin','#fff0cc','#ffc48e')+gradient('nySilk','#45dfc7','#087477')+gradient('nyBun','#fffef2','#ffe3a3')+gradient('nyHair','#583338','#26172a')
  const red='url(#nyRed)', foil='url(#nyGold)', skin='url(#nySkin)',hair='url(#nyHair)'
  const star=(x,y,r,c=gold,a=0)=>group(path('M0-1Q.12-.14 .88 0Q.14.13 0 1Q-.13.13-.88 0Q-.14-.14 0-1',c),x,y,a,r)
  const heart=(x,y,size)=>group(path('M0 8C-19-4-6-12 0-5C7-12 19-4 0 8',red,'#be2922',.9)+oval(-4,-4,2,1,cream),x,y,-10,size)
  const flower=(x,y,s=1)=>group(rep(5,i=>group(oval(0,-3.5,2.86,3.55,'#ff4831','#c02624',.88),0,0,72*i))+dot(0,0,2.55,foil),x,y,15,s)
  const goldCoin=(x,y,s,a)=>group(dot(0,0,9,foil,'#b96a1b',1.3)+dot(0,0,6.4,'#ffd14d','#f19018',1)+rect(-2.7,-2.7,5.4,5.4,.8,'#c66520')+line('M-6-3Q-5-6-2-6','#fffdef',1.7),x,y,a,s)
  const sparkles=(t,x,y,w,n=6)=>rep(n,i=>{
    const k=(t*.87+i*.382)%1
    return star(x+(((i*89+13)%103)/103-.48)*w,y+sin(i*38.23)*27-10*k,(i%3+3)*sin(PI*k)**2,i%3?gold:'#ff7755',k*52)
  })
  // The two performers use the same articulated body, with individual hats, hair and costumes.
  const tiger=path('M-26-4Q-30-21-15-28Q-2-34 11-29Q26-25 27-8L24 0Q16-14-3-13Q-22-12-26-4Z',red,ink,1.7)
    +twin(s=>group(dot(0,0,7.3,red,ink,1.7)+dot(0,.4,4.1,foil)+line('M-1 2Q-3-1 1-2','#e1631c',1.5),s*19,-24))
    +line('M-21-11Q-21-22-14-25','#ff9768',1.6)
    +twin(s=>group(oval(0,0,5.2,4.6,'#fff3cb','#89251f',1)+dot(-.6,.1,2.3,'#391c20')+dot(-1.2,-.9,.8,'white'),s*12,-19,13*s))
    +line('M-4-27H4M-3-24H3M-4-21H4M0-27V-21','#822417',1.8)
    +path('M-27-5Q-26-12-17-13Q-3-15 0-11Q4-16 17-13Q26-11 27-5L25 1Q18-9 0-8Q-19-9-25 1Z',cream,'#9c4722',1.3)
    +path('M-4-14Q0-17 4-14L0-10Z','#78241e')+dot(24,1,4.4,foil,ink,1)
  const buns=twin(s=>group(dot(0,0,10.6,hair,'#321b24',1.9)+line('M-6-4Q-3-9 4-6','#875255',1.9)+path('M-5 7Q-1 25-8 25L-5 21-10 21Q-5 15-10 5Z',red,wine,1)+flower(-3,6,.95),s*20,-21,s*12,s,1))
  const bangs=path('M-25 2Q-34-23-10-27Q19-36 26-10Q28-2 23 4L19-5Q12-7 7-15Q4-8-4-7L-1-13Q-9-6-18-6L-22 3Z',hair,'#412229',1.7)+line('M-14-19Q-7-24 1-22','#875157',2)+flower(19,-12,.73)
  const fixed={tiger,buns,bangs}
  const defs=palette+Object.entries(fixed).map(([id,svg])=>`<g id="ny-${id}">${svg}</g>`).join('')
  const detail=id=>`<use href="#ny-${id}"/>`
  function head(girl,t,blink,grin,chew,surprised) {
    const closed=blink||grin
    const eyes=twin(s=>{
      const e=closed?line('M-4 1Q0-5 4 1','#45202a',2.6):
        oval(0,0,3.5,4.6,'#391d28')+dot(-1,-1.65,1.25,'#fffdf7')+dot(1,2.3,.74,'#ffad6a')
      return group(e+(girl&&!closed?line(`M${s*2}-2l${s*2}-2`,'#45202a',1.55):''),s*10.3,3)
        +oval(16*s,8,5.2,3.1,'#ff8970')+line(`M${16*s-1} 7l-.8 1.3m3-1.3-.8 1.3`,'#ffca90',.9)
    })
    const smile=chew?oval(-1,11,2+chew,.8+chew,'#9d4637'):surprised?oval(-1,10,3,3.7,ink)+oval(-1,12,1.7,1,'#ff7960'):
      path(grin?'M-6 9Q0 11 5 9Q0 22-6 9Z':'M-4 9Q0 11 3 9Q0 16-4 9Z','#e85848',ink,1.4)
    return (girl?detail('buns'):'')+twin(s=>dot(23*s,5,5.4,'#ffa780',ink,1.5))
      +path('M-23-2C-28 12-17 22 0 22C16 22 27 12 23 0C27-28-22-28-23-2Z',skin,ink,1.7)
      +group(eyes+smile,-1,-.35)+(girl?detail('bangs'):path('M-22-2L-24-10H21L22 1L16-3L11-8Q8-5 1-5L2-9Q-4-4-12-5L-10-9Z',hair)+detail('tiger'))
  }
  function child(t,x,opts={}) {
    const {girl=false,dir=1,scale=.954,run=0,step=t*2.6,jump=0,pose='',grin=false,chew=0,tilt=0,nod=0,wave=0,look=false}=opts
    const a=step*TAU, stride=sin(a)*run
    const bounce=run*(1.8+3.8*abs(sin(a)))+jump
    const shoes=twin(s=>{
      const lift=max(0,s*cos(a))*run
      const knee=s*stride*6
      const ankle=s*(4+stride*10)+lift*4
      const foot=-3.6+lift*7+jump*.21+bounce*.32
      return line(`M${s*5} -18Q${s*6+knee} -11 ${ankle} ${foot-2}`,ink,9)
        +line(`M${s*5} -18Q${s*6+knee} -11 ${ankle} ${foot-2}`,'#274860',6.2)
        +group(path('M-7 1Q-9-3-3-4H3Q6-3 5 2Q-1 4-7 3Z',girl?'#b9192c':'#502632',ink,1.3)+line('M-6 1.8H4',cream,1.6),ankle,foot,s*stride*19-lift*25)
    })
    const coat=girl?'#ef3b49':red,scarf=girl?'url(#nySilk)':foil
    const tail=path(`M6-38Q18 -41 25 ${-36+stride*3}Q32 ${-32+stride*2} 35 ${-38+3*sin(t*12)}L33 -30L36 -28Q24 -26 16 -32L7-30Z`,scarf,girl?'#095560':'#be6914',1.3)
    const torso=path('M-11-37Q-17-24-17-15Q-3-10 17-14L12-36Z',coat,ink,1.7)+line('M-14-17Q1-13 15-17M0-32V-16',gold,1.8)
      +line('M-3-27H3M-3-22H3',cream,2.2)+path('M-14-39Q0-34 14-40L13-32Q-1-27-15-34Z',scarf,ink,1.4)
    const blink=sin(t*4.5+(girl?1.8:0))>.979
    const face=group(head(girl,t,blink,grin,chew,look),-run*3,-55+nod+sin(t*5)*.6,tilt-4*run+sin(t*6)*(run+1))
    const arm=s=>{
      let hx=s*(17-10*stride), hy=-22-s*5*stride
      if(pose==='ears'){hx=24*s;hy=-48+2*sin(t*18)}
      if(pose==='cheer'){hx=s*(24+3*wave);hy=-48+s*5*wave}
      if(pose==='bow'){hx=s*3;hy=-29+nod}
      if(pose==='eat'){hx=s===-1?-21:4;hy=s===-1?-29:-24}
      if(pose==='catch'){hx=-20+5*s;hy=-39+wave*11+s*4}
      if(pose==='point'&&s===-1){hx=-28;hy=-42+wave*3}
      if(pose==='gift'){hx=s*9;hy=-28}
      if(pose==='run'){hx=s*(12+12*stride);hy=-23-s*stride*8}
      const elbow=s*18+stride*6
      const d=`M${11*s} -30Q${elbow} ${-22+min(0,hy+25)*.32} ${hx} ${hy}`
      return line(d,ink,11.2)+line(d,coat,8.1)+dot(hx,hy,5.3,cream,'#ac5026',1)+dot(hx,hy-1,4.3,skin,ink,1.3)
    }
    const shadow=oval(x,96,16*scale-jump*.42,2.35,'#e1a65744')
    return shadow+group(shoes+tail+torso+face+arm(1)+arm(-1),x,96-bounce*scale,0,dir*scale,scale)
  }

  // The scenery shares the performers' entrance, arrival, departure and exit cues.
  const runs={
    crackers:[[.03,1.38,3.58,5.08],[.28,1.68,3.76,5.24]],
    supper:[[0,1.21,4.16,5.68]],
    wish:[[-.07,1.48,4.26,5.74]],
    sky:[[0,1.28,4.01,5.32],[.29,1.45,4.01,5.61]],
    packets:[[0,1.6,3.86,5.35]],
  }

  // The final few steps ease into a stop. Ground distance controls the run cycle.
  function travel(t,w,spot,start,arrive,leave,end) {
    const u=clamp((t-start)/(arrive-start)), v=clamp((t-leave)/(end-leave))
    const walk=k=>k*k*(2-k)
    const x=spot+(w+72-spot)*walk(1-u)-(spot+75)*walk(v)
    const run=clamp(5*(1-u+v))
    return {x,run,step:-x/87}
  }
  function actor(t,w,spot,start,arrive,leave,end,action={}) {
    const {x,run,step}=travel(t,w,spot,start,arrive,leave,end)
    const alpha=ease((w-x+12)/54)*ease((x+12)/54)
    return group(child(t,x,{...action,dir:run>.42?1:action.dir,pose:run>.42?'run':action.pose,run,step}),0,0,0,1,1,alpha)
  }

  function pop(x,y,t,n,r,palette=colors) {
    if(t<=0||t>=1)return ''
    return rep(n,i=>{
      const a=TAU*i/n+sin(i*4)*.16
      const k=(1-(1-t)**2)*r*(.58+.42*sin(i*49)**2)
      return group(rect(-1.6,-3,3.2,6,.6,palette[i%palette.length]),x+k*cos(a),y+k*sin(a)*.82+t*t*r*.77,i*43+245*t,1,1,1-t*t)
    })
  }

  const tube=rect(-4.2,-1,8.4,16,1.2,red,'#8b2813',1.25)+line('M-3.9 1.8H3.9M-3.9 12H3.9',foil,2.2)+line('M-2.4 4V9','#ff9477',1.35)+oval(0,14.6,4,1.15,'#782218','#ffa538',.8)
  function crackers(t,w) {
    const mid=w/2
    const open=band(t,.72,3.78,.42)
    const rack=mid-96
    const boom=pulse(t,1.55,.46)+pulse(t,2.19,.45)+pulse(t,2.77,.48)
    const sway=sin(6*t)*3+boom*5
    let art=''
    if(open>0) {
      const y=1-(1-open)*98
      let string=line(`M0 1V${78-ease((t-1.55)/1.6)*64}`,'#b22816',2.4)+path('M0 5C-28-9-19 20 0 6C19 20 28-9 0 5','#e63526','#9d2013',1.5)+goldCoin(0,6,.66,45)
      let flashes=''
      for(let i=0;i<10;i++) {
        const s=i%2?1:-1, h=72-i*6
        const dt=t-(1.57+i*.158)
        if(dt<0)string+=group(tube,s*2,h,-40*s)
        if(dt<0||dt>.73)continue
        const m=dt/.73
        const xx=rack+s*10,yy=y+h+10
        flashes+=pop(xx,yy,m,10,41,['#e12324','#ffbb27','#f19224','#cf281d'])
        if(dt<.24)flashes+=group(rep(9,j=>group(path('M-3 0L0-17L3 0Z',j%2?gold:'#ff6325'),0,0,j*40,j%2?1.35:1))+dot(0,0,7,cream),xx,yy,dt*90,sin(PI*dt/.24))
      }
      art+=group(string,rack,y,sway)+flashes
      art+=rep(16,i=>{const k=clamp((t-1.52-(i%6)*.18)*1.95);return group(rect(-2,-1,6,2.4,.4,i%3?'#f64629':gold),rack+sin(31*i)*45*k,44+50*k,38*i+128*k,1,1,k*open)})
    }
    const play=t>1.44&&t<3.48
    art+=actor(t,w,mid+9,...runs.crackers[0],{pose:play?'ears':'point',wave:sin(t*9),grin:play,tilt:boom*8,jump:boom*5})
    art+=actor(t,w,mid+96,...runs.crackers[1],{girl:true,scale:.89,pose:play?'ears':'cheer',grin:play,tilt:-6*boom,jump:boom*8})
    return art
  }

  const dumpling=path('M-16 3Q-14 13 0 11Q15 11 16 2L7-6H-10Z','#f7ba61','#9b4621',1.6)
    +path('M-16 3Q-19-1-13-4Q-13-10-7-9Q-2-15 2-10Q9-12 10-7Q18-6 15 1Q7 7-5 6Q-11 6-16 3Z','url(#nyBun)','#a45529',1.5)
    +line('M-12-4L-8 0M-6-8L-4-2M2-9L1-3M9-6L6-1','#db8b36',1.5)
  function supper(t,w) {
    const mid=w/2, hold=band(t,.57,4.43,.48)
    const bite=pulse(t,2.46,.28)
    const chew=band(t,2.61,3.64,.19)
    const m=mid-57, lift=ease((t-1.45)/1.1)
    const mood=t>2.58&&t<3.85
    let art=''
    if(hold) {
      const basket=oval(0,37,55,3.6,'#e8c17444')+rep(2,j=>group(
        path('M-43-2V16C-42 27 41 27 43 16V-2Z','#eda34c','#984824',1.6)
        +line('M-41 12C-33 23 32 22 42 12','#b36627',1.45)+line('M-38 7V14M-25 13V18M18 13V18M30 10V16','#fbc26a',2)
        +oval(0,0,43,11,'#ffdb81','#9d5524',1.9)+oval(0,0,38,7,'#ae5724'),0,j? -1:13))
        +group(dumpling,-21,-5,-12,1.05)+group(dumpling,14,-7,9,1.04)
        +line('M-42 1Q-34 18 42 1','#ffc766',3)
        +rect(-10,11,20,13,3,red,'#ad4423',1)+flower(0,17.5,.72)
      art+=group(basket,m,58+(1-hold)*11,0,hold)
      art+=rep(3,i=>{
        const p=(t*.88+i*.29)%1
        return group(line('M0 6C-14-2 9-8 0-17','#d7a365',2.6),m+(i-1)*19,40-p*19,8,1,1,hold*.8*sin(PI*p))
      })
    }
    const cx=mid+47
    art+=actor(t,w,cx,...runs.supper[0],{girl:true,pose:'eat',grin:mood,chew:chew*(.65+.5*sin(24*t)),nod:2+3*chew*sin(15*t)+bite*3,tilt:7+5*lift})
    if(hold) {
      const prop=band(t,1.07,4.14,.31)
      const dx=lerp(m-1,cx-5,lift),dy=lerp(43,52,lift)-24*sin(PI*lift)
      const lower=ease((t-2.64)/.4)
      const chop=rep(2,i=>line(`M${cx-8+i*4} 73L${dx+2-i*5-27*lower} ${dy-2+8*lower}`,'#91441e',2.45))
      const bowl=path('M-21-5Q-17 12 0 12Q17 12 21-5Z','#fff9e7','#99442c',1.6)
        +oval(0,-5,21,4.5,'#ffbb49','#b24d25',1)+line('M-19-1Q0 6 19-1','#ec3b25',3.5)+flower(0,5,.68)
      art+=group(chop+group(dumpling,dx,dy,16*sin(t*5),.79*(1-ease((t-2.51)/.22)))+group(bowl,cx,77+chew*sin(t*16),-3)
        +dot(cx-17,75,5.2,skin,ink)+dot(cx+16,75,5.2,skin,ink),0,0,0,1,1,prop)
      art+=rep(2,i=>{const p=clamp((t-2.63-i*.29)/1.02);return heart(cx+41+18*i,51-p*36,sin(PI*p)*(.89-.22*i))})
    }
    return art
  }

  const blessings=['新年快乐','所愿皆成','万事如意','平安喜乐','岁岁安康','福星高照','喜气洋洋','心想事成','万事胜意','阖家幸福','笑口常开','大吉大利']
  function wishes(t,w,label,wide) {
    const mid=w/2
    const show=wide?band(t,1.23,4.24,.33):band(t,.99,4.24,.39)
    const unroll=wide?band(t,1.48,4.07,.59):band(t,1.32,4.07,.52)
    const offset=wide?72+unroll*109:58+unroll*116
    const bow=wide?pulse(t,1.97,.7)+pulse(t,3.15,.61):pulse(t,1.73,.61)+pulse(t,3.29,.59)
    // On wide rows the children enter from opposite sides to open the scroll.
    const [start,arrive,depart,end]=runs.wish[0]
    const enter=ease((t-start)/(arrive-start)), leave=ease((t-depart)/(end-depart))
    let art=wide?twin(s=>{
      const distance=lerp(mid+42,offset,enter-leave)
      const run=clamp((1-enter+leave)*7)
      const alpha=ease((mid-distance+3)/48)
      const kid=child(t,mid+s*distance,{girl:s>0,dir:t>4.36?-s:s,scale:.96,pose:run>.09?'run':'bow',run,
        step:(t<4?1:-1)*distance/109,grin:bow>.3,nod:6*bow,tilt:s*(4+bow*3),jump:3*pulse(t,1.46,.48)})
      return group(kid,0,0,0,1,1,alpha)
    }):twin(s=>actor(t,w,mid+s*offset,s>0?.32:0,1.21,4.15,s>0?5.48:5.21,{girl:s>0,dir:s,scale:.96,pose:'bow',grin:bow>.3,nod:6*bow,tilt:s*(4+bow*3),jump:3*pulse(t,1.35,.48)}))
    if(show>0) {
      const b=11+unroll*119
      const frame=rect(-b,-30,b*2,60,2,red,wine,2)+line(`M${-b} -24H${b}M${-b} 24H${b}`,'#ffce60',1.6)
        +twin(s=>group(rect(-5,-37,10,74,3,foil,'#ac501e',1.4)+rect(-6,-31,12,4,1,wine)+rect(-6,27,12,4,1,wine)+dot(0,-37,3,scarlet),s*b,0))
      const letters=Array.from(label,(ch,i)=>{
        const lift=clamp((t-(wide?1.82:1.54)-.092*i)/.25)
        const text=`<text text-anchor="middle" x="0" y="15" fill="#fff7c7" font-weight="bold" font-size="43" font-family="Kaiti SC,STKaiti,KaiTi,Noto Serif CJK SC,serif" stroke="#9e2110" stroke-width="2.6" paint-order="stroke fill">${ch}</text>`
        return group(text,(i-1.5)*52,-4*sin(PI*lift),0,lift,lift,ease((unroll-.66)/.32))
      }).join('')
      art+=group(frame+letters+twin(s=>star(115*s,2,4.5+1.7*sin(t*4+s),gold)),mid,52+2*bow,0,show)
    }
    return art
  }


  function firework(time,x0,x,y,r,c1,c2,n) {
    if(time<0||time>1.63)return ''
    const point=k=>[lerp(x0,x,k)+sin(PI*k)*9,95+(y-95)*(1-(1-k)**1.75)]
    let svg=''
    for(let i=0;i<9;i++) {
      const k=(time-i*.027)/.55
      if(k<=0||k>1)continue
      const [px,py]=point(k)
      svg+=i?dot(px,py,3.8-i*.38,i%2?c2:gold):star(px,py,7,c1,10)+dot(px,py,2,cream)
    }
    if(time<=.53)return svg
    const v=clamp((time-.53)/1.1)
    const glow=sin(PI*clamp(v/.37))
    svg+=star(x,y,15*glow,c2,v*170)+dot(x,y,6*glow,cream)
    const reach=q=>1-(1-clamp(q))**3
    return svg+rep(n,i=>{
      const a=i*TAU/n+.4
      const b=r*(i%2?.73:1.04)*(1-.12*sin(6*i))
      const pos=u=>[fix(x+cos(a)*reach(u)*b*1.14),fix(y+sin(a)*reach(u)*b+u*u*23)]
      const [sx,sy]=pos(max(0,v-.164)),[mx,my]=pos(max(0,v-.09)),[px,py]=pos(v)
      const size=1-ease((v-.36-.14*sin(13*i))/.58), color=i%2?c1:c2
      return group(line(`M${sx} ${sy}Q${mx} ${my} ${px} ${py}`,color,2.9*size)
        +(i%3?dot(px,py,2.8*size,color):star(px,py,6.3*size,color,a*57+v*53)),0,0,0,1,1,size)
    })
  }
  function sky(t,w) {
    const mid=w/2
    const fountain=band(t,.97,4.16,.32)
    const jump=pulse(t,1.75,.51)+pulse(t,2.63,.48)+pulse(t,3.31,.45)
    const box=path('M-14-14H14L17 2H-17Z',red,'#992520',1.5)+line('M-14 -12H14M-16 0H16',gold,2.4)+star(0,-6,5,cream)
    let art=group(box,mid,94,0,fountain)
    if(fountain)art+=rep(12,i=>{
      const k=(t*2.4+19*i/31)%1
      const x=mid+sin(i*91)*k*20,y=79-26*k+17*k*k
      return star(x,y,fountain*sin(k*PI)*4.2,i%3?gold:'#ff5a28',k*40)
    })
    art+=firework(t-1.21,mid,-59+mid,37,33,'#e43746','#ffaf0c',16)
      +firework(t-1.53,mid,mid+65,47,31,'#02afa9','#ff9c17',13)
      +firework(t-2.36,mid,mid,44,41,'#e31a42','#ff9d11',18)
      +firework(t-2.55,mid,mid-73,47,27,'#00a491','#ef3042',13)
      +firework(t-2.68,mid,mid+69,37,34,'#fb5c2c','#fdbb14',15)
    const active=t>1.28&&t<4
    return art+twin(s=>actor(t,w,mid+142*s,...runs.sky[s>0?1:0],
      {girl:s>0,dir:active?s:1,tilt:active?9*s:0,look:active&&jump<.16,grin:jump>.4,
        pose:s>0?'cheer':'point',wave:sin(t*13),jump:jump*(s<0?5:7)}))
  }

  const packet=rect(-14,-19,28,38,4,red,'#a21922',1.9)
    +rect(-11,-16,22,32,2,'none','#f88644',1.2)
    +path('M-14-14Q-14-19-10-19H10Q14-19 14-14V-10Q0 4-14-10Z','#fc4032','#aa1d23',1.5)
    +line('M-13-10Q0 4 13-10',gold,1.5)+goldCoin(0,-3,.62,45)
    +path('M0 3L5 8L0 13L-5 8Z',foil)+dot(0,8,1.8,wine)
  const wing=path('M10-4Q24-5 33-17C40-19 39-8 30-3C36-3 32 5 23 5Q25 12 11 9Z','#fff3c9','#cc7b29',1.6)
    +line('M21 1Q25 0 30-3M18 5H23','#f7b154',1.5)
  function fly(t,x,y,s,tilt,flap=1) {
    const wings=twin(d=>group(wing,0,0,d*(5+sin(t*15)*15),d*flap,flap))
    return group(wings+packet,x,y,tilt,s)
  }
  function packets(t,w) {
    const m=w/2, center=m+107
    // Keep the third packet ahead of the runner, and behind the second packet.
    const stop=center-85
    const lead=lerp(w+56,-82,clamp((t-.44)/3.26)) + min(100,w*.18)
    const slack=clamp((lead-stop+29)/58)
    const chase=lead>stop+29 ? lead : stop+29*slack*slack
    const race=travel(t,w,center,...runs.packets[0])
    if (t<2.72) {
      race.x=chase+85
      race.step=-race.x/87
      race.run=slack
    }
    const catchAt=3.02, k=ease((t-2.53)/.65), jump=7*pulse(t,2.61,.56)
    let art=''
    for(let i=0;i<2;i++) {
      const u=clamp((t-i*.44)/(3.11+i*.15))
      const x=lerp(w+56,-82,u),theta=TAU*(1.38*u+i*.38)
      const y=48+23*sin(theta)
      art+=group(goldCoin(x+47,y+9,.75,45+u*400)+star(x+65,y-9,5.7,gold,30*u),0,0,0,1,1,band(u,.04,.97,.1))
        +fly(2*i+t,x,y,.83+i*.17,-14+13*cos(theta))
    }
    const gift=t>=catchAt
    const tilt=lerp(-8,5*sin(10*t),k)
    art+=child(t,race.x,{...race,pose:gift?'gift':race.run>.8?'run':'catch',wave:-sin(PI*k),
      grin:gift&&t<3.98,jump,tilt})
    const dx=lerp(chase,race.x,k)
    const dy=lerp(43+17*sin(5*t),68-race.run*4-jump,k)
    art+=fly(t,dx,dy,1.08-.32*k,-13+8*sin(7*t)+16*k,1-k)
    if(gift) {
      const popTime=(t-catchAt)/.81
      art+=twin(s=>dot(dx+s*10,dy+2,4.6,skin,ink,1.4))
        +pop(center-20,49,popTime,14,52,[gold,'#ff5126','#ff8f2a'])
        +group(sparkles(t,center,51,131),0,0,0,1,1,band(t,3,3.91))
    }
    return art
  }

  const use=(id,x,y,z=1,color='#ff9747',a=0)=>`<use href="#${id}" color="${color}" transform="translate(${x} ${y}) rotate(${a}) scale(${z})"/>`
  const wrap=(html,x=0,y=0,o=1,angle=0,z=1)=>!o?'':`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${z})" opacity="${o}">${html}</g>`
  const glint=(x,y,z,c='var(--glint)')=>use('shine',x,y,z,c).replace('color=','fill=')
  const wave=(path,color,width=.75)=>`<path d="${path}" stroke="${color}" fill="none" stroke-width="${width}" stroke-linecap="round" />`
  const lights=(on,t,side,enter,exit)=>{
    const s=side, run=t*3+s*.69

    const cloud='var(--cloud)', wind='var(--wind)', plum='var(--plum)'
    const arc=wave('M8 14 Q26 8 51 14 T99 14 Q129 5 154 12 T185 12','url(#wind)',.82)
      +wave('M16 15 Q32 10 50 16 T91 17 M128 9 Q142 8 162 16','url(#wind)',.55)
    const quiet=arc+use('cloud',25,11,.57,cloud)+use('plum',15,15,.34,plum,14)+use('plum',97,14,.47,plum,29)
      +glint(59,11,2.4)+glint(115,8,2.3,wind)+use('cloud',135,12,.63,cloud)+glint(173,10,1.95)+glint(181,15,1.05)
    const lamp=(x,y,z,off,angle)=>wrap(use('silk-lamp',0,0)+use('fringe',0,13.5,1,gold,5*Math.sin(run-.5+off)),x,y,1,Math.sin(run+off)*angle,z)
    const presence=enter*(1-exit)
    let layer=wrap(quiet,0,0,(on ? .36 : .63)*enter*(1-.9*exit))
    if(on && presence) {
      const shiver=Math.sin(4*t+.6*s)
      const birdX=125+9*Math.sin(2.9*t+1.07*s)
      const birdY=12+2.2*shiver
      layer+=wrap(wave('M26 7Q50 1 68 4T106 4',wind,.64)
               +use('plum',27,7,.39,plum,15)+use('plum',107,4,.28,plum,4)
               +use('cloud',34,14,.45,wind)+lamp(68,4,.98,0,6.2)+lamp(84,5,.73,.54,7.5)
               +glint(51,10,3.3+shiver)+glint(92,17,2.65+shiver)+glint(21,18,1.6),0,0,presence)
      layer+=wrap(use('cloud',141,13,.72,cloud)+use('plum',177,8,.46,plum,4)+glint(158,6,2.1)+glint(184,14,2+shiver,wind)
        +glint(133,21,2.1-.8*shiver,plum)+glint(103,11,2.9+shiver)
        +wrap(fly(t+side,birdX*4,birdY*4,.84,-8+6*shiver),0,0,1,0,.25),0,0,presence)
    }
    return layer
  }

  const duration={crackers:5360,supper:5780,wish:5770,sky:5720,packets:5480}
  const scenes={crackers,supper,wish:wishes,sky,packets}
  function render(width,kind,ms=0,message) {
    const wide=width>=360
    const t=ms/1000
    let art=''
    if(wide) {
      const scale=min(1,(width/2-60)/185)
      const active=!!kind&&kind!=='packets'
      let enter=1, exit=0
      if(kind) {
        const [start,arrive]=runs[kind][0]
        const [,,depart,end]=runs[kind].at(-1)
        enter=ease((t-max(0,start))/(arrive-max(0,start)))
        exit=ease((t-depart)/(end-depart))
      }
      art=`<g transform="scale(${scale} 1)">${lights(active,t,-1,enter,exit)}</g>`
        +`<g transform="translate(${width} 0) scale(${-scale} 1)">${lights(active,t,1,enter,exit)}</g>`
    }
    if(kind && ms<duration[kind]) {
      const scene=scenes[kind](t,width*4,message,wide)
      art+=`<g transform="scale(.25)" stroke-linecap="round" stroke-linejoin="round">${scene}</g>`
    }
    return art
  }
  return {defs,duration,render,blessings}
}
