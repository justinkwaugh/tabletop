<script lang="ts">
    import { prefersReducedMotion } from 'svelte/motion'
    import type { SuitOption } from '../model/tableSession.svelte.js'
    import type { CoinFace } from '../board/icons.js'
    import PowerCoin from './PowerCoin.svelte'

    // The wild power's coin beside its card's name, as large as the panel's two lines, a button to
    // each quarter: the suit is chosen before anything on the board, and one with nothing to do now
    // is pale. Chosen, it turns over to that suit's coin, as large as any other power's, and Undo
    // brings the choice back.
    let { suits }: { suits: readonly SuitOption[] } = $props()

    const chosen = $derived(suits.find((suit) => suit.chosen))
    // Where the wild coin draws each suit, clockwise from the top.
    const QUARTERS: Partial<Record<CoinFace, number>> = { cup: 0, rod: 1, disc: 2, sword: 3 }
    const R = 24
    function turnOver(_node: Element) {
        return {
            duration: prefersReducedMotion.current ? 0 : 260,
            css: (t: number) => `transform: scaleX(${Math.abs(Math.cos(Math.PI * (1 - t)))})`
        }
    }
</script>

{#if chosen === undefined}
    <span class="wheel" role="group" aria-label="Choose a suit">
        <svg viewBox="-27 -27 54 54" aria-hidden="true">
            <PowerCoin kind="any" r={R} />
            {#each suits as { face, usable } (face)}
                <g transform="rotate({(QUARTERS[face] ?? 0) * 90})">
                    {#if usable}
                        <path
                            class="rim"
                            d="M{-R * 0.616} {-R * 0.788} A{R} {R} 0 0 1 {R * 0.616} {-R * 0.788}"
                        ></path>
                    {:else}
                        <path
                            class="unusable"
                            d="M0 0 L{-R * 0.67} {-R * 0.67} A{R * 0.95} {R * 0.95} 0 0 1 {R *
                                0.67} {-R * 0.67} Z"
                        ></path>
                    {/if}
                </g>
            {/each}
        </svg>
        {#each suits as { face, name, usable, choose } (face)}
            <button
                type="button"
                class="quarter"
                aria-label={name}
                title={name}
                disabled={!usable}
                style:rotate="{(QUARTERS[face] ?? 0) * 90}deg"
                onclick={choose}
            ></button>
        {/each}
    </span>
{:else}
    <svg class="coin" viewBox="-13 -13 26 26" role="img" aria-label={chosen.name} in:turnOver
        ><PowerCoin kind={chosen.face} /></svg
    >
{/if}

<style>
    .wheel {
        position: relative;
        display: block;
        width: 52px;
        height: 52px;
    }

    .wheel svg {
        display: block;
        width: 100%;
        height: 100%;
    }

    .rim {
        fill: none;
        stroke: var(--ct-mark);
        stroke-width: 2.4;
        stroke-linecap: round;
    }

    .unusable {
        fill: #f5ecd6;
        opacity: 0.72;
    }

    /* The top quarter, turned about the wheel's middle to its own; a box to itself, so its middle
       is a place to press. */
    .quarter {
        position: absolute;
        inset: -4px -4px 50%;
        transform-origin: 50% 100%;
        clip-path: polygon(0 0, 100% 0, 50% 100%);
    }

    @media (hover: hover) {
        .quarter:hover:not(:disabled) {
            background: rgb(94 240 255 / 0.14);
        }
    }
</style>
