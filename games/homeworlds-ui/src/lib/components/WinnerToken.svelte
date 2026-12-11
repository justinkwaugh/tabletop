<script lang="ts">
    // The winner token, put in the turn token's place on the winner's card when the game is won.
    // Drawn as the turn token is: a black disc ringed in cream, a sunburst, now gold, behind three
    // pyramids, Large, Medium and Small, on a podium's order; "I WON!" across it on a cream band.
    let { radius, uid }: { radius: number; uid: string } = $props()

    // The art is drawn on a disc of radius 100.
    const unit = $derived(radius / 100)
    const RAYS = 18
    const rays = Array.from({ length: RAYS }, (_, index) => {
        const from = Math.PI + (index / RAYS) * Math.PI
        const to = Math.PI + ((index + 1) / RAYS) * Math.PI
        const reach = 90
        return {
            d: `M0 12 L${Math.cos(from) * reach} ${12 + Math.sin(from) * reach} L${Math.cos(to) * reach} ${12 + Math.sin(to) * reach} Z`,
            fill: index % 2 === 0 ? '#f2b705' : '#ffd84d'
        }
    })
    // Each pyramid seen from the front, standing on the band: its lit face and its shaded one.
    const BASE = -14
    const PYRAMIDS = [
        { x: -26, height: 34, half: 12.5, body: '#3438d6', deep: '#161080' },
        { x: 0, height: 48, half: 17, body: '#e8221e', deep: '#8a0810' },
        { x: 25, height: 25, half: 9.5, body: '#1eb03e', deep: '#066222' }
    ].map(({ x, height, half, body, deep }) => {
        const ridge = x + half * 0.3
        const apex = `${x} ${BASE - height}`
        return {
            lit: `M${apex} L${x - half} ${BASE} L${ridge} ${BASE} Z`,
            shade: `M${apex} L${ridge} ${BASE} L${x + half} ${BASE} Z`,
            outline: `M${apex} L${x - half} ${BASE} L${x + half} ${BASE} Z`,
            body,
            deep
        }
    })
    // Gold stars in a shallow arc under the band.
    const STARS = [-36, -18, 0, 18, 36].map((x) => {
        const size = 7.5 - Math.abs(x) / 12
        const y = 33 - Math.abs(x) * 0.14
        const points = Array.from({ length: 10 }, (_, index) => {
            const angle = -Math.PI / 2 + (index * Math.PI) / 5
            const reach = index % 2 === 0 ? size : size * 0.42
            return `${x + Math.cos(angle) * reach},${y + Math.sin(angle) * reach}`
        }).join(' ')
        return { x, points }
    })
</script>

<g class="winner-token">
    <g transform="scale({unit})">
        <defs>
            <clipPath id="{uid}-sun">
                <path d="M-70 12 A70 70 0 0 1 70 12 Z"></path>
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
        {#each PYRAMIDS as pyramid, index (index)}
            <path d={pyramid.lit} fill={pyramid.body}></path>
            <path d={pyramid.shade} fill={pyramid.deep}></path>
            <path
                d={pyramid.outline}
                fill="none"
                stroke="#121214"
                stroke-width="2"
                stroke-linejoin="round"
            ></path>
        {/each}
        <rect x="-76" y="-14" width="152" height="26" rx="3" fill="#f7f3ea"></rect>
        <text
            x="0"
            y="-1"
            dy="7"
            text-anchor="middle"
            font-size="20"
            font-weight="900"
            letter-spacing="2px"
            font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif"
            fill="#121214">I WON!</text
        >
        {#each STARS as star (star.x)}
            <polygon points={star.points} fill="#f2b705"></polygon>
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
                >WINNER TOKEN</textPath
            ></text
        >
    </g>
</g>
