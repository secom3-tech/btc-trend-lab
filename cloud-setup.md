# BTC Trend Lab v0.5 — Supabase 연결

목적: 기존 GitHub Pages 유지. 가격 수집 성공 후 로그인한 소유자만 최신 GPT 분석 텍스트를 공개 Storage에 덮어쓴다. 차트·원본 1분봉 자체는 이번 단계에서 동기화하지 않는다. 개인 매매내역·계정정보를 저장하지 않는다. 공개 주소를 아는 누구나 최신 시장 분석 텍스트를 읽을 수 있다.

## 프로젝트 설정
1. https://supabase.com/dashboard 에서 Free 프로젝트 생성.
2. Authentication > Users에서 저장 전용 사용자를 생성하고 이메일 확인이 완료된 상태로 만든다. 해당 사용자의 UUID를 확인한다. 공개 가입은 끄고 비밀번호는 사용자가 직접 관리한다.
3. Storage에서 이름이 `btc-trend-latest`인 Public bucket 생성. 허용 MIME은 text/plain, 파일 제한은 1 MB 정도면 충분하다. 별도 공개 쓰기 정책을 만들지 않는다.
4. SQL Editor에서 아래 정책의 OWNER_UUID를 실제 사용자 UUID로 교체한 뒤 실행. 이미 같은 정책이 존재하면 재실행하지 않는다.

```sql
create policy "btc_latest_owner_select" on storage.objects
for select to authenticated
using (bucket_id = 'btc-trend-latest' and name = 'latest.txt' and (select auth.uid()) = 'OWNER_UUID'::uuid);

create policy "btc_latest_owner_insert" on storage.objects
for insert to authenticated
with check (bucket_id = 'btc-trend-latest' and name = 'latest.txt' and (select auth.uid()) = 'OWNER_UUID'::uuid);

create policy "btc_latest_owner_update" on storage.objects
for update to authenticated
using (bucket_id = 'btc-trend-latest' and name = 'latest.txt' and (select auth.uid()) = 'OWNER_UUID'::uuid)
with check (bucket_id = 'btc-trend-latest' and name = 'latest.txt' and (select auth.uid()) = 'OWNER_UUID'::uuid);
```

5. 프로젝트 URL 및 publishable key(또는 기존 anon key)만 cloud-config.js에 설정한다. secret key/service_role key, DB 비밀번호, 로그인 비밀번호를 GitHub 또는 채팅에 넣지 않는다.
6. GitHub Pages 배포 후 웹앱의 공용 최신 분석 데이터 메뉴에서 로그인, 바이낸스 데이터 가져오기, 저장 성공 확인. 다른 기기에서 공용 데이터 불러오기, 공개 원문 링크 확인.

## 동작 및 한계
- 로그인 정보는 현재 페이지 메모리에만 유지(새로고침하면 재로그인). 로그아웃은 페이지 내 인증 정보 해제.
- 누락 없는 Binance API 수집 결과에서만 게시 가능. 내장/CSV/과거 리플레이 게시 방지.
- 분석 마감 UTC, 저장 UTC, 버전 표시. 이미 읽힌 공용 파일보다 과거인 시점의 게시를 거부(클라이언트 비교이므로 동시 갱신에 대해 원자적 보장은 없음).
- 공개 파일은 캐시될 수 있으므로 분석 전 반드시 마감 시각을 확인. URL에 새 쿼리 값을 붙여 갱신된 파일 요청 가능.
- 공용 저장은 최신 텍스트 한 파일뿐이며 GitHub 분석/복기 기록과 독립적이다.
- 공식 문서: https://supabase.com/docs/guides/storage/security/access-control 및 https://supabase.com/docs/guides/storage/uploads/standard-uploads
- 구성 전 로컬 시뮬레이션 테스트만 수행. 실제 Supabase 인증/권한/CDN/모바일 및 일반 채팅 조회는 프로젝트 연결 후 검증 필요.
