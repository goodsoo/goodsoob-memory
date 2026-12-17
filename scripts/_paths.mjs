// scripts/*.mjs 공용 경로 규칙 — src/lib/paths.ts 와 같은 값 (mjs 라 ts 를 import 못 해 복제. 바꾸면 둘 다).
// 보관함 = brain 옆 iCloud `보관함` (기본) — ARCHIVE_DIR 환경변수로 덮어쓴다.
import { dirname, join } from "node:path";

export const ARCHIVE_MOUNT = "보관함";
export const INBOX_DIR = "personal/inbox";
export const NOTES_DIR = "personal/notes";

export function archiveRootOf(vaultRoot) {
  return process.env.ARCHIVE_DIR ?? join(dirname(vaultRoot.replace(/\/+$/, "")), ARCHIVE_MOUNT);
}

/** 노트 path(vault rel) → 첨부 칸. 최상위 폴더가 public·personal·미분류면 그대로, 모르면 미분류(애매하면 personal 폐기). */
export function attachmentScopeOfPage(pageRel) {
  const top = pageRel ? pageRel.split("/")[0] : "";
  return ["public", "personal", "미분류"].includes(top) ? top : "미분류";
}

/** vault rel(`보관함/…` 포함) → 절대경로. */
export function absOfRel(vaultRoot, rel) {
  return rel.startsWith(`${ARCHIVE_MOUNT}/`)
    ? join(archiveRootOf(vaultRoot), rel.slice(ARCHIVE_MOUNT.length + 1))
    : join(vaultRoot, rel);
}

/** 노트 첨부 폴더 rel — `보관함/{public|personal|미분류}/_attachments/{uid}`. */
export function attachmentDirRel(pageRel, uid) {
  return `${ARCHIVE_MOUNT}/${attachmentScopeOfPage(pageRel)}/_attachments/${uid}`;
}
