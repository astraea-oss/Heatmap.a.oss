import esbuild from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const isWatch = process.argv.includes("--watch");
const projectRoot = dirname(fileURLToPath(import.meta.url));

const ctx = await esbuild.context({
  entryPoints: [join(projectRoot, "src", "main.ts")],
  bundle: true,
  outfile: join(projectRoot, "src", "main.js"),
  platform: "browser",
  target: "es2020",
  format: "cjs",
  external: ["obsidian"],
  sourcemap: "inline",
});

if (isWatch) {
  await ctx.watch();
  console.log("👀 Watching for changes...");
} else {
  await ctx.rebuild();
  await ctx.dispose();
  console.log("🚀 Build complete");
}
