<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { prefersReducedMotion } from 'svelte/motion'
    import { gsap } from 'gsap'
    import { coinLook } from '../board/coinLook.svelte.js'
    import type { CoinFace } from '../board/icons.js'
    import {
        CLOSING,
        closingPose,
        COIN_DOWN,
        type CoinHome,
        type CoinPose,
        FULL_COIN as FULL,
        OPEN,
        OPENING,
        openingPose,
        TURNING_OVER,
        turningOverPose
    } from '../animators/wildCoin.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import PowerCoin from './PowerCoin.svelte'

    // The coin of a wild power in play, drawn over its card in place of the card's own: while its
    // suit is to be chosen, large in the middle of the card, each quarter a button for the suit
    // drawn there, as in the action panel; then back where it rests, as the suit chosen.
    let {
        home,
        bursts = false
    }: {
        home: CoinHome
        // Whether two cards crash into it (JoinedCoins), which brings it out at its full size.
        bursts?: boolean
    } = $props()

    const session = getTableSession()

    const suits = $derived(session.suitOptions)
    const chosen = $derived(suits.find((suit) => suit.chosen)?.face)

    // Where the wild coin draws each suit, clockwise from the top, as a wedge of the coin.
    const QUARTERS: Partial<Record<CoinFace, number>> = { cup: 0, rod: 1, disc: 2, sword: 3 }
    const wedge = (r: number) => {
        const across = r * Math.SQRT1_2
        return `M0 0 L${-across} ${-across} A${r} ${r} 0 0 1 ${across} ${-across} Z`
    }
    const rim = (r: number) => {
        const angle = (38 * Math.PI) / 180
        const [x, y] = [r * Math.sin(angle), -r * Math.cos(angle)]
        return `M${-x} ${y} A${r} ${r} 0 0 1 ${x} ${y}`
    }

    let coin: HTMLElement | undefined
    let face: CoinFace = $state('any')
    // Whether it has come to rest in the middle, and may be tapped: not until its cards have come
    // to rest too.
    let open = $state(false)
    const ready = $derived(open && !session.handMotion.presenting)
    let tween: gsap.core.Tween | undefined

    function draw({ at, wide, tall, turn }: CoinPose) {
        if (!coin) return
        const share = (units: number) => ((100 * units) / (2 * FULL)).toFixed(2)
        coin.style.transform = `translate(${share(at.x)}%, ${share(at.y)}%) scale(${wide.toFixed(3)}, ${tall.toFixed(3)})`
        coin.style.setProperty('--turn', `${turn.toFixed(1)}deg`)
    }

    // The card it lies on is still rising from the hand as it sets off.
    const RISING = 0.24

    function run(
        seconds: number,
        pose: (u: number) => CoinPose,
        { delay = 0, back = false, done = () => {} } = {}
    ) {
        tween?.kill()
        const clock = { u: back ? 1 : 0 }
        const step = () => draw(pose(clock.u))
        step()
        tween = gsap.to(clock, {
            u: back ? 0 : 1,
            duration: seconds,
            delay,
            ease: 'none',
            onUpdate: step,
            onComplete: done
        })
    }

    // What it last showed: nothing until it is first drawn.
    let was: { suit: CoinFace | undefined } | undefined
    // Attached afresh for each suit chosen or let go of, which sets the coin rolling.
    const showing =
        (now: CoinFace | undefined): Attachment<HTMLElement> =>
        (node) => {
            untrack(() => {
                coin = node
                const still = prefersReducedMotion.current
                const before = was
                was = { suit: now }
                if (before && before.suit === now) return
                open = false
                const opened = () => (open = true)
                if (still) {
                    tween?.kill()
                    face = now ?? 'any'
                    draw(now ? closingPose(home, 1) : OPEN)
                    if (!now) opened()
                    return
                }
                const delay = session.handMotion.presenting ? RISING : 0
                // Drawn as one face until it is edge on, then as the other.
                const turnsOver =
                    (pose: typeof closingPose, from: CoinFace, to: CoinFace) => (u: number) => {
                        face = u < 0.5 ? from : to
                        return pose(home, u)
                    }
                if (now === undefined) {
                    if (before?.suit) {
                        const pose = turnsOver(closingPose, 'any', before.suit)
                        run(CLOSING, pose, { back: true, done: opened })
                    } else if (bursts) {
                        draw(OPEN)
                        opened()
                    } else {
                        run(OPENING, (u) => openingPose(home, u), { delay, done: opened })
                    }
                } else if (before && before.suit === undefined) {
                    run(CLOSING, turnsOver(closingPose, 'any', now))
                } else {
                    run(TURNING_OVER, turnsOver(turningOverPose, face, now), { delay })
                }
            })
            return () => tween?.kill()
        }
</script>

<div class="place">
    <div
        class="coin"
        class:open={ready}
        {@attach showing(chosen)}
        style:width="{(100 * 2 * FULL) / 144}%"
        style:top="{100 * COIN_DOWN}%"
    >
        <svg viewBox="{-FULL} {-FULL} {2 * FULL} {2 * FULL}" aria-hidden="true">
            <PowerCoin r={FULL} thickness={coinLook.thickness * 0.5} />
        </svg>
        <svg class="face" viewBox="{-FULL} {-FULL} {2 * FULL} {2 * FULL}" aria-hidden="true">
            <PowerCoin kind={face} r={FULL} />
            <g class="marks">
                {#each suits as { face, usable } (face)}
                    <g transform="rotate({(QUARTERS[face] ?? 0) * 90})">
                        {#if usable}
                            <path class="rim" d={rim(FULL)}></path>
                        {:else}
                            <path class="unusable" d={wedge(FULL * 0.95)}></path>
                        {/if}
                    </g>
                {/each}
            </g>
        </svg>
        {#each suits as { face, name, usable, choose } (face)}
            <!-- The panel's coins are the ones for the keyboard and for reading aloud. -->
            <button
                type="button"
                tabindex="-1"
                aria-hidden="true"
                title={name}
                disabled={!usable || !ready}
                style:rotate="{(QUARTERS[face] ?? 0) * 90}deg"
                onclick={choose}
            ></button>
        {/each}
    </div>
</div>

<style>
    .place {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .coin {
        position: absolute;
        left: 50%;
        aspect-ratio: 1;
        translate: -50% -50%;
    }

    svg {
        position: absolute;
        inset: 0;
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    .face {
        rotate: var(--turn, 0deg);
    }

    .marks {
        opacity: 0;
        transition: opacity 0.12s ease;
    }

    .open .marks {
        opacity: 1;
    }

    .rim {
        fill: none;
        stroke: var(--ct-mark);
        stroke-width: 5;
        stroke-linecap: round;
    }

    .unusable {
        fill: #f5ecd6;
        opacity: 0.72;
    }

    button {
        position: absolute;
        inset: 0;
        padding: 0;
        border: none;
        background: none;
        clip-path: polygon(50% 50%, 0 0, 50% -6%, 100% 0);
    }

    .open button {
        pointer-events: auto;
    }

    .open button:not(:disabled) {
        cursor: pointer;
    }

    @media (hover: hover) {
        button:hover:not(:disabled) {
            background: radial-gradient(closest-side, rgb(94 240 255 / 0.28) 96%, transparent);
        }
    }
</style>
