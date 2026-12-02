import { Discipline } from '@tabletop/bridges-of-shangri-la'
import book from '$lib/images/icons/book.webp'
import candle from '$lib/images/icons/candle.webp'
import claw from '$lib/images/icons/claw.webp'
import eye from '$lib/images/icons/eye.webp'
import mask from '$lib/images/icons/mask.webp'
import moon from '$lib/images/icons/moon.webp'
import mushroom from '$lib/images/icons/mushroom.webp'

export type IconArt = { url: string; width: number; height: number }

// Sized on a token whose face has a radius of 28.
export const ScholarIcons: Record<Discipline, IconArt> = {
    [Discipline.Book]: { url: book, width: 42, height: 24.3 },
    [Discipline.Candle]: { url: candle, width: 23, height: 39.1 },
    [Discipline.Claw]: { url: claw, width: 29, height: 35.9 },
    [Discipline.Eye]: { url: eye, width: 34, height: 33.0 },
    [Discipline.Mask]: { url: mask, width: 35, height: 31.4 },
    [Discipline.Moon]: { url: moon, width: 34, height: 32.9 },
    [Discipline.Mushroom]: { url: mushroom, width: 41, height: 34.4 }
}
