<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { Vehicle } from '@tabletop/horseless-carriage'
    import { ground, tokens } from '$lib/images/files.js'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { YEAR_STEPS } from '$lib/words/yearSteps.js'
    import UndoRedo from './UndoRedo.svelte'

    // Whose turn it is, how far the year has come, and the way back.
    const session = getGameSession()

    const others = $derived(session.gameState.activePlayerIds)
    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (session.gameState.result) return 'End of game'
        if (session.acting) return 'Your turn'
        if (others.length === 1) return undefined
        return session.compact ? 'Waiting' : 'Waiting for others'
    })

    const { clocks } = $derived(session.gameState.timecard)
    const { isLastYear } = $derived(session.gameState)
    const isOver = $derived(session.gameState.result !== undefined)
    const now = $derived.by(() => {
        if (isOver) return YEAR_STEPS.length
        const shown = session.interludes.current?.step
        return YEAR_STEPS.findIndex(({ name, state }) =>
            shown ? name === shown : state === session.machineState
        )
    })
</script>

<section class="rail">
    <img class="logo" src={ground.logo} alt="Horseless Carriage" width="103" height="42" />
    <div class="who">
        <h1 class:named={title === undefined}>
            {#if title}{title}{:else}<PlayerName
                    playerId={others[0]}
                    possessive
                    capitalization="none"
                    additionalClasses="name"
                /> turn{/if}
        </h1>
        <span class="year">
            {session.year === 0 ? 'Setup' : `Year ${session.year}`}
            {#if session.compact && session.year > 0}{@render card()}{/if}
        </span>
    </div>
    {#if session.year > 0}
        <ol aria-label="The steps of a year">
            {#each YEAR_STEPS as { name }, index (name)}
                <li
                    class:done={index < now}
                    class:now={index === now}
                    aria-current={index === now ? 'step' : undefined}
                    title={name}
                >
                    {#if index === now}
                        <svg viewBox="2 24 96 51" aria-hidden="true"
                            ><path d={VEHICLE_SHAPES[Vehicle.Truck]}></path></svg
                        >
                    {/if}
                    <span>{name}</span>
                </li>
            {/each}
        </ol>
        {#if !session.compact}{@render card()}{/if}
    {:else}<span class="gap"></span>{/if}
    <div class="keys">
        <UndoRedo />
        <button
            type="button"
            class="aid"
            aria-label="Player aid"
            aria-haspopup="dialog"
            title="Player aid"
            onclick={() => (session.aidOpen = true)}>?</button
        >
    </div>
</section>

{#snippet card()}
    <span
        class="card"
        class:last={isLastYear}
        title={isLastYear
            ? 'The game ends after this year’s sales'
            : 'Hours left on the time card. Once it runs out, the game ends after the next sales'}
        ><img src={tokens.timecardMarker} alt="" />{isLastYear ? 'Last year' : clocks}</span
    >
{/snippet}

<style>
    .rail {
        --header-popover-border: 3px solid var(--hc-ink);
        --header-popover-radius: 6px;
        --header-popover-surface: var(--hc-cream);
        --header-popover-text: var(--hc-ink);
        --header-popover-dim: var(--hc-ink-quiet);
        --header-popover-rule: var(--hc-rule);
        --header-popover-hover: var(--hc-cream-low);
        --header-popover-font: var(--hc-body);
        --header-popover-size: 17px;
        --header-popover-heading-font: var(--hc-display);
        --header-popover-heading-size: 18px;
        --header-popover-heading-weight: 400;
        --header-popover-button-padding: 6px 12px;
        --header-popover-button-border: 2.5px solid var(--hc-ink);
        --header-popover-button-radius: 5px;
        --header-popover-button-surface: var(--hc-cream);
        --header-popover-button-weight: 400;
        --header-popover-solid: var(--hc-ink);
        --header-popover-solid-text: var(--hc-cream);
        display: flex;
        flex: none;
        gap: 18px;
        align-items: center;
        height: 58px;
        padding: 0 14px 0 30px;
        color: var(--hc-on-belt);
        background: var(--hc-ink);
    }

    .logo {
        display: none;
        flex: none;
    }

    .who {
        display: flex;
        flex: 0 1 auto;
        flex-direction: column;
        gap: 1px;
        min-width: 88px;
        max-width: 300px;
    }

    h1 {
        margin: 0;
        overflow: hidden;
        font-family: var(--hc-display);
        font-size: 19px;
        font-weight: 400;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .named {
        display: flex;
        gap: 0.28em;
    }

    .named :global(.name) {
        min-width: 0;
        overflow: hidden;
        font-size: 0.9em;
        text-overflow: ellipsis;
    }

    .year {
        display: flex;
        gap: 10px;
        align-items: center;
        font-size: 15.5px;
        line-height: 1.2;
        white-space: nowrap;
        color: var(--hc-on-belt-quiet);
    }

    ol {
        display: flex;
        flex: 1;
        align-self: stretch;
        min-width: 0;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        position: relative;
        flex: 1;
        padding-top: 34px;
        font-size: 15px;
        line-height: 1.1;
        text-align: center;
        white-space: nowrap;
        color: var(--hc-on-belt-quiet);
    }

    li::before {
        position: absolute;
        inset: 25px 0 auto;
        height: 3px;
        background: var(--hc-belt-line);
        content: '';
    }

    li::after {
        position: absolute;
        top: 21px;
        left: calc(50% - 5.5px);
        width: 11px;
        height: 11px;
        border: 2.5px solid var(--hc-belt-line);
        border-radius: 50%;
        background: var(--hc-ink);
        content: '';
    }

    .done::before,
    .done::after {
        border-color: var(--hc-on-belt);
        background: var(--hc-on-belt);
    }

    .now {
        font-size: 16.5px;
        color: var(--hc-on-belt);
    }

    .now::after {
        display: none;
    }

    li svg {
        position: absolute;
        top: 1px;
        left: calc(50% - 25px);
        width: 50px;
        height: 26.5px;
    }

    li path {
        fill: var(--hc-gold);
    }

    .card {
        display: flex;
        flex: none;
        gap: 7px;
        align-items: center;
        font-family: var(--hc-display);
        font-size: 21px;
        line-height: 1;
        white-space: nowrap;
        color: var(--hc-on-belt);
    }

    .card img {
        height: 33px;
    }

    .last {
        font-size: 15px;
        color: var(--hc-gold);
    }

    .gap {
        flex: 1;
    }

    .keys {
        display: flex;
        flex: none;
        gap: 7px;
    }

    .aid {
        min-width: 34px;
        min-height: 34px;
        border: 2px solid var(--hc-belt-line);
        border-radius: 5px;
        font-family: var(--hc-display);
        font-size: 18px;
        line-height: 1;
        color: var(--hc-on-belt);
    }

    @media (hover: hover) {
        .aid:hover {
            background: var(--hc-belt-hover);
        }
    }

    @container game (width >= 1290px) {
        .logo {
            display: block;
        }

        .who {
            margin-left: 8px;
        }
    }

    @container game (width < 1080px) {
        .rail {
            gap: 14px;
            padding-left: 20px;
        }

        li span {
            display: none;
        }

        .now span {
            position: absolute;
            top: 34px;
            left: 50%;
            display: block;
            translate: -50%;
        }

        li:first-child.now span {
            left: 0;
            translate: 0;
        }

        li:last-child.now span {
            right: 0;
            left: auto;
            translate: 0;
        }
    }

    @container game (width < 780px) {
        .rail {
            gap: 9px;
            height: 42px;
            padding: 0 8px 0 12px;
        }

        .who {
            max-width: 58%;
        }

        h1 {
            font-size: 16.5px;
        }

        .year {
            gap: 8px;
            font-size: 14px;
        }

        li::before {
            top: 24px;
            height: 2.5px;
        }

        li::after {
            top: 21.5px;
            left: calc(50% - 3.5px);
            width: 7px;
            height: 7px;
            border-width: 2px;
        }

        li svg {
            top: 7px;
            left: calc(50% - 16px);
            width: 32px;
            height: 17px;
        }

        .now span {
            display: none;
        }

        .card {
            gap: 3px;
            font-size: 14px;
        }

        .card img {
            height: 16px;
        }

        .last {
            font-size: 12.5px;
        }

        .keys {
            gap: 5px;
        }

        .aid {
            min-width: 30px;
            min-height: 32px;
        }
    }

    @media (height < 480px) and (orientation: landscape) {
        @container game (width < 780px) {
            .rail {
                height: 40px;
            }

            .who {
                flex-direction: row;
                gap: 12px;
                align-items: baseline;
            }
        }
    }
</style>
