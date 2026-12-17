import { describe, expect, it } from "vitest";
import {
  archiveScopeOfLabel,
  attachmentScopeOfPage,
  attachmentsRel,
  audioDirRel,
  audioFileRel,
  audioMetaRel,
  isArchiveRel,
  GLOSSARY_REL,
  STT_DIR_REL,
} from "./paths";

describe("paths — 새 파일 자리 상수", () => {
  it("첨부 scope: public/ 페이지만 public, 나머지·없음 = personal", () => {
    expect(attachmentScopeOfPage("public/angel-robotics/a.md")).toBe("public");
    expect(attachmentScopeOfPage("personal/notes/a.md")).toBe("personal");
    expect(attachmentScopeOfPage("inbox/a.md")).toBe("personal");
    expect(attachmentScopeOfPage(undefined)).toBe("personal");
    expect(attachmentsRel("public")).toBe("보관함/public/_attachments");
  });
  it("전사 판정 라벨 → 보관함 scope (company=public, unsure·없음=미분류)", () => {
    expect(archiveScopeOfLabel("company")).toBe("public");
    expect(archiveScopeOfLabel("personal")).toBe("personal");
    expect(archiveScopeOfLabel("unsure")).toBe("미분류");
    expect(archiveScopeOfLabel(null)).toBe("미분류");
  });
  it("녹음 경로", () => {
    expect(audioDirRel("미분류")).toBe("보관함/미분류/녹음");
    expect(audioFileRel("public", "20261028-1300", "m4a")).toBe("보관함/public/녹음/20261028-1300.m4a");
    expect(audioMetaRel(".scope", "x.json")).toBe("보관함/personal/녹음-meta/.scope/x.json");
    expect(STT_DIR_REL).toBe("보관함/personal/녹음-meta/.stt");
    expect(GLOSSARY_REL).toBe("보관함/personal/녹음-meta/glossary.json");
  });
  it("isArchiveRel", () => {
    expect(isArchiveRel("보관함/personal/x")).toBe(true);
    expect(isArchiveRel("보관함")).toBe(true);
    expect(isArchiveRel("personal/보관함x.md")).toBe(false);
    expect(isArchiveRel("보관함x/a")).toBe(false);
  });
});
