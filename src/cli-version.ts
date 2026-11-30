// The managed channel supports numbered release candidates and stable releases.
export function cliVersionParts(version: string): number[] | undefined {
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-rc\.(0|[1-9]\d*))?$/.exec(
      version,
    );
  if (!match) return undefined;
  const numbers = match
    .slice(1)
    .filter((part) => part !== undefined)
    .map(Number);
  if (!numbers.every(Number.isSafeInteger)) return undefined;
  if (numbers.length === 3) numbers.push(Infinity);
  return numbers;
}

export function compareCliVersions(a: string, b: string): number | undefined {
  const first = cliVersionParts(a),
    second = cliVersionParts(b);
  if (!first || !second) return undefined;
  for (let i = 0; i < first.length; i++) {
    if (first[i] !== second[i]) return first[i]! < second[i]! ? -1 : 1;
  }
  return 0;
}
