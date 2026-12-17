import { describe, it, expect, vi } from "vitest";
import {
  slugify,
  transcriptPath,
  summaryPath,
  isMeetingSidecar,
  meetingMainPath,
  meetingFolder,
  normalizeFolderPath,
  computeMovedMeetingPath,
  moveMeetingToFolder,
  TitleConflictError,
  scanMeetings,
  dedupeUids,
  fileToMeeting,
  type MeetingMeta,
} from "./scan";
import { createMemoryAdapter } from "./adapter";
import { parseVaultFile } from "./parser";

describe("slugify", () => {
  it("공백 보존 (옵시디안 파일명 호환)", () => {
    expect(slugify("팀 주간 회의")).toBe("팀 주간 회의");
  });

  it("파일시스템 금지 문자 sanitize", () => {
    expect(slugify("a/b\\c:d*e?f\"g<h>i|j")).toBe("a-b-c-d-e-f-g-h-i-j");
  });

  it("옵시디안 link syntax 충돌 문자 sanitize", () => {
    expect(slugify("note#tag[[link]]^anchor")).toBe("note-tag--link---anchor");
  });

  it("앞뒤 dot/공백 제거 (Windows trim + macOS dotfile)", () => {
    expect(slugify("  .hidden  ")).toBe("hidden");
  });

  it("빈 결과는 untitled fallback", () => {
    expect(slugify("")).toBe("untitled");
    expect(slugify("   ")).toBe("untitled"); // 앞뒤 공백 trim 으로 빈 → fallback.
    // "///" 는 위험문자 치환 → "---" (dash-only). title input 차단으로 사용자 입력에선 안 옴.
    expect(slugify("///")).toBe("---");
  });

  it("200자 cap", () => {
    const long = "가".repeat(250);
    expect(slugify(long).length).toBeLessThanOrEqual(200);
  });

  it("정상 한글/숫자/dot/dash/공백 보존", () => {
    expect(slugify("v1.2-feature 회의록")).toBe("v1.2-feature 회의록");
  });
});

describe("sidecar path helpers", () => {
  it("transcriptPath / summaryPath", () => {
    const main = "personal/notes/2026-05-18-test.md";
    expect(transcriptPath(main)).toBe("personal/notes/2026-05-18-test.transcript.md");
    expect(summaryPath(main)).toBe("personal/notes/2026-05-18-test.summary.md");
  });

  it("isMeetingSidecar 인식", () => {
    expect(isMeetingSidecar("personal/notes/x.md")).toBe(false);
    expect(isMeetingSidecar("personal/notes/x.transcript.md")).toBe(true);
    expect(isMeetingSidecar("personal/notes/x.summary.md")).toBe(true);
  });

  it("meetingMainPath — sidecar → 메인 path 역변환", () => {
    expect(meetingMainPath("personal/notes/x.transcript.md")).toBe("personal/notes/x.md");
    expect(meetingMainPath("personal/notes/x.summary.md")).toBe("personal/notes/x.md");
    expect(meetingMainPath("personal/notes/x.md")).toBe("personal/notes/x.md"); // 이미 메인
  });
});

describe("meetingFolder", () => {
  it("root 메모 → 빈 문자열", () => {
    expect(meetingFolder("x.md")).toBe("");
  });
  it("1단 폴더", () => {
    expect(meetingFolder("work/x.md")).toBe("work");
  });
  it("중첩 폴더", () => {
    expect(meetingFolder("work/2026/x.md")).toBe("work/2026");
  });
  it("meetings 안 아니면 빈 문자열 (방어)", () => {
    expect(meetingFolder("2026-01-01.md")).toBe("");
  });
});

describe("normalizeFolderPath", () => {
  it("외부 슬래시 trim + 빈 segment 제거", () => {
    expect(normalizeFolderPath("/work/")).toBe("work");
    expect(normalizeFolderPath("work//2026")).toBe("work/2026");
  });
  it("path traversal (..) 차단", () => {
    expect(() => normalizeFolderPath("work/../leak")).toThrow();
  });
  it("빈 입력 → 빈 출력 (root)", () => {
    expect(normalizeFolderPath("")).toBe("");
    expect(normalizeFolderPath("  ")).toBe("");
  });
  it("위험 문자 segment 별 slugify", () => {
    expect(normalizeFolderPath("a/b\\c:d")).toBe("a/b-c-d");
  });
});

describe("computeMovedMeetingPath + moveMeetingToFolder", () => {
  it("root → 폴더 이동", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("note.md", "---\nid: u\n---\n\n# n\n");
    const target = await computeMovedMeetingPath(
      adapter,
      "note.md",
      "work",
    );
    expect(target).toBe("work/note.md");
    await moveMeetingToFolder(adapter, "note.md", target);
    expect(await adapter.exists("work/note.md")).toBe(true);
    expect(await adapter.exists("note.md")).toBe(false);
  });

  it("폴더 → root 이동 (newFolder = '')", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("work/note.md", "---\nid: u\n---\n\n# n\n");
    const target = await computeMovedMeetingPath(
      adapter,
      "work/note.md",
      "",
    );
    expect(target).toBe("note.md");
  });

  it("같은 폴더 → no-op (same path 반환)", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("work/note.md", "---\nid: u\n---\n\n# n\n");
    const target = await computeMovedMeetingPath(
      adapter,
      "work/note.md",
      "work",
    );
    expect(target).toBe("work/note.md");
  });

  it("target 에 같은 이름 메모 있으면 TitleConflictError", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("note.md", "---\nid: a\n---\n\n# n\n");
    await adapter.write("work/note.md", "---\nid: b\n---\n\n# n\n");
    await expect(
      computeMovedMeetingPath(adapter, "note.md", "work"),
    ).rejects.toThrow(TitleConflictError);
  });

  it("이동 시 sidecar 도 같이 따라감", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("note.md", "---\nid: u\n---\n\n# n\n");
    await adapter.write(
      "note.transcript.md",
      "transcript content",
    );
    await adapter.write("note.summary.md", "summary content");
    await moveMeetingToFolder(
      adapter,
      "note.md",
      "work/note.md",
    );
    expect(await adapter.exists("work/note.md")).toBe(true);
    expect(await adapter.exists("work/note.transcript.md")).toBe(true);
    expect(await adapter.exists("work/note.summary.md")).toBe(true);
    expect(await adapter.exists("note.transcript.md")).toBe(false);
  });
});

describe("listFoldersRecursive (memory adapter)", () => {
  it("file path 에서 모든 조상 폴더 도출 + mkdir 된 빈 폴더 포함", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "x");
    await adapter.write("personal/notes/work/2026/jan.md", "x");
    await adapter.mkdir("personal/notes/empty");
    await adapter.mkdir("personal/notes/empty/nested");
    const folders = (await adapter.listFoldersRecursive("personal/notes")).sort();
    expect(folders).toEqual([
      "personal/notes/empty",
      "personal/notes/empty/nested",
      "personal/notes/work",
      "personal/notes/work/2026",
    ]);
  });

  it("subdir 자신 제외 + dot-prefix 폴더 skip", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/.trash/x.md", "x");
    await adapter.mkdir("personal/notes/.hidden");
    await adapter.mkdir("personal/notes/visible");
    const folders = await adapter.listFoldersRecursive("personal/notes");
    expect(folders).toEqual(["personal/notes/visible"]);
  });
});

describe("listRecursive (memory adapter)", () => {
  it("중첩 폴더 안 파일까지 모두 반환", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "x");
    await adapter.write("personal/notes/work/b.md", "x");
    await adapter.write("personal/notes/work/2026/c.md", "x");
    const all = await adapter.listRecursive("personal/notes");
    expect(all.sort()).toEqual([
      "personal/notes/a.md",
      "personal/notes/work/2026/c.md",
      "personal/notes/work/b.md",
    ]);
  });

  it("dot-prefix 폴더/파일 skip", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "x");
    await adapter.write("personal/notes/.hidden/b.md", "x");
    await adapter.write("personal/notes/.icloud/c.md", "x");
    const all = await adapter.listRecursive("personal/notes");
    expect(all).toEqual(["personal/notes/a.md"]);
  });
});

describe("adapter.delete recursive (memory)", () => {
  it("recursive=true → prefix 매치하는 file + dir 모두 삭제", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/work/a.md", "x");
    await adapter.write("personal/notes/work/2026/b.md", "x");
    await adapter.write("personal/notes/other.md", "x");
    await adapter.mkdir("personal/notes/work/empty");
    await adapter.delete("personal/notes/work", { recursive: true });
    expect(await adapter.exists("personal/notes/work/a.md")).toBe(false);
    expect(await adapter.exists("personal/notes/work/2026/b.md")).toBe(false);
    expect(await adapter.exists("personal/notes/work/empty")).toBe(false);
    expect(await adapter.exists("personal/notes/other.md")).toBe(true); // 다른 가지 보존
  });

  it("recursive=false (default) → 단일 path 만 삭제, prefix 매치 X", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "x");
    await adapter.mkdir("personal/notes/empty");
    await adapter.delete("personal/notes/empty"); // 빈 폴더만 즉시 삭제
    expect(await adapter.exists("personal/notes/empty")).toBe(false);
    expect(await adapter.exists("personal/notes/a.md")).toBe(true);
  });
});

describe("scanMeetings — sub-folder 인식 (nav-restructure)", () => {
  it("personal/notes/{folder}/x.md 도 list 에 잡힘 + id 가 폴더 path 포함", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write(
      "personal/notes/inbox.md",
      "---\nid: u-inbox\n---\n\n# inbox\n",
    );
    await adapter.write(
      "personal/notes/work/q1.md",
      "---\nid: u-q1\n---\n\n# q1\n",
    );
    const list = await scanMeetings(adapter);
    expect(list.map((m) => m.id).sort()).toEqual([
      "personal/notes/inbox.md",
      "personal/notes/work/q1.md",
    ]);
  });
});

describe("scanMeetings — uid dedup", () => {
  // 외부 복사 / 옵시디안 모바일 merge / 백업 복원 시 두 파일이 같은 uuid 가질 수
  // 있음. 그대로 두면 React key 충돌 + 같은 uid hash 라우팅 시 어느 파일 잡힐지
  // 결정 불가. mtime 늦은 게 keeper, 나머지 새 uid + rewrite 가 정상 동작.
  it("같은 uid 두 파일 → mtime 늦은 entry 가 keeper, 후순위는 새 uid + rewrite", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    // a 먼저 write → b 이후 write (mtime 더 큼). 같은 uid 박힘.
    await adapter.write("personal/notes/a.md", "---\nid: shared-uid\n---\n\n# A\n");
    await adapter.write("personal/notes/b.md", "---\nid: shared-uid\n---\n\n# B\n");

    const list = await scanMeetings(adapter);

    expect(list).toHaveLength(2);
    const a = list.find((m) => m.title === "a")!;
    const b = list.find((m) => m.title === "b")!;
    expect(b.uid).toBe("shared-uid"); // 늦은 게 keeper
    expect(a.uid).not.toBe("shared-uid"); // 후순위는 새 uid
    expect(a.uid).not.toBe("");

    // 디스크에도 새 uid 박혀야 — rewrite 확인
    const aRaw = await adapter.read("personal/notes/a.md");
    expect(parseVaultFile(aRaw).frontmatter.id).toBe(a.uid);
    const bRaw = await adapter.read("personal/notes/b.md");
    expect(parseVaultFile(bRaw).frontmatter.id).toBe("shared-uid");
  });

  it("unique uid 들은 변경 0 (idempotent)", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "---\nid: uid-a\n---\n\n# A\n");
    await adapter.write("personal/notes/b.md", "---\nid: uid-b\n---\n\n# B\n");

    const first = await scanMeetings(adapter);
    const aRawBefore = await adapter.read("personal/notes/a.md");
    const bRawBefore = await adapter.read("personal/notes/b.md");

    const second = await scanMeetings(adapter);

    expect(first.map((m) => m.uid).sort()).toEqual(["uid-a", "uid-b"]);
    expect(second.map((m) => m.uid).sort()).toEqual(["uid-a", "uid-b"]);
    // 디스크 내용 그대로 — rewrite 없었음
    expect(await adapter.read("personal/notes/a.md")).toBe(aRawBefore);
    expect(await adapter.read("personal/notes/b.md")).toBe(bRawBefore);
  });

  it("3-way 충돌 — 가장 최근 1개만 keeper, 나머지 둘 다 새 uid", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "---\nid: shared\n---\n\n# A\n");
    await adapter.write("personal/notes/b.md", "---\nid: shared\n---\n\n# B\n");
    await adapter.write("personal/notes/c.md", "---\nid: shared\n---\n\n# C\n");

    const list = await scanMeetings(adapter);
    const byTitle = Object.fromEntries(list.map((m) => [m.title, m.uid]));

    expect(byTitle.c).toBe("shared"); // 가장 늦은 mtime
    expect(byTitle.a).not.toBe("shared");
    expect(byTitle.b).not.toBe("shared");
    expect(byTitle.a).not.toBe(byTitle.b); // 둘 다 서로 다른 새 uid
  });

  it("같은 mtime 시 path 알파벳 작은 entry 가 keeper (tiebreaker)", async () => {
    // memory adapter 가 매 write 마다 tick 증가시키므로 mtime 동률 만들기 위해
    // dedupeUids 를 직접 호출. 실제 race 는 외부 복사 / 백업 복원 시 mtime 동률 가능.
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/b.md", "---\nid: shared\n---\n\n# B\n");
    await adapter.write("personal/notes/a.md", "---\nid: shared\n---\n\n# A\n");

    const sameMtime = 1_700_000_000_000;
    const results: MeetingMeta[] = [
      makeMeta("personal/notes/a.md", "shared", sameMtime),
      makeMeta("personal/notes/b.md", "shared", sameMtime),
    ];
    await dedupeUids(adapter, results);

    // path 알파벳 작은 a 가 keeper
    expect(results.find((m) => m.id === "personal/notes/a.md")!.uid).toBe("shared");
    expect(results.find((m) => m.id === "personal/notes/b.md")!.uid).not.toBe("shared");
  });

  it("write 실패 시 메모리 uid 만 분리해서 React key 충돌 차단", async () => {
    const adapter = createMemoryAdapter();
    adapter.setRoot("/vault");
    await adapter.write("personal/notes/a.md", "---\nid: shared\n---\n\n# A\n");
    await adapter.write("personal/notes/b.md", "---\nid: shared\n---\n\n# B\n");

    // read-only 시뮬레이션 — write throw
    const writeSpy = vi
      .spyOn(adapter, "write")
      .mockRejectedValue(new Error("read-only vault"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const results: MeetingMeta[] = [
      makeMeta("personal/notes/a.md", "shared", 1000),
      makeMeta("personal/notes/b.md", "shared", 2000), // b 가 keeper
    ];
    await dedupeUids(adapter, results);

    const a = results.find((m) => m.id === "personal/notes/a.md")!;
    const b = results.find((m) => m.id === "personal/notes/b.md")!;
    expect(b.uid).toBe("shared");
    expect(a.uid).not.toBe("shared"); // 메모리 uid 만 분리
    expect(a.uid).not.toBe("");

    writeSpy.mockRestore();
    warnSpy.mockRestore();
  });
});

function makeMeta(id: string, uid: string, mtime: number): MeetingMeta {
  const iso = new Date(mtime).toISOString();
  return {
    id,
    uid,
    title: id.replace(/^meetings\//, "").replace(/\.md$/, ""),
    date: null,
    time: null,
    attendees: [],
    tags: [],
    pinned: false,
    audio: [],
    mtime,
    created_at: iso,
    updated_at: iso,
    deleted_at: null,
  };
}

describe("fileToMeeting — audio frontmatter", () => {
  const f = (fm: string) => fileToMeeting("n.md", `---\n${fm}---\nx\n`, "", "", 1).audio;
  it("리스트", () => expect(f("audio:\n  - a\n  - b\n")).toEqual(["a", "b"]));
  it("단일 스칼라", () => expect(f("audio: a\n")).toEqual(["a"]));
  it("숫자 base → String", () => {
    expect(f("audio: 20261102\n")).toEqual(["20261102"]);
    expect(f("audio:\n  - 123\n  - b\n")).toEqual(["123", "b"]);
  });
  it("없음 → []", () => expect(f("id: u\n")).toEqual([]));
});
