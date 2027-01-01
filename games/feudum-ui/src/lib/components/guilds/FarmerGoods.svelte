<script lang="ts">
    import Level from './Level.svelte'
    import {
        ChickenSpaces,
        FarmerBarn,
        FarmerPurse,
        beadValue,
        goodsTotal,
        type HydratedFeudumGameState
    } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import CountChip from '$lib/components/map/CountChip.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import { goodStacks } from '$lib/model/mapView.js'
    import { sealFaceShown } from '$lib/model/perspective.js'
    import {
        BarnCountOffset,
        BarnBox,
        DrawnBarnCount,
        GuildSizes,
        barnTokenAt,
        guildPrinted,
        guildSlot
    } from '$lib/utils/boardGeometry.js'
    import { PrintedCounts } from '$lib/utils/printedGuilds.js'
    import ParchmentTag from './ParchmentTag.svelte'
    import ShillingTag from './ShillingTag.svelte'
    import { ChickenPath } from '$lib/utils/trackShape.js'

    /** R-1.3, R-1.4-H3, R-4.6.2 */
    let { state }: { state: HydratedFeudumGameState } = $props()

    let farmer = $derived(state.guilds.farmer)
    let purse = $derived(guildSlot(FarmerPurse.id))
    let printed = $derived(guildPrinted('farmer'))
    let stored = $derived(goodsTotal(farmer.barn))
    let count = $derived(printed ? PrintedCounts.barn : DrawnBarnCount)
</script>

{#if !printed}
    <rect
        x={BarnBox.x}
        y={BarnBox.y}
        width={BarnBox.width}
        height={BarnBox.height}
        rx="8"
        fill="var(--feudum-parchment-shade)"
        stroke="var(--feudum-ink)"
    ></rect>
    <Level at={{ x: BarnBox.x + 12, y: BarnBox.y + 26 }}
        ><text x={BarnBox.x + 12} y={BarnBox.y + 26} font-size="18" fill="var(--feudum-ink)"
            >Barn</text
        ></Level
    >
{/if}
<Level at={count}>
    <g transform="translate({count.x} {count.y})">
        <ParchmentTag
            label="{stored} of {FarmerBarn.capacity} goods in the barn"
            count={stored}
            full={stored >= FarmerBarn.capacity}
            data-barn={stored}
        />
    </g>
</Level>
{#each goodStacks(farmer.barn) as stack (stack.good)}
    {#each Array.from({ length: stack.tokens }, (_, index) => index) as index (index)}
        <BoardPiece
            at={barnTokenAt(stack.good, index)}
            piece="good:{FarmerBarn.id}:{stack.good}:{index}"
        >
            <GoodToken
                good={stack.good}
                size={GuildSizes.good}
                x={-GuildSizes.good / 2}
                y={-GuildSizes.good / 2}
            />
            {#if stack.count}
                <CountChip count={stack.count} {...BarnCountOffset} />
            {/if}
        </BoardPiece>
    {/each}
{/each}

{#each ChickenSpaces as space (space.id)}
    {@const at = guildSlot(space.id)}
    {@const sealId = farmer.chickens[space.id]}
    {#if !printed}
        <svg
            x={at.x - 36}
            y={at.y - 36}
            width="72"
            height="72"
            viewBox="0 0 24 24"
            data-chicken={space.id}
        >
            <path
                d={ChickenPath}
                fill="var(--feudum-parchment-shade)"
                stroke="var(--feudum-ink)"
                stroke-width="0.8"
            ></path>
        </svg>
    {/if}
    {#if sealId}
        <BoardPiece {at} piece="bead:{sealId}">
            <Enlargeable
                label="bead"
                face={() => ({
                    kind: 'bead',
                    faceShown: sealFaceShown(true),
                    beadValue: beadValue(sealId)
                })}
            >
                <SealFace
                    faceShown={sealFaceShown(true)}
                    beadValue={beadValue(sealId)}
                    size={GuildSizes.bead}
                    x={-GuildSizes.bead / 2}
                    y={-GuildSizes.bead / 2}
                />
            </Enlargeable>
        </BoardPiece>
    {/if}
{/each}

{#if !printed}
    <Level at={{ x: purse.x - 30, y: purse.y + 7 }}
        ><text
            x={purse.x - 30}
            y={purse.y + 7}
            text-anchor="end"
            font-size="18"
            fill="var(--feudum-ink)">Purse</text
        ></Level
    >
{/if}
<BoardPiece at={purse} piece="purse">
    <ShillingTag
        shillings={farmer.purse}
        where="Farmer's purse"
        from={printed ? 'right' : 'left'}
        data-purse={farmer.purse}
    />
</BoardPiece>
