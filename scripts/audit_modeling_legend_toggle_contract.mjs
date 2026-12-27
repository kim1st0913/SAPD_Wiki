#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { frontendIndexAsset, hasVersionedAsset } from "./search_entry_scripts.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFileSync(path.join(projectRoot, relativePath), "utf8");
const issues = [];
const assert = (condition, message) => {
  if (!condition) issues.push(message);
};

const appSource = read("frontend/capability-browser/app.js");
const indexSource = read("frontend/capability-browser/index.html");

assert(
  appSource.includes('<details class="modeling-legend-section')
    && appSource.includes('<summary class="modeling-legend-section-summary">'),
  "元素图例未使用原生 details/summary 折叠结构",
);
assert(
  appSource.includes('data-modeling-legend-action="expand-all"')
    && appSource.includes('data-modeling-legend-action="collapse-all"')
    && appSource.includes("setModelingLegendSections("),
  "元素图例缺少独立的全部展开/全部收起控制",
);
assert(
  !appSource.includes("function toggleModelingLegendSection")
    && !appSource.includes('event.target.closest(".modeling-legend-section-summary")')
    && !appSource.includes('event.target?.closest?.(".modeling-legend-section-summary")'),
  "元素图例仍叠加全局事件委托，普通内容点击可能误触收回",
);
assert(
  appSource.includes('if (event.target.closest(".modeling-legend-section")) return;'),
  "元素图例分组未与共享 document action router 隔离",
);
// These two app.js builds predate the current entry. Future refreshes need no
// specific release suffix. A version on a different script cannot satisfy this check.
const retiredKeys = ["modeling-legend-native-toggle-20260805-1", "native-r52-20261227-1"];
function hasCurrentLegendEntry(html) {
  if (!hasVersionedAsset(html, "app.js")) return false;
  const entry = new URL(frontendIndexAsset(html, "app.js"), "http://localhost/");
  const key = entry.searchParams.get("v");
  return /^[a-z0-9][a-z0-9._-]*$/i.test(key) && /[0-9]/.test(key)
    && !retiredKeys.some((old) => key === old || key.endsWith("-" + old));
}

assert(hasCurrentLegendEntry(indexSource), "入口必须唯一加载有有效新版本的 ./app.js");
const script = (src) => `<script src="${src}"></script>`;
const fresh = script("./app.js?v=next-2");
assert(hasCurrentLegendEntry(fresh), "后续有效的入口版本应可独立更新");
for (const invalid of [
  script("./app.js"), script("./app.js?v="), script("./app.js?v=1&v=2"),
  script("./app.js.old?v=next-2"), script("./other.js?v=next-2") + script("./app.js"),
  `<!-- ${fresh} -->`, fresh + fresh,
  ...retiredKeys.map((old) => script("./app.js?v=release-" + old)),
]) assert(!hasCurrentLegendEntry(invalid), "错误接受了失效入口 " + invalid);

console.log("contract=modeling-legend-native-toggle-v1");
if (issues.length) {
  console.error("result=fail");
  issues.forEach((issue) => console.error(`issue=${issue}`));
  process.exit(1);
}
console.log("result=pass");
