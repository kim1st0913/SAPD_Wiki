// Check the entry that will run, independent of the release's cache key.
function assetTags(html, stylesheet = false) {
  const source = String(html).replace(/<!--[\s\S]*?-->/g, "");
  const tags = source.match(stylesheet ? /<link\b[^>]*>/gi : /<script\b[^>]*>/gi) || [];
  return tags.flatMap((tag) => {
    if (stylesheet && !/\srel=["']stylesheet["']/i.test(tag)) return [];
    const url = tag.match(stylesheet ? /\shref=["']([^"']+)["']/i : /\ssrc=["']([^"']+)["']/i)?.[1];
    return url ? [url] : [];
  });
}

function versionedEntry(html, path) {
  const matches = assetTags(html, path.endsWith(".css")).filter((src) => src.split(/[?#]/)[0] === "./" + path);
  if (matches.length !== 1) return "";
  const versions = new URL(matches[0], "http://localhost/").searchParams.getAll("v");
  return versions.length === 1 && versions[0].trim() ? matches[0].slice(2) : "";
}

export function hasVersionedAsset(html, path) {
  return Boolean(versionedEntry(html, path));
}

export function frontendIndexAsset(html, path) {
  const entry = versionedEntry(html, path);
  if (!entry) throw new Error('Expected a single versioned entry for ' + path);
  return entry;
}

export function hasSearchEntryScripts(html) {
  const scripts = assetTags(html).map((src) => src.split(/[?#]/)[0]);
  return hasVersionedAsset(html, "dataClient.js") && hasVersionedAsset(html, "app.js") &&
    scripts.indexOf("./dataClient.js") < scripts.indexOf("./app.js");
}
