import PinyinMatch from 'pinyin-match';

export enum SearchRank {
  Handler,
  Pinyin,
  Substring,
  WordPrefix,
  Prefix,
  Exact,
  FolderPath,
}

interface RankedOption {
  name: string;
  rank: SearchRank;
  match?: [number, number];
}
export type NameMatch = Required<RankedOption>;

export function compareSearchResults(a: RankedOption, b: RankedOption): number {
  const byRank = b.rank - a.rank;
  if (byRank || !a.match || !b.match) return byRank;
  return a.match[0] - b.match[0] || a.name.length - b.name.length;
}

export function matchName(name: string, query: string): NameMatch | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle || !name) return;
  const label = name.toLowerCase();
  const first = label.indexOf(needle);
  if (first >= 0) {
    let start = first;
    let rank = SearchRank.Substring;
    if (first === 0) {
      rank = label === needle ? SearchRank.Exact : SearchRank.Prefix;
    } else {
      // A later word start is stronger than an earlier hit inside a word.
      for (let i = first; i >= 0; i = label.indexOf(needle, i + 1)) {
        const previous = name[i - 1];
        if (
          /[^\p{L}\p{N}]/u.test(previous) ||
          (/[a-z\d]/.test(previous) && /[A-Z]/.test(name[i]))
        ) {
          start = i;
          rank = SearchRank.WordPrefix;
          break;
        }
      }
    }
    return { name, rank, match: [start, start + needle.length - 1] };
  }
  const match = PinyinMatch.match(name, needle);
  if (Array.isArray(match)) return { name, rank: SearchRank.Pinyin, match };
}

export function bestNameMatch(
  names: readonly string[],
  query: string
): NameMatch | undefined {
  let best: NameMatch | undefined;
  for (const name of names) {
    const hit = matchName(name, query);
    if (hit && (!best || compareSearchResults(hit, best) < 0)) best = hit;
  }
  return best;
}
