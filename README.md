# Threads Media Downloader

Threads 피드와 개별 게시글에 다운로드 버튼을 추가하고, 현재 게시글 DOM에 로드된 이미지와 MP4 영상을 Chrome 기본 다운로드 기능으로 저장하는 Manifest V3 확장 프로그램입니다.

## 요구 사항

- Node.js 22 이상
- Chrome 최신 안정 버전

## 개발

```bash
npm install
npm test
npx tsc --noEmit
npm run build
```

빌드 결과는 `dist/`에 생성됩니다.

## 로컬 설치

1. Chrome에서 `chrome://extensions`를 엽니다.
2. 오른쪽 위의 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다**를 선택합니다.
4. 이 저장소의 `dist/` 디렉터리를 선택합니다.
5. 이미 열려 있던 Threads 탭을 새로고침합니다.

## 사용법

`https://www.threads.com/` 피드 또는 게시글 페이지에서 미디어가 있는 게시글을 찾습니다. 공유 버튼 오른쪽의 다운로드 아이콘을 누르면 Chrome에 설정된 기본 다운로드 폴더로 파일이 저장됩니다.

파일명 예시:

- `threads_wcvnzr_DanSdjRGhW-_01.mp4`
- `threads_wcvnzr_DanSdjRGhW-_02.jpg`

## 패키징

```bash
npm run package
```

웹스토어 제출용 파일은 `release/threads-media-downloader-0.1.0.zip`에 생성됩니다.

## 지원 범위와 제한

- 현재 게시글 카드에 로드된 이미지와 HTTPS 영상 URL만 다운로드합니다.
- 이미지 `srcset` 중 가장 큰 폭의 후보를 선택합니다.
- 원본 추적, Threads 비공개 API, blob/HLS/DASH 병합, 계정 단위 일괄 다운로드는 지원하지 않습니다.
- 인용 게시물의 미디어는 바깥 게시물 다운로드에 포함하지 않습니다.
- Threads DOM 구조가 바뀌면 탐색 규칙 업데이트가 필요할 수 있습니다.

## 수동 확인 항목

- 피드의 이미지 전용, 영상 전용, 복합 캐러셀 게시글
- 개별 게시글 페이지
- 무한 스크롤 뒤 추가된 게시글
- 피드와 게시글 사이의 SPA 이동 및 뒤로 가기
- 프로필 사진과 영상 커버가 다운로드에서 제외되는지
- 파일명 인덱스와 Chrome 기본 다운로드 위치
- 밝은/어두운 테마 및 키보드 포커스

개인정보 처리 내용은 [PRIVACY.md](PRIVACY.md), 웹스토어 제출 자료는 [WEB_STORE.md](WEB_STORE.md)를 참고하세요.
