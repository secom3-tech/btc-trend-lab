/* BTC Trend Lab v0.2. VPVR allocation adapted from Fr3d0C0rl30n3; MPL-2.0 https://mozilla.org/MPL/2.0/. */
const TrendLab = (function createEnhancement(){
"use strict";
const finite=Number.isFinite, M=60000, frames=[5,10,15,30,60,120,180,240,720,1440,4320], gapFrames=[60,120,180,240,360,600,720,1440];
const colors=["#31bf76","#2fb6af","#6fd5ef","#5795ef","#7089d9","#b186ea","#e57cd9","#9b8cf8","#ba9bff","#dbb5ff","#e7d6ff"];
const cfg={length:200,signals:true,cloud:true,fvg:true,vp:true,cycles:true,labels:3,selected:new Set([60,180,240]),minPct:.2,mitigation:"Wick",vpBars:90,vpBins:50};
let prepared={}, hmas={}, gaps=[], currentEnd=0, uiReady=false;
const fmt=(v,d=0)=>finite(v)?v.toFixed(d):"자료 부족";
const tfname=t=>t===1440?"1D":t===4320?"3D":t>=60?t/60+"H":t+"m";
const manual=`분석 매뉴얼 v0.2 (잠정 · 2026-12-15)
목적: 타점보다 추세의 연속성과 변화 과정 이해. 4H·1H 큰 흐름 → 30m·15m 세부 흐름 → 반대 흐름이 상위봉까지 발전할 조건 → 지지·저항과 진입 후보 순서로 분석한다.
가격: 고점·저점 갱신, 진행 폭·시간, 조정 깊이, 반등 유지력, 이전 움직임과 비교. 상위봉 우세를 절대 방향으로 취급하지 않는다. 미확정봉과 확정봉을 분리한다.
시그널: RSI·ADX·DI·스토의 합성 조건이다. 신호 부재는 반대 매매 신호가 아니다. ADX 기울기/DI 이격은 눈에 띄는 변화만 보조적으로 참고하고 중복 점수화하지 않는다.
CVD: 실제 공격적 체결 Delta=2×taker buy-volume. 1·5·15분 가격 변화 및 순체결량을 함께 비교하고 반등 유지력, 매수·매도 효율, 비대칭을 확인한다. 역행만으로 반전/흡수를 단정하지 않는다. 호가 잔량은 알 수 없다.
FVG·존·VPVR: 반응 후보 위치이지 지지/저항 보장 아님. 저거래량 구간에서 이탈 후 가속 가능성은 연구 가설. VPVR은 봉 내 균등 안분 근사이며 실제 호가 또는 가격별 체결 데이터가 아니다. 
채널 작도: 모든 브리핑에서 4H·1H·15m의 실제 OHLC 원자료를 충분히 넓게 조회하여 캔들 차트를 재구성하고 직접 작도한다. 최근 고저점 3개를 기계적으로 잇지 말고 먼저 추세 또는 조정의 시작점과 전체 흐름을 파악한다. 하나의 추세를 하나의 채널로 묶고 내부의 독립적인 소추세는 별도 채널로 그린다. 주요 반전점, 상·하단 반복 터치, 꼬리와 종가 이탈을 검토하고 상단·하단·중단·1/4·3/4선의 가격 반응, 이탈·복귀·리테스트를 확인한다. 큰 채널과 작은 채널의 관계를 FVG·매물대·CVD·추세사이클과 종합한다. 유효한 채널이 없으면 억지로 그리지 않는다. 작도 기준점과 시점별 경계 가격, 후보 여부를 명시하고 실제 캔들 차트 이미지를 브리핑에 첨부한다. 원자료 부족 또는 이미지 생성 불가 시 한계를 명시한다. 채널을 그리기 전에 추세를 파악한다.
출력: ① 시간대별 현재 추세/위치 ② 이전 분석 대비 변화 ③ 가격·CVD의 힘 ④ 두 방향의 분기 조건 ⑤ 판단을 바꿀 조건과 불확실성. 다음 움직임을 확정적으로 표현하지 않는다.
복기: 당시 분석 시점·원자료·판단·근거·변경 조건·매뉴얼 버전을 결과 공개 전에 기록한다. 이후 실제 결과와 판단 수정 시점을 별도 추가한다. 원본 분석은 고치지 않는다. 오류/개선 가설은 누적하고 여러 사례 및 미래 미사용 검증 후 매뉴얼을 변경한다.
현재 연구: CVD 가격 반응 및 상승분 유지력, 존/FVG와 매물대 관계. 확정된 정량적 우위는 없음.
사용량: 웹앱에서 계산한 데이터를 읽고 해석에 집중한다. 이전 대화가 없으면 이 매뉴얼 및 최근 분석 기록을 먼저 읽는다. 존재하지 않는 지표값/후보/채널을 추정하지 않는다.`;
function signals(a){
 let prevL=false,prevS=false;
 return a.map((b,i)=>{
 if(i&&b.t!==a[i-1].end){prevL=false;prevS=false;}
 const ready=i>=3&&[b.rsi,b.adx,b.pdi,b.mdi,b.k,b.d,...a.slice(i-3,i).map(x=>x.adx)].every(finite)&&a[i-3].t+(b.end-b.t)*3===b.t;
 const slope=ready?Math.max(...[0,1,2].map(j=>a[i-j].adx-a[i-j-1].adx)):NaN;
 const adxOk=ready&&b.adx<=53&&slope<=1.5&&Math.abs(b.pdi-b.mdi)<=30, stochOk=ready&&Math.abs(b.k-b.d)<=4;
 const l=adxOk&&stochOk&&b.rsi<=36,s=adxOk&&stochOk&&b.rsi>=65;
 const result={ready,l:l&&!prevL,s:s&&!prevS,rawL:l,rawS:s,slope,adxOk,stochOk};prevL=l;prevS=s;return result;
 });
}
function cloud(a){
 const mid=(i,n)=>{if(i<n-1)return NaN;const w=a.slice(i-n+1,i+1);if(w.some((x,j)=>j&&x.t!==w[j-1].end))return NaN;return (Math.max(...w.map(x=>x.h))+Math.min(...w.map(x=>x.l)))/2;};
 const r=a.map((b,i)=>{const t=mid(i,9),k=mid(i,26);return {t,k,leadA:(t+k)/2,leadB:mid(i,52)}});
 return r.map((b,i)=>({...b,a:r[i-25]?.leadA??NaN,b:r[i-25]?.leadB??NaN,chikou:a[i+25]?.c??NaN}));
}
function profile(a,n=90,bins=50){
 const w=a.slice(-n);if(!w.length)return null;const lo=Math.min(...w.map(b=>b.l)),hi=Math.max(...w.map(b=>b.h)),step=(hi-lo)/bins;if(!(step>0))return null;
 const rows=Array.from({length:bins},(_,i)=>({lo:lo+i*step,hi:lo+(i+1)*step,buy:0,sell:0,v:0}));
 for(const b of w){const h=b.h-b.l;if(!(h>0))continue;const share=(b.c-b.l)/h;
 for(const r of rows){const v=b.v*Math.max(0,Math.min(b.h,r.hi)-Math.max(b.l,r.lo))/h;r.buy+=v*share;r.sell+=v*(1-share);r.v+=v;}}
 const peak=Math.max(...rows.map(r=>r.v));return {rows,lo,hi,peak,poc:rows.find(r=>r.v===peak),count:w.length};
}
function findGaps(a,tf,min=.2,mit="Wick"){
 let inventory=[];
 for(let i=0;i<a.length;i++){const b=a[i];if(b.partial)break;if(i&&b.t!==a[i-1].end)inventory=[];
 if(i>=2&&a[i-2].end===a[i-1].t&&a[i-1].end===b.t){const p=a[i-2],bull=b.l>p.h,bear=b.h<p.l,top=bull?b.l:p.l,bot=bull?p.h:b.h;if((bull||bear)&&(top-bot)/b.c*100>=min)inventory.push({top,bot,bull,tf,born:b.end});}
 let up=0,dn=0;inventory=inventory.slice().reverse().filter(g=>{const filled=g.bull?(mit==="Close"?b.c:b.l)<g.bot:(mit==="Close"?b.c:b.h)>g.top;if(filled)return false;return (g.bull?++up:++dn)<=30;}).reverse();
 }return inventory;
}
function selectGaps(all,price,tf){
 const seen=new Set(),result=[];
 for(const group of [0,1,2]){const ranked=all.filter(g=>g.tf>=tf&&(price<g.bot?0:price>g.top?1:2)===group&&Math.max(0,g.bot-price,price-g.top)<=price*.08).sort((a,b)=>(group===2?a.top-a.bot:Math.max(0,a.bot-price,price-a.top))-(group===2?b.top-b.bot:Math.max(0,b.bot-price,price-b.top)));
 let n=0;for(const g of ranked){const key=[g.bull,g.top,g.bot].join(":");if(seen.has(key))continue;seen.add(key);result.push({...g,frames:ranked.filter(x=>x.bull===g.bull&&x.top===g.top&&x.bot===g.bot).map(x=>tfname(x.tf)).join("·")});if(++n===2)break;}}
 return result;
}
function labelName(code){
 const up=code>0,n=up?"상승":"하락",p=up?"눌림":"반등",r=up?"재상승":"재하락";
 return ({1:n+" 시작확정",2:n+"중 얕은"+p,3:n+"중 보통"+p,4:n+"중 깊은"+p,5:r+"약함",6:n+"중 "+(up?"과매수":"과매도")+"실패",7:n+" 종료확정",8:r+"강함",9:r+"둔화",10:"?(정보없음)",11:n+"지속"})[Math.abs(code)]||"?";
}
// v1.65 f_proc 기본값의 핵심 라벨만 이식. 후보/순위/통계/하위봉 전환은 별도 구현 대상.
function cycle(a){
 let states=[{},{}],events=[],gz=0,gp=NaN,gb=-1,gl=false;
 const reset=()=>({on:false,anchor:NaN,ab:-1,anchorR:false,lastPB:NaN,rExt:NaN});
 states=states.map(reset);
 for(let i=0;i<a.length;i++){const b=a[i];if(i&&b.t!==a[i-1].end){states=states.map(reset);gz=0;gp=NaN;gb=-1;gl=false;events=[];}
 let codes=[];
 for(let side=0;side<2;side++){
 const dir=side===0?1:-1,c=states[side],up=dir===1,r=up?b.rsi:100-b.rsi,k=up?b.k:100-b.k,kd=up?b.d:100-b.d,prev=a[i-1],k1=prev?(up?prev.k:100-prev.k):NaN,r1=prev?(up?prev.rsi:100-prev.rsi):NaN,h=up?b.h:-b.l,l=up?b.l:-b.h;
 if(!finite(r))continue;
 if(r<50){if(!finite(c.anchor)||!finite(r1)||r1>=50||l<c.anchor){c.anchor=l;c.ab=i;}}
 const emit=(type,bar,px)=>{const e={code:type*dir,i:bar,px:px*dir,confirmed:i,partial:!!b.partial,first:bar,moves:[]};events.push(e);codes.push(e.code);return e;};
 const move=(e,bar,px)=>{if(!e|| (e.i===bar&&e.px===px*dir))return;if(e.i!==bar)e.moves.push({i:e.i,px:e.px});e.i=bar;e.px=px*dir;e.movedAt=i;e.movingPartial=!!b.partial;};
 const pbStart=k<80&&k1>=80,pbEnd=k>=80&&k1<80,judge=k<50&&k1>=50,stExt=k<=20;
 if(c.on){
 if(h>c.ext){c.ext=h;c.extBar=i;}
 if(r<=32){emit(7,i,up?b.c:-b.c);c.on=false;c.sArm=c.cArm=false;c.sLbl=c.cLbl=null;}
 else{
 const deepPrev=finite(c.lastPB)&&c.lastPB<45,reWeak=finite(c.rExt)&&c.rExt<68;
 if(c.weakCandidate&&c.armWeak&&!reWeak){c.weakCandidate=false;c.armWeak=false;}
 if(judge&&c.armWeak){if(reWeak&&deepPrev)emit(5,c.reBar,c.rePx);c.armWeak=false;c.weakCandidate=false;}
 if(judge){c.sArm=c.cArm=false;c.sLbl=c.cLbl=null;}
 if(pbStart){if(c.armWeak&&reWeak&&deepPrev)c.weakCandidate=true;Object.assign(c,{inPb:true,pbSt:false,pbPx:l,pbBar:i,pbRsi:r,pbLbl:null,rebOn:false,rebUsed:false,fromStart:false});}
 if(c.inPb){
 c.pbRsi=Math.min(c.pbRsi,r);if(l<c.pbPx){c.pbPx=l;c.pbBar=i;}if(stExt)c.pbSt=true;
 if(c.pbSt&&c.pbRsi<35&&!c.pbLbl)c.pbLbl=emit(4,c.pbBar,c.pbPx);else if(c.pbLbl)move(c.pbLbl,c.pbBar,c.pbPx);
 if(c.pbLbl)c.lblBar=c.pbBar;
 if(stExt){c.rebOn=false;c.rebUsed=false;}
 if(c.pbSt&&!c.rebOn&&!c.rebUsed&&k>50&&k1<=50){Object.assign(c,{rebOn:true,rebPx:h,rebBar:i,kPk:k});}
 else if(c.rebOn){if(h>c.rebPx){c.rebPx=h;c.rebBar=i;}c.kPk=Math.max(c.kPk,k);}
 if(c.rebOn&&k<kd&&c.kPk-k>=10&&c.rebPx<c.ext){
 emit(6,c.rebBar,c.rebPx);if(!c.pbLbl){c.pbPx=l;c.pbBar=i;for(let j=i-1;j>c.rebBar;j--){const v=up?a[j].l:-a[j].h;if(v<c.pbPx){c.pbPx=v;c.pbBar=j;}}}c.rebOn=false;c.rebUsed=true;
 }
 }
 if(stExt)c.rExt=r;else if(finite(c.rExt))c.rExt=Math.max(c.rExt,r);
 if(c.armWeak&&h>c.rePx){c.rePx=h;c.reBar=i;}
 if(c.dArm&&i>c.dBar0){c.dRsi=Math.max(c.dRsi,r);if(h>c.dPx){c.dPx=h;c.dBar=i;}c.dKpk=Math.max(c.dKpk,k);if(k<80)c.dExit=true;
 if(c.dExit&&c.dKpk-k>=10){if(c.dRsi<68){emit(9,c.dBar,c.dPx);c.cArm=false;c.cLbl=null;}c.dArm=false;}}
 if(pbEnd&&c.inPb){c.inPb=false;c.dArm=false;let shallow=false;
 if(c.pbSt){if(c.pbRsi<35){if(c.pbLbl)move(c.pbLbl,c.pbBar,c.pbPx);else emit(4,c.pbBar,c.pbPx);}else if(c.pbRsi>=45){emit(2,c.pbBar,c.pbPx);shallow=true;}else emit(3,c.pbBar,c.pbPx);
 c.armWeak=true;c.lastPB=c.pbRsi;c.rePx=h;c.reBar=i;
 }else if(!c.fromStart){emit(2,c.pbBar,c.pbPx);shallow=true;c.armWeak=false;c.lastPB=c.pbRsi;c.weakCandidate=false;}
 if(c.pbSt||!c.fromStart)c.lblBar=c.pbBar;c.pbLbl=null;
 if(shallow)Object.assign(c,{dArm:true,dBar0:i,dRsi:r,dPx:h,dBar:i,dKpk:k,dExit:false});
 if(!c.pbSt&&!c.cArm&&!(c.sArm&&!c.sDone))Object.assign(c,{cArm:true,cDone:false,cPx:h,cBar:i,cLbl:null});
 if(c.pbSt)Object.assign(c,{sArm:true,sDone:false,sRsi:finite(c.rExt)?c.rExt:r,sPx:h,sBar:i,sLbl:null});
 else if(c.sArm){if(!c.sDone)c.sRsi=Math.max(c.sRsi,r);if(h>c.sPx){c.sPx=h;c.sBar=i;}move(c.sLbl,c.sBar,c.sPx);}
 }else if(c.sArm){if(!c.sDone)c.sRsi=Math.max(c.sRsi,r);if(h>c.sPx){c.sPx=h;c.sBar=i;}move(c.sLbl,c.sBar,c.sPx);}
 if(c.sArm&&!c.sDone&&c.sRsi>=68){c.sDone=true;c.sLbl=emit(8,c.sBar,c.sPx);}
 if(c.cArm){if(h>c.cPx){c.cPx=h;c.cBar=i;}if(!c.cDone&&r>=68){c.cDone=true;c.cLbl=emit(11,c.cBar,c.cPx);}else move(c.cLbl,c.cBar,c.cPx);}
 }
 }
 if(!c.on&&r>=68){
 let ab=finite(c.anchor)&&c.ab>=0&&i-c.ab<=4900?c.ab:i,ext=h,extBar=i;
 for(let j=i-1;j>=ab;j--){const v=up?a[j].h:-a[j].l;if(v>ext){ext=v;extBar=j;}}
 Object.assign(c,{on:true,ext,extBar,startBar:ab,inPb:false,pbSt:false,armWeak:false,rExt:NaN,pbRsi:NaN,lastPB:NaN,pbLbl:null,weakCandidate:false,sArm:false,sDone:false,sLbl:null,cArm:false,cDone:false,cLbl:null,dArm:false});
 if(k<80)Object.assign(c,{inPb:true,pbSt:false,pbPx:l,pbBar:i,pbRsi:r,rebOn:false,rebUsed:false,fromStart:true});
 emit(1,i,up?b.c:-b.c);
 }
 }
 if(finite(b.k)){if(b.k>=80){if(gz===-1&&!gl&&!codes.length&&!states[1].on&&finite(gp)&&states.every(c=>c.lblBar!==gb))events.push({code:10,i:gb,px:gp,confirmed:i,partial:!!b.partial,first:gb,moves:[]});if(gz!==1||b.h>=gp){gp=b.h;gb=i;}gz=1;gl=false;}
 else if(b.k<=20){if(gz===1&&!gl&&!codes.length&&!states[0].on&&finite(gp)&&states.every(c=>c.lblBar!==gb))events.push({code:-10,i:gb,px:gp,confirmed:i,partial:!!b.partial,first:gb,moves:[]});if(gz!==-1||b.l<=gp){gp=b.l;gb=i;}gz=-1;gl=false;}else if(codes.length)gl=true;}
 }
 return {events,states};
}
function bucket10h(rows,end){
 const out=[];let b=null;
 function finish(){if(!b)return;const n=(Math.min(end,b.end)-b.t)/M;if(n>0&&b.n===n&&b.first===b.t&&b.last===Math.min(end,b.end)-M){b.partial=end<b.end;out.push(b);}}
 for(const r of rows){const day=Math.floor(r[0]/(1440*M))*1440*M,t=day+Math.floor((r[0]-day)/(600*M))*600*M,close=Math.min(t+600*M,day+1440*M);if(!b||b.t!==t){finish();b={t,end:close,o:r[1],h:r[2],l:r[3],c:r[4],v:r[5],n:1,first:r[0],last:r[0]};}else{b.h=Math.max(b.h,r[2]);b.l=Math.min(b.l,r[3]);b.c=r[4];b.v+=r[5];b.n++;b.last=r[0];}}
 finish();return out;
}
function hma(a,n){
 const result=Array(a.length).fill(NaN);let start=0;
 for(let i=1;i<=a.length;i++)if(i===a.length||a[i].t!==a[i-1].end){
 const c=a.slice(start,i).map(x=>x.c),p=wma(c,Math.max(1,Math.floor(n/2))),q=wma(c,n),r=wma(p.map((x,j)=>2*x-q[j]),Math.max(1,Math.round(Math.sqrt(n))));
 r.forEach((x,j)=>result[start+j]=x);start=i;
 }return result;
}
function prepare(rows,end,cache,tfList){
 currentEnd=end;prepared={};hmas={};gaps=[];if(!rows.length)return;
 const all={...cache};for(const t of new Set([...frames,...gapFrames]))if(!all[t])all[t]=t===600?bucket10h(rows,end):aggregate(rows,t,end);
 for(const t of frames){const a=all[t]||[];hmas[t]={a,values:hma(a,cfg.length)};}
 for(const t of gapFrames)gaps.push(...findGaps(all[t]||[],t,cfg.minPct,cfg.mitigation));
 const price=rows.at(-1)[4];
 for(const t of tfList){const a=cache[t]||[];prepared[t]={a,signals:signals(a),cloud:cloud(a),profile:profile(a,cfg.vpBars,cfg.vpBins),gaps:selectGaps(gaps,price,t),cycle:cycle(a)};}
}
function mappedHma(tf,b){
 const s=hmas[tf];if(!s||!s.a.length)return NaN;const end=b.partial?currentEnd:b.end;
 let lo=0,hi=s.a.length-1,idx=-1;
 while(lo<=hi){const m=(lo+hi)>>1,x=s.a[m],stamp=x.partial?currentEnd:x.end;if(stamp<=end){idx=m;lo=m+1;}else hi=m-1;}
 return idx<0?NaN:s.values[idx];
}
function background(tf,g,view,L,R,T,B,x,y,low,high){
 const p=prepared[tf];if(!p)return;const start=p.a.length-view.length;
 g.save();g.beginPath();g.rect(L,T,R-L,B-T);g.clip();
 if(cfg.cloud){for(let j=0;j<view.length-1;j++){const a=p.cloud[start+j],b=p.cloud[start+j+1];if(![a?.a,a?.b,b?.a,b?.b].every(finite))continue;g.fillStyle=a.a>=a.b?"rgba(67,160,71,.20)":"rgba(244,67,54,.20)";g.beginPath();g.moveTo(x(j),y(a.a));g.lineTo(x(j+1),y(b.a));g.lineTo(x(j+1),y(b.b));g.lineTo(x(j),y(a.b));g.closePath();g.fill();}}
 if(cfg.fvg){for(const z of p.gaps){const col=z.bull?"#37b6ab":"#e46e70";const startX=Math.max(L,R-(R-L)*.4);g.fillStyle=z.bull?"rgba(40,180,160,.10)":"rgba(220,75,75,.10)";g.fillRect(startX,y(z.top),R-startX,y(z.bot)-y(z.top));g.strokeStyle=col;g.globalAlpha=.5;g.strokeRect(startX,y(z.top),R-startX,y(z.bot)-y(z.top));g.globalAlpha=1;g.fillStyle=col;g.textAlign="right";g.fillText(z.frames+" FVG",R-4,y(z.top)+8);}}
 if(cfg.vp&&p.profile?.peak>0){const z=p.profile;for(const r of z.rows){const w=(R-L)*.18*r.v/z.peak;if(w<=0)continue;const h=Math.max(1,y(r.lo)-y(r.hi));g.fillStyle="rgba(216,101,105,.28)";g.fillRect(R-w,y(r.hi),w*r.sell/r.v,h);g.fillStyle="rgba(76,194,147,.30)";g.fillRect(R-w+w*r.sell/r.v,y(r.hi),w*r.buy/r.v,h);}const py=y((z.poc.lo+z.poc.hi)/2);line(g,R-(R-L)*.20,py,R,py,"#d7bc70",1);}
 g.restore();
}
function foreground(tf,g,view,L,R,T,B,x,y){
 const p=prepared[tf];if(!p)return;const offset=p.a.length-view.length;
 g.save();g.beginPath();g.rect(L,T,R-L,B-T);g.clip();
 if(cfg.cloud){
 for(const [key,col] of [["t","#4987f5"],["k","#df6262"],["a","#94c7a0"],["b","#d4a2a0"],["chikou","#65ba72"]])series(g,view.map((b,i)=>p.cloud[offset+i]),x,y,z=>z?.[key],col,.9);}
 if($("hma").checked)for(const t of cfg.selected){if(t===tf&&cfg.length===200)continue;series(g,view,x,y,b=>mappedHma(t,b),colors[frames.indexOf(t)],1);}
 if(cfg.signals){for(let i=0;i<view.length;i++){const s=p.signals[offset+i];if(!s?.l&&!s?.s)continue;const yy=y(s.l?view[i].l:view[i].h)+(s.l?6:-6);g.globalAlpha=view[i].partial?.55:.95;g.fillStyle=s.l?"#a4ff64":"#ffac56";g.beginPath();g.moveTo(x(i),yy-3);g.lineTo(x(i)+3,yy);g.lineTo(x(i),yy+3);g.lineTo(x(i)-3,yy);g.closePath();g.fill();g.globalAlpha=1;}}
 if(cfg.cycles){for(const e of p.cycle.events.slice(-cfg.labels)){const i=e.i-offset;if(i<0||i>=view.length)continue;const n=Math.abs(e.code),below=(e.code>0?[2,3,4,1,10].includes(n):![2,3,4,1,10].includes(n)),yy=y(e.px)+(below?12:-12),col=[1,7,8,10,11].includes(n)?"#8b929d":(e.code===2||e.code===3||[-4,-5,-6,-9].includes(e.code))?"#70b4ff":"#ff9292";for(const m of e.moves){const j=m.i-offset;if(j>=0&&j<view.length){g.fillStyle="rgba(180,185,194,.50)";g.textAlign="center";g.fillText("·",x(j),y(m.px)+(below?5:-5));}}g.fillStyle=col;g.globalAlpha=e.partial||e.movingPartial?.65:1;g.textAlign="center";g.fillText(labelName(e.code)+(e.partial?"*":""),Math.max(L+45,Math.min(R-45,x(i))),Math.max(T+7,Math.min(B-7,yy)));g.globalAlpha=1;}}
 g.restore();
}
function report(){
 let out=["[분석 매뉴얼 v0.1 · 잠정]",manual.split("\n").slice(1).join("\n"),"[추가 지표 · v0.2 이식 1차]","시그널 원본 기본값: RSI ≤36/≥65, ADX≤53, 최근 3개 봉 각각 ADX 상승≤1.5, DI 절대차≤30, |K-D|≤4, 첫 신호만. 각 차트 자체 시간봉. 추세사이클은 주요 라벨만 이식·원본 대조 전; 후보/통계/순차전환 없음. MTF 존 v12.7은 별도 항목으로 이식(원본 대조 전). 지속강함 추적·갈림선은 미구현.","HMA 기간 "+cfg.length+" (원본 기본 55 / 실사용 200). 상위 TF 과거봉에는 확정값만 사용, 미래 참조 금지. 10H FVG는 UTC 일 경계 가정(대조 필요). 3D HMA는 UTC epoch 기준 가정, 데이터 충분할 때만 표시."];
 out.push("MTF HMA 현재값: "+frames.map(t=>tfname(t)+"="+fmt(hmas[t]?.values.at(-1),1)).join(" / "));
 for(const tf of [240,60,30,15]){const p=prepared[tf];if(!p?.a.length)continue;const b=p.a.at(-1),s=p.signals.at(-1),c=p.cloud.at(-1),stamp=i=>brief(p.a[i].partial?currentEnd:p.a[i].end);
 out.push("\n["+tfname(tf)+" 추가 지표] "+(b.partial?"현재 미확정":"현재 확정"));
 out.push("시그널: "+(!s.ready?"자료 부족":s.l?"롱 첫 신호":s.s?"숏 첫 신호":s.rawL?"롱 조건 유지":s.rawS?"숏 조건 유지":"없음")+" | ADX 최근 3봉 최대 상승 "+fmt(s.slope,2)+" | ADX/DI 통과 "+(s.adxOk?"예":"아니오")+" | 스토 조건 "+(s.stochOk?"통과":"미통과"));
 out.push("최근 발생 신호: "+(p.signals.map((z,i)=>({z,i})).filter(x=>x.z.l||x.z.s).slice(-5).map(({z,i})=>stamp(i)+" "+(z.l?"롱":"숏")+(p.a[i].partial?"*":"")+" "+fmt(p.a[i].c,1)).join(" / ")||"없음"));
 out.push("일목 9/26/52/26: 전환 "+fmt(c.t)+" 기준 "+fmt(c.k)+" 현재 구름 A/B "+fmt(c.a)+"/"+fmt(c.b)+" | +25봉 선행 A/B "+fmt(c.leadA)+"/"+fmt(c.leadB));
 out.push("추세사이클 주요 라벨(검증 전): "+(p.cycle.events.slice(-8).map(e=>labelName(e.code)+(e.partial?"(마감 전)":"")+" 확정시각 "+stamp(e.confirmed)+" 위치 "+stamp(e.i)+" "+fmt(e.px,1)+(e.moves.length?" 이동 "+e.moves.length+"회":"")+(e.movingPartial?" 위치 마감 전":"")).join(" / ")||"없음"));
 out.push("근접 FVG: "+(p.gaps.map(z=>z.frames+" "+(z.bull?"상승":"하락")+" "+fmt(z.bot,1)+"~"+fmt(z.top,1)+" 생성 "+brief(z.born)).join(" / ")||"없음"));
 if(p.profile){const v=p.profile,ix=Math.floor((b.c-v.lo)/(v.hi-v.lo)*v.rows.length),near=v.rows.map((r,i)=>({r,i})).filter(x=>Math.abs(x.i-ix)<=3);out.push("VPVR 최근 "+v.count+"봉/50구간 · POC "+fmt(v.poc.lo)+"~"+fmt(v.poc.hi)+" | 주변 가격대(POC 거래량 대비 %): "+near.map(({r})=>fmt(r.lo)+"~"+fmt(r.hi)+" "+fmt(v.peak?100*r.v/v.peak:0,1)+"%").join(" / "));}
 }
 return out.join("\n");
}
function init(){
 if(uiReady)return;uiReady=true;const section=document.createElement("section");section.className="panel";section.id="extraIndicators";
 section.innerHTML='<h2>추가 지표 설정 · v0.2 이식 1차</h2><div class="controls" style="margin:0"><label><input type="checkbox" id="xSig" checked>시그널</label><label><input type="checkbox" id="xCloud" checked>일목구름</label><label><input type="checkbox" id="xFvg" checked>근접 FVG</label><label><input type="checkbox" id="xVP" checked>VPVR</label><label><input type="checkbox" id="xCyc" checked>추세 주요 라벨(시험)</label><label>최근 라벨 <input type="number" id="xCount" min="1" max="30" value="3" style="width:75px"></label><label>MTF HMA 길이 <input type="number" id="xLen" min="2" max="500" value="200" style="width:85px"></label><span id="xFrames"></span></div><small>HMA 200 기존 선은 상단 설정에서 제어. 상위봉 HMA는 미래 참조 없이 표시. 10H 봉 경계 및 추세 라벨은 원본 대조 전. MTF 존 v12.7은 별도 설정. 지속강함·갈림선은 미이식.</small>';
 $("charts").before(section);const wrap=$("xFrames");for(const t of frames){const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.checked=cfg.selected.has(t);input.addEventListener("change",()=>{if(input.checked)cfg.selected.add(t);else cfg.selected.delete(t);TF.forEach(drawChart);});label.append(input,tfname(t)+" ");label.style.color=colors[frames.indexOf(t)];wrap.append(label);}
 for(const [id,key] of [["xSig","signals"],["xCloud","cloud"],["xFvg","fvg"],["xVP","vp"],["xCyc","cycles"]])$(id).onchange=()=>{cfg[key]=$(id).checked;TF.forEach(drawChart);};
 $("xCount").onchange=()=>{cfg.labels=Math.max(1,Math.min(30,Math.floor(+$("xCount").value||3)));$("xCount").value=cfg.labels;TF.forEach(drawChart);};
 $("xLen").onchange=()=>{cfg.length=Math.max(2,Math.min(500,Math.floor(+$("xLen").value||200)));$("xLen").value=cfg.length;render();};
 const m=document.createElement("details");m.className="panel";m.id="manualPanel";const sm=document.createElement("summary");sm.textContent="분석 매뉴얼 v0.2 · 잠정";const pre=document.createElement("pre");pre.style.whiteSpace="pre-wrap";pre.textContent=manual;m.append(sm,pre);$("aiPanel").before(m);
 const style=document.createElement("style");style.textContent="body.data-only #extraIndicators,body.chart-only #extraIndicators{display:none}#xFrames{display:flex;gap:7px;flex-wrap:wrap}";document.head.append(style);
}
return {prepare,background,foreground,report,init,signals,cloud,profile,findGaps,cycle,bucket10h};
})();
