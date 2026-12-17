import { describe, it, expect } from "vitest";
import { createMemoryAdapter } from "./vault/adapter";
import {
  deleteAttachments,
  extractAttachmentRefs,
  findOrphanAttachments,
  kebabCase,
  mimeToExt,
  nextAttachmentIndex,
  saveAttachment,
} from "./attachments";

describe("mimeToExt", () => {
  it("maps common image MIMEs", () => {
    expect(mimeToExt("image/png")).toBe("png");
    expect(mimeToExt("image/jpeg")).toBe("jpg");
    expect(mimeToExt("image/gif")).toBe("gif");
    expect(mimeToExt("image/webp")).toBe("webp");
  });

  it("returns null for unknown / non-image", () => {
    expect(mimeToExt("application/pdf")).toBeNull();
    expect(mimeToExt("")).toBeNull();
  });
});

describe("kebabCase", () => {
  it("converts spaces + punctuation, keeps Korean", () => {
    expect(kebabCase("회의록 2026-05-26")).toBe("회의록-2026-05-26");
    expect(kebabCase("Foo / Bar?")).toBe("foo-bar");
  });

  it("collapses repeated hyphens + lowercases", () => {
    expect(kebabCase("Hello   World!!")).toBe("hello-world");
  });

  it("returns empty for non-alphanumeric input", () => {
    expect(kebabCase("!@#$%")).toBe("");
    expect(kebabCase("   ")).toBe("");
  });
});

describe("nextAttachmentIndex", () => {
  it("returns 1 for empty / missing dir", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    expect(await nextAttachmentIndex(a, "archive/personal/_attachments/foo")).toBe(1);
  });

  it("returns max(n)+1 from existing N.ext files", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.writeBinary(
      "archive/personal/_attachments/foo/1.png",
      new Uint8Array([1]),
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/2.jpg",
      new Uint8Array([2]),
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/5.gif",
      new Uint8Array([3]),
    );
    expect(await nextAttachmentIndex(a, "archive/personal/_attachments/foo")).toBe(6);
  });

  it("ignores non-numeric prefixed names", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.writeBinary(
      "archive/personal/_attachments/foo/before-1.png",
      new Uint8Array([1]),
    );
    expect(await nextAttachmentIndex(a, "archive/personal/_attachments/foo")).toBe(1);
  });
});

describe("saveAttachment — scope", () => {
  const blob = () => new Blob([new Uint8Array([1])], { type: "image/png" });
  it("메모의 첨부는 그 메모가 속한 칸(public·personal·unsorted) archive, pagePath 없으면 unsorted", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    expect(await saveAttachment(a, { baseDir: "", pagePath: "public/angel-robotics/x.md", slug: "u1", file: blob() })).toBe(
      "archive/public/_attachments/u1/1.png",
    );
    expect(await saveAttachment(a, { baseDir: "", pagePath: "personal/notes/y.md", slug: "u3", file: blob() })).toBe(
      "archive/personal/_attachments/u3/1.png",
    );
    expect(await saveAttachment(a, { baseDir: "", pagePath: "unsorted/확인필요/z.md", slug: "u4", file: blob() })).toBe(
      "archive/unsorted/_attachments/u4/1.png",
    );
    expect(await saveAttachment(a, { baseDir: "", slug: "u2", file: blob() })).toBe("archive/unsorted/_attachments/u2/1.png");
  });
  it("baseDir 지정(포트폴리오)은 brain 안 {baseDir}/_attachments", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    expect(await saveAttachment(a, { baseDir: "personal/_portfolio", slug: "p", file: blob() })).toBe(
      "personal/_portfolio/_attachments/p/1.png",
    );
  });
});

describe("saveAttachment", () => {
  it("writes bytes + returns vault-relative path", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    const blob = new Blob([new Uint8Array([0xff, 0xd8])], {
      type: "image/jpeg",
    });
    const path = await saveAttachment(a, {
      baseDir: "",
      pagePath: "personal/notes/foo.md",
      slug: "회의록-2026-05-26",
      file: blob,
    });
    expect(path).toBe("archive/personal/_attachments/회의록-2026-05-26/1.jpg");
    const dump = a.__dumpBinary();
    expect(dump.has(path)).toBe(true);
    expect(dump.get(path)!.bytes.length).toBe(2);
  });

  it("auto-increments within same slug", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    const blob = () => new Blob([new Uint8Array([1])], { type: "image/png" });
    const p1 = await saveAttachment(a, {
      baseDir: "",
      pagePath: "personal/notes/foo.md",
      slug: "foo",
      file: blob(),
    });
    const p2 = await saveAttachment(a, {
      baseDir: "",
      pagePath: "personal/notes/foo.md",
      slug: "foo",
      file: blob(),
    });
    expect(p1).toBe("archive/personal/_attachments/foo/1.png");
    expect(p2).toBe("archive/personal/_attachments/foo/2.png");
  });

  it("throws on unsupported MIME", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    const blob = new Blob([new Uint8Array([1])], {
      type: "application/pdf",
    });
    await expect(
      saveAttachment(a, { baseDir: "",
      pagePath: "personal/notes/foo.md", slug: "foo", file: blob }),
    ).rejects.toThrow(/unsupported image mime/);
  });

  it("uses explicit mime override when blob.type is empty", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    const blob = new Blob([new Uint8Array([1])]);
    const path = await saveAttachment(a, {
      baseDir: "",
      pagePath: "personal/notes/foo.md",
      slug: "foo",
      file: blob,
      mime: "image/png",
    });
    expect(path).toBe("archive/personal/_attachments/foo/1.png");
  });
});

describe("extractAttachmentRefs", () => {
  it("picks vault-relative image paths", () => {
    const body =
      "본문\n\n![first](archive/personal/_attachments/foo/1.png)\n\n다른\n\n![](archive/personal/_attachments/foo/2.jpg)";
    expect(extractAttachmentRefs(body)).toEqual([
      "archive/personal/_attachments/foo/1.png",
      "archive/personal/_attachments/foo/2.jpg",
    ]);
  });

  it("excludes external URLs and data/asset/blob", () => {
    const body =
      "![](https://example.com/a.png)\n![](data:image/png;base64,xx)\n![](asset://x)\n![](archive/personal/_attachments/foo/1.png)";
    expect(extractAttachmentRefs(body)).toEqual([
      "archive/personal/_attachments/foo/1.png",
    ]);
  });

  it("strips markdown title (path with quoted title)", () => {
    expect(
      extractAttachmentRefs(`![](archive/personal/_attachments/foo/1.png "캡션")`),
    ).toEqual(["archive/personal/_attachments/foo/1.png"]);
  });
});

describe("findOrphanAttachments", () => {
  it("returns empty when all attachments are referenced", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.write(
      "personal/notes/foo.md",
      "본문\n![](archive/personal/_attachments/foo/1.png)",
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/1.png",
      new Uint8Array([1]),
    );
    expect(await findOrphanAttachments(a, "")).toEqual([]);
  });

  it("detects orphans not referenced by any meeting", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.write(
      "personal/notes/foo.md",
      "본문\n![](archive/personal/_attachments/foo/1.png)",
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/1.png",
      new Uint8Array([1]),
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/2.png",
      new Uint8Array([2]),
    );
    await a.writeBinary(
      "archive/personal/_attachments/orphan/1.png",
      new Uint8Array([3]),
    );
    const orphans = await findOrphanAttachments(a, "");
    expect(orphans.sort()).toEqual([
      "archive/personal/_attachments/foo/2.png",
      "archive/personal/_attachments/orphan/1.png",
    ]);
  });

  it("respects trash references — restored meeting won't break", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.write(
      ".trash/2026-05-26T10-00-00-foo.md",
      "본문\n![](archive/personal/_attachments/foo/1.png)",
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/1.png",
      new Uint8Array([1]),
    );
    expect(await findOrphanAttachments(a, "")).toEqual([]);
  });

  it("returns empty when attachments dir is missing", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.write("personal/notes/foo.md", "본문");
    expect(await findOrphanAttachments(a, "")).toEqual([]);
  });
});

describe("deleteAttachments", () => {
  it("deletes given paths and removes them from vault", async () => {
    const a = createMemoryAdapter();
    a.setRoot("/vault");
    await a.writeBinary(
      "archive/personal/_attachments/foo/1.png",
      new Uint8Array([1]),
    );
    await a.writeBinary(
      "archive/personal/_attachments/foo/2.png",
      new Uint8Array([2]),
    );
    const result = await deleteAttachments(a, [
      "archive/personal/_attachments/foo/1.png",
    ]);
    expect(result.deleted).toEqual(["archive/personal/_attachments/foo/1.png"]);
    expect(result.errors).toEqual([]);
    expect(await a.exists("archive/personal/_attachments/foo/1.png")).toBe(false);
    expect(await a.exists("archive/personal/_attachments/foo/2.png")).toBe(true);
  });
});
