// Every sheet of looks the board draws pieces from. A flat lies at one of four quarter turns
// on screen, a wall stands at one of two diagonals (it looks the same half a turn round), and a
// capstone is turned, so one angle serves. Each sheet has several grains, chosen per piece by its
// id, so neighbouring pieces seldom share one.

// Pixels per board unit: 2.5 times the board's largest fit (maxFitScale in GameTable).
export const LOOK_SCALE = 4

export const VIEWS = { tilted: 0.75, flat: 1 }
// Seen straight down, stacks stand flattened, and pieces cast shadows this fraction as long, as
// under a steeper lamp (src/lib/board/geometry.ts FLAT_SHADOW), their blur narrowed with them:
// FLAT_SHARPEN times the lamp's own sharpness (scripts/looks/pieceLight.mjs SHADOW).
export const FLAT_SHADOW = 0.06
export const FLAT_SHARPEN = 2.5
// The board turned 45 degrees on the table, seen from the near side only: each flat stone turned
// the extra eighth. A wall stands along a side of its square there rather than across it, so it
// faces the viewer as in the square view and uses the same looks.
export const DIAGONAL = { name: 'tilted45', tilt: 0.75, turn: Math.PI / 4 }

export const QUARTERS = [0, 1, 2, 3].map((turn) => (turn * Math.PI) / 2)
export const DIAGONALS = [Math.PI / 4, (3 * Math.PI) / 4]
const WOOD = { white: 'maple', black: 'walnut' }
const SHAPE = {
    shaped: { white: 'trapezoid', black: 'd' },
    square: { white: 'square', black: 'square' }
}

function seeds(count, salt) {
    return Array.from({ length: count }, (_, index) => 1 + index * 7 + salt * 101)
}

export const LOOK_CATALOGUE = Object.entries(VIEWS).flatMap(([view, tilt]) => [
    ...['shaped', 'square'].flatMap((set) =>
        ['white', 'black'].flatMap((color, colorIndex) => [
            {
                name: `${view}-${set}-${color}-flat`,
                tilt,
                spec: { wood: WOOD[color], shape: SHAPE[set][color], kind: 'flat' },
                angles: QUARTERS,
                seeds: seeds(6, colorIndex)
            },
            {
                name: `${view}-${set}-${color}-wall`,
                tilt,
                spec: { wood: WOOD[color], shape: SHAPE[set][color], kind: 'wall' },
                angles: DIAGONALS,
                seeds: seeds(3, colorIndex + 2)
            }
        ])
    ),
    ...(view === 'tilted'
        ? ['shaped', 'square'].flatMap((set) =>
              ['white', 'black'].flatMap((color, colorIndex) => [
                  {
                      name: `${DIAGONAL.name}-${set}-${color}-flat`,
                      tilt: DIAGONAL.tilt,
                      spec: { wood: WOOD[color], shape: SHAPE[set][color], kind: 'flat' },
                      angles: QUARTERS.map((angle) => angle + DIAGONAL.turn),
                      seeds: seeds(6, colorIndex)
                  }
              ])
          )
        : []),
    ...['white', 'black'].map((color, colorIndex) => ({
        name: `${view}-capstone-${color}`,
        tilt,
        spec: { wood: WOOD[color], kind: 'capstone' },
        angles: [0],
        seeds: seeds(3, colorIndex + 4)
    }))
])

// Every shadow the board draws under a piece, one sheet per view: a row per shape and stance, a
// column per angle as in the looks (colour and grain cast the same shadow).
export const SHADOW_SCALE = 2
export const SHADOW_ROWS = [
    { name: 'trapezoid-flat', spec: { shape: 'trapezoid', kind: 'flat' }, angles: QUARTERS },
    { name: 'trapezoid-wall', spec: { shape: 'trapezoid', kind: 'wall' }, angles: DIAGONALS },
    { name: 'd-flat', spec: { shape: 'd', kind: 'flat' }, angles: QUARTERS },
    { name: 'd-wall', spec: { shape: 'd', kind: 'wall' }, angles: DIAGONALS },
    { name: 'square-flat', spec: { shape: 'square', kind: 'flat' }, angles: QUARTERS },
    { name: 'square-wall', spec: { shape: 'square', kind: 'wall' }, angles: DIAGONALS },
    { name: 'capstone', spec: { kind: 'capstone' }, angles: [0] }
]
