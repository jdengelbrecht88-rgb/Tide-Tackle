/**
 * Species shown on the Tracker tab. Edit freely: add, remove or reorder.
 * `aliases` are other names people log the same fish under; they count as
 * the same species when ticking off the tracker (matching ignores case).
 */
export interface TrackedSpecies {
  name: string;
  where: string; // where it's usually caught, shown as a hint
  aliases?: string[];
}

export const TRACKED_SPECIES: TrackedSpecies[] = [
  { name: 'Snapper', where: 'Pier, beach', aliases: ['Pinkie', 'Pinky'] },
  { name: 'Australian Salmon', where: 'Beach, pier', aliases: ['Salmon'] },
  { name: 'King George Whiting', where: 'Pier, beach', aliases: ['KGW', 'Whiting'] },
  { name: 'Sand Flathead', where: 'Beach, pier', aliases: ['Flathead'] },
  { name: 'Calamari', where: 'Pier', aliases: ['Squid', 'Southern Calamari'] },
  { name: 'Black Bream', where: 'River', aliases: ['Bream'] },
  { name: 'Estuary Perch', where: 'River' },
  { name: 'Gummy Shark', where: 'Beach, pier', aliases: ['Gummy'] },
  { name: 'Garfish', where: 'Pier', aliases: ['Gar'] },
  { name: 'Silver Trevally', where: 'Pier', aliases: ['Trevally'] },
  { name: 'Mulloway', where: 'Beach, river', aliases: ['Jewfish'] },
  { name: 'Yellowtail Kingfish', where: 'Pier', aliases: ['Kingfish', 'Kingie'] },
  { name: 'Tailor', where: 'Beach' },
  { name: 'Leatherjacket', where: 'Pier' },
  { name: 'Flounder', where: 'Beach' },
  { name: 'Elephant Fish', where: 'Beach' },
  { name: 'Snook', where: 'Pier' },
  { name: 'Yelloweye Mullet', where: 'River, pier', aliases: ['Mullet'] },
  { name: 'Brown Trout', where: 'River', aliases: ['Trout'] },
  { name: 'Murray Cod', where: 'River' },
];
