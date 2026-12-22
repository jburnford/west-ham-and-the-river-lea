// The six stories as stops on a tour. The home page carries the same words in its HTML (scripts/check_home.mjs
// compares them); the world shows them on a card. A pose is where the reader is taken: metres in the scene frame.
export const STORIES = [
  {
    id: 'river',
    name: 'The working river',
    title: 'A river at work',
    text: 'Look south from the crossing. Barges used these waterways to carry supplies to riverside works. The river linked local jobs to the needs of a much larger city.',
    pose: { position: [4, 26, -20], target: [-20, 0, 160], fov: 60 },
  },
  {
    id: 'pumping',
    name: 'London’s sewage',
    title: 'Where the sewage went',
    text: 'Abbey Mills lifted sewage into London’s higher-level drainage system. The long bank beside it is part of that system: the Northern Outfall Sewer. A public walking route ran over infrastructure carrying the city’s waste.',
    pose: { position: [-262, 24, 52], target: [-183, 14, -14], fov: 58 },
  },
  {
    id: 'gas',
    name: 'Making gas',
    title: 'Fuel for a growing city',
    text: 'South of the crossing, beyond the bend, lay Bromley’s gasworks. Gas holders stored fuel before it reached homes and workplaces. This was one part of an industrial landscape that brought employment and environmental costs close together.',
    pose: { position: [-90, 78, 640], target: [-335, 4, 770], fov: 58 },
  },
  {
    id: 'homes',
    name: 'Homes & gasworks',
    title: 'Living beside the works',
    text: 'This was a place to live as well as work. Four pairs of houses stood on Abbey Lane, with the West Ham gasworks nearby. Homes, industry and the sewer shared a small area.',
    pose: { position: [-60, 38, -20], target: [-190, 4, -170], fov: 58 },
  },
  {
    id: 'north',
    name: 'The northern streets',
    title: 'Streets beyond the railway',
    text: 'Look north and north-east. Long rows of houses spread beyond the railway goods yard, with more streets east of Abbey Road. Industry stood beside a densely inhabited neighbourhood.',
    pose: { position: [40, 75, -330], target: [160, 0, -640], fov: 60 },
  },
  {
    id: 'mill',
    name: 'The corn mill',
    title: 'An older working river',
    text: 'Just north of the crossing stood Abbey Mill, labelled as a corn mill on the OS map. Milling was part of the river’s working history long before the pumping station and gasworks.',
    pose: { position: [35, 24, 20], target: [-35, 5, -50], fov: 58 },
  },
];
