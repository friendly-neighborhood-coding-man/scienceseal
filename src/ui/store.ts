import type { CommitmentReceipt, AttestationReceipt, ProjectRef } from "../core/receipt";

/** Local convenience storage only. Never a source of truth: every claim is re-verified against the chain. */
export type LocalProject = { project: ProjectRef; receipts: CommitmentReceipt[]; attestations: AttestationReceipt[] };

const KEY = "ss.projects.v1";
export function loadProjects(): LocalProject[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
export function saveProjects(p: LocalProject[]) {
  localStorage.setItem(KEY, JSON.stringify(p));
}
export function upsertProject(lp: LocalProject) {
  const all = loadProjects().filter((x) => x.project.id !== lp.project.id);
  all.unshift(lp);
  saveProjects(all);
}

export function download(name: string, data: unknown) {
  const blob = new Blob([typeof data === "string" ? data : JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function readFile(f: File): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}
