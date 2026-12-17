// 회사 저장소 목록 — 단일 기준은 dotfiles `claude/company-repos.txt`(= `~/.claude/company-repos.txt`, 캡틴 2026-12-17).
// 포트폴리오 카드 분류에 쓴다: 회사 저장소 카드 → `public/_portfolio`, 아니면 `personal/_portfolio`.
// 형식: 한 줄 하나. `org:` 접두 = GitHub 조직(그 조직 저장소 전부), 그 외 = 저장소 이름(워크트리 접두 매칭), `#` 주석.
// 브라우저·서버 공용이라 node import 금지(파일 읽기는 server/index.ts 가 한다).

export interface CompanyRepos {
  /** 소문자 조직 이름 */
  orgs: string[];
  /** 소문자 저장소 이름 — 이 이름으로 시작하는 저장소(워크트리 포함)도 회사 것 */
  names: string[];
}

export const NO_COMPANY_REPOS: CompanyRepos = { orgs: [], names: [] };

export function parseCompanyRepos(text: string): CompanyRepos {
  const orgs: string[] = [];
  const names: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim().toLowerCase();
    if (!line) continue;
    if (line.startsWith("org:")) {
      const org = line.slice(4).trim();
      if (org) orgs.push(org);
    } else {
      names.push(line);
    }
  }
  return { orgs, names };
}

/** `owner/repo` 의 owner·repo 가 회사 목록에 드는가. */
export function isCompanyRepo(owner: string, repo: string, list: CompanyRepos): boolean {
  const o = owner.toLowerCase();
  const r = repo.toLowerCase();
  return list.orgs.includes(o) || list.names.some((n) => r.startsWith(n));
}
