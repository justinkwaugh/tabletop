// Where each card's square tile is cut from its art (board drawn with square tiles), set by eye
// on the library's /crop page, which writes this file.
// How far the art is blown up, the same for every card: at 1 the inside of its black frame
// (board/squareCut.ts) is as wide as the tile.
export const SQUARE_ZOOM = 1
// The tile's centre, as a fraction of the art's height from its top, by card id: a lower number
// shows more of the top.
export const SQUARE_FOCUS: readonly number[] = [
    // Major arcana, 0 to XXI
    0.346, 0.444, 0.362, 0.337, 0.331, 0.35, 0.67, 0.337, 0.495, 0.339, 0.57, 0.461, 0.65, 0.334,
    0.341, 0.324, 0.335, 0.533, 0.388, 0.326, 0.325, 0.452,
    // Cups, ace to king
    0.399, 0.344, 0.333, 0.668, 0.708, 0.679, 0.338, 0.699, 0.421, 0.343, 0.4, 0.337, 0.485, 0.4,
    // Coins, ace to king
    0.427, 0.437, 0.347, 0.646, 0.292, 0.327, 0.466, 0.708, 0.708, 0.567, 0.364, 0.375, 0.395,
    0.412,
    // Swords, ace to king
    0.292, 0.349, 0.338, 0.551, 0.544, 0.613, 0.478, 0.501, 0.596, 0.708, 0.292, 0.361, 0.508,
    0.304,
    // Rods, ace to king
    0.52, 0.343, 0.379, 0.582, 0.536, 0.506, 0.544, 0.502, 0.364, 0.484, 0.348, 0.329, 0.292, 0.356
]
// The tile's centre, as a fraction of the art's width from its left, by card id.
export const SQUARE_ACROSS: readonly number[] = [
    // Major arcana, 0 to XXI
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    0.5, 0.5, 0.5,
    // Cups, ace to king
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    // Coins, ace to king
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    // Swords, ace to king
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    // Rods, ace to king
    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5
]
