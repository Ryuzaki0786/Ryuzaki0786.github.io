/* JavaScript port of VXR's decider.py (branch fine-tuning-pipeline).
   https://github.com/ebhulla/re3data-curation-tool-VXR-
   The rules and their order must match the Python; change both together. */
(() => {
  const TAIL_MATCH = 0.90;
  const DUPLICATE_FUZZY = 0.90;
  const GENERIC_SUFFIX = new Set(['college', 'school', 'institute', 'laboratory', 'department', 'faculty',
    'division', 'unit', 'library', 'libraries', 'group', 'press', 'partners']);
  const REPLACE = new Map([['universität', 'university'], ['dept', 'department'], ['univ', 'university'],
    ['inst', 'institution'], ['lab', 'laboratory'], ['center', 'centre'], ['universitetet', 'university'],
    ['universitat', 'university']]);
  const STOP = new Set(['of', 'the', 'and', 'de', 'du', 'des', 'la', 'le', 'der', 'die', 'das', 'i', 'for']);

  const size = s => [...s].length;
  const words = s => s.split(/\s+/).filter(Boolean);

  const norm = s => words(s.toLowerCase().replace(/[^\p{L}\p{N}_ ]/gu, ' '))
    .filter(w => !STOP.has(w))
    .map(w => REPLACE.get(w) || w)
    .join(' ');

  // same measure as rapidfuzz fuzz.ratio: 2 * longest common subsequence / total length
  function ratio(a, b) {
    const x = [...a], y = [...b];
    if (!x.length && !y.length) return 100;
    let row = new Array(y.length + 1).fill(0);
    for (const ch of x) {
      const next = [0];
      for (let j = 1; j <= y.length; j++) {
        next[j] = ch === y[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
      }
      row = next;
    }
    return 200 * row[y.length] / (x.length + y.length);
  }

  const tokenSortRatio = (a, b) => ratio(words(a).sort().join(' '), words(b).sort().join(' '));

  function tailsDiffer(a, b) {
    if (!a.includes(',') && !b.includes(',')) return false;
    const tail = s => s.includes(',') ? norm(s.split(',').pop()) : '';
    return tokenSortRatio(tail(a), tail(b)) / 100 < TAIL_MATCH;
  }

  function oneWordSwap(na, nb) {
    const a = words(na), b = words(nb);
    if (a.length !== b.length) return false;
    return a.filter((w, i) => w !== b[i] && ratio(w, b[i]) < 65).length === 1;
  }

  function decide(nameA, nameB) {
    const na = norm(nameA), nb = norm(nameB);
    const score = tokenSortRatio(na, nb) / 100;
    const out = (label, rule) => ({ label, rule, na, nb, score });

    const [long, short] = size(na) > size(nb) ? [na, nb] : [nb, na];
    if (size(long) !== size(short) && long.startsWith(short)) {
      const extra = words(long.slice(short.length));
      if (extra.length === 1 && GENERIC_SUFFIX.has(extra[0])) {
        return out('hierarchy', 'One name is the other plus a word that names a part of it.');
      }
      if (!nameA.includes(',') && !nameB.includes(',') && extra.length <= 1) {
        return out('duplicate', 'One name is the other plus one harmless word.');
      }
    }
    if (na === nb) return out('duplicate', 'The two names are identical once cleaned.');
    if (score >= DUPLICATE_FUZZY && !tailsDiffer(nameA, nameB) && !oneWordSwap(na, nb)) {
      return out('duplicate', 'The cleaned names are close enough to be spelling variants.');
    }
    if (nb.includes(na) || na.includes(nb)) return out('hierarchy', 'One name sits inside the other.');
    return out('unrelated', 'No rule found a connection.');
  }

  const api = { norm, decide };
  if (typeof module !== 'undefined') module.exports = api;
  else window.VXR = api;
})();
