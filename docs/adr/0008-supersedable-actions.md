# Supersedable Actions replace a standing declaration in place

A Game Title may declare an Action type as supersedable by requiring the literal `supersedable: true` in its registered Action schema. A new Action of that type may name, in `supersedesActionId`, the Processed Action it replaces: the same Player's earlier User Action of the same type. The replacement is honoured only when the named Action's state manipulation was entirely self-contained, which the host or Local Game establishes by replay: it reverses history back through the named Action, re-executes every later User Action, requires each regenerated cascade to match the recorded one, and requires the replacement to apply on the result. If any step differs, a later Action depended on the named one and the replacement is rejected. An unnamed Action of a supersedable type is also rejected while a same-player Action of that type stands at the tail, so a supersedable type can never accumulate more than one unconsumed record per Player.

Persisting a replacement reuses Action Reversal and the redo path that Undo already has, so history is rewritten once and other clients receive one reversal and one addition. The mechanism is independent of Out-of-Turn Actions; the stock-round standing instruction is both, but a turn-taking declaration could be supersedable alone.

The client makes the same check before it names an Action. In a game with hidden information it does so on the Player's own view, and says whose view it is (`perspective`), since a projected State does not pass for a complete one.

## Amendment: scoped declarations

A type may also require a `supersessionScope` literal naming one of its own fields, such as `supersessionScope: 'companyId'`. A replacement then supersedes only the same Player's earlier Action of that type with the same value in that field, and the unnamed-duplicate rule applies per value, so a Player keeps one standing declaration per scope instead of one per type. The 18xx Run Instruction declares one per company this way; without a scope, a president instructing two companies could not supersede either, and every toggle would grow the Canonical Action History.

## Amendment: one write

The reversal, the Actions redone after it and the replacement are now stored in one write, and other clients receive one update holding all three. Before, the reversal was stored and broadcast first, so a move that landed in between could leave the Player with neither declaration, and everybody was briefly shown a table without one. When another Action gets in first, the whole replacement is worked out again on the new history.
