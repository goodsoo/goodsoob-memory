// 파일 자리 상수 — 경로 하드코딩의 단일 홈 (2026-12 파일 자리 재정리, brain 2루트 + archive).
//
// 새 구조:
//   brain(= VAULT_DIR)   public/…  personal/…  unsorted/…  — 지식 md 3 칸(캡틴 2026-12-17). slug 도 칸 접두.
//                        미분류 = 아직 안 나눈 것(회사 세션은 캡틴이 지목했을 때만 연다 — 가드로 막지 않음).
//   archive(= ARCHIVE_DIR) public/ personal/ unsorted/ recordings-meta/ — brain 밖 파일(첨부·녹음). 같은 iCloud 부모.
//
// 앱은 vault 상대 경로(rel) 하나로 모든 걸 다룬다. brain 밖 archive은 rel 이 `archive/` 로 시작하는
// 가상 마운트로 노출하고(VaultCore 가 ARCHIVE_DIR 로 해석 · git 커밋 제외), 마크다운 본문의 첨부 링크도
// 같은 rel(`![](archive/personal/_attachments/{id}/1.png)`) 이다. 브라우저·서버 공용이라 node import 금지.

/** brain 지식 칸 3개 (접근 규칙 `.gbrain/access.yml` = public/ 한 줄). */
export const BRAIN_PERSONAL = "personal";
export const BRAIN_PUBLIC = "public";
export const BRAIN_UNSORTED = "unsorted";
export type BrainRoot = typeof BRAIN_PERSONAL | typeof BRAIN_PUBLIC | typeof BRAIN_UNSORTED;
export const BRAIN_ROOTS: readonly BrainRoot[] = [BRAIN_PUBLIC, BRAIN_PERSONAL, BRAIN_UNSORTED];

/** 새 노트 기본 폴더 (brain 의 캡처 인박스 — 캡처 기본 자리는 personal, 캡틴 개인 메모). */
export const INBOX_DIR = `${BRAIN_PERSONAL}/inbox`;

/**
 * 내 작업(포트폴리오) 카드 폴더 — 두 곳에 나뉜다.
 *  - public/_portfolio   : 회사 저장소(`~/.claude/company-repos.txt`) 카드
 *  - personal/_portfolio : 그 밖의 카드 (= PORTFOLIO_DIR, 새 수동 카드·폴더·휴지통의 기본 자리)
 */
export const PORTFOLIO_DIR_PERSONAL = `${BRAIN_PERSONAL}/_portfolio`;
export const PORTFOLIO_DIR_PUBLIC = `${BRAIN_PUBLIC}/_portfolio`;
export const PORTFOLIO_DIR = PORTFOLIO_DIR_PERSONAL;
export const PORTFOLIO_DIRS: readonly string[] = [PORTFOLIO_DIR_PUBLIC, PORTFOLIO_DIR_PERSONAL];

/** path 가 속한 포트폴리오 폴더(public·personal 중). 어느 쪽도 아니면 null. */
export function portfolioDirOfPath(path: string): string | null {
  for (const d of PORTFOLIO_DIRS) {
    if (path === d || path.startsWith(`${d}/`)) return d;
  }
  return null;
}

/** path 가 포트폴리오 폴더(public·personal 둘 중 하나) 안인가. */
export function isPortfolioPath(path: string): boolean {
  return portfolioDirOfPath(path) !== null;
}

/** 가상 마운트 — vault rel 이 이 접두로 시작하면 ARCHIVE_DIR 아래 파일. */
export const ARCHIVE_MOUNT = "archive";
export const ARCHIVE_PREFIX = `${ARCHIVE_MOUNT}/`;

/** archive 안 scope 폴더 (녹음 전용 `미분류` 포함). */
export const ARCHIVE_PUBLIC = "public";
export const ARCHIVE_PERSONAL = "personal";
export const ARCHIVE_UNSORTED = "unsorted";
export type ArchiveScope = typeof ARCHIVE_PUBLIC | typeof ARCHIVE_PERSONAL | typeof ARCHIVE_UNSORTED;
export const ARCHIVE_SCOPES: readonly ArchiveScope[] = [ARCHIVE_PUBLIC, ARCHIVE_PERSONAL, ARCHIVE_UNSORTED];

export const ATTACHMENTS_DIRNAME = "_attachments";
export const AUDIO_DIRNAME = "recordings";
/** 녹음 파이프라인 공용 상태(.scope · .stt · inbox) — scope 와 무관하게 한 곳. 회사 단어장은 AUDIO_PUBLIC_META_DIRNAME. */
export const AUDIO_META_DIRNAME = "personal/recordings-meta"; // 전사 내용이 있어 personal/ 아래(회사 세션 안 봄, 2026-12-17)

/** 전사 판정 라벨(.scope/<base>.json 의 scope) → archive scope 폴더. 모르거나 unsure → 미분류. */
export function archiveScopeOfLabel(label: string | null | undefined): ArchiveScope {
  if (label === "company") return ARCHIVE_PUBLIC;
  if (label === "personal") return ARCHIVE_PERSONAL;
  return ARCHIVE_UNSORTED;
}

/** 첨부 보관 위치(rel) — `archive/<칸>/_attachments`. */
export function attachmentsRel(scope: BrainRoot): string {
  return `${ARCHIVE_MOUNT}/${scope}/${ATTACHMENTS_DIRNAME}`;
}

/**
 * 페이지(vault rel path)가 속한 첨부 칸 — 페이지 최상위 폴더(public·personal·미분류) 그대로.
 * 칸을 알 수 없으면(경로 없음·칸 밖) 미분류 — "애매하면 personal" 은 폐기(캡틴 2026-12-17).
 */
export function attachmentScopeOfPage(pagePath: string | null | undefined): BrainRoot {
  const top = pagePath ? pagePath.split("/")[0] : "";
  return (BRAIN_ROOTS as readonly string[]).includes(top) ? (top as BrainRoot) : BRAIN_UNSORTED;
}

/** 녹음 폴더 rel (`archive/<scope>/녹음`). */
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
/** 회사 단어장(glossary*.json) — 회사 자료라 public/ 아래(회사 세션도 읽음, 2026-12-17). */
export const AUDIO_PUBLIC_META_DIRNAME = "public/recordings-meta";
export const GLOSSARY_REL = [ARCHIVE_MOUNT, AUDIO_PUBLIC_META_DIRNAME, "glossary.json"].join("/");

export function isArchiveRel(rel: string): boolean {
  return rel === ARCHIVE_MOUNT || rel.startsWith(ARCHIVE_PREFIX);
}
