/* BTC Trend Lab shared analysis snapshot. No secret keys, no account credentials in Git. */
window.CloudSnapshot = (() => {
  'use strict';
  const cfg=window.BTC_CLOUD_CONFIG;
  const $=id=>document.getElementById(id);
  const bucket='btc-trend-latest', object='latest.txt';
  let session=null, getSnapshot=null, active=false, locked=false;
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
  async function token(){
    if(!session)throw Error('먼저 저장용 계정으로 로그인해 줘.');
    if(session.expires-Date.now()<60000){
      try{session=await auth('refresh_token',{refresh_token:session.refresh})}
      catch(e){session=null;renderButtons();throw Error('로그인이 만료됐어. 다시 로그인해 줘.')}
    }
    return session.access;
  }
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
    if(!configured||!session||active||locked)return false;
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
    }catch(e){setStatus('공용 저장 실패: '+e.message,true);return false}
    finally{locked=false;active=false;renderButtons()}
  }
  function init(snapshot){
    getSnapshot=snapshot;
    if(!configured){setStatus('Supabase 연결 준비 완료 · 프로젝트 설정 대기 중');renderButtons();return;}
    $('cloudLink').href=publicUrl();$('cloudLink').hidden=false;
    $('cloudLogin').onclick=async()=>{
      if(active||session)return;active=true;renderButtons();
      const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;
      $('cloudPassword').value='';
      try{session=await auth('password',{email,password});setStatus('저장용 계정 로그인 완료. 다음 가격 갱신 시 공용 저장 가능.')}
      catch(e){setStatus('로그인 실패: '+e.message,true)}
      finally{active=false;renderButtons()}
    };
    $('cloudLogout').onclick=()=>{session=null;$('cloudPassword').value='';renderButtons();setStatus('이 페이지의 저장용 로그인 해제. 공개 데이터 열람은 가능.')};
    $('cloudPublish').onclick=publish;
    $('cloudRead').onclick=async()=>{
      if(active)return;active=true;renderButtons();setStatus('공용 데이터 읽는 중…');
      try{const t=await readText();$('cloudText').textContent=t;$('cloudResult').hidden=false;setStatus('공용 최신 분석 데이터 읽기 완료 · 분석 시각을 확인해 줘.')}
      catch(e){setStatus('공용 데이터 읽기 실패: '+e.message,true)}
      finally{active=false;renderButtons()}
    };
    renderButtons();setStatus('공용 데이터 열람 가능 · 저장하려면 로그인해 줘.');
  }
  async function afterFetch(){if(configured&&session&&$('cloudAuto').checked)return publish();return false;}
  return {init,afterFetch};
})();