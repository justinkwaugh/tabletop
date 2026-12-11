import { Color } from '@tabletop/common'

// The pictures on the players' ownership markers, redrawn after those on the second edition
// (2025) markers. Each is drawn in a 0..100 box as white figures outlined in ink:
// - body: closed shapes, filled white;
// - limbs: open lines of the given width, white;
// - ink: thin detail lines drawn over the white;
// - solid: shapes filled with ink.
export type MarkerPicture = {
    body: string[]
    limbs: [string, number][]
    ink: string
    solid: string
}

// A cuneiform wedge: a triangular head at (x, y) and its tail, turned by angle degrees (0 is
// head on top, tail down; -90 is head left, tail right).
function wedge(x: number, y: number, angle: number, s = 4): string {
    const pts: [number, number][] = [
        [-s, 0],
        [s, 0],
        [0.32 * s, 1.1 * s],
        [0.22 * s, 3 * s],
        [-0.22 * s, 3 * s],
        [-0.32 * s, 1.1 * s]
    ]
    const a = (angle * Math.PI) / 180,
        c = Math.cos(a),
        n = Math.sin(a)
    return (
        'M' +
        pts
            .map(
                ([px, py]) =>
                    `${(x + px * c - py * n).toFixed(1)},${(y + px * n + py * c).toFixed(1)}`
            )
            .join(' L') +
        ' Z'
    )
}
const wedges = (list: [number, number, number, number][]): string =>
    list.map(([x, y, a, s]) => wedge(x, y, a, s)).join(' ')

const PICTURES: Record<string, MarkerPicture> = {
    king: {
        body: [
            'M52,62 L78,62 L78,90 L52,90 Z',
            'M47,30 C44,40 44,50 47,58 L31,60 C28,70 27,80 28,88 L52,90 L53,62 L65,62 C67,52 68,42 66,36 C64,31 60,29 55,29 Z',
            'M50,33 L30,40 L31,47 L51,43 Z',
            'M48,18 C48,12 52,9 56,9 L58,4 L61,10 C63,13 63,18 62,22 C62,27 58,30 54,30 C50,30 47,26 48,18 Z',
            'M12,17 L26,17 C25,22 22,25 20,26 C17,25 13,22 12,17 Z',
            'M16,84 L24,84 L23,90 L17,90 Z'
        ],
        limbs: [
            ['M20,26 L20,86', 3.5],
            ['M24,44 m-6,0 a6,6 0 1 0 12,0 a6,6 0 1 0 -12,0', 3]
        ],
        ink: 'M58,66 L72,66 L72,86 L58,86 Z M48,40 L65,50 M46,49 L64,58 M32,68 L52,66 M30,76 L52,74 M29,83 L52,82 M48,17 L62,15 M52,20 L54,21',
        solid: 'M49,24 L47,32 L54,30 Z'
    },
    dog: {
        body: [
            'M24,44 C34,40 58,40 70,42 C77,44 77,56 70,58 C58,61 34,61 26,58 C19,55 19,47 24,44 Z',
            'M64,46 L71,35 C73,31 77,29 82,30 L90,33 C93,35 91,38 87,38 L81,38 L76,54 Z'
        ],
        limbs: [
            ['M24,47 C16,40 14,28 15,17 C15,12 19,10 23,13', 4.5],
            ['M75,32 L72,24', 4.5],
            ['M80,31 L81,23', 4.5],
            ['M30,56 L27,71 L31,86 L36,87', 5],
            ['M39,57 L39,86 L44,87', 5],
            ['M62,57 L59,86 L64,87', 5],
            ['M69,55 L73,70 L74,86 L79,87', 5]
        ],
        ink: 'M84,33 L85,33',
        solid: ''
    },
    head: {
        body: [
            'M33,82 m-11,0 a11,10 0 1 0 22,0 a11,10 0 1 0 -22,0',
            'M34,44 L60,44 C62,48 66,52 71,56 L65,58 L66,62 L62,64 C62,75 63,86 61,97 C54,89 46,82 40,74 C35,66 33,56 34,44 Z',
            'M33,44 C32,34 35,26 33,18 C32,12 32,8 35,5 C41,10 47,22 51,30 C54,35 57,39 60,44 Z'
        ],
        limbs: [],
        ink: 'M33,40 L59,40 M33,82 m0,-5 a5,5 0 1 1 -5,5 a3,3 0 1 1 3,3 M51,48 L59,48 M65,59 C61,63 56,63 51,61 M58,66 C56,74 58,82 57,90 M52,66 C50,72 52,78 50,84 M46,66 C44,70 46,74 44,78 M44,50 C40,50 40,57 44,57',
        solid: 'M53,51 L59,50 L57,53 Z'
    },
    goddess: {
        body: [
            'M43,38 L22,56 L28,60 L42,54 Z',
            'M57,38 L78,56 L72,60 L58,54 Z',
            'M44,32 L56,32 L58,50 L65,76 L35,76 L42,50 Z',
            'M43,76 L57,76 L56,92 L61,96 L39,96 L44,92 Z',
            'M43,20 L45,9 L55,9 L57,20 Z',
            'M50,27 m-6,0 a6,7 0 1 0 12,0 a6,7 0 1 0 -12,0',
            'M33,17 m-4,0 a4,4 0 1 0 8,0 a4,4 0 1 0 -8,0',
            'M67,17 m-4,0 a4,4 0 1 0 8,0 a4,4 0 1 0 -8,0'
        ],
        limbs: [
            ['M45,36 L36,32 L34,22', 3.5],
            ['M55,36 L64,32 L66,22', 3.5]
        ],
        ink: 'M45,13 L55,13 M44,17 L56,17 M50,76 L50,94 M28,54 L41,46 M72,54 L59,46 M30,58 L42,51 M70,58 L58,51',
        solid: 'M47,26 L49,26 M51,26 L53,26'
    },
    tablet: {
        body: ['M13,11 C40,7 70,9 88,11 C92,30 92,70 88,90 C60,94 36,93 13,90 C9,70 9,30 13,11 Z'],
        limbs: [],
        ink: 'M12,32 C40,30 64,32 90,31 M11,52 C40,50 64,53 91,51 M12,72 C40,71 64,73 90,72',
        solid:
            'M24,22 m-7,0 a7,6 0 1 0 14,0 a7,6 0 1 0 -14,0 ' +
            wedges([
                [42, 15, -30, 3.6],
                [55, 15, 0, 3.6],
                [64, 15, 0, 3.6],
                [75, 15, -45, 3.6],
                [82, 16, 0, 3.6],
                [20, 36, 0, 3.6],
                [29, 36, 0, 3.6],
                [38, 36, 0, 3.6],
                [48, 38, -90, 3.6],
                [62, 36, 0, 3.6],
                [72, 37, -45, 3.6],
                [81, 36, 0, 3.6],
                [18, 58, -90, 3.6],
                [32, 56, 0, 3.6],
                [44, 57, -45, 3.6],
                [56, 56, 0, 3.6],
                [66, 56, 0, 3.6],
                [78, 57, -90, 3.6],
                [20, 78, -90, 3.6],
                [36, 77, 0, 3.6],
                [46, 77, 0, 3.6],
                [58, 79, -90, 3.6],
                [74, 77, 0, 3.6],
                [82, 77, 0, 3.6]
            ])
    },
    chariot: {
        body: [
            'M20,47 C28,43 46,43 52,47 C56,51 55,59 49,62 L25,62 C19,60 17,52 20,47 Z',
            'M20,50 L13,35 C11,31 7,31 5,35 L3,42 L9,43 L14,47 L25,55 Z',
            'M72,52 L91,52 L91,66 L75,66 Z',
            'M77,44 L85,44 L87,52 L75,52 Z',
            'M81,40 m-4,0 a4,4.5 0 1 0 8,0 a4,4.5 0 1 0 -8,0',
            'M69,22 L82,13 L95,22 Z',
            'M83,75 m-13,0 a13,13 0 1 0 26,0 a13,13 0 1 0 -26,0'
        ],
        limbs: [
            ['M51,49 C55,54 56,60 55,66', 3.5],
            ['M24,59 L19,73 L13,86', 3.5],
            ['M29,61 L31,86', 3.5],
            ['M44,61 L42,74 L47,86', 3.5],
            ['M49,59 L55,72 L53,86', 3.5],
            ['M50,53 L74,60', 2.5],
            ['M82,22 L82,36', 2]
        ],
        ink: 'M76,47 L10,38 M83,64 L83,86 M72,75 L94,75 M75,67 L91,83 M91,67 L75,83 M14,36 L22,46',
        solid: 'M83,75 m-3,0 a3,3 0 1 0 6,0 a3,3 0 1 0 -6,0 M6,37 L8,37 L7,39 Z'
    },
    signpost: {
        body: [
            'M46,8 L54,9 L55,90 L45,90 Z',
            'M12,24 L86,20 L89,33 L14,37 Z',
            'M15,40 L85,38 L87,52 L17,54 Z',
            'M38,90 C38,84 46,84 49,86 L50,94 L38,94 Z',
            'M52,92 C52,86 60,85 63,88 L64,94 L52,94 Z'
        ],
        limbs: [],
        ink: 'M14,30 L87,26 M17,47 L86,45 M50,12 L51,88',
        solid: wedges([
            [24, 25, 0, 2.8],
            [33, 25, -90, 2.8],
            [45, 23, 0, 2.8],
            [62, 23, 0, 2.8],
            [72, 22, -45, 2.8],
            [26, 42, 0, 2.8],
            [36, 42, 0, 2.8],
            [60, 41, -90, 2.8],
            [72, 41, 0, 2.8],
            [80, 41, 0, 2.8]
        ])
    }
}

// Each seat's picture, matched to the seat colour nearest the printed marker's.
export const SEAT_PICTURE: Partial<Record<Color, MarkerPicture>> = {
    [Color.Yellow]: PICTURES.tablet,
    [Color.Pink]: PICTURES.head,
    [Color.Blue]: PICTURES.chariot,
    [Color.Gray]: PICTURES.goddess,
    [Color.White]: PICTURES.dog,
    [Color.Green]: PICTURES.king
}

// The back of every marker, shown on sold land.
export const BACK_PICTURE: MarkerPicture = PICTURES.signpost
