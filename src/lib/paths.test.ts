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
  PORTFOLIO_DIR,
  PORTFOLIO_DIRS,
  isPortfolioPath,
  portfolioDirOfPath,
  STT_DIR_REL,
} from "./paths";

describe("paths — 새 파일 자리 상수", () => {
  it("첨부 scope: 페이지가 속한 칸 그대로, 칸을 모르면 unsorted(personal 로 넘기지 않음)", () => {
    expect(attachmentScopeOfPage("public/angel-robotics/a.md")).toBe("public");
    expect(attachmentScopeOfPage("personal/notes/a.md")).toBe("personal");
    expect(attachmentScopeOfPage("unsorted/확인필요/a.md")).toBe("unsorted");
    expect(attachmentScopeOfPage("inbox/a.md")).toBe("unsorted");
    expect(attachmentScopeOfPage(undefined)).toBe("unsorted");
    expect(attachmentsRel("public")).toBe("archive/public/_attachments");
    expect(attachmentsRel("unsorted")).toBe("archive/unsorted/_attachments");
  });
  it("포트폴리오 폴더는 public·personal 두 곳", () => {
    expect(PORTFOLIO_DIRS).toEqual(["public/_portfolio", "personal/_portfolio"]);
    expect(PORTFOLIO_DIR).toBe("personal/_portfolio");
    expect(portfolioDirOfPath("public/_portfolio/a.md")).toBe("public/_portfolio");
    expect(portfolioDirOfPath("personal/_portfolio/x/a.md")).toBe("personal/_portfolio");
    expect(portfolioDirOfPath("personal/notes/a.md")).toBeNull();
    expect(isPortfolioPath("public/_portfolio")).toBe(true);
    expect(isPortfolioPath("public/_portfolio2/a.md")).toBe(false);
  });
  it("전사 판정 라벨 → archive scope (company=public, unsure·없음=unsorted)", () => {
    expect(archiveScopeOfLabel("company")).toBe("public");
    expect(archiveScopeOfLabel("personal")).toBe("personal");
    expect(archiveScopeOfLabel("unsure")).toBe("unsorted");
    expect(archiveScopeOfLabel(null)).toBe("unsorted");
  });
  it("녹음 경로", () => {
    expect(audioDirRel("unsorted")).toBe("archive/unsorted/recordings");
    expect(audioFileRel("public", "20261028-1300", "m4a")).toBe("archive/public/recordings/20261028-1300.m4a");
    expect(audioMetaRel(".scope", "x.json")).toBe("archive/personal/recordings-meta/.scope/x.json");
    expect(STT_DIR_REL).toBe("archive/personal/recordings-meta/.stt");
    expect(GLOSSARY_REL).toBe("archive/personal/recordings-meta/glossary.json");
  });
  it("isArchiveRel", () => {
    expect(isArchiveRel("archive/personal/x")).toBe(true);
    expect(isArchiveRel("archive")).toBe(true);
    expect(isArchiveRel("personal/archivex.md")).toBe(false);
    expect(isArchiveRel("archivex/a")).toBe(false);
  });
});
