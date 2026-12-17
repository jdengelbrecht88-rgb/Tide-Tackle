/**
 * Species shown on the Tracker tab. Edit freely: add, remove or reorder.
 * `aliases` are other names people log the same fish under; they count as
 * the same species when ticking off the tracker (matching ignores case, and
 * an exact species name always wins over an alias).
 *
 * The list covers fish, sharks and cephalopods that Victorian recreational
 * anglers commonly catch from shore, pier, boat and fresh water. It is not a
 * legal list: protected species (e.g. blue groper, Murray crayfish in some
 * waters, trout cod in most waters) and size/bag limits are in the VFA
 * Recreational Fishing Guide.
 */
export type SpeciesGroup = 'Bay & ocean' | 'Estuary' | 'Fresh water';

export interface TrackedSpecies {
  name: string;
  group: SpeciesGroup;
  where: string; // where it's usually caught, shown as a hint
  aliases?: string[];
}

export const SPECIES_GROUPS: SpeciesGroup[] = ['Bay & ocean', 'Estuary', 'Fresh water'];

export const TRACKED_SPECIES: TrackedSpecies[] = [
  // Bay & ocean
  { name: 'Snapper', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Pinkie', 'Pinky', 'Pink Snapper'] },
  { name: 'King George Whiting', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['KGW', 'Whiting'] },
  { name: 'Southern School Whiting', group: 'Bay & ocean', where: 'Boat, beach', aliases: ['School Whiting'] },
  { name: 'Sand Flathead', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Flathead', 'Southern Sand Flathead'] },
  { name: 'Rock Flathead', group: 'Bay & ocean', where: 'Boat, weed beds', aliases: ['Grassy Flathead'] },
  { name: 'Tiger Flathead', group: 'Bay & ocean', where: 'Offshore boat' },
  { name: 'Australian Salmon', group: 'Bay & ocean', where: 'Beach, pier', aliases: ['Salmon', 'Sambo'] },
  { name: 'Calamari', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Squid', 'Southern Calamari'] },
  { name: 'Gould’s Squid', group: 'Bay & ocean', where: 'Pier at night', aliases: ['Arrow Squid', "Gould's Squid", 'Goulds Squid'] },
  { name: 'Giant Cuttlefish', group: 'Bay & ocean', where: 'Pier, reef', aliases: ['Cuttlefish', 'Cuttle'] },
  { name: 'Octopus', group: 'Bay & ocean', where: 'Pier, rocks' },
  { name: 'Gummy Shark', group: 'Bay & ocean', where: 'Beach, boat', aliases: ['Gummy'] },
  { name: 'School Shark', group: 'Bay & ocean', where: 'Boat', aliases: ['Snapper Shark'] },
  { name: 'Elephant Fish', group: 'Bay & ocean', where: 'Beach, Western Port', aliases: ['Elephantfish'] },
  { name: 'Port Jackson Shark', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Port Jackson', 'PJ'] },
  { name: 'Draughtboard Shark', group: 'Bay & ocean', where: 'Pier, reef' },
  { name: 'Eagle Ray', group: 'Bay & ocean', where: 'Pier, beach', aliases: ['Southern Eagle Ray'] },
  { name: 'Smooth Stingray', group: 'Bay & ocean', where: 'Pier, beach', aliases: ['Stingray'] },
  { name: 'Fiddler Ray', group: 'Bay & ocean', where: 'Pier, beach', aliases: ['Banjo Shark', 'Banjo Ray'] },
  { name: 'Garfish', group: 'Bay & ocean', where: 'Pier', aliases: ['Gar', 'Southern Garfish'] },
  { name: 'Silver Trevally', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Trevally'] },
  { name: 'Yellowtail Kingfish', group: 'Bay & ocean', where: 'Pier, offshore', aliases: ['Kingfish', 'Kingie', 'Kingy'] },
  { name: 'Snook', group: 'Bay & ocean', where: 'Pier, weed beds', aliases: ['Pike'] },
  { name: 'Barracouta', group: 'Bay & ocean', where: 'Pier, boat', aliases: ['Couta'] },
  { name: 'Tailor', group: 'Bay & ocean', where: 'Beach, pier' },
  { name: 'Leatherjacket', group: 'Bay & ocean', where: 'Pier, reef', aliases: ['Six-spine Leatherjacket', 'Toothbrush Leatherjacket'] },
  { name: 'Red Mullet', group: 'Bay & ocean', where: 'Pier, sand' },
  { name: 'Sweep', group: 'Bay & ocean', where: 'Rocks, pier' },
  { name: 'Luderick', group: 'Bay & ocean', where: 'Rocks, estuary', aliases: ['Blackfish'] },
  { name: 'Zebrafish', group: 'Bay & ocean', where: 'Rocks, pier' },
  { name: 'Wrasse', group: 'Bay & ocean', where: 'Rocks, reef', aliases: ['Blue-throat Wrasse', 'Purple Wrasse', 'Bluethroat Wrasse'] },
  { name: 'Magpie Perch', group: 'Bay & ocean', where: 'Reef, rocks' },
  { name: 'Trumpeter', group: 'Bay & ocean', where: 'Reef, pier', aliases: ['Silver Trumpeter', 'Bastard Trumpeter'] },
  { name: 'Mackerel', group: 'Bay & ocean', where: 'Pier', aliases: ['Slimy Mackerel', 'Blue Mackerel', 'Jack Mackerel', 'Yakka', 'Scad'] },
  { name: 'Yellowtail Scad', group: 'Bay & ocean', where: 'Pier' },
  { name: 'Pike (Long-finned)', group: 'Bay & ocean', where: 'Reef, pier', aliases: ['Long-finned Pike'] },
  { name: 'Gurnard', group: 'Bay & ocean', where: 'Boat, sand', aliases: ['Red Gurnard', 'Gurnard Perch'] },
  { name: 'Morwong', group: 'Bay & ocean', where: 'Offshore reef', aliases: ['Jackass Morwong', 'Blue Morwong'] },
  { name: 'Ling', group: 'Bay & ocean', where: 'Offshore reef', aliases: ['Pink Ling', 'Rock Ling'] },
  { name: 'Southern Bluefin Tuna', group: 'Bay & ocean', where: 'Offshore (Portland)', aliases: ['SBT', 'Bluefin Tuna', 'Bluefin'] },
  { name: 'Mako Shark', group: 'Bay & ocean', where: 'Offshore', aliases: ['Mako', 'Shortfin Mako'] },
  // Estuary
  { name: 'Black Bream', group: 'Estuary', where: 'River, lakes', aliases: ['Bream', 'Southern Black Bream'] },
  { name: 'Yellowfin Bream', group: 'Estuary', where: 'East Gippsland rivers' },
  { name: 'Estuary Perch', group: 'Estuary', where: 'River, snags', aliases: ['EP'] },
  { name: 'Dusky Flathead', group: 'Estuary', where: 'Mallacoota, Gippsland Lakes', aliases: ['Dusky'] },
  { name: 'Mulloway', group: 'Estuary', where: 'River mouth, beach', aliases: ['Jewfish', 'Jew', 'Butterfish'] },
  { name: 'Yelloweye Mullet', group: 'Estuary', where: 'River, pier', aliases: ['Mullet'] },
  { name: 'Sea Mullet', group: 'Estuary', where: 'River, lakes' },
  { name: 'Flounder', group: 'Estuary', where: 'Shallow sand', aliases: ['Greenback Flounder', 'Longsnout Flounder'] },
  { name: 'Tarwhine', group: 'Estuary', where: 'East Gippsland' },
  { name: 'Australian Bass', group: 'Estuary', where: 'East Gippsland rivers', aliases: ['Bass'] },
  // Fresh water
  { name: 'Brown Trout', group: 'Fresh water', where: 'Streams, lakes', aliases: ['Trout'] },
  { name: 'Rainbow Trout', group: 'Fresh water', where: 'Streams, lakes', aliases: ['Rainbow'] },
  { name: 'Brook Trout', group: 'Fresh water', where: 'Stocked lakes', aliases: ['Brook Char'] },
  { name: 'Chinook Salmon', group: 'Fresh water', where: 'Stocked lakes', aliases: ['Chinook', 'Quinnat Salmon'] },
  { name: 'Tiger Trout', group: 'Fresh water', where: 'Stocked lakes' },
  { name: 'Atlantic Salmon', group: 'Fresh water', where: 'Stocked lakes' },
  { name: 'Redfin', group: 'Fresh water', where: 'Lakes, rivers', aliases: ['English Perch', 'Redfin Perch'] },
  { name: 'Murray Cod', group: 'Fresh water', where: 'Northern rivers, lakes', aliases: ['Cod'] },
  { name: 'Golden Perch', group: 'Fresh water', where: 'Northern rivers, lakes', aliases: ['Yellowbelly', 'Callop'] },
  { name: 'Macquarie Perch', group: 'Fresh water', where: 'Selected rivers, lakes', aliases: ['Macca', 'Maccas'] },
  { name: 'Silver Perch', group: 'Fresh water', where: 'Stocked lakes' },
  { name: 'River Blackfish', group: 'Fresh water', where: 'Forest streams' },
  { name: 'Freshwater Catfish', group: 'Fresh water', where: 'Lakes, dams', aliases: ['Eel-tailed Catfish', 'Catfish'] },
  { name: 'Short-finned Eel', group: 'Fresh water', where: 'Rivers, lakes', aliases: ['Eel', 'Shortfin Eel'] },
  { name: 'Tench', group: 'Fresh water', where: 'Lakes, slow rivers' },
  { name: 'Carp', group: 'Fresh water', where: 'Rivers, lakes (pest)', aliases: ['European Carp', 'Common Carp'] },
  { name: 'Yabby', group: 'Fresh water', where: 'Dams, rivers', aliases: ['Yabbies'] },
];
