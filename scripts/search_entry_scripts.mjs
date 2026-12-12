// The loopback cutover replaced the cumulative search tags on both entry scripts.
const version = "mcp-loopback-http-20260920-4";

export function hasSearchEntryScripts(html) {
  const sources = Array.from(
    html.matchAll(/<script\b[^>]*?\bsrc=["']([^"']+)["']/gi),
    (match) => match[1],
  );
  return ["dataClient.js", "app.js"].every((name) => {
    const paths = sources.filter((src) => src.split("?")[0] === `./${name}`);
    return paths.length === 1 && paths[0] === `./${name}?v=${version}`;
  });
}
