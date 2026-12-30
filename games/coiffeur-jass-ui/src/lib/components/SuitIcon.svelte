<script lang="ts">
    import { Suit } from '@tabletop/coiffeur-jass'
    import { Signs1850 } from '$lib/images/cards1850.generated.js'
    import type { CardStyle } from '$lib/utils/cardFaces.js'
    import CardPicture from './CardPicture.svelte'

    // The suit signs: cut from the pack of 1850 in its style, otherwise Swiss or French, drawn flat so many can sit on the table at little cost: lines
    // that end at an outline are cut to length here, not clipped.
    let { suit, style }: { suit: Suit; style: CardStyle } = $props()

    const AcornCup = 'M13.5 35.5C22 37.5 42 37.5 50.5 35.5C53 47 46 59.5 32 59.5S11 47 13.5 35.5Z'
    const AcornLattice =
        'M13.5 43.5L29 59M15.1 36.1L37.4 58.4M25.1 37.1L43.4 55.4M34.3 37.3L47.7 50.7M42.9 36.9L50.2 44.2M21.1 36.9L13.8 44.2M29.7 37.3L16.3 50.7M38.9 37.1L20.6 55.4M48.9 36.1L26.6 58.4M50.5 43.5L35 59'
    const ShieldCross = 'M-2-2L-3.5-7H3.5L2-2L7-3.5V3.5L2 2L3.5 7H-3.5L-2 2L-7 3.5V-3.5Z'
    const SixTurns = [0, 60, 120, 180, 240, 300]
</script>

{#snippet drawn()}
    <svg class="suit" viewBox="0 0 24 24" aria-hidden="true">
        {#if style === 'french'}
            {#if suit === Suit.Acorns}
                <g fill="#1f1d1a">
                    <circle cx="12" cy="7" r="4.6"></circle>
                    <circle cx="6.9" cy="13.6" r="4.6"></circle>
                    <circle cx="17.1" cy="13.6" r="4.6"></circle>
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M11 12 L8.8 22 H15.2 L13 12 Z"></path>
                </g>
            {:else if suit === Suit.Shields}
                <path
                    d="M12 2 C5 8 2.5 11 2.5 14 C2.5 16.6 4.6 18.4 7 18.4 C8.8 18.4 10.4 17.4 11.2 16 C10.9 18.6 10 20.6 8.5 22 H15.5 C14 20.6 13.1 18.6 12.8 16 C13.6 17.4 15.2 18.4 17 18.4 C19.4 18.4 21.5 16.6 21.5 14 C21.5 11 19 8 12 2 Z"
                    fill="#1f1d1a"
                ></path>
            {:else if suit === Suit.Roses}
                <path
                    d="M12 21.5 C5 15.8 2 12.2 2 8.2 C2 5.2 4.4 3 7.2 3 C9.2 3 11 4.2 12 6 C13 4.2 14.8 3 16.8 3 C19.6 3 22 5.2 22 8.2 C22 12.2 19 15.8 12 21.5 Z"
                    fill="#c0392b"
                ></path>
            {:else}
                <path d="M12 2 L20 12 L12 22 L4 12 Z" fill="#c0392b"></path>
            {/if}
        {:else}
            <g
                transform="scale(0.375)"
                stroke="#2a1d10"
                stroke-width="2"
                stroke-linejoin="round"
                stroke-linecap="round"
            >
                {#if suit === Suit.Acorns}
                    <path
                        d="M15 36V14C15 8.5 19 7 25 6.5C28.5 6.2 30 5 32 3C34 5 35.5 6.2 39 6.5C45 7 49 8.5 49 14V36Z"
                        fill="#5aa552"
                    ></path>
                    <path
                        d="M35.5 13Q38.5 15 38.5 20V36M38 11Q43.5 13 43.5 20V36"
                        fill="none"
                        stroke-width="1.6"
                    ></path>
                    <path d={AcornCup} fill="#15130f" stroke="none"></path>
                    <path d={AcornLattice} stroke="#f0b23e" stroke-width="2.2" stroke-linecap="butt"
                    ></path>
                    <path d={AcornCup} fill="none"></path>
                {:else if suit === Suit.Shields}
                    <path d="M9 6H55V42L32 60L9 42Z" fill="#3f93cf"></path>
                    <path d="M9 6H17L55 40V42L49.5 46.3L9 11Z" fill="#15130f" stroke="none"></path>
                    <path
                        d="M14 6H20.5L55 37V42ZM9 9.5V16L46 49L49.8 46Z"
                        fill="#f0b23e"
                        stroke-width="1"
                    ></path>
                    <path d="M9 6H55V42L32 60L9 42Z" fill="none"></path>
                    <g fill="#f0b23e" stroke-width="1.4">
                        <path transform="translate(43 16.5)" d={ShieldCross}></path>
                        <path transform="translate(21.5 39)" d={ShieldCross}></path>
                    </g>
                {:else if suit === Suit.Roses}
                    {#each SixTurns as turn (turn)}
                        <path
                            transform="rotate({turn} 32 32)"
                            d="M23 12L28 10L32 3.5L36 10L41 12L32 32Z"
                            fill="#15130f"
                            stroke="none"
                        ></path>
                    {/each}
                    {#each SixTurns as turn (turn)}
                        <g transform="rotate({turn + 30} 32 32)">
                            <path
                                d="M30 28L24.5 13C22.5 6 27 2.5 32 2.5S41.5 6 39.5 13L34 28Z"
                                fill="#d5301f"
                                stroke-width="2.2"
                            ></path>
                            <path
                                d="M32 23V12M30 22L28.3 14.5M34 22L35.7 14.5"
                                fill="none"
                                stroke-width="1.1"
                            ></path>
                        </g>
                    {/each}
                    <circle cx="32" cy="32" r="7" fill="#f0b23e"></circle>
                {:else}
                    <circle cx="12.5" cy="53" r="5.5" fill="none" stroke-width="5.5"></circle>
                    <circle cx="12.5" cy="53" r="5.5" fill="none" stroke="#d5301f" stroke-width="3"
                    ></circle>
                    <circle cx="33" cy="31" r="26" fill="#f0b23e"></circle>
                    <path
                        d="M14.1 13.2L55.9 43.3A26 26 0 0 1 47.8 52.3L8.1 23.6A26 26 0 0 1 14.1 13.2Z"
                        fill="#d5301f"
                        stroke-width="1"
                    ></path>
                    <path
                        d="M11.9 15.9L54 46.3A26 26 0 0 1 50.7 50.1L9.3 20.2A26 26 0 0 1 11.9 15.9Z"
                        fill="#15130f"
                        stroke="none"
                    ></path>
                    <path
                        d="M8 33H15M8 37H20M9 41H25M11.2 45H22M14.3 49H20M17.7 10H33M14 14H30M20 18H33"
                        stroke-width="1.3"
                    ></path>
                    <circle cx="33" cy="31" r="26" fill="none"></circle>
                    <path d="M47.5 10Q53 17 46.5 22" fill="none" stroke-width="2.4"></path>
                    <circle cx="44" cy="20.5" r="4.8" fill="#2a1d10" stroke="none"></circle>
                {/if}
            </g>
        {/if}
    </svg>
{/snippet}

{#if style === 'swiss1850'}
    <CardPicture src={Signs1850[suit]} fallback={drawn} />
{:else}
    {@render drawn()}
{/if}

<style>
    .suit {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
