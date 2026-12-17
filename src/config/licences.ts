/**
 * Recreational fishing licence summary per state/territory, shown on the
 * Rules tab. Rules change — the app always sends people to the official site
 * to confirm. Links go to each fisheries authority's site (not deep pages,
 * which move often). Last reviewed: December 2026.
 */
export interface StateLicence {
  code: string;
  state: string;
  level: 'required' | 'some' | 'none';
  summary: string;
  detail: string;
  site: string;
  siteName: string;
  extra?: { site: string; siteName: string };
}

export const LICENCES: StateLicence[] = [
  {
    code: 'VIC', state: 'Victoria', level: 'required', summary: 'Licence required',
    detail: 'Most recreational fishing, with some exemptions (e.g. under 18). Buy online or in the GoFishVic app.',
    site: 'https://vfa.vic.gov.au', siteName: 'Victorian Fisheries Authority',
  },
  {
    code: 'NSW', state: 'New South Wales', level: 'required', summary: 'Licence required',
    detail: 'Fresh and salt water, with some exemptions (e.g. under 18).',
    site: 'https://www.dpi.nsw.gov.au/fishing', siteName: 'NSW DPI Fisheries',
  },
  {
    code: 'TAS', state: 'Tasmania', level: 'some', summary: 'Licence for some fishing',
    detail: 'Sea: rock lobster, abalone, scallops, nets and set lines. Inland: a licence for freshwater angling.',
    site: 'https://fishing.tas.gov.au', siteName: 'Fishing Tasmania (sea)',
    extra: { site: 'https://www.ifs.tas.gov.au', siteName: 'Inland Fisheries Service' },
  },
  {
    code: 'WA', state: 'Western Australia', level: 'some', summary: 'Licence for some fishing',
    detail: 'E.g. fishing from a boat, rock lobster, abalone, marron, freshwater angling and netting.',
    site: 'https://www.fish.wa.gov.au', siteName: 'WA Fisheries',
  },
  {
    code: 'QLD', state: 'Queensland', level: 'some', summary: 'No general licence',
    detail: 'A permit is needed to fish some stocked dams (SIPS).',
    site: 'https://www.qld.gov.au/recreation/activities/boating-fishing', siteName: 'Queensland Government',
  },
  {
    code: 'SA', state: 'South Australia', level: 'some', summary: 'No general licence',
    detail: 'Registration needed for rock lobster pots and some nets.',
    site: 'https://pir.sa.gov.au', siteName: 'PIRSA Fisheries',
  },
  {
    code: 'NT', state: 'Northern Territory', level: 'none', summary: 'No licence needed',
    detail: 'Bag and size limits still apply.',
    site: 'https://nt.gov.au', siteName: 'NT Government',
  },
  {
    code: 'ACT', state: 'Australian Capital Territory', level: 'none', summary: 'No licence needed',
    detail: 'Bag and size limits and closed waters still apply.',
    site: 'https://www.act.gov.au', siteName: 'ACT Government',
  },
];
