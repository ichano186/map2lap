const table=Uint32Array.from({length:256},(_,i)=>{
  for (let bit=0;bit<8;bit++) i=(i>>>1)^((i&1) ? 0xedb88320 : 0);
  return i;
});

/** CRC32 of the given bytes as used by zlib for PNG chunks and the rock seed. Pure. */
export function crc32(bytes:Uint8Array) {
  let crc=-1;
  for (let i=0;i<bytes.length;i++) crc=(crc>>>8)^table[(crc^bytes[i])&255];
  return (~crc)>>>0;
}
