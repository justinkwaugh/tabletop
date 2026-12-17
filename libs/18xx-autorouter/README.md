# @tabletop/18xx-autorouter

Client-side route optimization for the shared 18xx models. The Rust core runs in
WebAssembly; the TypeScript interface encodes a company's map and fleet, solves,
and checks the returned routes with `RouteEvaluation`. It returns an
`OperatingResult` without mutating state or submitting an Action.

The package depends on Common and the 18xx family package. Game definitions are
supplied by the caller. Neither the solver nor its dependencies import a title.

## Use

Build the package, then load the exported WASM asset once in the client. With Vite:

```ts
import { Autorouter } from '@tabletop/18xx-autorouter'
import solverUrl from '@tabletop/18xx-autorouter/solver.wasm?url'
import { TheOldPrinceRouteRules } from '@tabletop/the-old-prince'

const response = await fetch(solverUrl)
const router = await Autorouter.create(await response.arrayBuffer())
const { result, exhaustive, metrics } = router.solve(state, TheOldPrinceRouteRules, companyId, {
    timeLimitMs: 30_000
})
```

Pass `Shikoku1889RouteRules` for 1889. The company must be in its running-trains
step. `result.routes` are ordinary `TrainRoute` inputs with evaluated visits,
payments and distances. They can populate a local route draft; submitting the
operation remains the Game Session's responsibility.

`create` also accepts a compiled `WebAssembly.Module`. Instances can be reused.
`solve` is synchronous; run it in a Web Worker to keep longer searches off the UI
thread. Import the title's rules inside that worker and send it the state data.

`exhaustive` means the encoded search finished. One time limit covers the whole
search. With exactly two distinct train profiles, the solver stores the
shorter-distance train's routes, sorted by revenue, then streams the other's
routes through a partner search. A tighter major-stop limit breaks distance ties;
input order breaks remaining ties. This is a candidate-count heuristic, including
when the trains use different distance measures; the choice does not affect
exactness. The listing and the stream take turns in slices of search steps, as
described below. Only an improving streamed route is copied. Either train may
run alone. Resource conflicts include extension track, and bounds account for
the longest-route bonus once for the fleet.

Identical-profile pairs and fleets of three or more keep candidate enumeration
followed by branch-and-bound selection: enumeration may use three quarters of
the deadline, shared between distinct profiles, and selection the rest. Selection
always completes its first descent; streaming similarly completes its first
partner search and starts with the best stored route alone. An interrupted search
returns the best legal operation found with `exhaustive: false`. The limit is
checked periodically; it is not a hard wall-clock deadline.

Stored candidates have a 24-byte descriptor on wasm32 and share an arena of
connection and extension-arc IDs. The arena uses `u16` when both ID ranges fit,
otherwise machine-width IDs. Candidates keep a 32-bit resource-set fingerprint,
computed during enumeration, but no resource bitset. Deduplication checks equal
fingerprints against exact resource sets rebuilt from the compiled connections
and extension arcs, retaining distinct visit counts when the fleet bonus needs
them. Cuts and deduplication compact the arena in place, reclaiming discarded IDs.

The solver also limits the memory its compiled track paths, candidates and
selection tables use to 40 MiB. Candidate accounting includes allocated capacity,
old and new allocations during growth or shrinking, and deduplication scratch
space. Compilation stops at a quarter of the budget. Ordinary fleet selection
reserves another quarter for cached compatibility rows; streaming needs no cached
rows, so its stored profile can use the remaining budget. After enumeration,
streaming uses spare budget, up to a quarter of the total, to index resources
against the highest-value stored candidates. It tests indexed partners 64 at a
time and checks the rest through connection and extension resource lists, caching
each connection or arc's conflict for the current streamed route. The index and
cache stay within the same working budget. A train whose candidates reach their
share first discards duplicates; if the remainder still exceeds half its budget,
it keeps the most valuable half. Cutting candidates or compiled connections is
reported with
`metrics.memoryLimited` and `exhaustive: false`. Streaming alone does not make a
completed enumeration non-exhaustive.

One train's best route is searched with a bound on what the rest of a route can
still earn, and without connections that differ from one already walked only in
track nothing after it needed. A fleet without a fleet policy is first listed
outright as above, for a fiftieth of the time, which settles nearly every fleet.
One it does not settle is outlined: each train's best route alone, and a first
operation found by routing one train after another. Its routes are then listed
only above what a better operation needs of each train, and two trains are also
settled without lists, by closing a piece of track both run on to each in turn.
The [design review](../../research/18xx/autorouter-design.md#route-bound-alike-connections-and-two-trains-kept-apart)
gives the bounds and the order of these steps.

Two trains without a fleet policy run these stages in slices (`rust/src/pair.rs`).
The listing, the stream through the whole list, a stream through the most
valuable routes of a list not yet whole, and keeping the trains apart take
turns; each slice is twice the last, and every search goes on from where its
last slice stopped. A stage ends on a count of search steps, not on the clock.
The same problem under the same time limit therefore takes the same course on
any machine and returns the same operation, until the limit itself cuts the
last stage short. `pace_ms` is the time the step counts are sized for: the
`Autorouter` passes each search its part of the request's whole limit, so one
way of attaching rolling stock is searched the same way whatever time the ways
before it left. A list that fills its memory waits for a better operation to
raise its floor; with none to come it discards duplicates and then keeps its
more valuable half, or cuts at once when too little time is left for the list
to be finished. The
[design review](../../research/18xx/autorouter-design.md#two-trains-in-slices-of-steps)
describes the slices.

A two-train fleet cut for memory, with time left, is solved again exactly above
what its first answer proves. A better pair needs a route worth more than half
the first answer when the trains are alike, or a stored route worth more than the
first answer less the other train's best route (known once its streaming pass
finished). Only those routes are stored, and every route of the other train is
streamed through them; route values include the longest-route bonus, so the
bound holds with it. Two alike trains with an outline are solved this way from
the start. When that pass completes, the result is exhaustive and not
memory-limited; if it is cut or interrupted, the best operation either pass
found stands.
The WebAssembly instance is built with a 64 MiB memory maximum, so an
allocation beyond it traps instead of growing the tab. WebAssembly memory never
shrinks, so after a solve that left the instance above 32 MiB, or one that
failed, the `Autorouter` replaces its instance. Either way
an interrupted search returns the best legal operation found. Metrics separate
encoding, solving, final validation and the Rust search stages, and report the
instance's memory after the solve. In streaming mode, path-search time includes
partner searches performed during enumeration; combination time excludes those
searches. Candidate counts still count enumerated routes, including those
discarded immediately by streaming.

## Rules supported by the repository encoder

- TOP: 2H–6H boundary-crossing capacity, 2+–4+ city/offboard capacity with paying
  intermediate and trailing towns, the required city, seven-stop trains,
  unlimited diesels, and phase revenue values.
- Shikoku 1889: all-stop capacity, unlimited diesels, and diesel-only gray offboard
  values. A 6-train still uses ordinary offboard values during the diesel phase.
- 1846: express visit/payment limits with a paid company station, connection
  bonuses on paid stops, and a per-stop bonus on the fleet's longest route.
- 1862: declared shared track, company-wide stop/off-board-area payments, home-rooted
  city connectivity, endpoint shape, train-specific stop access, N/M paid-stop
  choices, Local hex subsidies, and required/permanent freight chains with
  crow-flies and port bonuses. Route generation and fleet selection run in Rust;
  TypeScript checks exact revenue and subsidy against family settlement.
- 1839: stops counted once among a company's trains but for those a train repeats
  (`FleetTrainPolicy.repeats`), off-boards worth what the rest of the route makes them
  (`FleetRules.matchedEnds`) and trains limited to one off-board
  (`TrainDistance.offboardLimit`).
- N+s trains (`extraTowns`): at most N+s stops, of which at most N are not towns, stops
  marked `uncounted` apart. Only revenue-center trains may carry extra towns.
- Trains that stop only at some stops (`RouteRules.stopsAt`, 1822's E trains): the stops they
  pass cost and pay nothing.
- Route ends by train: where a route may end is the stop's rules (`RouteRules.endsRoutes`
  without a train, halts, a fleet's end kinds) and the train's own (`endsRoutes` with the train,
  and only where it stops), so trains that end in different places share one search.
- Trains that call only at their route's ends (`distance.endsOnly`, 1848's 2E): every stop
  between is passed at no cost and pays nothing, and the company's station and any required
  stop must be among the ends. They are routed with the company's other trains.
- Revenue policies chosen from the state and operating company, and connection
  bonuses whose destination pays only at a route's first or last stop
  (`destinationAtEnd`).
- Interconnections: a route may continue past its counted stops on track of its
  own, through any stops except an offboard, to a destination location, and earns
  the best interconnection from one of its paid stops. The solver may reverse a
  route so the extension leaves either end. It tries only the shortest extension
  (fewest paths) from each end of each route to each destination location, over
  track the route does not use; it skips one that would reuse its own track or
  revisit a junction between stops, and never tries a longer extension that would
  leave track free for another train. `exhaustive` covers this encoding only.
- Terminus track (`TilePath.terminus`): a route that reaches a stop along it ends there and may
  start from it freely; encoded as a terminal arc towards the stop. Parallel lanes across a hex
  side are separate arcs, and a stop marked `uncounted` costs a train no distance.
- Trains routed apart from the rest of the fleet, each combination checked by `RouteEvaluation`:
    - station-run trains (`distance.stationRun`, 1822's L trains): their few runs from the
      company's stations, one of them at a station on no track, are listed and the other trains
      routed beside each choice that could still beat the best found;
    - trains that share track (`sharesTrack`, 1822's E trains) are routed alone;
    - attached rolling stock (`attachment`, 1822's Pullman): each distinct attachment is tried;
    - a bonus one route of a run earns (`oncePerRun`): every train is first routed with it, and if
      more than one route earns it each train in turn is routed as its only earner.
      `RouteRules.runSubsidy` is reported for the run found; the search does not optimise it.
- All: station inclusion, continuous track, no edge reversal or track/border
  reuse within a route (between routes unless shared track is declared), no repeated revenue center or repeated junction
  between consecutive stops, blocked cities at endpoints only, and terminal offboards. Station reservations do not block runs.

These mechanisms come from `RouteRules`, `TrainDefinition`, `RouteNetwork` and
station state. The encoder does not maintain a second title configuration.
Map locations that share a `stopGroup` (1830's Canada) are encoded as the native
core's exclusive stop groups, so a route visits one of them. A title's limit on
how many of a run's routes may stop in a group (`RouteRules.stopGroupRouteLimits`,
18USA's two routes to Mexico) goes to the core as `group_route_limits`, and the
one search holds the run to it: `exhaustive` is proved under the limits. They
are counted among trains routed together, so they are rejected beside a fleet
policy, a required route, or station-run or track-sharing trains. The core's additive
traversal/first-stop bonuses have no consumer in the current repository models and
are not invented as title policies here.

The internal wire format is version 13; workers and WASM must be rebuilt together. It is private to this package; callers use
the shared game models. Other distance, gauge, payment-selection or fleet-coupled
rules need explicit encoding support before another title can use this solver.
Fleet policies are optional family data, not settlement callbacks. The native
fleet selector grows connected partial fleets, uses matching for paid stops and
branch-and-bound coverage/chain bounds, and permits idle trains. It optimizes
revenue plus treasury subsidy and reports both separately; of fleets earning the
same in all, it keeps the one paying more revenue, counting each pound of subsidy
a little below a pound of revenue, unless the weighed amounts could overflow. Fleet policies cannot
yet combine with required-route enumeration, legacy connection/interconnection
bonuses or a longest-route bonus; these combinations are rejected.
See the [design review](../../research/18xx/autorouter-design.md).

`subsidyLevels(state, rules, companyId, options)` lists the run's subsidy levels: the run
earning most revenue, then each earning most revenue with more subsidy than the last, until no
run pays more. Each is a `RouteEvaluation` result checked as the game pays it, its routes
naming the stops they pass in `passedStops`, with whether it is proved; `complete` says no run
pays more subsidy than the last. It needs an additive fleet policy (below) whose passable stops
each take one place of a train's distance, as 1860's towns and halts do, and returns no levels
where no stop pays a subsidy or the run's trains are routed in searches of their own. The
worker answers a request with `subsidyLevels: true` with `{ levels }`.

A fleet policy under which a fleet earns what its routes earn each alone is an
additive one: every stop pays each train that calls there, and nothing is paid for
hexes or to chains, as in 1860. The policy then only keeps routes from running
together, and the search is shorter:

- A lone train's one best route through the fleet's root is searched for with the
  bound and the alike-connection rule above. For a train that chooses its calls
  the bound counts a stop it ran through without calling there among those it may
  yet call at, and a stop's subsidy with what it pays the train.
- Several trains' routes are listed whole. The selector then takes each train's
  most valuable routes only as far as a better fleet could need them: those worth
  more than the best fleet found less the other trains' best routes.
- A listing cut for memory keeps its more valuable routes. Where those reach below
  what a better fleet could need, the fleet is proved and is not reported as
  memory-limited.

A lone train under a company-wide stop payment (`payOnce`) is additive too. Several such
trains earn at most what their routes earn each alone, so the last two points hold for them
unless a train's paying stops are limited, a payment group holds several stops, or hexes or
chains pay.

Where routes keep to their own track, a route is held against those that reach the
same stops only when the selector drops the routes another covers. The
[design review](../../research/18xx/autorouter-design.md#additive-fleets-the-best-route-alone-and-leading-routes)
gives the reasons and the recorded play behind them.

## Build and verification

Install Rust through rustup. The pinned compiler, rustfmt, clippy and
`wasm32-unknown-unknown` target are declared in `rust/rust-toolchain.toml`.
From the workspace root:

```sh
pnpm install
pnpm --filter @tabletop/18xx build
pnpm --filter @tabletop/18xx-autorouter build
pnpm --filter @tabletop/18xx-autorouter test
pnpm --filter @tabletop/the-old-prince test
pnpm --filter @tabletop/shikoku-1889 test
```

Run `cargo test --locked` and `cargo clippy --all-targets -- -D warnings` from
`rust/` for native correctness checks. `cargo build --release --locked` also
builds a native executable that reads an encoded problem on stdin and writes a
solution as JSON. The WASM asset and build fingerprint are generated under
`esm/`; Rust build products are ignored. `CARGO_BIN` selects an alternate Cargo
executable and `CARGO_TARGET_DIR` selects a build-output directory.

Tests exercise the public interface, compare with exhaustive enumeration on
small maps, and use both titles' actual maps and every train definition. The
native suite includes a separate unpruned permutation oracle, and generated
networks that hold the pruned searches to a listing of every route
(`PRUNING_CASES=20000 cargo test --locked --lib pruning` runs more of them;
`PASSING_CASES=6000 cargo test --release --locked --test correctness lone_trains`
runs more fleets under 1860's route rules against the oracle, and `PASSING_SEED`
draws others; `COUNTED_CASES` and `COUNTED_SEED` do the same for
`counted_stops_matched_ends`, 1839's).
Build the package before running title tests so they use the current WASM
artifact.
