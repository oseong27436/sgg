# sgg TODO

## 긴급 / 버그

- [ ] **GPS 실제 위치로 복원** — `hooks/useLocation.ts`에 연세대 좌표 하드코딩 중. 배포 전 `getCurrentPositionAsync`로 원복 필요
- [ ] **지도 핀 둥둥 애니메이션** — `NaverMapMarkerOverlay` 안에서 `Animated.View` + `useNativeDriver: false` 동작 여부 실기기 확인 필요
- [ ] **지도 핀 클릭** — `NaverMapMarkerOverlay`의 `onTap`이 정상 동작하는지 확인

---

## 기능 미완성

- [ ] **텍스트 도구** — 에디터 텍스트 탭이 "준비 중" 상태. Skia `Paragraph` API로 캔버스에 텍스트 입력 구현 필요
- [ ] **카메라 동영상** — 현재 사진만 지원. `expo-camera`의 `recordAsync` 활용
- [ ] **프로필 닉네임** — 현재 이메일만 표시. 닉네임 설정/편집 기능 필요
- [ ] **알림 실시간** — 현재 화면 포커스 시 폴링 방식. Supabase Realtime으로 실시간 알림 수신 개선

---

## 개선 / UX

- [ ] **지도 줌 시 핀 크기 조절** — 줌 레벨에 따라 핀 크기 동적 변경 (현재 고정 크기)
- [ ] **이미지 캐싱** — 지도 핀 이미지 반복 로딩 이슈. `expo-image` 또는 캐시 라이브러리 도입
- [ ] **에디터 스트로크 너비 슬라이더** — 현재 고정값. 사용자가 조절 가능하게
- [ ] **낙서 보기 — 덧칠 히스토리 전체 보기** — 타임라인이 처음/내것/현재 3단계만. 전체 참여자별 스냅샷 보기
- [ ] **포스트 신고 기능** — 부적절한 낙서 신고

---

## 배포 전 필수

- [ ] GPS 하드코딩 원복 (위 긴급 항목)
- [ ] `.env.local` Supabase 키 관리 (현재 `~/Dropbox/01코딩관련/claude-setup/fridge.env` 참고)
- [ ] Supabase RLS 정책 전체 점검
- [ ] 앱 아이콘 / 스플래시 스크린 디자인
- [ ] TestFlight 빌드 (EAS Build)
