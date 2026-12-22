/** What a downloaded invitation picture still hides: camera/location blocks or a second picture. Empty = clean. */
export function hiddenIn(bytes) {
  const b = Buffer.from(bytes), found = [];
  for (const [what, mark] of [['EXIF (camera, maybe location)', 'Exif\0\0'], ['EXIF (camera, maybe location)', 'eXIf'], ['XMP', 'ns.adobe.com/xap'], ['multi-picture index', 'MPF\0'], ['appended video', 'ftypmp4']]) if (b.includes(Buffer.from(mark, 'latin1')) && !found.includes(what)) found.push(what);
  // Inside JPEG picture data FF is always followed by 00 or a restart marker, so this can only be another picture.
  if (b[0] === 0xff && b[1] === 0xd8 && b.indexOf(Buffer.from([0xff, 0xd8, 0xff]), 2) > 0) found.push('second picture');
  return found;
}
