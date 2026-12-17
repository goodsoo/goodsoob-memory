import { describe, expect, it } from "vitest";
import { isCompanyRepo, parseCompanyRepos } from "./companyRepos";

const TEXT = `# 주석
org:AGR-AIFT
org:onephai
angel-wing   # 줄 끝 주석
phai-studio
goodsoob-tower
`;

describe("companyRepos", () => {
  it("파싱: org: 는 조직, 나머지는 저장소 이름, 주석·빈 줄 무시, 소문자화", () => {
    expect(parseCompanyRepos(TEXT)).toEqual({
      orgs: ["agr-aift", "onephai"],
      names: ["angel-wing", "phai-studio", "goodsoob-tower"],
    });
  });
  it("조직·저장소 이름·워크트리 접두로 판정", () => {
    const l = parseCompanyRepos(TEXT);
    expect(isCompanyRepo("AGR-AIFT", "anything", l)).toBe(true);
    expect(isCompanyRepo("goodsoo", "angel-wing", l)).toBe(true);
    expect(isCompanyRepo("goodsoo", "phai-studio-reorg", l)).toBe(true);
    expect(isCompanyRepo("goodsoo", "goodsoob-tower", l)).toBe(true);
  });
  it("목록 밖은 회사 아님 (memory·growth 등 개인 앱)", () => {
    const l = parseCompanyRepos(TEXT);
    expect(isCompanyRepo("goodsoo", "goodsoob-memory", l)).toBe(false);
    expect(isCompanyRepo("goodsoo", "real-lunatic-lighting", l)).toBe(false);
  });
});
