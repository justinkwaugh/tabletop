<script lang="ts">
    import { isAloft, plain, tileOf, type Transporter } from '@tabletop/roads-and-boats'
    import { groundArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodArt } from '$lib/images/art.js'
    import { byWorth } from '$lib/model/worth.js'
    import { atTile, transporterWords } from '$lib/words/landWords.js'
    import Clock from '../ui/Clock.svelte'
    import Fleet from '../ui/Fleet.svelte'
    import Icon from '../ui/Icon.svelte'
    import { inView } from './inView.js'

    let {
        transporter,
        chosen,
        done = false,
        steps,
        goesBack = false,
        verb = 'Choose',
        onpress
    }: {
        transporter: Transporter
        chosen: boolean
        done?: boolean
        steps?: number
        goesBack?: boolean
        verb?: string
        onpress: () => void
    } = $props()

    const session = getGameSession()

    const isUnplayed = $derived(
        session.planning.unplayed?.transporterIds.has(transporter.id) === true
    )
    const tile = $derived(tileOf(transporter.place))
    const terrain = $derived(session.land.terrain(tile))
    const load = $derived(
        byWorth(plain(transporter.cargo)).flatMap(({ good, count }) =>
            Array.from({ length: count }, () => good)
        )
    )
</script>

<button
    type="button"
    class:done={done && !goesBack}
    aria-pressed={chosen}
    {@attach inView(chosen)}
    aria-label="{verb} the {transporterWords(transporter)} {atTile(
        session.gameState,
        session.land,
        tile
    )}{done ? ', done moving' : isAloft(transporter) ? ', in the air' : ''}{isUnplayed
        ? ', waits for others'
        : ''}{goesBack ? ', goes back too' : ''}"
    style:background-image="url({groundArt(terrain, session.land.isSea(tile))})"
    onclick={() => {
        session.map.seek()
        onpress()
    }}
>
    <Fleet kind={transporter.kind} fill={session.colorOf(transporter.playerId)} width={33} />
    <span class="load">
        {#each load as good, index (index)}<img src={goodArt(good)} alt="" />{/each}
    </span>
    {#if isUnplayed}<span class="clock"><Clock size={20} /></span>{/if}
    {#if goesBack}<span class="mark back"><Icon name="restart" size={13} weight={3.6} /></span>
    {:else if done}<span class="mark"><Icon name="check" size={12} weight={4.4} /></span>
    {:else if isAloft(transporter)}<span class="mark"
            ><Icon name="up" size={12} weight={4.4} /></span
        >
    {:else if steps !== undefined}<span class="mark">{steps}</span>{/if}
</button>

<style>
    button {
        position: relative;
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        width: 47px;
        height: 47px;
        padding-bottom: 2px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        background-size: 176px 100px;
        background-position: 40% 60%;
        touch-action: manipulation;
    }

    button[aria-pressed='true'] {
        outline: 3px solid var(--rb-ink);
        box-shadow: inset 0 0 0 2.5px #fff;
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: 1px;
    }

    .done {
        opacity: 0.6;
    }

    .done[aria-pressed='true'] {
        opacity: 1;
    }

    .load {
        display: flex;
        gap: 1px;
        height: 10px;
    }

    img {
        width: 9px;
        height: 9px;
        border: 1px solid var(--rb-ink);
        background: #fff;
    }

    .load img:nth-child(n + 5) {
        display: none;
    }

    .clock {
        position: absolute;
        top: -5px;
        left: -5px;
        display: flex;
    }

    .mark {
        position: absolute;
        top: -5px;
        right: -5px;
        display: grid;
        place-items: center;
        min-width: 19px;
        height: 19px;
        border: 2px solid var(--rb-ink);
        border-radius: 50%;
        font: 900 13px/1 var(--rb-cut);
        background: var(--rb-paper);
    }

    .back {
        min-width: 23px;
        height: 23px;
        color: var(--rb-paper);
        background: var(--rb-ink);
    }
</style>
