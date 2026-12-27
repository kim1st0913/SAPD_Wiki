// Runtime containment for the installed mcp-remote CLI. No protocol interception.
// Its port probe otherwise calls listen(port) on an unspecified network interface.
"use strict";
const net = require("node:net");
const child = require("node:child_process");
const port = Number(process.env.SAPD_TEST_PORT);
if (!Number.isInteger(port) || port < 1024 || port > 65535 || [5173, 28774, 28775, 28776].includes(port)) {
  throw new Error("Invalid isolated endpoint");
}
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (args.length !== 1 || typeof args[0] !== "number") throw new Error("Unexpected listener");
  return listen.call(this, 0, "127.0.0.1");
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const opts = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof opts === "object" ? opts.host : args[1];
  const destination = typeof opts === "object" ? opts.port : opts;
  if (host !== "127.0.0.1" || Number(destination) !== port) throw new Error("Unexpected destination");
  return connect.apply(this, args);
};
for (const op of ["exec", "execFile", "spawn", "fork", "execSync", "execFileSync", "spawnSync"]) {
  child[op] = () => { throw new Error("External processes disabled"); };
}
require("node:module").syncBuiltinESMExports();
