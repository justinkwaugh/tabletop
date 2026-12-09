use super::{Connection, Problem, RouteValue, Search, Train, fleet};
use std::rc::Rc;

/// What the rest of a route could still earn a train whatever track it finds: its stops by what
/// they pay, how much of the train's distance lies between them, and the bonuses in reach. The
/// search drops a route no continuation of which it would keep.
pub(super) struct Outlook {
    // Stops worth something, the best first: those every way in uses some distance, and the rest.
    costly: Vec<usize>,
    free: Vec<usize>,
    // What each stop pays, with its shares of connection bonuses unless a paying limit chooses
    // among the stops, when the shares are counted apart.
    worth: Vec<i32>,
    shares: Vec<(usize, i32)>,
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
        for edge in connections {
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
        let mut share = vec![0; stops];
        for bonus in &bonuses {
            for &id in &bonus.singles {
                share[id] += bonus.share;
            }
        }
        let limited = train.paying_stop_limit.is_some();
        let worth: Vec<i32> = (0..stops)
            .map(|id| {
                train.revenues[id]
                    + train.subsidy(id)
                    + train.stop_count_share(id)
                    + if limited { 0 } else { share[id] }
            })
            .collect();
        let mut paying: Vec<usize> = (0..stops)
            .filter(|&id| worth[id] > 0 && least[id] != u32::MAX)
            .collect();
        paying.sort_by_key(|&id| std::cmp::Reverse(worth[id]));
        let (costly, free): (Vec<usize>, Vec<usize>) =
            paying.into_iter().partition(|&id| least[id] > 0);
        let recalled_free = costly
            .iter()
            .copied()
            .filter(|&id| recall(id) == Some(0))
            .collect();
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
        Some(Self {
            costly,
            free,
            worth,
            shares: if limited {
                (0..stops)
                    .filter(|&id| share[id] > 0)
                    .map(|id| (id, share[id]))
                    .collect()
            } else {
                vec![]
            },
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
        let stretch = self.expansions / BOUND_STRETCH;
        if stretch != self.stretch {
            self.stretch = stretch;
            self.cuts = 0;
        }
        let few = BOUND_TRIAL / if self.best_only { 64 } else { 8 };
        if self.expansions % BOUND_STRETCH >= BOUND_TRIAL && self.cuts < few {
            return Onward::Unbounded;
        }
        // The sums run for every stop of every route walked, so a train that calls at every stop
        // has them without the looks at the stops it has run through.
        let profile = Rc::clone(&self.profile);
        let outlook = profile.outlook.as_ref().expect("checked above");
        if outlook.selective {
            self.bounded::<true>(outlook, start, node, value)
        } else {
            self.bounded::<false>(outlook, start, node, value)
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
        // A blocked stop ends the route; one run through on the train's own allowance pays
        // nothing, and one run through on the run's allowance pays.
        let passes_left =
            (problem.blocked_passes + train.blocked_passes).saturating_sub(value.passes) as usize;
        let blocked_ends = 1 + if train.blocked_passes > 0 {
            0
        } else {
            passes_left
        };
        let majors_left = train
            .major_limit
            .map(|limit| limit.saturating_sub(value.majors) as usize);
        let reach = &outlook.reach[node * outlook.stops..(node + 1) * outlook.stops];
        let (visited, groups) = (&self.visited, &self.groups);
        let open = |id: usize| {
            !visited[id]
                && reach[id] <= remaining
                && !problem.stops[id].groups.iter().any(|&g| groups[g])
        };
        let ran_through = |id: usize| SELECTIVE && visited[id] && id != start && train.optional(id);
        // The paying limit chooses among the stops that count, those of the route so far too.
        let limit = train.paying_stop_limit;
        let counted = &mut self.amounts;
        counted.clear();
        // The best stops within the distance and the blocked ends left, or within the distance
        // and the major stops left: the two limits overlap, so each alone bounds both together.
        // Under a paying limit the stops outside it are chosen apart from those it chooses
        // among, each kind as if the distance were all its own.
        let best = |by_majors: bool, counted: Option<&mut Vec<i32>>| {
            let mut sum = 0;
            let mut last = 0;
            let mut left = [slots; 2];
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
        let (mut further, mut least) = best(false, limit.map(|_| &mut *counted));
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
        let paid = if let Some(limit) = limit {
            let mut uncounted = 0;
            // Field by field, as `amounts` is borrowed: the stops `walked_stops` would give.
            let route = std::iter::once(start)
                .chain(self.walking.iter().map(|&id| self.connections[id].to));
            for (index, id) in route.enumerate() {
                if index > 0 && train.blocked_passes > 0 && problem.stops[id].blocked {
                    continue;
                }
                if train.uncounted(id) {
                    uncounted += train.revenues[id];
                } else {
                    counted.push(train.revenues[id]);
                }
            }
            counted.sort_unstable_by_key(|&amount| std::cmp::Reverse(amount));
            uncounted + counted.iter().take(limit).sum::<i32>()
        } else {
            value.revenue - value.collected - value.unpaid
        };
        let certain_subsidies: i32 = if outlook.subsidized {
            self.walked_stops(start)
                .filter(|&id| id == start || !train.optional(id))
                .map(|id| train.subsidy(id))
                .sum()
        } else {
            0
        };
        let counted_stops: i32 = if outlook.counts_stops {
            self.walked_stops(start)
                .map(|id| train.stop_count_share(id))
                .sum()
        } else {
            0
        };
        let bonuses: i32 = outlook
            .bonuses
            .iter()
            .filter(|bonus| {
                bonus
                    .needs
                    .iter()
                    .all(|stops| stops.iter().any(|&id| visited[id] || open(id)))
            })
            .map(|bonus| {
                if bonus.singles.is_empty() {
                    bonus.amount
                } else {
                    bonus.share * bonus.singles.iter().filter(|&&id| visited[id]).count() as i32
                }
            })
            .sum();
        // Off-boards end a route: it has one as its start, and may come to one more.
        let matched = outlook.matched.as_ref().map_or(0, |matched| {
            let mut most = 0;
            if matched.stops.contains(&start) {
                most += matched.inland.max(matched.offboard);
            }
            if matched.stops.iter().any(|&id| id != start && open(id)) {
                let from = fleet::matched_ends(problem)
                    .map_or(0, |ends| ends.value(&problem.stops, train, &[start]));
                most += matched.inland.max(from);
            }
            most
        });
        let revenue = paid
            + matched
            + counted_stops
            + certain_subsidies
            + further
            + value.collected
            + self.bonus_left
            + bonuses
            + outlook.extras;
        // Every stop not yet visited, where the longest route earns more.
        let visits = if problem.longest_route_bonus_per_stop == 0 {
            0
        } else {
            self.walking.len() + 1 + visited.iter().filter(|&&visited| !visited).count()
        };
        if self.would_want(revenue, visits) {
            Onward::Within {
                revenue,
                visits,
                least,
            }
        } else {
            self.cuts += 1;
            Onward::Ended
        }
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
