// Packs dist/ into release/tykdo-<version>.zip with nothing installed.
// The same files always give the same zip, so a build can be compared.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { crc32, deflateRawSync } from "node:zlib";
import { join, relative } from "node:path";
const here = import.meta.dirname;
const dist = join(here, "dist");
const { version } = JSON.parse(await readFile(join(dist, "manifest.json")));
const own = JSON.parse(await readFile(join(here, "package.json"))).version;
if (version !== own)
  throw Error(`The manifest says ${version} but package.json says ${own}.`);
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name))
  .sort();
const local = [];
const central = [];
let offset = 0;
for (const file of files) {
  const name = Buffer.from(relative(dist, file).replaceAll("\\", "/"));
  const raw = await readFile(file);
  const data = deflateRawSync(raw, { level: 9 });
  const head = Buffer.alloc(26);
  head.writeUInt16LE(20, 0); // version needed
  head.writeUInt16LE(0x0800, 2); // names are UTF-8
  head.writeUInt16LE(8, 4); // deflate
  head.writeUInt16LE(0, 6); // time
  head.writeUInt16LE(0x21, 8); // 1 January 1980
  head.writeUInt32LE(crc32(raw), 10);
  head.writeUInt32LE(data.length, 14);
  head.writeUInt32LE(raw.length, 18);
  head.writeUInt16LE(name.length, 22);
  local.push(Buffer.from("PK\x03\x04", "latin1"), head, name, data);
  const tail = Buffer.alloc(14);
  tail.writeUInt32LE(offset, 10);
  central.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), head, tail, name);
  offset += 30 + name.length + data.length;
}
const index = Buffer.concat(central);
const end = Buffer.alloc(22);
end.write("PK\x05\x06", 0, "latin1");
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(index.length, 12);
end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...local, index, end]);
await mkdir(join(here, "release"), { recursive: true });
const out = join(here, "release", `tykdo-${version}.zip`);
await writeFile(out, zip);
console.log(`${out}\n${files.length} files, ${zip.length} bytes`);
console.log("SHA-256 " + createHash("sha256").update(zip).digest("hex"));
