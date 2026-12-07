// Read PNG IHDR dimensions for the PWA icons (read-only check).
const fs = require("fs");
for (const f of ["icon-192.png", "icon-512.png", "icon-512-maskable.png"]) {
  const b = fs.readFileSync(`public/brand/${f}`);
  const sig = b.subarray(0, 8).toString("hex");
  const w = b.readUInt32BE(16);
  const h = b.readUInt32BE(20);
  console.log(`${f}: ${w}x${h} validPng=${sig === "89504e470d0a1a0a"} bytes=${b.length}`);
}
