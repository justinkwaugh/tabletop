<script lang="ts">
    import { startingClocks } from '@tabletop/horseless-carriage'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The time card: an hour is punched out for every clock used. When it is full, the year in
    // progress is the last.
    const session = getGameSession()
    const all = $derived(startingClocks(session.gameState.players.length))
    const left = $derived(
        session.gameState.timecard.flipped ? 0 : session.gameState.timecard.clocks
    )
    const hours = $derived(Array.from({ length: all }, (_unused, index) => all - index))
</script>

<div class="card" style:--across={Math.ceil(all / (session.compact ? 3 : 2))}>
    {#each hours as hour (hour)}
        <span class:now={hour === left}
            >{#if hour > left}<i></i>{:else}{hour}{/if}</span
        >
    {/each}
</div>

<style>
    .card {
        display: grid;
        flex: none;
        grid-template-columns: repeat(var(--across), 34px);
        grid-auto-rows: 39px;
        gap: 1.5px;
        padding: 1.5px;
        color: var(--hc-ink);
        background: var(--hc-ink);
    }

    span {
        display: grid;
        place-items: center;
        font-family: var(--hc-display);
        font-size: 14.5px;
        background: var(--hc-cream);
    }

    i {
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--hc-belt);
    }

    .now {
        background: var(--hc-gold);
    }

    @container game (width < 780px) {
        .card {
            grid-template-columns: repeat(var(--across), 25px);
            grid-auto-rows: 25px;
        }

        span {
            font-size: 12px;
        }

        i {
            width: 13px;
            height: 13px;
        }
    }
</style>
