// 파일 자리 상수 — 경로 하드코딩의 단일 홈 (2026-12 파일 자리 재정리, brain 2루트 + 보관함).
//
// 새 구조:
//   brain(= VAULT_DIR)   personal/…  public/…   — 지식 md 2 루트. slug 도 `personal/…`·`public/…` 접두.
//   보관함(= ARCHIVE_DIR) public/ personal/ 미분류/ 녹음-meta/ — brain 밖 파일(첨부·녹음). 같은 iCloud 부모.
//
// 앱은 vault 상대 경로(rel) 하나로 모든 걸 다룬다. brain 밖 보관함은 rel 이 `보관함/` 로 시작하는
// 가상 마운트로 노출하고(VaultCore 가 ARCHIVE_DIR 로 해석 · git 커밋 제외), 마크다운 본문의 첨부 링크도
// 같은 rel(`![](보관함/personal/_attachments/{id}/1.png)`) 이다. 브라우저·서버 공용이라 node import 금지.

/** brain 지식 루트 2개 (접근 규칙 `.gbrain/access.yml` = public/ 한 줄). */
export const BRAIN_PERSONAL = "personal";
export const BRAIN_PUBLIC = "public";
export type BrainRoot = typeof BRAIN_PERSONAL | typeof BRAIN_PUBLIC;

/** 새 노트 기본 폴더 (brain 의 미분류 캡처 — 애매하면 personal). */
export const INBOX_DIR = `${BRAIN_PERSONAL}/inbox`;

/** 내 작업(포트폴리오) 카드 폴더 — brain/personal 안 md. */
export const PORTFOLIO_DIR = `${BRAIN_PERSONAL}/_portfolio`;

/** 가상 마운트 — vault rel 이 이 접두로 시작하면 ARCHIVE_DIR 아래 파일. */
export const ARCHIVE_MOUNT = "보관함";
export const ARCHIVE_PREFIX = `${ARCHIVE_MOUNT}/`;

/** 보관함 안 scope 폴더 (녹음 전용 `미분류` 포함). */
export const ARCHIVE_PUBLIC = "public";
export const ARCHIVE_PERSONAL = "personal";
export const ARCHIVE_UNSORTED = "미분류";
export type ArchiveScope = typeof ARCHIVE_PUBLIC | typeof ARCHIVE_PERSONAL | typeof ARCHIVE_UNSORTED;
export const ARCHIVE_SCOPES: readonly ArchiveScope[] = [ARCHIVE_PUBLIC, ARCHIVE_PERSONAL, ARCHIVE_UNSORTED];

export const ATTACHMENTS_DIRNAME = "_attachments";
export const AUDIO_DIRNAME = "녹음";
/** 녹음 파이프라인 공용 상태(.scope · .stt · inbox · glossary.json) — scope 와 무관하게 한 곳. */
export const AUDIO_META_DIRNAME = "personal/녹음-meta"; // 전사 내용이 있어 personal/ 아래(회사 세션 안 봄, 2026-12-17)

/** 전사 판정 라벨(.scope/<base>.json 의 scope) → 보관함 scope 폴더. 모르거나 unsure → 미분류. */
export function archiveScopeOfLabel(label: string | null | undefined): ArchiveScope {
  if (label === "company") return ARCHIVE_PUBLIC;
  if (label === "personal") return ARCHIVE_PERSONAL;
  return ARCHIVE_UNSORTED;
}

/** 첨부 보관 위치(rel) — scope 는 `public`·`personal` 만(첨부는 미분류 없음). */
export function attachmentsRel(scope: BrainRoot): string {
  return `${ARCHIVE_MOUNT}/${scope}/${ATTACHMENTS_DIRNAME}`;
}

/** 페이지(vault rel path)가 속한 첨부 scope — `public/…` 페이지만 public, 나머지는 personal(애매하면 personal). */
export function attachmentScopeOfPage(pagePath: string | null | undefined): BrainRoot {
  return pagePath && pagePath.split("/")[0] === BRAIN_PUBLIC ? BRAIN_PUBLIC : BRAIN_PERSONAL;
}

/** 녹음 폴더 rel (`보관함/<scope>/녹음`). */
export function audioDirRel(scope: ArchiveScope): string {
  return `${ARCHIVE_MOUNT}/${scope}/${AUDIO_DIRNAME}`;
}

/** 녹음 파일(m4a·txt) rel — scope 폴더는 호출자가 정한다. */
export function audioFileRel(scope: ArchiveScope, base: string, ext: string): string {
  return `${audioDirRel(scope)}/${base}.${ext}`;
}

/** 녹음 메타(.scope · .stt · glossary.json …) rel. */
export function audioMetaRel(...parts: string[]): string {
  return [ARCHIVE_MOUNT, AUDIO_META_DIRNAME, ...parts].join("/");
}
export const STT_DIR_REL = audioMetaRel(".stt");
export const SCOPE_DIR_REL = audioMetaRel(".scope");
export const GLOSSARY_REL = audioMetaRel("glossary.json");

export function isArchiveRel(rel: string): boolean {
  return rel === ARCHIVE_MOUNT || rel.startsWith(ARCHIVE_PREFIX);
}
