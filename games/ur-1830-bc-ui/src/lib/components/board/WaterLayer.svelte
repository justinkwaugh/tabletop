<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import { ERA_DEFINITIONS, WaterworkKind } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HELD_SPOT, LAND_DISC, WaterAnimator } from '$lib/animators/waterAnimator.svelte.js'
    import { RIVER_NUMBER, isRiverId, pieceCentre } from '$lib/utils/hexGeometry.js'
    import { SOURCE_STRETCH, type DropKey } from '$lib/utils/waterScript.js'

    // The rainy season's water: an upright drop on each river with the water flowing down it,
    // the water a pump holds while its king decides, and the discs on their way along the canals,
    // drawn under the drops so they come out from beneath them.
    let { ink }: { ink: string } = $props()

    const session = getGameSession()
    const animator = new WaterAnimator(session)

    const DROP = 'M0,-21 C3,-14 13,-7 13,3 A13,13 0 1 1 -13,3 C-13,-7 -3,-14 0,-21 Z'
    const DROP_FILL = '#d6e2f6'
    const DISC = { fill: '#3d63b8', stroke: '#22356f' }

    const rainfall = $derived(ERA_DEFINITIONS[session.gameState.era])

    const sendAt = $derived.by(() => {
        const hexId = session.waterPlan?.frame.hexId
        if (hexId === undefined) return undefined
        const centre = pieceCentre(hexId)
        const pump = session.gameState.waterworks.some(
            (waterwork) => waterwork.hexId === hexId && waterwork.kind === WaterworkKind.Pump
        )
        return pump ? { x: centre.x, y: centre.y - 22 } : centre
    })

    function dropTitle(key: DropKey, stretch: number, amount: number) {
        if (isRiverId(key) && stretch === SOURCE_STRETCH[key]) {
            return `River ${RIVER_NUMBER[key]} · ${rainfall.waterPerRiver} water each rainy season in era ${rainfall.name}`
        }
        return `${amount} water flowing down the river`
    }
</script>

<g {@attach animator.attach} pointer-events="none">
    <!-- Where the send control sits: on the token of the waterwork whose water is being divided -->
    {#if sendAt}
        <rect
            id="ur-water-send-anchor"
            x={sendAt.x - 0.5}
            y={sendAt.y - 0.5}
            width="1"
            height="1"
            fill="none"
        ></rect>
    {/if}
    <!-- Water discs on irrigated land -->
    {#each animator.irrigated as hexId (hexId)}
        {@const centre = pieceCentre(hexId)}
        <circle
            data-irrigated
            cx={centre.x + LAND_DISC.x}
            cy={centre.y + LAND_DISC.y}
            r="11"
            fill={DISC.fill}
            stroke={DISC.stroke}
            stroke-width="2"
        ></circle>
    {/each}

    <!-- Discs on their way, under the drops they come out of and go back into -->
    {#each animator.discs as id (id)}
        <g {@attach animator.disc(id)} opacity="0">
            <circle r="11" fill={DISC.fill} stroke={DISC.stroke} stroke-width="2"></circle>
        </g>
    {/each}
    {#each animator.drops as drop (drop.key)}
        {@const at = animator.dropPoint(drop.key, drop.stretch)}
        <g transform="translate({at.x} {at.y})">
            <g {@attach animator.drop(drop.key)}>
                <title>{dropTitle(drop.key, drop.stretch, drop.amount)}</title>
                <path
                    d={DROP}
                    fill={DROP_FILL}
                    stroke={ink}
                    stroke-width="2.2"
                    stroke-linejoin="round"
                ></path>
                <text
                    text-anchor="middle"
                    y={centredBaseline(4, 21, CentralShift.garamond)}
                    class="water-number"
                    fill={ink}>{drop.amount}</text
                >
            </g>
        </g>
    {/each}

    {#each [...animator.held] as [hexId, amount] (hexId)}
        {@const centre = pieceCentre(hexId)}
        <g transform="translate({centre.x + HELD_SPOT.x} {centre.y + HELD_SPOT.y})">
            <title>{amount} water held at this pump</title>
            <circle r="11" fill={DISC.fill} stroke={DISC.stroke} stroke-width="2"></circle>
            <text
                text-anchor="middle"
                y={centredBaseline(1, 12, CentralShift.inter)}
                class="held-number"
                fill="#fffaf0">{amount}</text
            >
        </g>
    {/each}
</g>

<style>
    .water-number {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 21px;
    }
    .held-number {
        font-family: 'Ur Inter', sans-serif;
        font-size: 12px;
        font-weight: 700;
    }
</style>
