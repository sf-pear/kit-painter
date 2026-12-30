/** A kit of the usual parts named, with every starting palette: what the tests of the sample kit's parts are made on. */
export function usualKit(kit, width, height, names) {
  let doc = { ...kit.START, width, height, parts: [], folders: [], stack: [], character: { ...kit.START.character, picks: {} } };
  for (const u of kit.USUAL_PARTS) if (names.includes(u.name)) doc = kit.newPart(doc, u.name);
  const first = doc.parts[0];
  return { ...doc, partId: first.id, layerId: first.layers.at(-1).id };
}
