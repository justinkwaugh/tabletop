<script lang="ts">
    import { REGION_NAMES, SPECIAL_ACTION_NAMES, connectionName } from '@tabletop/pax-pamir'
    import { REGIME_NAMES } from '@tabletop/pax-pamir'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modeArt } from '$lib/utils/art.js'
    import { UNIT_NAMES } from '$lib/utils/cardText.js'
    import type { StoryRow } from '$lib/utils/describe.js'
    import BadalToken from '../pieces/BadalToken.svelte'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'
    import Piece from '../pieces/Piece.svelte'
    import RegionMark from '../pieces/RegionMark.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from './CardName.svelte'

    // `live` lets a card's name open its sheet, where the row is not a button itself.
    let { row, live = false }: { row: StoryRow; live?: boolean } = $props()

    const MOST_PICTURED = 3

    const session = getGameSession()
</script>

{#each row as part, index (index)}{#if typeof part === 'string'}{part}{:else if 'card' in part}<CardName
            cardId={part.card}
            {live}
        />{:else if 'player' in part}<b
            >{session.nameOf(part.player)}{part.possessive ? '’s' : ''}</b
        >{:else if 'rupees' in part}<Rupees
            count={part.rupees}
            size={15}
        />{:else if 'badal' in part}<span class="units"
            ><BadalToken size={15} />&nbsp;{part.badal === 1
                ? 'a Badal token'
                : `${part.badal} Badal tokens`}</span
        >{:else if 'empire' in part && !('units' in part)}<EmpireFlag
            empire={part.empire}
            size={13}
            named
        />{:else if 'influence' in part}<EmpireFlag
            empire={part.influence}
            size={13}
            named
            adjective
        />&nbsp;{part.of ?? 'influence'}{:else if 'region' in part}<span class="region"
            ><RegionMark region={part.region} size={13} /> {REGION_NAMES[part.region]}</span
        >{:else if 'road' in part}<span class="region">{connectionName(part.road)}</span
        >{:else if 'units' in part}<span class="units"
            >{#if part.count > MOST_PICTURED}<b>{part.count}</b
                >{/if}{#each { length: part.count > MOST_PICTURED ? 1 : part.count }, piece (piece)}<Piece
                    unit={part.units}
                    playerId={part.playerId}
                    empire={part.empire}
                    size={17}
                />{/each}
            {part.count === 1 ? UNIT_NAMES[part.units].one : UNIT_NAMES[part.units].many}</span
        >{:else if 'mode' in part}<span class="region"
            ><img src={modeArt(part.mode)} alt="" /> {REGIME_NAMES[part.mode]}</span
        >{:else if 'called' in part}<CalledGameDescription
            action={part.called}
        />{:else if 'action' in part}<b>{SPECIAL_ACTION_NAMES[part.action]}</b>{/if}{/each}

<style>
    .region,
    .units {
        white-space: nowrap;
    }
    img {
        display: inline-block;
        width: 15px;
        height: 15px;
        vertical-align: -0.18em;
    }
</style>
