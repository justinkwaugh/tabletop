import { Color } from '@tabletop/common'
import book from '$lib/images/scholars/book.webp'
import candle from '$lib/images/scholars/candle.webp'
import claw from '$lib/images/scholars/claw.webp'
import mask from '$lib/images/scholars/mask.webp'
import moon from '$lib/images/scholars/moon.webp'
import mushroom from '$lib/images/scholars/mushroom.webp'

// The scholar who heads each guild's card. Yellow and purple are guilds of the first edition.
export const GuildScholars: Partial<Record<Color, string>> = {
    [Color.Red]: moon,
    [Color.Blue]: book,
    [Color.Black]: mask,
    [Color.White]: candle,
    [Color.Yellow]: mushroom,
    [Color.Purple]: claw
}
