import type { Spot } from './types';

export const SEED_SPOTS: Spot[] = [
  {
    id: 'seed-st-kilda-pier',
    name: 'St Kilda Pier',
    lat: -37.8636,
    lon: 144.9688,
    type: 'pier',
    targetSpecies: ['Snapper', 'Australian Salmon', 'Calamari', 'Flathead'],
    notes: 'Fish the end near the breakwater. Squid around the weed beds at dusk. Busy on weekends.',
  },
  {
    id: 'seed-brighton-beach',
    name: 'Brighton Beach',
    lat: -37.9285,
    lon: 144.9875,
    type: 'beach',
    targetSpecies: ['Sand Flathead', 'King George Whiting', 'Australian Salmon'],
    notes: 'Cast past the first sandbar. Pipi or squid strips on a paternoster rig.',
  },
  {
    id: 'seed-maribyrnong',
    name: 'Maribyrnong River (Footscray)',
    lat: -37.7995,
    lon: 144.9005,
    type: 'river',
    targetSpecies: ['Black Bream', 'Estuary Perch', 'Mullet'],
    notes: 'Soft plastics along the rock walls and pylons. Best on a run-out tide after rain.',
  },
];

export const DEFAULT_CHECKLIST: string[] = [
  'Fishing licence (GoFishVic app)',
  'Rods & reels',
  'Spare leader & mainline',
  'Hooks, sinkers, swivels',
  'Bait (in cooler)',
  'Soft plastics / lures',
  'Squid jigs',
  'Landing net or gaff',
  'Measuring ruler / brag mat',
  'Pliers & line cutters',
  'Bucket / keeper bag & ice',
  'Rag & hand wipes',
  'Head torch',
  'Rain jacket & beanie',
  'Sunscreen, hat & polarised sunnies',
  'Water & snacks',
  'Phone charged',
];
