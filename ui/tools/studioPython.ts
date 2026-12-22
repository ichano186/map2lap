import {existsSync} from "node:fs";
import {join} from "node:path";

export const root=join(import.meta.dir,"../..");
const project=join(root,".venv",process.platform==="win32" ? "Scripts/python.exe" : "bin/python");
export const python=existsSync(project) ? project : "python";

// Refresh before Bun imports the list of models or bundles either offline worker.
if (import.meta.main) {
  const result=Bun.spawnSync([python,join(root,"tools/studio_rules.py")],{cwd:root,stderr:"inherit"});
  if (result.exitCode) throw new Error("Could not extract the Song design rules");
}
