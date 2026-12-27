<script lang="ts">
    import { TRANSPORTER_NAMES } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fleet from '../ui/Fleet.svelte'
    import Ground from './Ground.svelte'

    // The land changes under the player's pieces: into sea, or the sea into desert.
    const session = getGameSession()
    const { flood, drought } = session

    const fill = $derived(session.colorOf(session.me?.playerId))
</script>

<Ground label={drought.open ? 'The sea dries up' : 'The flood'}>
    <div class="news">
        {#if drought.open}
            <p>
                A boat on land goes nowhere, but it still holds goods and you can build from it. The
                load of a boat you give up stays on the ground.
            </p>
        {:else}
            {#each flood.lost as { id, kind } (id)}
                <p class="lost">
                    <Fleet {kind} {fill} width={36} /> The {TRANSPORTER_NAMES[kind]} has no way out.
                </p>
            {/each}
            <p>
                Goods left on the old pastures are lost.{#if flood.canSwapGoods && flood.canSaveGoods.length === 0}{' '}Your
                    transporters there are full: unload something to save something else.{/if}
            </p>
        {/if}
    </div>
</Ground>

<style>
    .news {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 7px;
        padding: 11px 13px;
        font-size: 16px;
        font-weight: 500;
        line-height: 1.2;
    }

    p {
        margin: 0;
    }

    .lost {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
    }
</style>
