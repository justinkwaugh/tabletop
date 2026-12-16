<script lang="ts">
    import { milestoneDefinition } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import { milestoneFill } from '$lib/utils/milestoneNews.js'
    import { modal } from '$lib/utils/modal.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const id = $derived(session.shownMilestone)
    const milestone = $derived(id ? milestoneDefinition(id) : undefined)
    const holders = $derived(
        id
            ? gameState.players
                  .filter((player) => player.has(id))
                  .map((player) => ({
                      playerId: player.playerId,
                      name: session.nameOf(player.playerId),
                      logo: session.chain(player.playerId).art.logo
                  }))
            : []
    )
    const standing = $derived.by(() => {
        if (!id) return undefined
        const open = gameState.milestoneOpen(id)
        if (holders.length === 0) {
            return open
                ? 'No chain has reached it yet. It goes to every chain that reaches it in the turn it is first reached.'
                : 'No chain can reach it any more.'
        }
        if (holders.length === gameState.players.length) return undefined
        return open ? 'Others can still reach it this turn.' : 'No one else can reach it now.'
    })

    function close() {
        session.shownMilestone = undefined
    }
</script>

{#if id && milestone}
    <dialog
        class="detail"
        aria-label={milestone.name}
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="fc-sheet">
            <header>
                <h2>Milestone</h2>
                <button type="button" class="fc-button quiet" onclick={close}>Close</button>
            </header>
            <div class="body">
                <div class="card" style:background={milestoneFill(id)}>
                    <b class="fc-caps">{milestone.name}</b>
                    <p>{milestone.effect}</p>
                    <img src={MILESTONE_ART[id]} alt="" draggable="false" />
                </div>
                <div class="text">
                    {#if holders.length > 0}
                        <h3 class="fc-label">Reached by</h3>
                        <ul>
                            {#each holders as holder (holder.playerId)}
                                <li>
                                    <img src={holder.logo} alt="" draggable="false" />
                                    {holder.name}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                    {#if standing}<p class="standing">{standing}</p>{/if}
                </div>
            </div>
        </div>
    </dialog>
{/if}

<style>
    .detail {
        width: min(94vw, 520px);
    }
    .body {
        display: flex;
        gap: 16px;
        align-items: flex-start;
    }
    .card {
        position: relative;
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 10px;
        width: 220px;
        min-height: 236px;
        padding: 14px 14px 78px;
        border: 2px solid var(--fc-ink);
        border-radius: 12px;
        color: var(--fc-ink);
        text-align: center;
    }
    .card b {
        font-size: 22px;
        line-height: 1.02;
        text-transform: uppercase;
        text-wrap: balance;
    }
    .card p {
        margin: 0;
        font-size: 16px;
        line-height: 1.25;
        text-wrap: balance;
    }
    .card img {
        position: absolute;
        right: 8px;
        bottom: 8px;
        width: 86px;
        max-height: 68px;
        object-fit: contain;
        object-position: right bottom;
    }
    .text {
        flex: 1;
        min-width: 0;
    }
    h3 {
        margin: 0 0 7px;
    }
    ul {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0 0 12px;
        padding: 0;
        list-style: none;
        font-size: 15px;
        font-weight: 600;
    }
    li {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    li img {
        width: 28px;
        height: 28px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .standing {
        margin: 0;
        font-size: 15px;
        line-height: 1.35;
    }
    @media (max-width: 520px) {
        .body {
            flex-direction: column;
            align-items: center;
        }
        .text {
            align-self: stretch;
        }
    }
</style>
