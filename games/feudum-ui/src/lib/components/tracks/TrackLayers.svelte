<script lang="ts">
    import type { Color } from '@tabletop/common'
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import { PlainChrome, dimmedWithRest, type BoardChrome } from '$lib/model/boardChrome.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import RegionStacks from './RegionStacks.svelte'
    import VoyageService from './VoyageService.svelte'
    import WineBarrels from './WineBarrels.svelte'

    let {
        state,
        paintOf,
        colourOf,
        chrome = PlainChrome
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        colourOf: (playerId: string) => Color
        chrome?: BoardChrome
    } = $props()
</script>

<RegionStacks {state} {chrome} />
<VoyageService {state} {paintOf} {chrome} />
<WineBarrels {state} {paintOf} {colourOf} dim={dimmedWithRest(chrome)} />
