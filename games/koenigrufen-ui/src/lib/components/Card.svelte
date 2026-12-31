<script lang="ts">
    import { CardFrame, CardImage } from '@tabletop/card-games-ui'
    import { card, isRed } from '@tabletop/koenigrufen'
    import { cardArt } from '$lib/utils/cardArt.js'
    import { cardLabel, cardShape, cardTitle, type CardStyle } from '$lib/utils/cardStyle.js'

    let {
        cardId,
        style,
        selectable,
        chosen,
        dimmed,
        onclick
    }: {
        cardId: string
        style: CardStyle
        selectable?: boolean
        chosen?: boolean
        dimmed?: boolean
        onclick?: () => void
    } = $props()

    const red = $derived.by(() => {
        const found = card(cardId)
        return found.kind === 'suit' && isRed(found.suit)
    })
</script>

<CardFrame
    label={cardTitle(cardId, style)}
    shape={cardShape(style)}
    {selectable}
    {chosen}
    {dimmed}
    {onclick}
>
    <CardImage art={cardArt(cardId, style)} name={cardLabel(cardId, style)} {red} />
</CardFrame>
