<script lang="ts">
    // The winner or draw token, put in the turn token's place at the game's end: on the winner's
    // card, or on both cards in a draw. Drawn as the turn token is: a black disc ringed in cream, a
    // sunburst behind a scene, its words across a cream band, a rainbow below it. The winner's
    // sunburst is gold behind four pyramids; the draw's is silver behind a level balance holding
    // each player's home stars.
    import type { PieceKind } from '@tabletop/homeworlds'
    import { nestLift } from '$lib/board/layout.js'
    import { PYRAMID_BASE, PYRAMID_HEIGHT } from '$lib/board/pyramid.js'

    let {
        radius,
        uid,
        kind,
        homes = []
    }: {
        radius: number
        uid: string
        kind: 'win' | 'draw'
        // Each player's home stars, in seat order, for the draw token's pans.
        homes?: readonly (readonly PieceKind[])[]
    } = $props()

    // The art is drawn on a disc of radius 100.
    const unit = $derived(radius / 100)
    const RAYS = 18
    const RAY_COLORS = { win: ['#f2b705', '#ffd84d'], draw: ['#aab6c6', '#dfe5ee'] }
    const rays = $derived(
        Array.from({ length: RAYS }, (_, index) => {
            const from = Math.PI + (index / RAYS) * Math.PI
            const to = Math.PI + ((index + 1) / RAYS) * Math.PI
            const reach = 90
            return {
                d: `M0 12 L${Math.cos(from) * reach} ${12 + Math.sin(from) * reach} L${Math.cos(to) * reach} ${12 + Math.sin(to) * reach} Z`,
                fill: RAY_COLORS[kind][index % 2]
            }
        })
    )
    const COLORS = {
        red: { body: '#e8221e', deep: '#8a0810' },
        yellow: { body: '#f7c600', deep: '#a06a00' },
        green: { body: '#1eb03e', deep: '#066222' },
        blue: { body: '#3438d6', deep: '#161080' }
    }
    type Hue = keyof typeof COLORS
    // A pyramid seen from the front, standing on a line: its lit face and its shaded one.
    function pyramid(x: number, base: number, height: number, half: number, hue: Hue) {
        const ridge = x + half * 0.3
        const apex = `${x} ${base - height}`
        return {
            lit: `M${apex} L${x - half} ${base} L${ridge} ${base} Z`,
            shade: `M${apex} L${ridge} ${base} L${x + half} ${base} Z`,
            outline: `M${apex} L${x - half} ${base} L${x + half} ${base} Z`,
            ...COLORS[hue]
        }
    }
    const BAND = -14
    // The winner's group: a Large red behind, a Medium green and blue at its sides, a Small
    // yellow in front.
    const WINNERS = [
        pyramid(0, BAND, 50, 17, 'red'),
        pyramid(-29, BAND, 34, 12.5, 'green'),
        pyramid(29, BAND, 34, 12.5, 'blue'),
        pyramid(0, BAND, 22, 8.5, 'yellow')
    ]
    // Each player's home stars stacked on their pan as on the board, the bigger below, the smaller
    // nested on its tip, both towers to one scale that fits the taller in the room the balance
    // leaves.
    function towers(pan: { x: number; top: number; room: number }) {
        const stacks = homes.slice(0, 2).map((stars) => {
            const [bottom, top] = stars.toSorted((a, b) => b.size - a.size)
            if (bottom === undefined) return []
            if (top === undefined) return [{ star: bottom, lift: 0 }]
            return [
                { star: bottom, lift: 0 },
                { star: top, lift: nestLift(bottom.size, top.size) }
            ]
        })
        const tallest = Math.max(
            1,
            ...stacks.flat().map(({ star, lift }) => lift + PYRAMID_HEIGHT[star.size])
        )
        const scale = Math.min(0.4, pan.room / tallest)
        return stacks.flatMap((stack, seat) =>
            stack.map(({ star, lift }) =>
                pyramid(
                    seat === 0 ? -pan.x : pan.x,
                    pan.top - lift * scale,
                    PYRAMID_HEIGHT[star.size] * scale,
                    (PYRAMID_BASE[star.size] / 2) * scale,
                    star.color
                )
            )
        )
    }
    const hanging = $derived(towers({ x: 40, top: -22, room: 31 }))
    // The strings each pan hangs by, from the beam's ends to the pans' rims: cream thread edged in
    // black, so it shows on both the black and the silver rays.
    const STRING = { edge: 1.8, cream: 0.6 }
    const STRINGS = 'M-40 -57 L-55 -22 M-40 -57 L-25 -22 M40 -57 L25 -22 M40 -57 L55 -22'

    const RAINBOW: Hue[] = ['red', 'yellow', 'green', 'blue']
    function star(x: number, y: number, size: number) {
        return Array.from({ length: 10 }, (_, index) => {
            const angle = -Math.PI / 2 + (index * Math.PI) / 5
            const reach = index % 2 === 0 ? size : size * 0.42
            return `${x + Math.cos(angle) * reach},${y + Math.sin(angle) * reach}`
        }).join(' ')
    }
    // Stars in a shallow arc under the band, below the rainbow.
    const STARS = [-36, -18, 0, 18, 36].map((x) => ({
        x,
        points: star(x, 44 - Math.abs(x) * 0.14, 7.5 - Math.abs(x) / 12)
    }))
</script>

{#snippet pyramids(list: ReturnType<typeof pyramid>[])}
    {#each list as piece, index (index)}
        <path d={piece.lit} fill={piece.body}></path>
        <path d={piece.shade} fill={piece.deep}></path>
        <path
            d={piece.outline}
            fill="none"
            stroke="#121214"
            stroke-width="2"
            stroke-linejoin="round"
        ></path>
    {/each}
{/snippet}

<g class="end-token">
    <g transform="scale({unit})">
        <defs>
            <clipPath id="{uid}-sun">
                <path d="M-70 12 A70 70 0 0 1 70 12 Z"></path>
            </clipPath>
            <clipPath id="{uid}-bow">
                <rect x="-70" y="-70" width="140" height="98"></rect>
            </clipPath>
            <path id="{uid}-top" d="M-80 0 A80 80 0 0 1 80 0"></path>
            <path id="{uid}-bottom" d="M-84 0 A84 84 0 0 0 84 0"></path>
        </defs>
        <circle r="100" fill="#121214"></circle>
        <circle r="93" fill="none" stroke="#f4efe4" stroke-width="2.2"></circle>
        <g clip-path="url(#{uid}-sun)">
            {#each rays as ray, index (index)}
                <path d={ray.d} fill={ray.fill}></path>
            {/each}
        </g>
        <!-- Below the band, as the turn token's rainbow and Earth. -->
        <g clip-path="url(#{uid}-bow)">
            {#each RAINBOW as hue, index (hue)}
                <circle cx="0" cy="28" r={56 - index * 9} fill={COLORS[hue].body}></circle>
            {/each}
            {#if kind === 'win'}
                <circle cx="0" cy="28" r="20" fill="#f2b705"></circle>
                <polygon points={star(0, 21, 6.5)} fill="#fff3c4"></polygon>
            {:else}
                <circle cx="0" cy="28" r="20" fill="#c4ccd8"></circle>
                <polygon points={star(0, 21, 6.5)} fill="#ffffff"></polygon>
            {/if}
        </g>
        {#if kind === 'win'}
            {@render pyramids(WINNERS)}
        {:else}
            <!-- A balance, its pans hanging level on long strings, each player's home stars
                 stacked on one. -->
            <path d={STRINGS} fill="none" stroke="#121214" stroke-width={STRING.edge}></path>
            <path d={STRINGS} fill="none" stroke="#f7f3ea" stroke-width={STRING.cream}></path>
            <g stroke="#121214" stroke-width="1.6" stroke-linejoin="round" fill="#f7f3ea">
                <path d="M-12 -14 L12 -14 L3 -22 L-3 -22 Z"></path>
                <rect x="-2.5" y="-62" width="5" height="42"></rect>
                <rect x="-46" y="-62" width="92" height="5" rx="2"></rect>
                <circle cx="0" cy="-63" r="4.5"></circle>
                <path d="M-56 -22 L-24 -22 Q-40 -14 -56 -22 Z"></path>
                <path d="M24 -22 L56 -22 Q40 -14 24 -22 Z"></path>
            </g>
            {@render pyramids(hanging)}
        {/if}
        <rect x="-76" y="-14" width="152" height="26" rx="3" fill="#f7f3ea"></rect>
        <text
            x="0"
            y="-1"
            dy="7"
            text-anchor="middle"
            font-size="20"
            font-weight="900"
            letter-spacing={kind === 'win' ? '2px' : '1px'}
            font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif"
            fill="#121214">{kind === 'win' ? 'I WON!' : 'WE DREW!'}</text
        >
        {#each STARS as point (point.x)}
            <polygon
                points={point.points}
                fill={kind === 'win' || point.x % 36 === 0 ? '#f2b705' : '#c4ccd8'}
            ></polygon>
        {/each}
        <text
            font-size="11"
            font-weight="700"
            letter-spacing="1.6px"
            fill="#f4efe4"
            font-family="'Helvetica Neue', Arial, sans-serif"
            ><textPath href="#{uid}-top" startOffset="50%" text-anchor="middle">HOMEWORLDS</textPath
            ></text
        >
        <text
            font-size="11"
            font-weight="700"
            letter-spacing="1.6px"
            fill="#f4efe4"
            font-family="'Helvetica Neue', Arial, sans-serif"
            dy="8"
            ><textPath href="#{uid}-bottom" startOffset="50%" text-anchor="middle"
                >{kind === 'win' ? 'WINNER TOKEN' : 'DRAW TOKEN'}</textPath
            ></text
        >
    </g>
</g>
