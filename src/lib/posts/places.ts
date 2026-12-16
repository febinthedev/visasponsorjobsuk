// Reads towns from an ad's location text, which can be "Redhill, Surrey", "CTM Wide" or "TBC".
// The site's list of UK places can't decide this: it holds Kent and Surrey but not Redhill. So a
// part counts as a town unless something shows it isn't.
import { placesIn } from "@/lib/uk/abroad";
import { normPlace } from "@/lib/uk/normalise";

const COUNTRIES = ["uk", "gb", "united kingdom", "great britain", "england", "scotland", "wales", "northern ireland"];
// Names ending "shire" are handled by the pattern below; Durham is left out because it's a city too.
const COUNTIES = [
  "avon", "cheshire", "cleveland", "cornwall", "county durham", "cumbria", "devon", "dorset", "east riding", "essex", "isle of wight", "kent",
  "merseyside", "middlesex", "norfolk", "northumberland", "rutland", "somerset", "suffolk", "surrey", "sussex",
  "tyne and wear", "anglesey", "isle of anglesey", "ynys mon", "ceredigion", "clwyd", "dyfed", "glamorgan", "gwent", "gwynedd", "powys",
  "fife", "lothian", "highlands", "borders", "midlands", "black country", "anglia", "tyneside", "teesside", "wearside", "humberside",
  "beds", "berks", "bucks", "cambs", "glos", "sglos", "hants", "herts", "lancs", "lincs", "northants", "notts", "oxon", "staffs", "wilts", "worcs",
];
const AREAS = new Set([...COUNTRIES, ...COUNTIES]);
// "East Lancashire" and "South and West Devon" are still counties; "South Shields" is still a town.
const COMPASS = /^(?:(?:north|south|east|west|central|mid|and) )+/;
const NOT_A_TOWN =
  /\d|shire$|riding of|^greater manchester$|wide$|\b(remote|tbc|tba|confirmed|various|multiple|across|stated|unknown|dependent|including|pan|locations?|sites?|areas?|footprint|hospitals?|infirmary|trusts?|campus|centre|house|roads?|(?<!le )street|drive|lane|avenue)\b/;

const isTown = (part: string) => {
  const p = normPlace(part);
  return p !== "" && !NOT_A_TOWN.test(p) && !AREAS.has(p) && !AREAS.has(p.replace(COMPASS, ""));
};

// "STOKE-SUB-HAMDON" → "Stoke-sub-Hamdon". Mixed spellings such as "LLanfairPG" are left alone.
const SMALL = new Set(["and", "by", "in", "le", "of", "on", "sub", "super", "the", "under", "upon"]);
const tidy = (town: string) =>
  town.replace(/[^\s-]+/g, (word, at: number) => {
    const lower = word.toLowerCase();
    if (at > 0 && SMALL.has(lower)) return lower;
    const rest = word === word.toUpperCase() ? lower.slice(1) : word.slice(1);
    return word.charAt(0).toUpperCase() + rest;
  });

export const sameTown = (a: string, b: string) => normPlace(a) === normPlace(b);

// Every town the locations name, in their order, each once.
export function townsOf(locations: string[]): string[] {
  const towns: string[] = [];
  for (const location of locations) {
    const { abroad, uk } = placesIn(location);
    // "Sunnyvale, California USA": there's a California in the UK too, so USA settles it.
    if (/\bUSA\b/.test(location) || (abroad && !uk)) continue;
    for (const part of location.replace(/\([^)]*\)?/g, "").split(/[,/;|]|\s[-–—]\s/)) {
      const town = tidy(part.trim());
      if (isTown(town) && !towns.some((t) => sameTown(t, town))) towns.push(town);
    }
  }
  return towns;
}

// What a slide says: "Cardiff, London", or "Barnsley and 2 more".
export function placeLabel(locations: string[]): string | null {
  const towns = townsOf(locations);
  if (towns.length === 0) return null;
  return towns.length > 2 ? `${towns[0]} and ${towns.length - 1} more` : towns.join(", ");
}
