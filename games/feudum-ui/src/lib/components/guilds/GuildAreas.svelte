<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { GuildIds, type HydratedFeudumGameState } from '@tabletop/feudum'
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import { guildStandOf, InPlace, type GuildSlide } from '$lib/model/guildSlide.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { westGuild, type GuildStand } from '$lib/utils/boardGeometry.js'
    import BoardGuildArea from './BoardGuildArea.svelte'

    /** R-1.2.3 */
    let {
        state,
        paintOf,
        colourPaintOf,
        nameOf,
        waiting = true,
        chrome = PlainChrome,
        slide = InPlace
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        colourPaintOf: (colour: Color) => SeatPaint
        nameOf: (playerId: string) => string
        waiting?: boolean
        chrome?: BoardChrome
        slide?: GuildSlide
    } = $props()

    function transformOf({ x, y, size }: GuildStand): string | undefined {
        if (size !== 1) {
            return `translate(${x} ${y}) scale(${size})`
        }
        return x === 0 && y === 0 ? undefined : `translate(${x} ${y})`
    }

    const Sides = [GuildIds.filter(westGuild), GuildIds.filter((guild) => !westGuild(guild))]
</script>

<!-- The attribute, not a style: Firefox leaves an SVG matrix's offset out of CSS zoom. -->
{#each Sides as guilds (guilds[0])}
    <g transform={transformOf(guildStandOf(slide, guilds[0]))} data-guild-column>
        {#each guilds as guild (guild)}
            <BoardGuildArea {guild} {state} {paintOf} {colourPaintOf} {nameOf} {waiting} {chrome} />
        {/each}
    </g>
{/each}
