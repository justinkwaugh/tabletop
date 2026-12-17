use super::{Connection, Problem, RouteValue, Search, Train, fleet};
use std::ops::Range;
use std::rc::Rc;

/// Fixed-capacity tracker for the sum of the top `limit` integers seen so far.
struct TopTracker {
    values: Vec<i32>,
    sum: i32,
    min_val: i32,
    min_idx: usize,
    limit: usize,
}

impl TopTracker {
    fn new() -> Self {
        Self {
            values: Vec::with_capacity(16),
            sum: 0,
            min_val: i32::MIN,
            min_idx: 0,
            limit: 0,
        }
    }

    fn reset(&mut self, limit: usize) {
        self.values.clear();
        self.sum = 0;
        self.min_val = i32::MIN;
        self.min_idx = 0;
        self.limit = limit;
    }

    fn push(&mut self, value: i32) {
        if self.limit == 0 {
            return;
        }
        if self.values.len() < self.limit {
            self.values.push(value);
            self.sum += value;
            if self.values.len() == self.limit {
                self.refresh_min();
            }
        } else if value > self.min_val {
            self.sum += value - self.min_val;
            self.values[self.min_idx] = value;
            self.refresh_min();
        }
    }

    fn refresh_min(&mut self) {
        let (idx, &val) = self
            .values
            .iter()
            .enumerate()
            .min_by_key(|&(_, &v)| v)
            .unwrap();
        self.min_idx = idx;
        self.min_val = val;
    }

    fn sum_with_extra(&self, extra: i32) -> i32 {
        if extra == i32::MIN || self.limit == 0 {
            self.sum
        } else if self.values.len() < self.limit {
            self.sum + extra
        } else {
            self.sum.max(self.sum - self.min_val + extra)
        }
    }
}

/// Reusable scratch buffers for remaining-graph reachability during bounded search.
pub(super) struct Reach {
    stamp: u32,
    reached: Vec<u32>,
    queued: Vec<u32>,
    must_use: Vec<u64>,
    queue: Vec<usize>,
    blocked_resources: Vec<usize>,
    blocked_hexes: Vec<usize>,
    top: TopTracker,
}

impl Reach {
    pub(super) fn new(stops: usize) -> Self {
        Self {
            stamp: 0,
            reached: vec![0; stops],
            queued: vec![0; stops],
            must_use: vec![0; stops],
            queue: Vec::with_capacity(stops),
            blocked_resources: Vec::new(),
            blocked_hexes: Vec::new(),
            top: TopTracker::new(),
        }
    }

    fn next_stamp(&mut self) -> u32 {
        if self.stamp == u32::MAX {
            self.reached.fill(0);
            self.queued.fill(0);
            self.stamp = 1;
        } else {
            self.stamp += 1;
        }
        self.queue.clear();
        self.blocked_resources.clear();
        self.blocked_hexes.clear();
        self.stamp
    }
}

#[derive(Clone, Copy)]
struct BoundState {
    start: usize,
    node: usize,
    value: RouteValue,
    remaining: u32,
    slots: usize,
    passes_left: usize,
}

/// Outgoing connections from one stop grouped by destination stop.
struct Neighbor {
    to: usize,
    edges: Range<usize>,
}

/// What the rest of a route could still earn a train whatever track it finds: its stops by what
/// they pay, how much of the train's distance lies between them, and the bonuses in reach. The
/// search drops a route no continuation of which it would keep.
pub(super) struct Outlook {
    // Stops worth something, the best first: those every way in uses some distance, and the rest.
    costly: Vec<usize>,
    free: Vec<usize>,
    // What each stop pays, with its shares of connection bonuses unless a paying limit chooses
    // among the stops, when the shares are counted apart. Under a paying limit, uncapped per-stop
    // amounts (subsidies and along-route stop-count bonus shares) live in `extra_worth`.
    worth: Vec<i32>,
    extra_worth: Vec<i32>,
    costly_extra: Vec<usize>,
    free_extra: Vec<usize>,
    recalled_free_extra: Vec<usize>,
    shares: Vec<(usize, i32)>,
    bonus_blocked: Vec<usize>,
    ends_across_link: Vec<bool>,
    has_uncounted: bool,
    last_costly_blocked: usize,
    neighbors: Vec<Vec<Neighbor>>,
    neighbor_edges: Vec<usize>,
    // Per connection, bitmasks of resources shared between incoming and outgoing connections at
    // its destination (`in_port`) and origin (`out_port`), used by port-aware reachability BFS.
    in_port: Vec<u64>,
    out_port: Vec<u64>,
    // The least distance a route uses from one stop to another.
    reach: Vec<u32>,
    stops: usize,
    // The least distance any stop that uses some uses, counting the call at a stop the route
    // has run through, which the distance into it already paid for.
    step: u32,
    // The paying stops a route that has run through calls at for nothing, though reaching them
    // uses distance: they count without taking a further stop's room.
    recalled_free: Vec<usize>,
    // What a first-stop bonus, an interconnection and a stop count bonus for no stops add at most.
    extras: i32,
    // The train earns a bonus by how many marked stops its route calls at, those it has called at
    // already among them.
    counts_stops: bool,
    bonuses: Vec<Bonus>,
    matched: Option<Matched>,
    // The train chooses the stops it calls at: one it has run through may yet pay it.
    selective: bool,
    // Some stop pays the treasury when the train calls there.
    subsidized: bool,
}

/// A connection bonus: the most it pays, and the stops a route needs one of from each list.
/// Where some lists name a single stop, the route needs every such stop, so the bonus is at most
/// an even share of it for each of them the route has.
struct Bonus {
    amount: i32,
    needs: Vec<Vec<usize>>,
    singles: Vec<usize>,
    share: i32,
}

/// The off-boards worth the best of a route's other stops, and at most what a city or town and
/// another off-board make one worth.
struct Matched {
    stops: Vec<usize>,
    inland: i32,
    offboard: i32,
}

impl Outlook {
    /// None for a fleet whose selection weighs more than each route's own worth, and without a
    /// fleet policy where a train chooses its calls or is paid subsidies. A train that calls only
    /// at its ends chooses nothing: a stop it has run through counts among those it may yet call
    /// at, which only overstates what it may earn.
    pub(super) fn new(
        problem: &Problem,
        connections: &[Connection],
        train: &Train,
    ) -> Option<Self> {
        let bounded = match &problem.fleet {
            Some(_) => fleet::additive(problem),
            None => (train.ends_only || !train.calls_selectively()) && !train.subsidizes(),
        };
        if !bounded {
            return None;
        }
        let stops = problem.stops.len();
        let mut reach = vec![u32::MAX; stops * stops];
        let mut least = vec![u32::MAX; stops];
        let mut ends_across_link = vec![false; stops];
        for edge in connections {
            if edge.last_terminal && edge.departs_terminal {
                ends_across_link[edge.to] = true;
            }
            if train.allowed_stops.get(edge.to) == Some(&false) {
                continue;
            }
            let crossing = train.crossing_cost(edge);
            let cost = train.passing_cost(edge.to).saturating_add(crossing);
            let at = edge.from * stops + edge.to;
            reach[at] = reach[at].min(cost);
            least[edge.to] =
                least[edge.to].min(train.visit_costs[edge.to].saturating_add(crossing));
        }
        for id in 0..stops {
            reach[id * stops + id] = 0;
        }
        for via in 0..stops {
            for from in 0..stops {
                let first = reach[from * stops + via];
                if first == u32::MAX {
                    continue;
                }
                for to in 0..stops {
                    let through = first.saturating_add(reach[via * stops + to]);
                    if through < reach[from * stops + to] {
                        reach[from * stops + to] = through;
                    }
                }
            }
        }
        // Reach counts the distance into a stop on its way to the next as running through it, so
        // the call at the last one comes on top.
        for from in 0..stops {
            for to in (0..stops).filter(|&to| to != from) {
                let call = train.visit_costs[to] - train.passing_cost(to);
                reach[from * stops + to] = reach[from * stops + to].saturating_add(call);
            }
        }
        let recall = |id: usize| train.optional(id).then_some(train.visit_costs[id]);
        let step = least
            .iter()
            .copied()
            .chain((0..stops).filter_map(recall))
            .filter(|&cost| cost > 0 && cost != u32::MAX)
            .min()
            .unwrap_or(1);
        let bonuses: Vec<Bonus> = train
            .connection_bonuses
            .iter()
            .filter_map(|bonus| {
                let best = |amounts: &[Option<i32>]| amounts.iter().flatten().copied().max();
                let amount = best(&bonus.from)? + best(&bonus.to)?;
                let paying = |amounts: &[Option<i32>]| -> Vec<usize> {
                    (0..stops).filter(|&id| amounts[id].is_some()).collect()
                };
                let mut needs = vec![paying(&bonus.from), paying(&bonus.to)];
                needs.extend(
                    bonus
                        .requires
                        .iter()
                        .map(|mask| (0..stops).filter(|&id| mask[id]).collect()),
                );
                let mut singles: Vec<usize> = needs
                    .iter()
                    .filter(|stops| stops.len() == 1)
                    .map(|stops| stops[0])
                    .collect();
                singles.sort_unstable();
                singles.dedup();
                let share = if singles.is_empty() {
                    0
                } else {
                    (amount + singles.len() as i32 - 1) / singles.len() as i32
                };
                (amount > 0).then_some(Bonus {
                    amount,
                    needs,
                    singles,
                    share,
                })
            })
            .collect();
        let mut bonus_blocked: Vec<usize> = bonuses
            .iter()
            .flat_map(|bonus| bonus.needs.iter().flatten().copied())
            .filter(|&id| problem.stops[id].blocked)
            .collect();
        bonus_blocked.sort_unstable();
        bonus_blocked.dedup();
        let mut share = vec![0; stops];
        for bonus in &bonuses {
            for &id in &bonus.singles {
                share[id] += bonus.share;
            }
        }
        let limited = train.paying_stop_limit.is_some();
        let raw_extra: Vec<i32> = if limited {
            (0..stops)
                .map(|id| {
                    train.subsidy(id)
                        + if train.bonuses_along_route {
                            train.stop_count_share(id)
                        } else {
                            0
                        }
                })
                .collect()
        } else {
            vec![]
        };
        let has_extra = raw_extra.iter().any(|&v| v > 0);
        let extra_worth = if has_extra { raw_extra } else { vec![] };
        let worth: Vec<i32> = (0..stops)
            .map(|id| {
                if limited {
                    train.revenues[id]
                        + if !train.bonuses_along_route {
                            train.stop_count_share(id)
                        } else {
                            0
                        }
                } else {
                    train.revenues[id] + train.subsidy(id) + train.stop_count_share(id) + share[id]
                }
            })
            .collect();
        let partition_by_cost = |values: &[i32]| -> (Vec<usize>, Vec<usize>, Vec<usize>) {
            let mut active: Vec<usize> = (0..stops)
                .filter(|&id| values[id] > 0 && least[id] != u32::MAX)
                .collect();
            active.sort_by_key(|&id| std::cmp::Reverse(values[id]));
            let (costly, free): (Vec<usize>, Vec<usize>) =
                active.into_iter().partition(|&id| least[id] > 0);
            let recalled_free = costly
                .iter()
                .copied()
                .filter(|&id| recall(id) == Some(0))
                .collect();
            (costly, free, recalled_free)
        };
        let (costly, free, recalled_free) = partition_by_cost(&worth);
        let (costly_extra, free_extra, recalled_free_extra) = if has_extra {
            partition_by_cost(&extra_worth)
        } else {
            (vec![], vec![], vec![])
        };
        let last_costly_blocked = costly
            .iter()
            .rposition(|&id| problem.stops[id].blocked)
            .unwrap_or(0);
        let has_uncounted = (0..stops).any(|id| train.uncounted(id));
        let interconnection = train
            .interconnections
            .iter()
            .map(|interconnection| interconnection.amount)
            .max()
            .unwrap_or(0);
        let first_bonus = train.first_bonus.iter().copied().max().unwrap_or(0);
        let no_stops_bonus = train
            .stop_count_bonus
            .as_ref()
            .map_or(0, |bonus| bonus.amounts[0]);

        let mut by_from: Vec<Vec<usize>> = vec![vec![]; stops];
        for (id, edge) in connections.iter().enumerate() {
            if train.allowed_stops.get(edge.to) != Some(&false) {
                by_from[edge.from].push(id);
            }
        }
        let mut neighbors = Vec::with_capacity(stops);
        let mut neighbor_edges = Vec::with_capacity(connections.len());
        for mut out in by_from {
            out.sort_unstable_by_key(|&id| {
                let edge = &connections[id];
                let total_worth = worth[edge.to] + extra_worth.get(edge.to).copied().unwrap_or(0);
                (
                    std::cmp::Reverse(total_worth),
                    edge.to,
                    edge.last_terminal,
                    edge.resources.len(),
                )
            });
            let mut list = Vec::new();
            let mut i = 0;
            while i < out.len() {
                let to = connections[out[i]].to;
                let start = neighbor_edges.len();
                while i < out.len() && connections[out[i]].to == to {
                    neighbor_edges.push(out[i]);
                    i += 1;
                }
                list.push(Neighbor {
                    to,
                    edges: start..neighbor_edges.len(),
                });
            }
            neighbors.push(list);
        }

        // Up to 64 shared resources per stop; omitting resources beyond 64 only relaxes the port
        // constraint, keeping reachability sound.
        let mut in_res: Vec<Vec<usize>> = vec![vec![]; stops];
        let mut out_res: Vec<Vec<usize>> = vec![vec![]; stops];
        for edge in connections {
            in_res[edge.to].extend_from_slice(&edge.resources);
            out_res[edge.from].extend_from_slice(&edge.resources);
        }
        let mut shared_at: Vec<Vec<usize>> = Vec::with_capacity(stops);
        for stop in 0..stops {
            in_res[stop].sort_unstable();
            in_res[stop].dedup();
            out_res[stop].sort_unstable();
            out_res[stop].dedup();
            let mut shared = Vec::new();
            let (mut i, mut j) = (0, 0);
            while i < in_res[stop].len() && j < out_res[stop].len() && shared.len() < 64 {
                match in_res[stop][i].cmp(&out_res[stop][j]) {
                    std::cmp::Ordering::Less => i += 1,
                    std::cmp::Ordering::Greater => j += 1,
                    std::cmp::Ordering::Equal => {
                        shared.push(in_res[stop][i]);
                        i += 1;
                        j += 1;
                    }
                }
            }
            shared_at.push(shared);
        }
        let mask_for = |stop: usize, resources: &[usize]| -> u64 {
            let shared = &shared_at[stop];
            if shared.is_empty() {
                return 0;
            }
            let mut mask = 0u64;
            for &r in resources {
                if let Ok(bit) = shared.binary_search(&r) {
                    mask |= 1u64 << bit;
                }
            }
            mask
        };
        let in_port: Vec<u64> = connections
            .iter()
            .map(|edge| mask_for(edge.to, &edge.resources))
            .collect();
        let out_port: Vec<u64> = connections
            .iter()
            .map(|edge| mask_for(edge.from, &edge.resources))
            .collect();

        Some(Self {
            costly,
            free,
            worth,
            extra_worth,
            costly_extra,
            free_extra,
            recalled_free_extra,
            shares: if limited {
                (0..stops)
                    .filter(|&id| share[id] > 0)
                    .map(|id| (id, share[id]))
                    .collect()
            } else {
                vec![]
            },
            bonus_blocked,
            ends_across_link,
            has_uncounted,
            last_costly_blocked,
            neighbors,
            neighbor_edges,
            in_port,
            out_port,
            reach,
            stops,
            step,
            recalled_free,
            extras: interconnection + first_bonus + no_stops_bonus,
            counts_stops: train.stop_count_bonus.is_some(),
            bonuses,
            matched: fleet::matched_ends(problem).map(|matched| {
                let (offboards, inland): (Vec<usize>, Vec<usize>) = (0..stops)
                    .filter(|&id| least[id] != u32::MAX)
                    .partition(|&id| problem.stops[id].offboard());
                Matched {
                    stops: (0..stops).filter(|&id| matched.at(id)).collect(),
                    inland: matched.value(&problem.stops, train, &inland),
                    offboard: matched.value(&problem.stops, train, &offboards),
                }
            }),
            selective: train.calls_selectively(),
            subsidized: train.subsidizes(),
        })
    }
}

/// How far the bound at a stop lets routes run on from it.
#[derive(Clone, Copy)]
pub(super) enum Onward {
    /// No route on from the stop would be kept.
    Ended,
    /// The routes on from the stop are not bounded.
    Unbounded,
    /// The most a route on from the stop is worth and the stops it may count. Where the further
    /// stops counted use all the distance left, `least` is what the least of them is worth: a
    /// next stop worth less takes the place of one of them, and lowers the most by the difference.
    Within {
        revenue: i32,
        visits: usize,
        least: i32,
    },
}

enum ReachResult {
    Wanted,
    Full {
        stamp: u32,
        reached_token: bool,
        reached_count: usize,
    },
}

impl Search<'_> {
    /// Whether some route that runs on from the stop could be kept, by the most its further
    /// stops, hexes and bonuses could add. The bound relaxes the track and the order of stops: a
    /// further stop is any the train's remaining distance reaches, no more of them than the
    /// distance, the blocked ends and the major stops left allow.
    pub(super) fn continues(&mut self, start: usize, node: usize, value: RouteValue) -> Onward {
        if self.profile.outlook.is_none() {
            return Onward::Unbounded;
        }
        // A listing that keeps every route has none to drop.
        if self.floor.is_none() && !self.best_only && self.streaming.is_none() {
            return Onward::Unbounded;
        }
        // The bound is not worth its sums where it drops few routes: a listing above a low floor
        // keeps most of them, and so does a train whose distance reaches every stop. It is tried
        // at the start of each stretch of the search and left out for the rest of the stretch
        // when it dropped few routes; fewer count as few for the one best route, which each
        // drop shortens more.
        let profile = Rc::clone(&self.profile);
        let outlook = profile.outlook.as_ref().expect("checked above");
        let slots = ((self.train.distance - value.cost) / outlook.step) as usize;
        let use_dynamic = self.train.paying_stop_limit.is_some_and(|l| slots > l);
        if !use_dynamic {
            let stretch = self.expansions / BOUND_STRETCH;
            if stretch != self.stretch {
                self.stretch = stretch;
                self.cuts = 0;
            }
            let few = BOUND_TRIAL / if self.best_only { 64 } else { 8 };
            if self.expansions % BOUND_STRETCH >= BOUND_TRIAL && self.cuts < few {
                return Onward::Unbounded;
            }
        }
        if outlook.selective {
            self.bounded::<true>(outlook, start, node, value)
        } else {
            self.bounded::<false>(outlook, start, node, value)
        }
    }

    /// Computes unvisited stops reachable from `state.node` in the remaining unused graph. When
    /// `early_limit` is `Some((limit, base_offset))`, returns `Wanted` as soon as the already
    /// reached stops guarantee `would_want` is true.
    fn compute_reach(
        &mut self,
        outlook: &Outlook,
        state: BoundState,
        early_limit: Option<(usize, i32)>,
    ) -> ReachResult {
        let stamp = self.reach.next_stamp();
        let (problem, train) = (self.problem, self.train);
        let tracks_reentry = problem.tracks_reentry();
        let track_alike = self.alike.is_some();
        let at_start_depth = self.walking.is_empty();
        let dist_reach =
            &outlook.reach[state.node * outlook.stops..(state.node + 1) * outlook.stops];

        let mut best_blocked = i32::MIN;
        let mut root_ok = self.root.is_none_or(|r| self.visited[r]);
        if let Some((limit, _)) = early_limit {
            self.reach.top.reset(limit);
            let route = std::iter::once(state.start)
                .chain(self.walking.iter().map(|&id| self.connections[id].to));
            for id in route {
                self.reach.top.push(train.revenues[id]);
            }
        }

        let mut reached_token = state.value.token;
        if let Some((_, base_offset)) = early_limit
            && reached_token
            && root_ok
            && self.would_want(self.reach.top.sum + base_offset, 0)
        {
            return ReachResult::Wanted;
        }

        self.reach.queued[state.node] = stamp;
        self.reach.must_use[state.node] = 0;
        self.reach.queue.push(state.node);
        let mut head = 0usize;
        let mut reached_count = 0usize;

        while head < self.reach.queue.len() {
            let u = self.reach.queue[head];
            head += 1;
            let must_u = self.reach.must_use[u];
            let u_leaving = u != state.node || !at_start_depth;
            for neighbor in &outlook.neighbors[u] {
                let v = neighbor.to;
                if self.visited[v] || (self.reach.queued[v] == stamp && self.reach.must_use[v] == 0)
                {
                    continue;
                }
                let v_stop = &problem.stops[v];
                if v_stop.groups.iter().any(|&g| self.groups[g]) {
                    continue;
                }
                let v_unpassable =
                    v_stop.blocked && (state.passes_left == 0 || !(v_stop.city || v_stop.town));
                if v_unpassable
                    && (!train.ends_at(v, v_stop)
                        || (v < state.start && !outlook.ends_across_link[v]))
                {
                    continue;
                }
                if self.reach.reached[v] == stamp && v_unpassable {
                    continue;
                }

                for &conn_id in &outlook.neighbor_edges[neighbor.edges.clone()] {
                    if must_u & outlook.out_port[conn_id] != 0 {
                        continue;
                    }
                    let edge = &self.connections[conn_id];
                    if edge.first_terminal && u_leaving && edge.paths.len() > 1
                        || u == state.node
                            && edge.departs_terminal
                            && u_leaving
                            && !state.value.token
                    {
                        continue;
                    }
                    let edge_ends = edge.last_terminal && (u_leaving || edge.paths.len() != 1);
                    let can_expand = !v_unpassable && !edge_ends;
                    let v_queued = self.reach.queued[v] == stamp;
                    let in_v = outlook.in_port[conn_id];
                    if self.reach.reached[v] == stamp
                        && (!can_expand
                            || (v_queued
                                && (self.reach.must_use[v] & in_v) == self.reach.must_use[v]))
                    {
                        continue;
                    }
                    if let Some(&r) = edge
                        .resources
                        .iter()
                        .find(|&&r| self.used[r / 64] & (1 << (r % 64)) != 0)
                    {
                        if track_alike {
                            self.reach.blocked_resources.push(r);
                        }
                        continue;
                    }
                    if tracks_reentry && let Some(stays) = self.stays.get(conn_id) {
                        let entered = if u == state.node {
                            self.entered(state.start, conn_id)
                        } else {
                            stays.get(1..).unwrap_or(&[])
                        };
                        if let Some(&hex) = entered
                            .iter()
                            .find(|&&hex| self.been[hex] && problem.forbids_reentry(hex))
                        {
                            if track_alike {
                                self.reach.blocked_hexes.push(hex);
                            }
                            continue;
                        }
                    }

                    if self.reach.reached[v] != stamp {
                        self.reach.reached[v] = stamp;
                        reached_count += 1;
                        reached_token |= v_stop.token;
                        if self.root == Some(v) {
                            root_ok = true;
                        }
                        if let Some((_, base_offset)) = early_limit
                            && dist_reach[v] <= state.remaining
                        {
                            let w = outlook.worth[v];
                            if w > 0 {
                                if v_stop.blocked {
                                    best_blocked = best_blocked.max(w);
                                } else {
                                    self.reach.top.push(w);
                                }
                            }
                            if reached_token && root_ok {
                                let est = self.reach.top.sum_with_extra(best_blocked);
                                if self.would_want(est + base_offset, 0) {
                                    return ReachResult::Wanted;
                                }
                            }
                        }
                    }
                    if can_expand {
                        if self.reach.queued[v] != stamp {
                            self.reach.queued[v] = stamp;
                            self.reach.must_use[v] = in_v;
                            self.reach.queue.push(v);
                            if in_v == 0 {
                                break;
                            }
                        } else {
                            let next_must = self.reach.must_use[v] & in_v;
                            if next_must != self.reach.must_use[v] {
                                self.reach.must_use[v] = next_must;
                                self.reach.queue.push(v);
                                if next_must == 0 {
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
        ReachResult::Full {
            stamp,
            reached_token,
            reached_count,
        }
    }

    fn commit_reach_blockers(&mut self) {
        if let Some(alike) = &mut self.alike {
            for &r in &self.reach.blocked_resources {
                alike.blocked_by(r);
            }
            for &hex in &self.reach.blocked_hexes {
                alike.closed_by(hex);
            }
        }
    }

    /// The bound on the routes on from the stop. `SELECTIVE` is whether the train chooses the
    /// stops it calls at: one it has run through without calling there may then pay it yet.
    fn bounded<const SELECTIVE: bool>(
        &mut self,
        outlook: &Outlook,
        start: usize,
        node: usize,
        value: RouteValue,
    ) -> Onward {
        let (problem, train) = (self.problem, self.train);
        let remaining = train.distance - value.cost;
        let slots = (remaining / outlook.step) as usize;
        let passes_left =
            (problem.blocked_passes + train.blocked_passes).saturating_sub(value.passes) as usize;
        let state = BoundState {
            start,
            node,
            value,
            remaining,
            slots,
            passes_left,
        };
        let limit = train.paying_stop_limit;
        let use_dynamic = limit.is_some_and(|l| slots > l);

        // At depth 0, static bound prunes most starts without a graph walk; deeper on unlimited
        // paying-limit trains, static reachability changes little, so go straight to dynamic.
        if !use_dynamic || self.walking.is_empty() {
            let (revenue, visits, least) = self.evaluate_bound::<SELECTIVE>(outlook, state, None);
            if !self.would_want(revenue, visits) {
                self.cuts += 1;
                return Onward::Ended;
            }
            if !use_dynamic {
                return Onward::Within {
                    revenue,
                    visits,
                    least,
                };
            }
        }

        let early_limit = if let Some(l) = limit
            && passes_left == 0
            && train.blocked_passes == 0
            && !SELECTIVE
            && !outlook.has_uncounted
            && !outlook.counts_stops
            && !outlook.subsidized
            && problem.longest_route_bonus_per_stop == 0
            && slots >= outlook.stops
        {
            Some((l, value.collected + self.bonus_left + outlook.extras))
        } else {
            None
        };
        match self.compute_reach(outlook, state, early_limit) {
            ReachResult::Wanted => Onward::Unbounded,
            ReachResult::Full {
                stamp,
                reached_token,
                reached_count,
            } => {
                if !reached_token
                    || self.root.is_some_and(|root| {
                        !self.visited[root] && self.reach.reached[root] != stamp
                    })
                {
                    self.commit_reach_blockers();
                    self.cuts += 1;
                    return Onward::Ended;
                }
                let (dyn_rev, dyn_visits, dyn_least) =
                    self.evaluate_bound::<SELECTIVE>(outlook, state, Some((stamp, reached_count)));
                if !self.would_want(dyn_rev, dyn_visits) {
                    self.commit_reach_blockers();
                    self.cuts += 1;
                    return Onward::Ended;
                }
                Onward::Within {
                    revenue: dyn_rev,
                    visits: dyn_visits,
                    least: dyn_least,
                }
            }
        }
    }

    fn extra_bound(
        &self,
        outlook: &Outlook,
        slots: usize,
        blocked_ends: usize,
        open: impl Fn(usize) -> bool,
        ran_through: impl Fn(usize) -> bool,
    ) -> i32 {
        if outlook.extra_worth.is_empty() {
            return 0;
        }
        let mut sum = 0;
        let mut left = slots;
        let mut ends_left = blocked_ends;
        for &id in &outlook.costly_extra {
            if left == 0 {
                break;
            }
            let passed = ran_through(id);
            if !passed && !open(id) || passed && outlook.recalled_free_extra.contains(&id) {
                continue;
            }
            if self.problem.stops[id].blocked && !passed {
                if ends_left == 0 {
                    continue;
                }
                ends_left -= 1;
            }
            left -= 1;
            sum += outlook.extra_worth[id];
        }
        let mut free_ends_left = blocked_ends;
        let recalled = outlook
            .recalled_free_extra
            .iter()
            .copied()
            .filter(|&id| ran_through(id));
        for id in outlook.free_extra.iter().copied().chain(recalled) {
            let passed = ran_through(id);
            if !passed && !open(id) {
                continue;
            }
            if self.problem.stops[id].blocked && !passed {
                if free_ends_left == 0 {
                    continue;
                }
                free_ends_left -= 1;
            }
            sum += outlook.extra_worth[id];
        }
        sum
    }

    fn push_walked_counted(&self, start: usize, counted: &mut Vec<i32>) -> i32 {
        let mut uncounted = 0;
        let route =
            std::iter::once(start).chain(self.walking.iter().map(|&id| self.connections[id].to));
        for (index, id) in route.enumerate() {
            if index > 0 && self.train.blocked_passes > 0 && self.problem.stops[id].blocked {
                continue;
            }
            if self.train.uncounted(id) {
                uncounted += self.train.revenues[id];
            } else {
                counted.push(self.train.revenues[id]);
            }
        }
        uncounted
    }

    /// Tight single-blocked-end bound when a paying limit is active and no blocked passes remain:
    /// at most one unvisited blocked stop can be visited, so any bonus requiring an unvisited
    /// blocked stop cannot be combined with a different blocked end and requires paying it.
    fn single_blocked_end_bound(
        &self,
        outlook: &Outlook,
        state: BoundState,
        limit: usize,
        counted: &mut Vec<i32>,
        open: impl Fn(usize) -> bool,
        ran_through: impl Fn(usize) -> bool,
    ) -> i32 {
        let (problem, train) = (self.problem, self.train);
        let mut further = 0i32;
        let mut left = [state.slots; 2];
        let mut open_counted_taken = 0usize;
        let mut best_blocked_counted: Option<i32> = None;
        let mut best_blocked_uncounted: Option<i32> = None;
        for (idx, &id) in outlook.costly.iter().enumerate() {
            if !outlook.has_uncounted
                && open_counted_taken >= limit
                && (best_blocked_counted.is_some() || idx > outlook.last_costly_blocked)
            {
                break;
            }
            let passed = ran_through(id);
            if !passed && !open(id) || passed && outlook.recalled_free.contains(&id) {
                continue;
            }
            let stop = &problem.stops[id];
            if stop.blocked && !passed {
                if state.slots > 0 {
                    if train.uncounted(id) {
                        best_blocked_uncounted =
                            best_blocked_uncounted.max(Some(outlook.worth[id]));
                    } else {
                        best_blocked_counted = best_blocked_counted.max(Some(outlook.worth[id]));
                    }
                }
                continue;
            }
            let apart = usize::from(train.uncounted(id));
            if left[apart] == 0 {
                continue;
            }
            left[apart] -= 1;
            if apart == 0 {
                if open_counted_taken < limit {
                    counted.push(outlook.worth[id]);
                    open_counted_taken += 1;
                }
            } else {
                further += outlook.worth[id];
            }
        }
        let recalled = outlook
            .recalled_free
            .iter()
            .copied()
            .filter(|&id| ran_through(id));
        for id in outlook.free.iter().copied().chain(recalled) {
            let passed = ran_through(id);
            if !passed && !open(id) {
                continue;
            }
            let stop = &problem.stops[id];
            if stop.blocked && !passed {
                if train.uncounted(id) {
                    best_blocked_uncounted = best_blocked_uncounted.max(Some(outlook.worth[id]));
                } else {
                    best_blocked_counted = best_blocked_counted.max(Some(outlook.worth[id]));
                }
                continue;
            }
            if !train.uncounted(id) {
                counted.push(outlook.worth[id]);
            } else {
                further += outlook.worth[id];
            }
        }
        let uncounted_visited = self.push_walked_counted(state.start, counted);
        counted.sort_unstable_by_key(|&amount| std::cmp::Reverse(amount));
        let top_limit: i32 = counted.iter().take(limit).sum();
        let top_minus_1: i32 = if limit > 0 {
            counted.iter().take(limit - 1).sum()
        } else {
            0
        };
        let has_full = counted.len() >= limit;

        let open_non_blocked = |id: usize| open(id) && !problem.stops[id].blocked;
        let base_bonuses: i32 = outlook
            .bonuses
            .iter()
            .filter(|bonus| {
                bonus.needs.iter().all(|stops| {
                    stops
                        .iter()
                        .any(|&id| self.visited[id] || open_non_blocked(id))
                })
            })
            .map(|bonus| bonus.amount)
            .sum();

        let mut best_paid_plus_bonus = top_limit + base_bonuses;
        if limit > 0
            && let Some(w) = best_blocked_counted
        {
            let with_b = if has_full {
                top_limit.max(top_minus_1 + w)
            } else {
                top_limit + w
            };
            best_paid_plus_bonus = best_paid_plus_bonus.max(with_b + base_bonuses);
        }
        if let Some(w) = best_blocked_uncounted {
            best_paid_plus_bonus = best_paid_plus_bonus.max(top_limit + w + base_bonuses);
        }
        for &b in &outlook.bonus_blocked {
            if !open(b) {
                continue;
            }
            let bonuses_with_b: i32 = outlook
                .bonuses
                .iter()
                .filter(|bonus| {
                    bonus.needs.iter().all(|stops| {
                        stops
                            .iter()
                            .any(|&id| self.visited[id] || open_non_blocked(id) || id == b)
                    })
                })
                .map(|bonus| bonus.amount)
                .sum();
            if bonuses_with_b <= base_bonuses {
                continue;
            }
            // `b` is blocked with no blocked passes left, so it must be the route's final stop;
            // earning any bonus that requires `b` therefore requires paying `b`.
            if train.uncounted(b) {
                best_paid_plus_bonus =
                    best_paid_plus_bonus.max(top_limit + outlook.worth[b] + bonuses_with_b);
            } else if limit > 0 {
                let paid_with_b = if has_full {
                    top_minus_1 + outlook.worth[b]
                } else {
                    top_limit + outlook.worth[b]
                };
                best_paid_plus_bonus = best_paid_plus_bonus.max(paid_with_b + bonuses_with_b);
            }
        }
        best_paid_plus_bonus + uncounted_visited + further
    }

    fn evaluate_bound<const SELECTIVE: bool>(
        &mut self,
        outlook: &Outlook,
        state: BoundState,
        dynamic_reach: Option<(u32, usize)>,
    ) -> (i32, usize, i32) {
        let (problem, train) = (self.problem, self.train);
        // A blocked stop ends the route; one run through on the train's own allowance pays
        // nothing, and one run through on the run's allowance pays.
        let blocked_ends = 1 + if train.blocked_passes > 0 {
            0
        } else {
            state.passes_left
        };
        let reach = &outlook.reach[state.node * outlook.stops..(state.node + 1) * outlook.stops];
        let mut counted = std::mem::take(&mut self.amounts);
        counted.clear();

        let open = |id: usize| -> bool {
            if let Some((stamp, _)) = dynamic_reach {
                self.reach.reached[id] == stamp && reach[id] <= state.remaining
            } else {
                if self.visited[id] || reach[id] > state.remaining {
                    return false;
                }
                let stop = &problem.stops[id];
                if stop.groups.iter().any(|&g| self.groups[g]) {
                    return false;
                }
                let unpassable =
                    stop.blocked && (state.passes_left == 0 || !(stop.city || stop.town));
                if unpassable
                    && (!train.ends_at(id, stop)
                        || (id < state.start && !outlook.ends_across_link[id]))
                {
                    return false;
                }
                true
            }
        };
        let ran_through =
            |id: usize| SELECTIVE && self.visited[id] && id != state.start && train.optional(id);
        let limit = train.paying_stop_limit;

        let visits = if problem.longest_route_bonus_per_stop == 0 {
            0
        } else if let Some((_, reached_count)) = dynamic_reach {
            self.walking.len() + 1 + reached_count
        } else {
            self.walking.len() + 1 + self.visited.iter().filter(|&&v| !v).count()
        };

        let extra_further = self.extra_bound(
            outlook,
            state.slots,
            1 + state.passes_left,
            &open,
            &ran_through,
        );
        // Off-boards end a route: it has one as its start, and may come to one more.
        let matched = outlook.matched.as_ref().map_or(0, |matched| {
            let mut most = 0;
            if matched.stops.contains(&state.start) {
                most += matched.inland.max(matched.offboard);
            }
            if matched.stops.iter().any(|&id| id != state.start && open(id)) {
                let from = fleet::matched_ends(problem)
                    .map_or(0, |ends| ends.value(&problem.stops, train, &[state.start]));
                most += matched.inland.max(from);
            }
            most
        });

        let (stops_and_bonuses, least) = if let Some(limit) = limit
            && state.passes_left == 0
        {
            (
                self.single_blocked_end_bound(
                    outlook,
                    state,
                    limit,
                    &mut counted,
                    &open,
                    &ran_through,
                ),
                0,
            )
        } else {
            let majors_left = train
                .major_limit
                .map(|limit| limit.saturating_sub(state.value.majors) as usize);

            // The best stops within the distance and the blocked ends left, or within the distance
            // and the major stops left: the two limits overlap, so each alone bounds both together.
            // Under a paying limit the stops outside it are chosen apart from those it chooses
            // among, each kind as if the distance were all its own.
            let best = |by_majors: bool, counted: Option<&mut Vec<i32>>| {
                let mut sum = 0;
                let mut last = 0;
                let mut left = [state.slots; 2];
                let mut ends_left = [blocked_ends; 2];
                let mut majors = majors_left.unwrap_or(usize::MAX);
                let mut counted = counted;
                for &id in &outlook.costly {
                    if left == [0; 2] {
                        break;
                    }
                    let passed = ran_through(id);
                    if !passed && !open(id) || passed && outlook.recalled_free.contains(&id) {
                        continue;
                    }
                    let apart = usize::from(counted.is_some() && train.uncounted(id));
                    if left[apart] == 0 {
                        continue;
                    }
                    let stop = &problem.stops[id];
                    if by_majors {
                        if train.majors(id, stop) > 0 {
                            if majors == 0 {
                                continue;
                            }
                            majors -= 1;
                        }
                    } else if stop.blocked && !passed {
                        if ends_left[apart] == 0 {
                            continue;
                        }
                        ends_left[apart] -= 1;
                    }
                    left[apart] -= 1;
                    match counted.as_deref_mut() {
                        Some(amounts) if apart == 0 => amounts.push(outlook.worth[id]),
                        _ => {
                            sum += outlook.worth[id];
                            last = outlook.worth[id];
                        }
                    }
                }
                (sum, if left[0] == 0 { last } else { 0 })
            };
            let (mut further, mut least) = best(false, limit.map(|_| &mut counted));
            if majors_left.is_some() && limit.is_none() {
                further = further.min(best(true, None).0);
            }
            if majors_left.is_some() || limit.is_some() || SELECTIVE {
                least = 0;
            }
            let mut ends_left = blocked_ends;
            let recalled = outlook
                .recalled_free
                .iter()
                .copied()
                .filter(|&id| ran_through(id));
            for id in outlook.free.iter().copied().chain(recalled) {
                let passed = ran_through(id);
                if !passed && !open(id) {
                    continue;
                }
                if problem.stops[id].blocked && !passed {
                    if ends_left == 0 {
                        continue;
                    }
                    ends_left -= 1;
                }
                if limit.is_some() && !train.uncounted(id) {
                    counted.push(outlook.worth[id]);
                } else {
                    further += outlook.worth[id];
                }
            }
            further += outlook
                .shares
                .iter()
                .filter(|&&(id, _)| open(id))
                .map(|&(_, share)| share)
                .sum::<i32>();
            let bonuses: i32 = outlook
                .bonuses
                .iter()
                .filter(|bonus| {
                    bonus
                        .needs
                        .iter()
                        .all(|stops| stops.iter().any(|&id| self.visited[id] || open(id)))
                })
                .map(|bonus| {
                    if bonus.singles.is_empty() {
                        bonus.amount
                    } else {
                        bonus.share
                            * bonus.singles.iter().filter(|&&id| self.visited[id]).count() as i32
                    }
                })
                .sum();
            let paid = if let Some(limit) = limit {
                let uncounted = self.push_walked_counted(state.start, &mut counted);
                counted.sort_unstable_by_key(|&amount| std::cmp::Reverse(amount));
                uncounted + counted.iter().take(limit).sum::<i32>()
            } else {
                state.value.revenue - state.value.collected - state.value.unpaid
            };
            (paid + further + bonuses, least)
        };
        self.amounts = counted;

        let certain_subsidies: i32 = if outlook.subsidized {
            self.walked_stops(state.start)
                .filter(|&id| id == state.start || !train.optional(id))
                .map(|id| train.subsidy(id))
                .sum()
        } else {
            0
        };
        let counted_stops: i32 = if outlook.counts_stops {
            self.walked_stops(state.start)
                .map(|id| train.stop_count_share(id))
                .sum()
        } else {
            0
        };
        let revenue = stops_and_bonuses
            + extra_further
            + matched
            + counted_stops
            + certain_subsidies
            + state.value.collected
            + self.bonus_left
            + outlook.extras;
        (revenue, visits, least)
    }

    /// Whether the connection on from the route's last stop could be part of a route that is
    /// kept. Where the route can go no further than the connection's stop, it must be one that
    /// is recorded there, and for a train whose stops all pay, one that is wanted. Where it can,
    /// the bound at the last stop holds for it, less what the stop is short of the least stop
    /// the bound counted.
    pub(super) fn worth_taking(
        &mut self,
        start: usize,
        connection: usize,
        cost: u32,
        value: RouteValue,
        further: Onward,
    ) -> bool {
        let (problem, train) = (self.problem, self.train);
        let edge = &self.connections[connection];
        let next = &problem.stops[edge.to];
        let leaving = !self.walking.is_empty();
        let passable = (next.city || next.town)
            && value.passes < problem.blocked_passes + train.blocked_passes;
        let ends = next.blocked && !passable
            || edge.last_terminal && (leaving || edge.paths.len() != 1)
            || cost == train.distance && self.every_stop_costs;
        if !ends {
            let Onward::Within {
                revenue,
                visits,
                least,
            } = further
            else {
                return true;
            };
            let Some(outlook) = &self.profile.outlook else {
                return true;
            };
            let short = least - outlook.worth[edge.to];
            if short <= 0 || cost == value.cost || self.would_want(revenue - short, visits) {
                return true;
            }
            self.cuts += 1;
            return false;
        }
        let across_link = leaving && edge.last_terminal && edge.departs_terminal;
        if !(edge.to > start || across_link)
            || !train.counts_station(&problem.stops, start, edge.to, value.token || next.token)
            || !train.ends_at(edge.to, next)
            || !train.joins(&problem.stops, start, edge.to)
            || train.requires_city && !(value.city || next.city)
            || value.places + u32::from(next.city || next.town) < problem.minimum_cities_and_towns
            || train.allowed_stops.get(edge.to) == Some(&false)
        {
            return false;
        }
        let matches =
            |id: usize| fleet::matched_ends(problem).is_some_and(|matched| matched.at(id));
        if !self.plain || matches(start) || matches(edge.to) {
            return true;
        }
        let collected: i32 = edge
            .hexes
            .iter()
            .filter(|&&hex| self.hexes[hex] == 0)
            .map(|&hex| problem.hex_bonuses[hex])
            .sum();
        let bonus = train.first_bonus[edge.to];
        let first = if value.first_bonus != 0 {
            value.first_bonus
        } else {
            bonus
        };
        let last = if bonus != 0 { bonus } else { value.last_bonus };
        self.would_want(
            value.revenue + collected + train.revenues[edge.to] + first.max(last),
            self.walking.len() + 2,
        )
    }
}

const BOUND_STRETCH: u64 = 1 << 16;
const BOUND_TRIAL: u64 = 1 << 12;
