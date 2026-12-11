import { NationId } from '@tabletop/ur-1830-bc'

// Each independent nation's special property, in a line or two for its card.
export const NATION_POWER: Record<NationId, string> = {
    [NationId.Ashur]:
        'No special power. If everyone passes while it is the treaty nation, its price drops by 5.',
    [NationId.Barahshum]:
        'Dissolve it to dig a canal from its homeland to a neighbouring area: its owner any time in settlement or between states; a state in its own turn.',
    [NationId.Calah]:
        'A state owning it may dissolve it in its turn for a free waterwork of the current era in Calah’s hills or next to them.',
    [NationId.Der]:
        'Its owner may dissolve it in their settlement turn to take an available forest free, as that turn’s buy.',
    [NationId.Eridu]:
        'Digs a canal each round as a 2-digging crew, before the states dig. Using it does not dissolve it.',
    [NationId.FirstAkkadians]:
        'Its price goes to Akkad, and its buyer gets three savannah lands in Akkad. Dissolves when Akkad hires a crew; cannot be assimilated.'
}
