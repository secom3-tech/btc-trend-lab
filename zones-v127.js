/* MTF zone finder v12.7 web port, based on user-provided Pine source. */
const ZoneLab = (function createZones(){
"use strict";
const M=60000, frames=[60,120,180,240,360,600,720,1440], names=["사랑","우정","지인","남"];
const cfg={length:5,mitigation:"Wick",merge:true,mergePct:.1,maxMerge:.8,core:15,bridge:8,plus:20,fvg:true,fvgMin:.2,fvgBonus:1,obOnly:true,prox:8,topN:20,bin:50,lookback:52,guard:5000,exit:.5,grace:24,volStart:Date.UTC(2026,5,25),enabled:new Set(frames),grades:new Set([0,1,2]),show:true,half:true,q3:true,avg:true,peak:true,fringe:true};
let results={},meta={},lastPrice=0;
const mid=z=>(z.lo+z.hi)/2, tfName=tf=>tf===1440?"1D":tf/60+"H", clip=x=>Math.max(0,Math.min(1,x)), overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c)), ratio=b=>b.h>b.l?clip((b.c-b.l)/(b.h-b.l)):.5;
function inventory(a,tf,c=cfg){
 const N=c.length;let os=null,bulls=[],bears=[],fgB=[],fgS=[],start=0;
 for(let i=0;i<a.length;i++){
 const b=a[i];if(i&&b.t!==a[i-1].end){start=i;bulls=[];bears=[];fgB=[];fgS=[];os=null;}
 if(i-start>=N){
 const p=a[i-N],w=a.slice(i-N+1,i+1),upper=Math.max(...w.map(x=>x.h)),lower=Math.min(...w.map(x=>x.l));
 if(p.h>upper)os=0;else if(p.l<lower)os=1;
 // Pine pivothigh uses rightmost tie; tie behavior pending TradingView comparison.
 const pivot=i-start>=2*N&&a.slice(i-2*N,i-N).every(x=>p.v>=x.v)&&w.every(x=>p.v>x.v);
 if(pivot&&os!==null){const br=ratio(p),m=(p.h+p.l)/2,z={lo:os===1?p.l:m,hi:os===1?m:p.h,bull:os===1,tf,weight:frames.indexOf(tf)+1,t:p.t,dur:tf*M,buy:p.v*br,sell:p.v*(1-br),confirmed:b.partial?null:b.end,provisional:!!b.partial};if(z.hi>z.lo)(os===1?bulls:bears).unshift(z);}
 const tb=c.mitigation==="Close"?Math.min(...w.map(x=>x.c)):lower,ts=c.mitigation==="Close"?Math.max(...w.map(x=>x.c)):upper;
 bulls=bulls.filter(z=>tb>=z.lo).slice(0,30);bears=bears.filter(z=>ts<=z.hi).slice(0,30);
 }
 if(i-start>=2){const p=a[i-2];if(b.l>p.h&&(b.l-p.h)/b.c*100>=c.fvgMin)fgB.unshift({lo:p.h,hi:b.l});if(b.h<p.l&&(p.l-b.h)/b.c*100>=c.fvgMin)fgS.unshift({lo:b.h,hi:p.l});}
 fgB=fgB.filter(z=>(c.mitigation==="Close"?b.c:b.l)>=z.lo).slice(0,30);
 fgS=fgS.filter(z=>(c.mitigation==="Close"?b.c:b.h)<=z.hi).slice(0,30);
 }
 const price=a.at(-1)?.c;if(!Number.isFinite(price))return [];
 return [[bulls,fgB],[bears,fgS]].flatMap(([obs,fg])=>obs.sort((x,y)=>Math.abs(mid(x)-price)-Math.abs(mid(y)-price)).slice(0,3).map(z=>({...z,fvg:c.fvg&&fg.some(f=>f.lo<=z.hi&&f.hi>=z.lo)})));
}
function mergeZones(members,price,c=cfg){
 const items=members.filter(z=>Math.abs(mid(z)-price)/price*100<=c.prox&&(z.fvg||c.obOnly)),used=new Set(),out=[];
 for(let i=0;i<items.length;i++){if(used.has(i))continue;const seed=items[i],group=[seed];used.add(i);let gl=seed.lo,gh=seed.hi;
 if(c.merge){let changed=true;while(changed){changed=false;for(let j=0;j<items.length;j++){if(used.has(j))continue;const z=items[j],tol=(gl+gh)/2*c.mergePct/100;if(z.bull===seed.bull&&z.lo<=gh+tol&&z.hi>=gl-tol){used.add(j);group.push(z);changed=true;const l=Math.min(gl,z.lo),h=Math.max(gh,z.hi);if((h-l)/price*100<=c.maxMerge){gl=l;gh=h;}}}}}
 const lo=Math.min(...group.map(z=>z.lo)),hi=Math.max(...group.map(z=>z.hi)),born=Math.min(...group.map(z=>z.t)),pure=group.reduce((s,z)=>s+z.weight,0),score=pure+group.reduce((s,z)=>s+(z.fvg?c.fvgBonus:0),0),maxRaw=Math.max(...group.map(z=>z.weight)),grade=maxRaw>=7?(pure>=c.plus?0:1):maxRaw>=2?2:3;
 const bounds=[...new Set(group.flatMap(z=>[z.lo,z.hi]))].sort((a,b)=>a-b);
 const ints=bounds.slice(0,-1).map((l,k)=>{const h=bounds[k+1],p=(l+h)/2;return {lo:l,hi:h,sc:group.reduce((s,z)=>s+(z.lo<=p&&z.hi>=p?z.weight:0),0)};});
 if(!ints.length)continue;const max=Math.max(...ints.map(x=>x.sc)),flags=ints.map(x=>x.sc>=(max>=c.core?c.core:max));
 let last=-1;for(let k=0;k<flags.length;k++)if(flags[k]){if(last>=0&&k-last>1&&ints.slice(last+1,k).every(x=>x.sc>=c.bridge))for(let j=last+1;j<k;j++)flags[j]=true;last=k;}
 let cores=[];for(let k=0;k<ints.length;k++)if(flags[k]){const z=ints[k];if(k&&flags[k-1])cores.at(-1).hi=z.hi;else cores.push({lo:z.lo,hi:z.hi});}
 if(!cores.length)cores=[{lo,hi}];if(cores.length>3)cores=[{lo:cores[0].lo,hi:cores.at(-1).hi}];const coreLo=cores[0].lo,coreHi=cores.at(-1).hi,pk=Math.max(...ints.filter((_,k)=>flags[k]).map(x=>x.sc)),peaks=ints.filter((x,k)=>flags[k]&&x.sc===pk);
 let genBuy=0,genSell=0;for(let a=0;a<group.length;a++){const x=group[a];if(!group.some((y,b)=>b!==a&&y.t<=x.t&&y.t+y.dur>=x.t+x.dur&&(y.dur>x.dur||(y.dur===x.dur&&b<a)))){genBuy+=x.buy;genSell+=x.sell;}}
 out.push({lo,hi,bull:seed.bull,born,pure,score,grade,maxRaw,group,cores,peaks,coreLo,coreHi,genBuy,genSell,half:(lo+hi)/2,q3:seed.bull?hi-(hi-lo)*.75:lo+(hi-lo)*.75,avg:coreHi-(coreHi-coreLo)*.2,tfList:group.map(z=>(z.t>born+c.grace*3600000?"*":"")+tfName(z.tf)+(z.fvg?"(FVG)":"")).join("+"),provisional:group.some(z=>z.provisional)});
 }
 // Match original selection sort, including its ordering on tied scores.
 for(let i=0;i<out.length-1;i++)for(let j=i+1;j<out.length;j++)if(out[j].score>out[i].score)[out[i],out[j]]=[out[j],out[i]];
 return out.slice(0,c.topN);
}
function histogram(rows,end,c=cfg){
 const bins=new Map(),size=c.bin;function add(k,b,s){const a=bins.get(k)||[0,0];a[0]+=b;a[1]+=s;bins.set(k,a);}
 for(const r of rows){if(r[0]<c.volStart||r[0]+M>end||r[5]<=0)continue;const h=r[2],l=r[3],v=r[5],br=h>l?clip((r[4]-l)/(h-l)):.5,b=v*br,s=v-b,lo=Math.floor(l/size),hi=Math.floor(h/size);
 if(hi-lo>400)add(Math.floor((h+l)/2/size),b,s);else if(hi===lo||h<=l)add(lo,b,s);else for(let i=lo;i<=hi;i++){const w=overlap(l,h,i*size,(i+1)*size)/(h-l);if(w>0)add(i,b*w,s*w);}
 }return bins;
}
function binSum(bins,z,c=cfg){let buy=0,sell=0;const l=Math.floor(z.lo/c.bin),h=Math.floor(z.hi/c.bin);if(h-l>2000)return [null,null];for(let i=l;i<=h;i++){const v=bins.get(i);if(v){const w=overlap(z.lo,z.hi,i*c.bin,(i+1)*c.bin)/c.bin;buy+=v[0]*w;sell+=v[1]*w;}}return [buy,sell];}
function touches(a,z,tf,c=cfg){
 let n=0,buy=0,sell=0,cb=0,cs=0,inside=false,left=false;const w=z.hi-z.lo,lb=Math.min(Math.round(c.lookback*1440/tf),c.guard,a.length-1);
 for(const b of a.slice(Math.max(0,a.length-lb-1))){const ov=overlap(z.lo,z.hi,b.l,b.h);if(ov>0){if(left){if(!inside){n++;inside=true;buy=sell=cb=cs=0;}const v=b.h>b.l?b.v*ov/(b.h-b.l):b.v,br=ratio(b);buy+=v*br;sell+=v*(1-br);if(!b.partial){cb+=v*br;cs+=v*(1-br);}}}else{left=true;if(inside&&(b.l>z.hi+w*c.exit||b.h<z.lo-w*c.exit))inside=false;}}
 return {touches:n,currentBuy:inside?buy:null,currentSell:inside?sell:null,confBuy:inside?cb:0,confSell:inside?cs:0};
}
function prepare(rows,end,cache,tfList){
 results={};if(!rows.length)return;lastPrice=rows.at(-1)[4];const all=[];let partialTF=[];const counts={};
 for(const tf of frames){if(!cfg.enabled.has(tf))continue;const a=cache[tf]|| (tf===600?TrendLab.bucket10h(rows,end):aggregate(rows,tf,end));counts[tf]=a.length;if(a.at(-1)?.partial)partialTF.push(tfName(tf));all.push(...inventory(a,tf));}
 meta={start:rows[0][0],end,counts,partialTF};
 // For exact original convention bins accumulate only through the last completed chart candle.
 const hist=new Map();for(const tf of tfList){const a=cache[tf]||[],last=a.at(-1),limit=last?(last.partial?last.t:last.end):end;if(!hist.has(limit))hist.set(limit,histogram(rows,limit));const bins=hist.get(limit);results[tf]=mergeZones(all.filter(z=>z.tf>tf),lastPrice).map(z=>{const [b,s]=binSum(bins,z),v=touches(a,z,tf);return {...z,...v,accBuy:b===null?null:Math.max(0,b-v.confBuy),accSell:s===null?null:Math.max(0,s-v.confSell)};});}
 renderTable();
}
const fmt=(v,d=0)=>Number.isFinite(v)?v.toFixed(d):"—",range=z=>fmt(z.lo)+"~"+fmt(z.hi),vol=v=>!Number.isFinite(v)?"—":v>=1e6?(v/1e6).toFixed(1)+"M":v>=1000?Math.round(v/1000)+"K":Math.round(v).toString(),pair=(b,s,bull)=>bull?vol(b)+"↑/"+vol(s)+"↓":vol(s)+"↓/"+vol(b)+"↑";
const visible=tf=>(results[tf]||[]).filter(z=>cfg.grades.has(z.grade));
function textRow(z){return `${names[z.grade]} ${z.bull?"지지":"저항"} ${range(z)} | 코어 ${z.cores.map(range).join("/")} | 피크 ${z.peaks.map(range).join("/")} | 평단 ${fmt(z.avg)} · 1/2 ${fmt(z.half)} · 3/4 ${fmt(z.q3)} | 점수 ${z.pure}+${z.score-z.pure} | ${z.tfList} | ×${z.touches} 생성 ${pair(z.genBuy,z.genSell,z.bull)} 누적 ${pair(z.accBuy,z.accSell,z.bull)} 이번 ${pair(z.currentBuy,z.currentSell,z.bull)}${z.provisional?" | 미확정 HTF 멤버":""}`;}
function report(){if(!meta.start)return "[MTF 존] 데이터 없음";const out=["[MTF 존 v12.7 이식 · 대조 전]","OB 피벗 "+cfg.length+" / "+cfg.mitigation+" / 병합 "+cfg.mergePct+"% / 표시폭 ±"+cfg.prox+"% / 상위 "+cfg.topN+"개 (계급 필터 전)","기간 "+kst(meta.start)+"~"+kst(meta.end)+" KST. 이전 OB 누락 가능. HTF 미확정봉은 해당 시점 부분 집계(재계산 가능): "+meta.partialTF.join(", "),"생성/누적/이번은 원본 종가 위치 근사, 실제 CVD 아님. 누적은 원본 방식상 생성분을 별도로 빼지 않음; 이번 확정봉분 차감. 호가잔량 아님. 10H 일 경계 및 피벗 동률 원본 대조 필요.","[15m 기준 전체 상위 TF 존 · 가격순]"];
 out.push(...visible(15).slice().sort((a,b)=>b.hi-a.hi).map(textRow));if(!visible(15).length)out.push("표시 대상 존 없음 (데이터·설정 영향)");for(const tf of [30,60,240])out.push("["+tfName(tf).replace("0.5H","30m")+" 차트: "+visible(tf).length+"존] "+visible(tf).map(z=>names[z.grade]+" "+(z.bull?"지지":"저항")+" "+range(z)+" ("+z.tfList+")").join(" / "));return out.join("\n");}
function renderTable(){const e=document.getElementById("zoneTable");if(!e)return;const zs=visible(15).slice().sort((a,b)=>b.hi-a.hi);const pos=z=>lastPrice>z.hi?"아래":lastPrice<z.lo?"위":"내부";e.innerHTML='<table class="table"><thead><tr><th>계급·방향</th><th>전체 범위</th><th>코어</th><th>평단 / 1/2 / 3/4</th><th>구성 TF</th><th>점수</th><th>터치</th><th>생성</th><th>누적</th><th>이번</th><th>현재가 기준</th></tr></thead><tbody>'+zs.map(z=>'<tr><td class="'+(z.bull?"positive":"negative")+'">'+names[z.grade]+' '+(z.bull?"지지":"저항")+'</td><td>'+range(z)+'</td><td>'+z.cores.map(range).join("/")+'</td><td>'+[z.avg,z.half,z.q3].map(x=>fmt(x)).join(" / ")+'</td><td>'+z.tfList+(z.provisional?" (잠정)":"")+'</td><td>'+z.pure+'+'+(z.score-z.pure)+'</td><td>'+z.touches+'</td><td>'+pair(z.genBuy,z.genSell,z.bull)+'</td><td>'+pair(z.accBuy,z.accSell,z.bull)+'</td><td>'+pair(z.currentBuy,z.currentSell,z.bull)+'</td><td>'+pos(z)+'</td></tr>').join("")+'</tbody></table>';if(!zs.length)e.textContent="표시 조건에 맞는 존 없음";const status=document.getElementById("zoneStatus");if(status)status.textContent="15분 기준 · "+zs.length+"개 · "+(meta.start?kst(meta.start):"")+" 이후 수집 데이터만 사용 · 오래된 OB 누락 가능";}
function draw(tf,g,view,L,R,T,B,x,y){if(!cfg.show||!view.length)return;const start=Math.max(L,x(Math.max(0,view.length-41))),width=R-start,colors=[["#00897B","#E53935"],["#26A69A","#EF5350"],["#4DB6AC","#E57373"],["#80CBC4","#EF9A9A"]];g.save();g.beginPath();g.rect(L,T,R-L,B-T);g.clip();let labels=[];
 for(const z of visible(tf).slice().reverse()){const col=colors[z.grade][z.bull?0:1],alpha=[.25,.18,.12,.06][z.grade];const fill=(l,h,color,a)=>{g.globalAlpha=a;g.fillStyle=color;g.fillRect(start,y(h),width,y(l)-y(h));};
 if(cfg.fringe&&(z.hi-z.coreHi>lastPrice*.0005||z.coreLo-z.lo>lastPrice*.0005))fill(z.lo,z.hi,col,.25);
 for(const c of z.cores)fill(c.lo,c.hi,col,alpha);
 if(cfg.peak&&z.peaks.length&&!(Math.min(...z.peaks.map(p=>p.lo))<=z.coreLo&&Math.max(...z.peaks.map(p=>p.hi))>=z.coreHi))for(const p of z.peaks)fill(p.lo,p.hi,z.bull?"#2962FF":"#FF6D00",alpha+.18);
 g.globalAlpha=Math.min(1,alpha+.35);g.strokeStyle=col;g.lineWidth=1;g.strokeRect(start,y(z.hi),width,y(z.lo)-y(z.hi));
 const dot=(v,w)=>{g.lineWidth=w;g.setLineDash([2,3]);g.beginPath();g.moveTo(start,y(v));g.lineTo(R,y(v));g.stroke();g.setLineDash([]);};if(cfg.half)dot(z.half,2);if(cfg.q3)dot(z.q3,1);if(cfg.avg)dot(z.avg,1);
 }
 g.globalAlpha=1;g.textAlign="right";g.font="11px system-ui";for(const z of visible(tf)){let yy=y((z.coreLo+z.coreHi)/2);if(yy<T||yy>B)continue;let n=0;const dir=z.bull?1:-1;while(labels.some(v=>Math.abs(v-yy)<12)&&n++<3)yy+=dir*12;if(yy<T||yy>B||labels.some(v=>Math.abs(v-yy)<12))continue;labels.push(yy);g.fillStyle=colors[z.grade][z.bull?0:1];g.fillText(names[z.grade]+" "+range(z),R-3,yy);}
 g.restore();
}
function init(){
 const e=document.getElementById("zoneSettings");if(!e)return;
 const bind=(id,cb)=>document.getElementById(id).onchange=ev=>cb(ev.target);
 bind("zoneShow",t=>{cfg.show=t.checked;TF.forEach(drawChart);});for(const k of ["half","q3","avg","peak","fringe"])bind("zone-"+k,t=>{cfg[k]=t.checked;TF.forEach(drawChart);});
 for(let i=0;i<4;i++)bind("zone-grade"+i,t=>{if(t.checked)cfg.grades.add(i);else cfg.grades.delete(i);renderTable();TF.forEach(drawChart);document.getElementById("aiText").textContent=windowZoneReport();});
 for(const tf of frames)bind("zone-tf"+tf,t=>{if(t.checked)cfg.enabled.add(tf);else cfg.enabled.delete(tf);render();});
 bind("zoneLength",t=>{cfg.length=Math.max(1,Math.min(20,Math.round(+t.value||5)));t.value=cfg.length;render();});bind("zoneMitigation",t=>{cfg.mitigation=t.value;render();});bind("zoneMerge",t=>{cfg.merge=t.checked;render();});
}
function windowZoneReport(){return reportMain();}
return {inventory,mergeZones,histogram,binSum,touches,prepare,draw,report,init,cfg};
})();
