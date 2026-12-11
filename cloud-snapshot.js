/* BTC Trend Lab shared analysis snapshot. No secret keys, no account credentials in Git. */
window.CloudSnapshot = (() => {
  'use strict';
  const cfg=window.BTC_CLOUD_CONFIG;
  const $=id=>document.getElementById(id);
  const bucket='btc-trend-latest', object='latest.txt';
  let session=null, getSnapshot=null, active=false, locked=false, persistence=true;
  const storageKey='btc-trend-lab:auth:'+String(cfg?.url||'');
  function readSession(){try{const raw=window.localStorage.getItem(storageKey);if(!raw)return null;const j=JSON.parse(raw);return typeof j.access==='string'&&typeof j.refresh==='string'&&Number.isFinite(j.expires)?j:null;}catch(e){persistence=false;return null}}
  function storeSession(s){session=s;try{if(s)window.localStorage.setItem(storageKey,JSON.stringify(s));else window.localStorage.removeItem(storageKey);}catch(e){persistence=false}}
  const withAuthLock=fn=>window.navigator?.locks?.request?window.navigator.locks.request(storageKey,fn):fn();
  function syncSession(){if(persistence)session=readSession()||(!persistence?session:null);}
  const configured=!!(cfg && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url) && typeof cfg.key==='string' && (cfg.key.startsWith('sb_publishable_') || (cfg.key.startsWith('eyJ') && (()=>{try{return JSON.parse(atob(cfg.key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon'}catch{return false}})())));
  const publicUrl=()=>cfg.url+'/storage/v1/object/public/'+bucket+'/'+object;
  const setStatus=(s,err=false)=>{$('cloudStatus').textContent=s;$('cloudStatus').classList.toggle('error',err)};
  const renderButtons=()=>{
    for(const id of ['cloudEmail','cloudPassword','cloudLogin'])$(id).disabled=!configured||active||!!session;
    $('cloudLogout').disabled=!session||active;
    $('cloudPublish').disabled=!session||active;
    $('cloudRead').disabled=!configured||active;
    $('cloudAuto').disabled=!configured;
  };
  async function request(url,options){
    const r=await fetch(url,options);
    if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}
    return r;
  }
  async function auth(grant,body){
    const r=await request(cfg.url+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
    const j=await r.json();
    if(!j.access_token||!j.refresh_token)throw Error('로그인 응답이 올바르지 않음');
    return {access:j.access_token,refresh:j.refresh_token,expires:Date.now()+1000*(Number(j.expires_in)||3600)};
  }
  async function refreshUnlocked(){
    syncSession();
    if(!session)throw Error('먼저 저장용 계정으로 로그인해 줘.');
    if(session.expires-Date.now()<60000){
      try{storeSession(await auth('refresh_token',{refresh_token:session.refresh}))}
      catch(e){if([400,401,403].includes(e.status)){storeSession(null);renderButtons();throw Error('로그인이 만료됐어. 다시 로그인해 줘.')}throw e}
    }
    return session.access;
  }
  async function token(){return withAuthLock(refreshUnlocked)}
  async function readText(){
    const r=await request(publicUrl()+'?v='+Date.now(),{cache:'no-store'});
    const t=await r.text();
    if(!t.startsWith('BTC Trend Lab 공유 데이터\n')||!/^분석마감 UTC: /m.test(t))throw Error('공용 데이터 형식이 맞지 않아.');
    return t;
  }
  function metadata(t){
    const m=t.match(/^분석마감 UTC: ([^\n]+)$/m);
    return m?Date.parse(m[1]):NaN;
  }
  async function publish(){
    if(!configured||active||locked)return false;
    syncSession();if(!session){renderButtons();return false;}
    let snap;
    try{snap=getSnapshot();if(!snap||!snap.report||!Number.isFinite(snap.cutoff))throw Error('먼저 누락 없는 최신 바이낸스 데이터를 수집해 줘. 리플레이·내장·CSV 데이터는 저장하지 않아.')}
    catch(e){setStatus(e.message,true);return false}
    locked=true;active=true;renderButtons();setStatus('공용 최신 분석 데이터 저장 중…');
    try{
      const jwt=await token();
      let prior=null;
      try{prior=await readText()}catch(e){if(e.status!==404 && e.status!==400)throw e}
      if(prior&&metadata(prior)>snap.cutoff)throw Error('공용 데이터가 더 최신이야. 다시 가격을 갱신해 줘.');
      const body='BTC Trend Lab 공유 데이터\n앱 버전: '+snap.version+'\n분석마감 UTC: '+new Date(snap.cutoff).toISOString()+'\n저장 UTC: '+new Date().toISOString()+'\n종목: BTCUSDT 무기한 선물 / Binance\n공개 시장 데이터 및 지표 계산 결과. 매매 계정 데이터 없음.\n\n'+snap.report;
      const headers={apikey:cfg.key,Authorization:'Bearer '+jwt,'Content-Type':'text/plain;charset=utf-8','Cache-Control':'max-age=0','x-upsert':'true'};
      await request(cfg.url+'/storage/v1/object/'+bucket+'/'+object,{method:'POST',headers,body:new Blob([body],{type:'text/plain;charset=utf-8'})});
      $('cloudText').textContent=body;$('cloudResult').hidden=false;
      setStatus('공용 데이터 저장 완료 · '+new Date(snap.cutoff).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST');
      return true;
    }catch(e){if(e.status===401&&session){session.expires=0;storeSession(session);}setStatus('공용 저장 실패: '+e.message,true);return false}
    finally{locked=false;active=false;renderButtons()}
  }
  function init(snapshot){
    getSnapshot=snapshot;
    if(!configured){setStatus('Supabase 연결 준비 완료 · 프로젝트 설정 대기 중');renderButtons();return;}
    session=readSession();
    window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){syncSession();renderButtons();if(!active)setStatus(session?'로그인 유지 중 · 공용 저장 가능':'로그아웃 상태 · 공개 열람 가능');}});
    $('cloudLink').href=publicUrl();$('cloudLink').hidden=false;
    $('cloudLogin').onclick=async()=>{
      if(active||session)return;active=true;renderButtons();
      const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;
      $('cloudPassword').value='';
      try{await withAuthLock(async()=>storeSession(await auth('password',{email,password})));setStatus(persistence?'로그인 완료 · 이 브라우저에서 로그인 유지됨. 가격 갱신 시 공용 저장 가능.':'로그인 완료 · 브라우저 저장 제한으로 새로고침 시 재로그인 필요.')} 
      catch(e){setStatus('로그인 실패: '+e.message,true)}
      finally{active=false;renderButtons()}
    };
    $('cloudLogout').onclick=async()=>{
      if(active)return;active=true;renderButtons();let failed=false;
      try{await withAuthLock(async()=>{try{const jwt=await refreshUnlocked();await request(cfg.url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:cfg.key,Authorization:'Bearer '+jwt},cache:'no-store'})}catch(e){failed=true}finally{storeSession(null)}})}
      finally{active=false;$('cloudPassword').value='';renderButtons();setStatus(failed?'이 브라우저의 로그인 정보 삭제 완료 · 서버 세션 해제는 확인되지 않음.':'로그아웃 완료 · 다른 기기 로그인에는 영향 없음. 공개 열람 가능.',failed)}
    };
    $('cloudPublish').onclick=publish;
    $('cloudRead').onclick=async()=>{
      if(active)return;active=true;renderButtons();setStatus('공용 데이터 읽는 중…');
      try{const t=await readText();$('cloudText').textContent=t;$('cloudResult').hidden=false;setStatus('공용 최신 분석 데이터 읽기 완료 · 분석 시각을 확인해 줘.')}
      catch(e){setStatus('공용 데이터 읽기 실패: '+e.message,true)}
      finally{active=false;renderButtons()}
    };
    renderButtons();setStatus(session?'로그인 유지 중 · 가격 갱신 시 자동 저장 가능.':'공용 데이터 열람 가능 · 저장하려면 로그인해 줘.');
  }
  async function afterFetch(){if(configured){syncSession();if(session&&$('cloudAuto').checked)return publish();}return false;}
  return {init,afterFetch};
})();