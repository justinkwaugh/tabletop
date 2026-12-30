<script lang="ts">
    import { Role } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { listed, titled } from '$lib/words/itemWords.js'
    import Rack from './Rack.svelte'
    import RodSupply from './RodSupply.svelte'

    const session = getGameSession()
    const { layout } = session
    const tiles = $derived(session.tilesToLay > 0 ? session.held : [])
    const people = $derived([
        ...(session.hasRole(Role.Reviewer) ? ['reviewer'] : []),
        ...(session.hasRole(Role.Agent) ? ['agent'] : [])
    ])
    const tileSize = $derived(Math.min(62, Math.floor((layout.fine ? 128 : 160) / tiles.length)))
</script>

<div
    class="network"
    class:fine={layout.fine}
    class:wide={session.aboard && session.hasRole(Role.Reviewer)}
>
    {#if tiles.length > 0}<Rack {tiles} size={tileSize} />{/if}
    <RodSupply size={tiles.length > 0 ? 'low' : 'large'} />
    {#if people.length > 0}<span class="reached">{titled(listed(people))} in reach</span>{/if}
</div>

<style>
    .network {
        display: grid;
        flex: 1 1 172px;
        gap: 4px;
        place-content: center;
        justify-items: center;
        max-width: 240px;
    }

    .fine {
        flex: none;
        width: 140px;
    }

    /* The reviewer and the ship both take its place once the player produces. */
    .wide {
        flex-basis: 332px;
        max-width: 490px;
    }

    .fine.wide {
        width: 298px;
    }

    .reached {
        font-size: 14px;
        line-height: 16px;
        text-align: center;
        color: var(--cn-quiet);
    }
</style>
