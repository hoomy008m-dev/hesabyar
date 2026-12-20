#!/usr/bin/env node
/* Generates icons/icon-maskable-512.png: full-bleed dark background with a centered
 * gold diamond kept inside the maskable safe zone (central 60% of the canvas). */
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SIZE=512,CX=256,CY=256,R=132; /* 132/256 ≈ 51.5% of half-width; inside the 80% safe circle */
const BG=[11,16,24],GOLD=[226,189,114];

function crc32(buf){
  let c=~0;
  for(let i=0;i<buf.length;i++){
    c^=buf[i];
    for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xEDB88320:0);
  }
  return ~c>>>0;
}
function chunk(type,data){
  const len=Buffer.alloc(4);len.writeUInt32BE(data.length,0);
  const body=Buffer.concat([Buffer.from(type,'ascii'),data]);
  const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body),0);
  return Buffer.concat([len,body,crc]);
}
const raw=Buffer.alloc(SIZE*(SIZE*4+1));
let off=0;
for(let y=0;y<SIZE;y++){
  raw[off++]=0;
  for(let x=0;x<SIZE;x++){
    const inside=Math.abs(x-CX)+Math.abs(y-CY)<=R;
    const c=inside?GOLD:BG;
    raw[off++]=c[0];raw[off++]=c[1];raw[off++]=c[2];raw[off++]=255;
  }
}
const ihdr=Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE,0);ihdr.writeUInt32BE(SIZE,4);ihdr[8]=8;ihdr[9]=6;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0;
const png=Buffer.concat([
  Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]),
  chunk('IHDR',ihdr),
  chunk('IDAT',zlib.deflateSync(raw,{level:9})),
  chunk('IEND',Buffer.alloc(0))
]);
const out=path.join(root,'icons','icon-maskable-512.png');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,png);
console.log('Wrote',path.relative(root,out),png.length,'bytes');
