// Written by scripts/render-looks.mjs: the board's pictures, by name.
import boardFace from '../images/looks/board-face.webp'
import boardShade from '../images/looks/board-shade.webp'
import boardShadeFlat from '../images/looks/board-shade-flat.webp'
import boardShadow from '../images/looks/board-shadow.webp'
import boardTop0 from '../images/looks/board-top-0.webp'
import boardTop0Flat from '../images/looks/board-top-0-flat.webp'
import boardTop1 from '../images/looks/board-top-1.webp'
import boardTop1Flat from '../images/looks/board-top-1-flat.webp'
import boardWall from '../images/looks/board-wall.webp'

export const LOOK_URLS: Record<string, string> = {
    'board-face': boardFace,
    'board-shade': boardShade,
    'board-shade-flat': boardShadeFlat,
    'board-shadow': boardShadow,
    'board-top-0': boardTop0,
    'board-top-0-flat': boardTop0Flat,
    'board-top-1': boardTop1,
    'board-top-1-flat': boardTop1Flat,
    'board-wall': boardWall
}
