import type { ActFrame } from './stick-acts';

const turn = 2 * Math.PI;
const rise = (x: number) => Math.sin(Math.PI * x);
const phase = (x: number) => Math.min(1, Math.max(0, x));
const gold = '#ed982b', coral = '#e55b61', aqua = '#19af9b';

function draw(name: string, s: ActFrame) {
  const { c, width: w, height: h, variant: v, actor, accent: ink, letters } = s;
  const p = Math.min(1, s.t / 6), beat = s.t * (11 + v * 1.8), stride = Math.sin(beat) * .72;
  const walk = { hipL: stride, hipR: -stride, kneeR: Math.max(0,Math.cos(beat)), kneeL: Math.max(0,-Math.cos(beat)), shL: -stride, shR: stride };
  const arms = { shL: -2.65, shR: 2.65 };
  const line = (color: string, ...points: number[]) => {
    c.beginPath(); c.strokeStyle = color; c.lineWidth = 1.8;
    c.moveTo(points[0],points[1]);
    for (let j=2; j<points.length; j+=2) c.lineTo(points[j],points[j+1]);
    c.stroke();
  };
  const dot = (x: number,y: number,r: number,color: string) => {
    c.fillStyle = color; c.beginPath(); c.arc(x,y,r,0,turn); c.fill();
  };
  const text = (str: string,x: number,y: number,color = ink) => {
    c.font = 'bold 15px system-ui'; c.fillStyle = color; c.fillText(str,x,y);
  };
  const base = s.ledges.find(l => l.y>62 && l.x2-l.x1>105 && l.y<h-36);
  const y = base?.y ?? h-38, start = base?.x1 ?? 30, end = base?.x2 ?? w-30;
  const x = start + (end-start) * (.14 + .68*p);
  const middle = (start+end)/2;
  switch(name) {
    case 'dog': {
      const dash = phase((p-.63)*3);
      const owner = x-16 + dash*dash*(w-x+65);
      const pet = owner + 31 + 13*dash;
      const leg = rise(phase((p-.26)*3.1));
      const target = letters.l?.[0];
      text('l',target?.x ?? middle+15,target?.y ?? y);
      line(ink,owner+7,y-16,pet,y-7);
      dot(pet,y-6,5,coral); dot(pet+5,y-9,3.6,coral);
      line(coral,pet-4,y-7,pet-9,y-12+2*Math.sin(beat));
      line(coral,pet-2,y-4,pet-2-7*leg,y-8*leg);
      line(coral,pet+3,y-4,pet+4+stride*3,y);
      if (v===1) text('!',pet+6,y-15);
      if (v===2) dot(pet+12,y-10-10*Math.abs(Math.sin(beat/3)),2.8,gold);
      actor(owner,y,{...walk,shR:1.1,lean:-.5*dash,expression:leg>.5?'blink':'shock'},leg>.5?-1:1,-dash*.9);
      break;
    }
    case 'fish': {
      const k = phase((p-.35)*2), pull=rise(k), cast = phase(p*4);
      const hand = middle-14, tip = hand+20*cast-20*pull;
      const fy = y+30-61*pull, fx=tip+9+30*phase((k-.5)*2);
      actor(hand-7,y,{shR:1.2+pull,shL:1.15,lean:-pull*.4,expression:'smile'});
      line(gold,hand,y-17,tip,y-35-10*pull);
      line(ink,tip,y-35-10*pull,fx,fy);
      text([',','?',';'][v],fx-2,fy,coral);
      if (k>.9) for(let i=-1;i<=1;i++) dot(fx+i*8,fy-6*rise((k-.9)*10),1.7,aqua);
      break;
    }
    case 'vacuum': {
      const full = phase((p-.6)*4), burst = phase((p-.78)*5);
      const tx = middle-42+Math.min(p/.6,1)*60;
      actor(tx-15,y,{...walk,lean:.38,shR:1.1,expression:full?'shock':'blink'});
      line(ink,tx-8,y-16,tx+6,y-2,tx+16,y-2);
      dot(tx,y-6,6+full*3,coral);
      for(let j=0;j<4;j++) {
        const d=(j+1)*14, left=middle-27+d;
        if (tx+16<left) dot(left,y-2,2.2,ink);
        else if(burst) dot(tx+Math.cos(j*2+v)*burst*55,y-8-(28+j*6)*rise(burst),2.7,ink);
      }
      break;
    }
    case 'uphill': {
      const f=(p*(2+v))%1, k=f<.7?f/.7:(1-f)/.3;
      const bx=middle-48+k*66,by=y-k*26;
      line(aqua,middle-75,y+10,middle+77,y-50);
      text('Thinking',bx,by);
      actor(bx-10,by+4,{...walk,lean:.42,shL:1.6,shR:1.7,expression:f>.7?'shock':'blink'},1,f>.7?-turn*k:0);
      break;
    }
    case 'mime': {
      const a=turn*p+v*turn/3, side=Math.cos(a)>0?1:-1;
      const mx=middle+Math.cos(a)*11;
      c.save(); c.globalAlpha=.28;
      c.strokeStyle=aqua; c.strokeRect(middle-25,y-47,50,47); c.restore();
      actor(mx,y,{shL:1.5+Math.sin(a),shR:1.5-Math.sin(a),crouch:Math.abs(Math.sin(a*2)),expression:'shock'},side);
      line(coral,middle+side*25,y-24,middle+side*25,y-14);
      break;
    }
    case 'kungfu': {
      const lean=phase((p-.4)*5)*(1-phase((p-.8)*6));
      actor(middle-29,y,{...walk,shR:1.58,hipR:p<.35?1.45*Math.abs(stride):0});
      actor(middle+22,y,{hipL:.8,hipR:-.8,lean:-1.42*lean,shR:1.3,expression:'shock'},-1,0,1.16,coral);
      if(p>.4) {
        line(aqua,middle-16,y-23,middle-5,y-23);
        for(let j=0;j<=v+2;j++) {
          const k=(p-.4)*2.35-j*.09;
          if(k>=0 && k<1) dot(middle-6+90*k,y-23-j*1.7,2.3,gold);
        }
      }
      break;
    }
    case 'wire': {
      const mark=['T','i','O'][v], target=letters[mark]?.find(a=>a.y>60);
      const tx=target?.x ?? middle, ty=target?.y ?? y;
      const f=phase(p*3)-phase((p-.46)*1.9);
      const bodyY=-20+f*(ty+16), swing=Math.sin(beat/4)*(v+1)*2;
      line(ink,tx,0,tx+swing,bodyY-28);
      actor(tx+swing,bodyY,{shL:1,shR:-1,expression:p>.6?'shock':'smile'},1,Math.PI);
      if(p>.33 && p<.88) text(mark,tx-4,ty-(ty+16)*Math.max(0,Math.min(1-f,(.88-p)*1.8)),coral);
      break;
    }
    case 'boulder': {
      const k=phase((p-.18)*1.35), bx=start+ (w-start+60)*k;
      const r=3+phase(p*4)*(15+v*4);
      dot(bx,y-r,r,coral); dot(bx+Math.sin(beat/3)*r*.63,y-r+Math.cos(beat/3)*r*.63,3,gold);
      actor(bx+r+18,y-13*Math.max(0, Math.sin(beat/3)),{...walk,lean:.3,expression:'shock'});
      break;
    }
    case 'plane': case 'shooter': {
      const up=name==='shooter', k=phase(p*1.3);
      const px=up?w/2+Math.sin(p*turn*(1+v))*(w/2-30):p<.3?18:18+(w+15)*phase((p-.3)/.7);
      const py=up?h-21:h-22-(h-52)*phase(p/.3)+Math.sin(k*turn)*12+v*12;
      c.save(); c.translate(px,py); c.rotate(up?-Math.PI/2:-Math.PI/2*(1-phase((p-.23)*10))+.2*Math.cos(beat/3));
      line(ink,-15,-8,-10,0,15,0); line(aqua,-6,-11,5,0,-6,11);
      line(coral,15,-6*Math.cos(beat),15,6*Math.cos(beat)); c.restore();
      actor(px,py+3,{shL:1.2,shR:1.1},1,0,.49);
      if(up) for(let j=0;j<3;j++) {
        const f=(p*4+j/3)%1;
        dot(px,py-f*(h-35),1.8,gold);
        if(f<.66) text(['O','T','i'][j],px-4,6+(1-f)*(h-35),coral);
      }
      break;
    }
    case 'hero': {
      const fly=phase((p-.12)*1.6), tx=middle+(w-middle+25)*phase((p-.73)*4)+Math.sin(fly*turn)*(w*.27);
      const ty=y-(y-45)*rise(fly);
      c.fillStyle=coral; c.beginPath(); c.moveTo(tx,ty-25); c.lineTo(tx-34,ty-12+5*stride); c.lineTo(tx-17,ty-5); c.fill();
      actor(tx,ty,{...arms,hipL:.65,hipR:-.65,expression:'smile'},1,fly<1?(v+1)*turn*fly:0);
      break;
    }
    case 'family': {
      for(let j=0;j<4;j++) {
        const k=phase((p-j*.12)*2.65), dx=middle+(j%2?-1:1)*(w*(1-k)+j*12);
        actor(dx,y-28*rise(k),{...walk,...arms},j%2?1:-1,0,1.15-j*.13,[ink,aqua,coral,gold][j]);
        if(k>.7) text('Plan'[j],dx,y+14*rise(k*3+v),coral);
      }
    }
  }
}

const rules = {
  dog:['drop','run'], fish:['drop','jump'], vacuum:['chase','run'], uphill:['chase','fall'],
  mime:['chase','wire'], kungfu:['pair','jump'], wire:['ride','wire'], boulder:['chase','run'],
  plane:['ride','run'], shooter:['ride','wire'], hero:['ride','wire'], family:['pair','fall'],
} as const;
export const wordActs = Object.fromEntries(Object.entries(rules).map(([name,[scroll,exit]]) => [
  name,{variants:3,scroll,exit,minWidth:name==='plane'?260:165,minHeight:name==='shooter'?235:125,
    draw:(s:ActFrame)=>draw(name,s)},
]));
