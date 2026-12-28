/** What a downloaded invitation picture still hides: camera/location blocks or a second picture. Empty = clean. */
export function hiddenIn(bytes) {
  let b = Buffer.from(bytes);
  const found = [];
  // The cleaner writes its own 36-byte block that only says which way is up (lib/image-clean.ts): that one is fine.
  const up = b.indexOf(Buffer.from('ffe10022457869660000' + '4d4d002a00000008' + '00010112000300000001', 'hex'));
  if (up > 0) b = Buffer.concat([b.subarray(0, up), b.subarray(up + 36)]);
  for (const [what, mark] of [['EXIF (camera, maybe location)', 'Exif\0\0'], ['EXIF (camera, maybe location)', 'eXIf'], ['XMP', 'ns.adobe.com/xap'], ['multi-picture index', 'MPF\0'], ['appended video', 'ftypmp4'], ['appended video', 'ftypisom'], ['appended video', 'ftypqt'], ['IPTC', 'Photoshop 3.0\0'], ['device name in the colour profile', 'dmdd']]) if (b.includes(Buffer.from(mark, 'latin1')) && !found.includes(what)) found.push(what);
  // Inside JPEG picture data FF is always followed by 00 or a restart marker, so this can only be another picture.
  if (b[0] === 0xff && b[1] === 0xd8 && b.indexOf(Buffer.from([0xff, 0xd8, 0xff]), 2) > 0) found.push('second picture');
  return found;
}
