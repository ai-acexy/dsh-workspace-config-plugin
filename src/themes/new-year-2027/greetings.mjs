export const copy = {
  'zh-CN': {
    button: '点小羊放烟花',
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
    button: 'Tap the lamb for fireworks',
    parade: ['Festive parade', 'Turn off the parade', 'Turn on the parade'],
    wishes: [
      'Happy New Year!', 'Here’s to new beginnings!', 'May 2027 bring you joy!', 'Good luck!',
      'Wishing you peace', 'Love and laughter', 'Dream big!', 'Health and happiness',
      'A year of wonder', 'Shine on!', 'All the best!', 'May your wishes come true!',
    ],
  },
  'ja': {
    button: '子羊をタップして花火を上げる',
    parade: ['お正月のアニメーション', 'アニメーションをオフにする', 'アニメーションをオンにする'],
    wishes: [
      'あけましておめでとう！', '笑顔の一年に', 'すてきな一年を！', '幸せいっぱいの一年に',
      '願いがかないますように', '今年もよろしく！', '今年も元気に！', '福が来ますように',
      '幸多き一年に', 'よい一年を！', '心おだやかな一年に', '楽しい一年に！',
    ],
  },
  'es': {
    button: 'Toca el corderito para lanzar fuegos artificiales',
    parade: ['Desfile de Año Nuevo', 'Desactivar el desfile', 'Activar el desfile'],
    wishes: [
      '¡Feliz Año Nuevo!', '¡Por nuevos comienzos!', '¡Que 2027 te traiga alegría!', '¡Mucha suerte!',
      '¡Paz y alegría!', '¡Salud y amor!', '¡Felices fiestas!', '¡Que se cumplan tus sueños!',
      '¡Un año de sonrisas!', '¡Todo lo mejor!', '¡Felicidad y prosperidad!', '¡Por un año inolvidable!',
    ],
  },
  'fr': {
    button: 'Touchez l’agneau pour lancer le feu d’artifice',
    parade: ['Défilé du Nouvel An', 'Désactiver le défilé', 'Activer le défilé'],
    wishes: [
      'Bonne année !', 'Meilleurs vœux !', 'Plein de joie pour 2027 !', 'Bonne santé !',
      'Que du bonheur !', 'Paix et joie !', 'Bonne chance !', 'Tous mes vœux !',
      'Que tes rêves se réalisent !', 'Amour et bonheur !', 'Une année pleine de rires !', 'À de nouvelles aventures !',
    ],
  },
  'de': {
    button: 'Auf das Lamm tippen und das Feuerwerk zünden',
    parade: ['Neujahrsumzug', 'Umzug ausblenden', 'Umzug einblenden'],
    wishes: [
      'Frohes neues Jahr!', 'Auf neue Anfänge!', 'Viel Glück für 2027!', 'Alles Gute!',
      'Viel Erfolg!', 'Glück und Gesundheit!', 'Frieden und Freude!', 'Ein Jahr voller Wunder!',
      'Viel Freude!', 'Mögen Wünsche wahr werden!', 'Auf ein gutes Jahr!', 'Viele schöne Momente!',
    ],
  },
  'ru': {
    button: 'Нажмите на ягнёнка, чтобы запустить фейерверк',
    parade: ['Новогоднее шествие', 'Выключить шествие', 'Включить шествие'],
    wishes: [
      'С Новым годом!', 'Счастья в 2027 году!', 'Пусть мечты сбываются!', 'Здоровья и радости!',
      'Мира и добра!', 'Счастья и любви!', 'Удачи во всём!', 'Тепла и уюта!',
      'Побольше улыбок!', 'Чудес в новом году!', 'Светлых дней!', 'Всего наилучшего!',
    ],
  },
  'pt': {
    button: 'Toque no cordeirinho para lançar fogos de artifício',
    parade: ['Desfile de Ano Novo', 'Desativar o desfile', 'Ativar o desfile'],
    wishes: [
      'Feliz Ano Novo!', 'A novos começos!', 'Muita alegria em 2027!', 'Boa sorte!',
      'Paz e amor!', 'Saúde e alegria!', 'Tudo de bom!', 'Um ano de sorrisos!',
      'Que os seus sonhos se realizem!', 'Amor e felicidade!', 'Muita prosperidade!', 'Um ano de paz!',
    ],
  },
}

// One motif can travel from a tiny card to a full-window burst.
/** @type {[string, string, string, number, string][]} */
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
export const styles=motifs.map((_,i)=>i)
export function face(style,lang,year=false) {
  const [zh,ja,western,weight,color]=motifs[style]
  const serif=[0,1,2,5,7].includes(style)
  const local=lang==='zh-CN'?zh:lang==='ja'?ja:''
  const family=year||!local ? western : local+(serif?', Noto Serif CJK SC, serif':', Noto Sans CJK SC, sans-serif')
  const slant=(year||!local) && [1,5,7].includes(style) ? 'italic':'normal'
  return {family,weight,color,slant}
}
export const fontString=(f,px)=>`${f.slant} ${f.weight} ${px}px ${f.family}`

// Each channel draws without replacement, including across the shuffle boundary.
export function createWishPicker() {
  const decks=new Map()
  return function nextWish(channel,pool) {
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
}

const repeat = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join('')

// Leave room for strokes and ornaments on both ends of the lettering.
export function wishCard(label,width,style,lang) {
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
