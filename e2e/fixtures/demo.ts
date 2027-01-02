import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function rebuildDemo() {
  const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
  const executable = process.env.E2E_BACKEND_PYTHON ?? join(backend, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const output = join(mkdtempSync(join(tmpdir(), "fitnourish-demo-")), "demo.json");
  const result = spawnSync(executable, ["-m", "app.demo_seed", "--output", output], { cwd: backend, encoding: "utf8", timeout: 90_000 });
  if (result.status !== 0) throw new Error(`Cannot rebuild fictional demonstration: ${result.stderr}`);
  return JSON.parse(readFileSync(output, "utf8")) as {
    accounts: Record<"admin" | "coachA" | "coachB" | "student" | "outsider", { email: string; password: string }>;
    actors: Record<"admin" | "coachA" | "coachB" | "student" | "outsider", { id: string }>;
    createdAt: string; studentId: string; relationshipId: string;
    trainingVersionId: string; nutritionVersionId: string; workoutIds: string[]; photoId: string;
    exercise: { versionId: string }; food: { versionId: string };
  };
}
