/* BTC Trend Lab: persistent analysis journal viewer. Read-only; GitHub connector handles writes. */
const JournalLab = (function journalApp(){
"use strict";
const by=id=>document.getElementById(id);
const modes={"handoff":"새 대화 인수인계","manual":"분석 매뉴얼","analysis":"분석 기록","review":"복기","research":"연구 과제"};
const protocol=`새 대화 시작 방법
1. 웹앱의 분석 매뉴얼과 최근 분석 기록을 읽고, 미검증 가설과 확인된 사실을 구분한다.
2. 최신 분석이면 Supabase 프로젝트 behtpbiermsrjvgxvuhg에서 SELECT cutoff_ms, app_version, saved_at, report FROM public.btc_shared_snapshot WHERE id=1; 로 최신 분석 텍스트를 조회한다. UTC 마감 및 저장 시각을 확인하고 데이터가 오래됐으면 갱신을 요청한다. 행이 없으면 v0.6 앱에서 최초 가격 갱신이 필요한 상태다. Supabase 연결이 없으면 사용자에게 GPT 데이터 텍스트를 요청한다. 과거 리플레이면 분석 시점 이후 기록과 결과는 읽거나 판단에 사용하지 않는다.
3. 이전 분석을 반복하지 말고 현재 달라진 흐름과 판단 변경 조건을 분석한다. 원본 지표와 대조되지 않은 라벨/후보를 확정 사실로 취급하지 않는다.
4. 새 분석을 저장할 때 연결된 GitHub secom3-tech/btc-trend-lab의 journal/ 아래에 새 Markdown 파일을 생성하고 journal/index.json에 id, title, asOf(KST), status, path 항목을 추가한다. 기존 분석의 후속 관찰/복기는 원본 내용을 보존하고 끝에 추가한다. 자료에 없는 결과는 미확인으로 둔다.
5. 사용자의 의견이나 GPT의 해석은 가설로 기록하고 여러 사례 검증 전에는 매뉴얼을 변경하지 않는다. MTF 존 v12.7은 사용자의 운용 기준에 따라 15분봉 기준 존 목록만 분석에 사용한다. 다른 차트의 존은 중복 평가하지 않는다. 가격대 일치는 사용자 확인이며 세부 거래량 등은 대조 전이다. 매뉴얼 원본은 indicators-v02.js의 manual이며 웹앱과 GPT 데이터가 함께 참조한다.
6. 저장소와 기록은 공개 상태다. 계좌·거래 규모·API 키 등 사적인 정보는 기록하지 않는다. GitHub 연결이나 쓰기 권한이 없다면 저장했다고 말하지 말고 사용자에게 기록 텍스트를 제공한다.`;
let entries=[], mode="handoff", currentText="", loaded=false, serial=0, loadSerial=0;
const manual=()=>document.querySelector("#manualPanel pre")?.textContent||"매뉴얼을 불러오지 못함. 기존 GPT 데이터 화면을 확인할 것.";
function setStatus(msg){by("journalStatus").textContent=msg}
function readSections(src){const result=[];let cur={title:"",body:[]};for(const line of src.split(/\r?\n/)){if(/^##\s/.test(line)){if(cur.title||cur.body.length)result.push(cur);cur={title:line.replace(/^##\s+/,""),body:[]};}else cur.body.push(line);}if(cur.title||cur.body.length)result.push(cur);return result;}
function subset(src,kind){const sections=readSections(src);const chosen=sections.filter(x=>kind==="review"?/결과|복기|사후|검증 결과/.test(x.title):/가설|연구|추가 관찰|사용자 관찰/.test(x.title));return chosen.length?chosen.map(x=>"## "+x.title+"\n"+x.body.join("\n")).join("\n\n"):(kind==="review"?"아직 별도 복기 결과 없음.":"아직 별도 연구 기록 없음.");}
function safeEntry(e){return e&&typeof e.id==="string"&&typeof e.title==="string"&&typeof e.asOf==="string"&&typeof e.status==="string"&&typeof e.path==="string"&&/^[A-Za-z0-9_-]+\.md$/.test(e.path);}
function selected(){return entries.find(e=>e.id===by("journalSelect").value)||entries[0];}
function renderText(value){currentText=value;by("journalText").textContent=value;}
async function fetchText(path){const res=await fetch(new URL(path,document.baseURI),{cache:"no-store"});if(!res.ok)throw Error("HTTP "+res.status);return await res.text();}
function menu(m){mode=m;for(const name of Object.keys(modes)){const b=by("j-"+name);b.classList.toggle("active",name===m);b.setAttribute("aria-pressed",String(name===m));}by("journalSelectWrap").hidden=(m==="manual");display();}
async function display(){
 const req=++serial;const e=selected();by("journalSource").hidden=true;
 if(mode==="manual"){renderText(manual());setStatus("현재 적용 중인 분석 매뉴얼 · 아직 잠정 버전");return;}
 if(!loaded){renderText(protocol+"\n\n기록 목록을 불러오는 중.");return;}
 if(!e){renderText((mode==="handoff"?protocol+"\n\n"+manual()+"\n\n":"")+"등록된 분석 기록 없음.");setStatus("기록 없음");return;}
 setStatus("기록 불러오는 중 · #"+e.id);renderText("불러오는 중…");
 try{const src=await fetchText("journal/"+e.path);if(req!==serial)return;
 const head="분석 #"+e.id+" | "+e.asOf+" KST | "+e.status;
 by("journalSource").href=new URL("journal/"+e.path,document.baseURI).href;by("journalSource").hidden=false;
 if(mode==="analysis")renderText(src);
 else if(mode==="manual")renderText(manual());
 else if(mode==="review")renderText(head+"\n\n"+subset(src,"review")+"\n\n※ 해당 항목은 기록 당시 상태다. 사후 결과가 없으면 추정하지 않는다.");
 else if(mode==="research")renderText(head+"\n\n"+subset(src,"research")+"\n\n※ 관찰과 미검증 가설. 확정 매뉴얼 기준 아님.");
 else renderText(protocol+"\n\n[현재 분석 매뉴얼]\n"+manual()+"\n\n[선택한 분석 기록 원문]\n"+src+"\n\n[주의] 위 기록에는 최초 분석 이후의 관찰이 포함될 수 있다. 리플레이에서는 이 기록을 분석 자료로 사용하지 않는다.");
 setStatus(head+" · GitHub Pages 저장 기록");
 }catch(err){if(req!==serial)return;renderText((mode==="handoff"?protocol+"\n\n"+manual()+"\n\n":"")+"기록을 불러오지 못함. 원문: journal/"+e.path+"\n"+String(err));setStatus("기록 로딩 실패 · 새로고침 또는 원본 확인");}
}
async function refresh(){
 const req=++loadSerial;++serial;loaded=false;setStatus("기록 목록 불러오는 중");try{const data=JSON.parse(await fetchText("journal/index.json"));if(req!==loadSerial)return;
 if(!Array.isArray(data.entries)||!data.entries.every(safeEntry))throw Error("잘못된 목록 형식");
 const previous=by("journalSelect").value;entries=data.entries.slice().sort((a,b)=>b.asOf.localeCompare(a.asOf)||b.id.localeCompare(a.id));const sel=by("journalSelect");sel.replaceChildren();for(const e of entries){const opt=document.createElement("option");opt.value=e.id;opt.textContent="#"+e.id+" "+e.title+" · "+e.status;sel.append(opt);}sel.value=entries.some(e=>e.id===previous)?previous:entries[0]?.id||"";loaded=true;await display();
 }catch(err){if(req!==loadSerial)return;setStatus("목록 로딩 실패: "+String(err));renderText(protocol+"\n\n"+manual()+"\n\n분석 기록 목록 로딩 실패. GitHub 원본 journal/index.json 확인.");}
}
async function copy(){
 if(!currentText)return;try{await navigator.clipboard.writeText(currentText);setStatus("선택한 기록 텍스트 복사 완료");}catch{const range=document.createRange();range.selectNodeContents(by("journalText"));const s=window.getSelection();s.removeAllRanges();s.addRange(range);setStatus("텍스트 선택 완료 · 직접 복사");}
}
function close(){document.body.classList.remove("journal-only");by("journalView").classList.remove("active");by("journalPanel").hidden=true;}
function open(){setView("full");document.body.classList.add("journal-only");by("fullView").classList.remove("active");by("journalView").classList.add("active");by("journalPanel").hidden=false;window.scrollTo(0,0);if(!loaded)refresh();else display();}
function init(){
 by("journalView").onclick=open;for(const id of ["fullView","chartView","dataView"]){by(id).addEventListener("click",close,{capture:true});}
 for(const name of Object.keys(modes))by("j-"+name).onclick=()=>menu(name);
 by("journalSelect").onchange=display;by("journalRefresh").onclick=refresh;by("journalCopy").onclick=copy;
 by("journalData").onclick=()=>{close();setView("data");};
 if(new URLSearchParams(location.search).get("view")==="journal")open();
}
return {init,readSections,subset,safeEntry};
})();
