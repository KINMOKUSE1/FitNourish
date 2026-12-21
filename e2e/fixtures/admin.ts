import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

export function provisionAdministrator() {
  const email = `admin-e2e-${randomUUID()}@example.com`;
  const password = randomUUID();
  const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
  const executable =
    process.env.E2E_BACKEND_PYTHON ??
    join(
      backend,
      ".venv",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
    );
  const result = spawnSync(
    executable,
    ["-m", "app.bootstrap_admin", "--email", email, "--password-stdin"],
    {
      cwd: backend,
      input: `${password}\n${password}\n`,
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  if (result.status !== 0)
    throw new Error(
      `Cannot prepare local administrator fixture: ${result.stderr}`,
    );
  return { email, password };
}
