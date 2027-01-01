// The twelve stops of the guided tour, from the author's audio scripts (first draft, December 2026). `text` is a
// passage from the script; the home page carries the same words (scripts/check_home.mjs compares them). A pose is
// where the reader is taken: metres in the scene frame. A stop with a recording has
// `audio` (docs/audio/), its `transcript`, and `views`: [seconds into the recording, compass bearing, tilt], which
// the view passes through as it plays.
const at = (position, target, fov = 58) => ({ position, target, fov });
export const STORIES = [
  { id: 'boulevard', name: 'The sewer bridge', title: 'Above the Channelsea: West Ham’s “Boulevard”',
    text: 'Looking around from this bridge, you can see the exact industrial landscape Terrett had in mind: the Abbey Mills Pumping Station, the West Ham and Bromley gasworks, chemical factories along the Channelsea, and soap works toward Bow Bridge.',
    pose: at([0, 15, 3], [-12, 4, 160], 62),
    audio: { file: 'boulevard.mp3', seconds: 124 },
    tide: [0, 1], // comes in while the recording plays: low water to high
    views: [
      [0, 184, -6], // south, down the Channelsea
      [36, 184, -6], // "built in a vast marsh ... tidal backwaters": turning right, past Bromley
      [60, 300, -3], // "this embankment": along the sewer, pumping station on the left, West Ham gasworks on the right
      [94, 300, -3],
      [101, 274, -1], // "the Abbey Mills Pumping Station"
      [103, 274, -1],
      [112, 201, -3], // Bromley gasworks
      [122, 180, -6], // and back to the river and its factories
    ],
    transcript: [
      "This reconstruction starts on top of the Northern Outfall Sewer, where it crosses the Channelsea River in West Ham around 1900. Built in the early 1860s as part of Joseph Bazalgette’s main drainage system for London, the sewer ran across these low marshes on a raised brick embankment higher than many of the neighbouring houses.",
      "In 1902, J.J. Terrett, a local socialist politician, wrote a pamphlet responding to a series of articles in The Times that critiqued Britain’s first labour municipal government in West Ham. To give readers geographical and social context for what the local council actually faced, Terrett explained that West Ham was “built in a vast marsh, a considerable portion of which is below high-water level, and is intersected by numerous tidal backwaters, on the banks of which factories of every description are erected.”",
      "The Times had attacked the labour municipal government for extravagant spending, and Terrett turned that criticism right back on this embankment. He sarcastically characterized the walkway built on top of the Northern Outfall Sewer as “West Ham’s ‘boulevard’” and asked why The Times did not “severely censure the extravagance involved in this outlay.” He went on to say that the newspaper had missed an opportunity to draw a picture of a “working man, rolling in ill-gotten gains ... recreating himself by promenading along this embankment with a gasworks on his right, a sewage pumping station on his left, two chemical works behind him, and a soap factory in front.”",
      "Looking around from this bridge, you can see the exact industrial landscape Terrett had in mind: the Abbey Mills Pumping Station, the West Ham and Bromley gasworks, chemical factories along the Channelsea, and soap works toward Bow Bridge. This was just one of the clusters of heavy industry that West Ham residents saw through their back windows or passed on their way to work. Smokestacks, gasometers, and polluted rivers were simply a fact of life.",
    ],
    picture: at([34, 20, 14], [-150, 6, -62], 62), arrival: 'coal' }, // the home page's picture; the one to hold on arrival
  { id: 'pumping', name: 'Abbey Mills', title: 'Abbey Mills and London’s Sewage',
    text: 'Just west of the Channelsea sits the Abbey Mills Pumping Station, built to lift sewage from London’s low-level sewers up into the Northern Outfall Sewer.',
    pose: at([-262, 24, 52], [-183, 14, -14]) },
  { id: 'mill', name: 'Abbey Mill', title: 'Abbey Mill and the Former Calico Grounds',
    text: 'Just north of the Northern Outfall Sewer crossing stands Abbey Mill, a corn mill that points back to an earlier phase of the Lower Lea’s history.',
    pose: at([14, 26, 6], [-42, 3, -62]) },
  { id: 'coal', name: 'The Channelsea', title: 'Coal on the Channelsea',
    text: 'Coal barges carried cheap fuel up Bow Creek and deep into the Channelsea and the back rivers, supplying any riverside factory they could reach.',
    pose: at([4, 26, -20], [-20, 0, 160], 60) },
  { id: 'three-mills', name: 'Three Mills', title: 'Three Mills and the Flood Marker',
    text: 'Watermills began the industrial alteration of the Lower Lea on a small scale by harnessing tidal energy during the early Middle Ages. A stone marker near the mills, not shown here, records the floods of 1897, 1904 and 1928.',
    pose: at([-655, 55, 520], [-535, 5, 400]) },
  { id: 'bromley', name: 'Bromley-by-Bow', title: 'Bromley-by-Bow Gasworks and Mill Meads',
    text: 'On the Ordnance Survey maps of the 1890s, the Bromley Gasworks was the largest addition to the Lower Lea. It was also the last significant industrial site constructed along the river, but it could not compete with the huge Beckton works on the Thames, where ships unloaded coal directly.',
    pose: at([-90, 78, 640], [-335, 4, 770]) },
  { id: 'abbey-lane', name: 'Abbey Lane', title: 'West Ham Gasworks and Abbey Lane',
    text: 'Right beside the West Ham Gasworks stand four pairs of semi-detached houses on Abbey Lane, numbers 116 to 130, built in 1865. They capture how closely housing and heavy industry grew together as West Ham expanded during the nineteenth century.',
    pose: at([-60, 38, -20], [-190, 4, -170]) },
  { id: 'soap', name: 'Bow Bridge', title: 'Bow Bridge and the East London Soap Works',
    text: 'By the 1890s, factories packed both sides of the river here and along Sugar House Lane: soap works, bone and chemical works, rice-starch factories, matchworks, timber sawmills, and iron foundries.',
    pose: at([-1085, 48, -125], [-1172, 2, -222], 62) },
  { id: 'city-mills', name: 'Stratford High Street', title: 'City Mills, Howards and Sons, and Stratford High Street',
    text: 'This corridor shows both the advantages and the hazards of building heavy industry across a braided wetland.',
    pose: at([-800, 85, -170], [-738, 0, -320]) },
  { id: 'back-rivers', name: 'Stratford Marsh', title: 'Stratford Marsh and the Back Rivers',
    text: 'North of Stratford High Street lies Stratford Marsh, crossed by the Channelsea, Waterworks, City Mill, and Pudding Mill Rivers.',
    pose: at([-930, 130, -260], [-1010, 0, -600], 62) },
  { id: 'railway', name: 'The northern streets', title: 'The Great Eastern Railway and the Northern Streets',
    text: 'Manufacturing in West Ham was older than the railway, which opened from Mile End through Stratford in 1839 and reached Shoreditch in 1840. The railway sped up the transformation of the valley.',
    pose: at([-690, 120, -560], [-560, 0, -860], 62) },
  { id: 'carpenters-road', name: 'Carpenters Road', title: 'Carpenters Road, Temple Mills, and the 2012 Olympic Park',
    text: 'At the northern edge of this landscape, around Carpenters Road and Temple Mills, the marshland served as West Ham’s periphery for brickyards, piggeries, and municipal waste.',
    pose: at([-680, 120, -900], [-860, 0, -1170], 62) },
];
