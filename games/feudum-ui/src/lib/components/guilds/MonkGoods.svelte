<script lang="ts">
    import Level from './Level.svelte'
    import { beadValue, rosaryBeadSum, type HydratedFeudumGameState } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import { sealFaceShown } from '$lib/model/perspective.js'
    import {
        CofferBox,
        GuildSizes,
        RosaryTotalAt,
        guildPrinted,
        guildSlot,
        rosaryBead
    } from '$lib/utils/boardGeometry.js'
    import { TagPicture } from '$lib/utils/parchmentTag.js'
    import { PrintedCounts } from '$lib/utils/printedGuilds.js'
    import ParchmentTag from './ParchmentTag.svelte'
    import ShillingTag from './ShillingTag.svelte'

    /** R-4.6.5 The rosary's beads are public, and so its total. */
    let { state }: { state: HydratedFeudumGameState } = $props()

    let coffer = $derived(guildSlot('guild.monk.coffer'))
    let printed = $derived(guildPrinted('monk'))
    let total = $derived(rosaryBeadSum(state))
    let count = $derived(printed ? PrintedCounts.rosary : RosaryTotalAt)

    const Bead = TagPicture.bead
</script>

{#each state.guilds.monk.rosary as sealId, index (sealId)}
    {@const at = rosaryBead(index)}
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
{/each}
<Level at={count}>
    <g transform="translate({count.x} {count.y})">
        <ParchmentTag
            label="Rosary total {total}"
            count={total}
            pictureSize={Bead}
            data-rosary-total={total}
        >
            {#snippet picture()}
                <circle
                    r={Bead / 2 - 0.5}
                    fill="var(--feudum-terrain-sea)"
                    stroke="var(--feudum-ink)"
                ></circle>
                <path
                    d="M-7 -3 Q0 -9 7 -3 M-8 3 Q0 -3 8 3 M-5 7 Q0 3 5 7"
                    fill="none"
                    stroke="var(--feudum-bead)"
                    stroke-width="1.8"
                ></path>
            {/snippet}
        </ParchmentTag>
    </g>
</Level>
{#if !printed}
    <rect
        x={CofferBox.x}
        y={CofferBox.y}
        width={CofferBox.width}
        height={CofferBox.height}
        rx="8"
        fill="var(--feudum-parchment-shade)"
        stroke="var(--feudum-ink)"
    ></rect>
    <Level at={{ x: CofferBox.x + CofferBox.width / 2, y: CofferBox.y + 26 }}
        ><text
            x={CofferBox.x + CofferBox.width / 2}
            y={CofferBox.y + 26}
            text-anchor="middle"
            font-size="18"
            fill="var(--feudum-ink)">Coffer</text
        ></Level
    >
{/if}
<BoardPiece at={coffer} piece="coffer">
    <ShillingTag
        shillings={state.guilds.monk.coffer}
        where="Monk's coffer"
        from="left"
        data-coffer={state.guilds.monk.coffer}
    />
</BoardPiece>
