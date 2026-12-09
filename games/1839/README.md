# 1839

`@tabletop/1839` is the deterministic logic package for 1839, J C Lawrence's game of railways in the
Netherlands, for two to four players. It depends on `@tabletop/18xx` and `@tabletop/common`; its
Game Client is `@tabletop/1839-ui`.

The privates are sold at falling prices; eight majors and eight locals share two markets; directors
redeem the shares others sell; trains rust fast and R trains run once more; and a company may be
nationalized, its stations passing to the government. See [the title design note](title-design.md)
for the rulings followed, the family additions, and the questions put to the designer.

## Development

Run `pnpm --filter @tabletop/1839 build`, `check` and `test`. Whole-game sweeps take
`SWEEP=<seeds> pnpm exec vitest run src/fullGame.spec.ts`.
