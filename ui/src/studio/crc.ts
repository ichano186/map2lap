const table=Uint32Array.from({length:256},(_,i)=>{
  for (let bit=0;bit<8;bit++) i=(i>>>1)^((i&1) ? 0xedb88320 : 0);
  return i;
});

/** CRC32 of bytes, optionally continuing a previous block as in zlib. Pure. */
export function crc32(bytes:Uint8Array,previous=0) {
  let crc=~previous;
  for (let i=0;i<bytes.length;i++) crc=(crc>>>8)^table[(crc^bytes[i])&255];
  return (~crc)>>>0;
}
