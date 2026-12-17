// 회사 저장소 목록 — 서버 GET /api/company-repos (파일 읽기·파싱은 server/index.ts). 포트폴리오 sync 가 카드를 public/personal 로 가를 때 쓴다.
import type { CompanyRepos } from "../lib/companyRepos";

export async function fetchCompanyRepos(baseUrl = ""): Promise<CompanyRepos> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/company-repos`);
  if (!res.ok) {
    throw new Error(`회사 저장소 목록을 읽지 못했어요 (HTTP ${res.status}) — dotfiles claude/company-repos.txt 확인`);
  }
  return (await res.json()) as CompanyRepos;
}
