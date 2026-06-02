// A deterministic sample plan used when no API key is set, so the full pipeline
// (extract -> normalise -> file -> 3D viewer) works offline. A small two-storey
// house: a ground floor and an upper floor. Dimensions in millimetres.

export function mockSpec() {
  const T = 150; // wall thickness
  const W = 8000;
  const D = 6000;
  const wall = (x1, y1, x2, y2, height = 2700) => ({ x1, y1, x2, y2, thickness: T, height });

  const ground = {
    name: 'Ground Floor',
    floorHeight: 2900,
    walls: [
      wall(0, 0, W, 0),
      wall(W, 0, W, D),
      wall(W, D, 0, D),
      wall(0, D, 0, 0),
      wall(4800, 0, 4800, D), // hallway / living split
      wall(0, 2200, 1800, 2200), // utility
      wall(1800, 0, 1800, 2200),
    ],
    doors: [
      { x: 4800, y: 1500, width: 900 },
      { x: 1800, y: 1100, width: 800 },
      { x: 400, y: 0, width: 1000 },
    ],
    windows: [
      { x: 2400, y: 6000, width: 1500 },
      { x: 6400, y: 6000, width: 1200 },
      { x: 8000, y: 3000, width: 1200 },
    ],
    rooms: [
      { name: 'Living / Kitchen', points: [[1800, 0], [4800, 0], [4800, 6000], [0, 6000], [0, 2200], [1800, 2200]] },
      { name: 'Utility', points: [[0, 0], [1800, 0], [1800, 2200], [0, 2200]] },
      { name: 'Hall', points: [[4800, 0], [8000, 0], [8000, 6000], [4800, 6000]] },
    ],
  };

  const upper = {
    name: 'Upper Floor',
    floorHeight: 2700,
    walls: [
      wall(0, 0, W, 0),
      wall(W, 0, W, D),
      wall(W, D, 0, D),
      wall(0, D, 0, 0),
      wall(4000, 0, 4000, D), // bedroom split
      wall(4000, 3000, W, 3000), // two bedrooms on the right
      wall(0, 3000, 2200, 3000), // bathroom
    ],
    doors: [
      { x: 4000, y: 1500, width: 900 },
      { x: 4000, y: 4500, width: 900 },
      { x: 1500, y: 3000, width: 800 },
    ],
    windows: [
      { x: 2000, y: 6000, width: 1500 },
      { x: 6000, y: 6000, width: 1200 },
      { x: 8000, y: 1500, width: 1200 },
      { x: 8000, y: 4500, width: 1200 },
    ],
    rooms: [
      { name: 'Master Bedroom', points: [[0, 0], [4000, 0], [4000, 6000], [0, 6000], [0, 3000], [2200, 3000]] },
      { name: 'Bathroom', points: [[0, 3000], [2200, 3000], [2200, 6000], [0, 6000]] },
      { name: 'Bedroom 2', points: [[4000, 0], [8000, 0], [8000, 3000], [4000, 3000]] },
      { name: 'Bedroom 3', points: [[4000, 3000], [8000, 3000], [8000, 6000], [4000, 6000]] },
    ],
  };

  return {
    units: 'mm',
    buildingType: 'residential',
    summary: 'A sample two-storey home, about 8.0m by 6.0m. Add your own plan to model it.',
    levels: [ground, upper],
  };
}
