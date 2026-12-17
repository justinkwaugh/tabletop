use super::{PaidConnectionBonus, Payment, Stop, StopCountBonus, Train};

#[derive(Clone, Copy)]
struct Counted {
    idx: usize,
    id: usize,
    rev: i32,
    token: bool,
}

fn eligible_to(
    bonus: &PaidConnectionBonus,
    id: usize,
    ends: [usize; 2],
    ignore_ends_only: bool,
) -> Option<i32> {
    (ignore_ends_only || !bonus.ends_only || ends.contains(&id))
        .then(|| bonus.to[id])
        .flatten()
}

fn connection_bonus_value(
    bonus: &PaidConnectionBonus,
    stops: &[usize],
    ends: [usize; 2],
    ignore_ends_only: bool,
) -> Option<i32> {
    if !bonus
        .requires
        .iter()
        .all(|mask| stops.iter().any(|&id| mask[id]))
    {
        return None;
    }
    let from = stops.iter().filter_map(|&id| bonus.from[id]).max()?;
    let to = stops
        .iter()
        .filter_map(|&id| eligible_to(bonus, id, ends, ignore_ends_only))
        .max()?;
    Some(from + to)
}

fn interconnection_value(
    train: &Train,
    stops: &[Stop],
    bonused: &[usize],
    active: &[usize],
) -> i32 {
    let mut best: Option<i32> = None;
    for &index in active {
        let interconnection = &train.interconnections[index];
        if bonused
            .iter()
            .any(|&id| interconnection.from.contains(&stops[id].hex))
        {
            best = Some(best.map_or(interconnection.amount, |cur| {
                cur.max(interconnection.amount)
            }));
        }
    }
    best.unwrap_or(0)
}

fn participates_in_connection_bonus(
    bonus: &PaidConnectionBonus,
    id: usize,
    ends: [usize; 2],
) -> bool {
    bonus.from[id].is_some()
        || eligible_to(bonus, id, ends, false).is_some()
        || bonus.requires.iter().any(|mask| mask[id])
}

/// The best the route's stops pay, the paying limit choosing among the stops that count. A
/// tokened-out city the train runs through on its own allowance pays nothing.
pub(super) fn paid_revenue(train: &Train, payment: &Payment) -> i32 {
    let filtered: Vec<usize>;
    let paying: &[usize] = if train.blocked_passes == 0 {
        payment.visits
    } else {
        let last = payment.visits.len().saturating_sub(1);
        filtered = payment
            .visits
            .iter()
            .enumerate()
            .filter(|&(index, &id)| index == 0 || index == last || !payment.stops[id].blocked)
            .map(|(_, &id)| id)
            .collect();
        &filtered
    };
    let payment = Payment {
        visits: paying,
        ..*payment
    };
    let mut counted_len = 0usize;
    let mut uncounted_sum = 0i32;
    let mut uncounted_has_token = false;
    let mut uncounted_first: Option<usize> = None;
    let mut uncounted_last: Option<usize> = None;
    for (idx, &id) in paying.iter().enumerate() {
        if train.uncounted(id) {
            uncounted_sum += train.revenues[id];
            uncounted_has_token |= payment.stops[id].token;
            if uncounted_first.is_none() {
                uncounted_first = Some(idx);
            }
            uncounted_last = Some(idx);
        } else {
            counted_len += 1;
        }
    }
    let count = train
        .paying_stop_limit
        .unwrap_or(counted_len)
        .min(counted_len);
    if count == counted_len {
        return selected_revenue(train, &payment, paying);
    }
    if count == 0 {
        if train.require_paying_token && !uncounted_has_token {
            return 0;
        }
        let paid: Vec<usize> = paying
            .iter()
            .copied()
            .filter(|&id| train.uncounted(id))
            .collect();
        return 0.max(selected_revenue(train, &payment, &paid));
    }

    let mut counted = Vec::with_capacity(counted_len);
    for (idx, &id) in paying.iter().enumerate() {
        if !train.uncounted(id) {
            counted.push(Counted {
                idx,
                id,
                rev: train.revenues[id],
                token: payment.stops[id].token,
            });
        }
    }
    counted.sort_unstable_by(|a, b| b.rev.cmp(&a.rev).then_with(|| b.token.cmp(&a.token)));

    let need_token = train.require_paying_token && !uncounted_has_token;
    let (greedy_stop_sum, greedy_swap) = if need_token {
        let Some(token_pos) = counted.iter().position(|c| c.token) else {
            return 0;
        };
        if token_pos < count {
            (
                uncounted_sum + counted[..count].iter().map(|c| c.rev).sum::<i32>(),
                None,
            )
        } else {
            (
                uncounted_sum
                    + counted[..count - 1].iter().map(|c| c.rev).sum::<i32>()
                    + counted[token_pos].rev,
                Some(token_pos),
            )
        }
    } else {
        (
            uncounted_sum + counted[..count].iter().map(|c| c.rev).sum::<i32>(),
            None,
        )
    };

    let ends = [paying[0], paying[paying.len() - 1]];
    let mut active_connections: Vec<usize> = Vec::new();
    let mut max_connection_bonus = 0i32;
    for (index, bonus) in train.connection_bonuses.iter().enumerate() {
        if let Some(value) = connection_bonus_value(bonus, paying, ends, train.bonuses_along_route)
        {
            active_connections.push(index);
            max_connection_bonus += value.max(0);
        }
    }

    let mut active_interconnections: Vec<usize> = Vec::new();
    let mut max_interconnection = 0i32;
    if let Some(destination) = payment.destination {
        for (index, interconnection) in train.interconnections.iter().enumerate() {
            if interconnection.to.contains(&destination)
                && paying
                    .iter()
                    .any(|&id| interconnection.from.contains(&payment.stops[id].hex))
            {
                active_interconnections.push(index);
                max_interconnection = max_interconnection.max(interconnection.amount);
            }
        }
    }

    let base_stop_count_bonus = train.stop_count_bonus.as_ref().map_or(0, |b| b.amounts[0]);
    let has_stop_count_bonus = train
        .stop_count_bonus
        .as_ref()
        .is_some_and(|bonus| bonus.amounts.len() > 1 && paying.iter().any(|&id| bonus.stops[id]));
    let max_stop_count_bonus = if has_stop_count_bonus {
        train
            .stop_count_bonus
            .as_ref()
            .map_or(0, |bonus| *bonus.amounts.iter().max().unwrap_or(&0))
    } else {
        base_stop_count_bonus
    };

    if active_connections.is_empty() && active_interconnections.is_empty() && !has_stop_count_bonus
    {
        return 0.max(greedy_stop_sum + base_stop_count_bonus);
    }

    let greedy_paid = build_greedy_paid(train, paying, &counted, count, greedy_swap);
    let mut best = 0.max(selected_revenue(train, &payment, &greedy_paid));
    let max_bonus_bound = max_connection_bonus + max_interconnection + max_stop_count_bonus;
    if greedy_stop_sum + max_bonus_bound <= best {
        return best;
    }

    let ctx = PaymentContext {
        train,
        stops: payment.stops,
        paying,
        ends,
        counted: &counted,
        count,
        uncounted_sum,
        uncounted_has_token,
        uncounted_first,
        uncounted_last,
        greedy_stop_sum,
        active_connections: &active_connections,
        active_interconnections: &active_interconnections,
        has_stop_count_bonus,
        base_stop_count_bonus,
        max_stop_count_bonus,
    };
    if train.bonuses_along_route {
        ctx.solve_along_route(&mut best);
    } else {
        ctx.solve_paid_only(&mut best);
    }
    best
}

fn build_greedy_paid(
    train: &Train,
    paying: &[usize],
    counted: &[Counted],
    count: usize,
    greedy_swap: Option<usize>,
) -> Vec<usize> {
    let mut selected = vec![false; paying.len()];
    for (idx, &id) in paying.iter().enumerate() {
        if train.uncounted(id) {
            selected[idx] = true;
        }
    }
    match greedy_swap {
        None => {
            for c in &counted[..count] {
                selected[c.idx] = true;
            }
        }
        Some(token_pos) => {
            for c in &counted[..count - 1] {
                selected[c.idx] = true;
            }
            selected[counted[token_pos].idx] = true;
        }
    }
    paying
        .iter()
        .enumerate()
        .filter(|&(idx, _)| selected[idx])
        .map(|(_, &id)| id)
        .collect()
}

pub(super) fn selected_revenue(train: &Train, payment: &Payment, paid: &[usize]) -> i32 {
    // Bonuses count the paid stops, or with `bonuses_along_route` every stop from the first
    // paid one to the last, which are then the route's ends.
    let (bonused, ends) = if train.bonuses_along_route && !paid.is_empty() {
        let position = |id: usize| {
            payment
                .visits
                .iter()
                .position(|&visit| visit == id)
                .unwrap()
        };
        let span = &payment.visits[position(paid[0])..=position(paid[paid.len() - 1])];
        (span, [span[0], span[span.len() - 1]])
    } else {
        (
            paid,
            [payment.visits[0], payment.visits[payment.visits.len() - 1]],
        )
    };
    let bonuses: i32 = train
        .connection_bonuses
        .iter()
        .filter_map(|bonus| connection_bonus_value(bonus, bonused, ends, false))
        .sum();
    let interconnection = payment.destination.map_or(0, |hex| {
        train
            .interconnections
            .iter()
            .filter(|interconnection| {
                interconnection.to.contains(&hex)
                    && bonused
                        .iter()
                        .any(|&id| interconnection.from.contains(&payment.stops[id].hex))
            })
            .map(|interconnection| interconnection.amount)
            .max()
            .unwrap_or(0)
    });
    let counted = train
        .stop_count_bonus
        .as_ref()
        .map_or(0, |bonus| bonus.amount(bonused, payment.stops));
    paid.iter().map(|&id| train.revenues[id]).sum::<i32>() + bonuses + counted + interconnection
}

struct PaymentContext<'a> {
    train: &'a Train,
    stops: &'a [Stop],
    paying: &'a [usize],
    ends: [usize; 2],
    counted: &'a [Counted],
    count: usize,
    uncounted_sum: i32,
    uncounted_has_token: bool,
    uncounted_first: Option<usize>,
    uncounted_last: Option<usize>,
    greedy_stop_sum: i32,
    active_connections: &'a [usize],
    active_interconnections: &'a [usize],
    has_stop_count_bonus: bool,
    base_stop_count_bonus: i32,
    max_stop_count_bonus: i32,
}

impl<'a> PaymentContext<'a> {
    fn solve_along_route(&self, best: &mut i32) {
        let len = self.paying.len();
        let mut counted_prefix = vec![0usize; len + 1];
        for (idx, &id) in self.paying.iter().enumerate() {
            counted_prefix[idx + 1] = counted_prefix[idx] + usize::from(!self.train.uncounted(id));
        }
        let left_max = self.uncounted_first.unwrap_or(len - 1);
        let right_min = self.uncounted_last.unwrap_or(0);
        let mut bonus_hexes: Vec<usize> = Vec::new();

        for left in 0..=left_max {
            let left_id = self.paying[left];
            let pick_left = !self.train.uncounted(left_id);
            let left_rev = if pick_left {
                self.train.revenues[left_id]
            } else {
                0
            };
            let left_token = self.uncounted_has_token || self.stops[left_id].token;

            for right in right_min.max(left)..len {
                let right_id = self.paying[right];
                let pick_right = right > left && !self.train.uncounted(right_id);
                let end_picks = usize::from(pick_left) + usize::from(pick_right);
                if end_picks > self.count {
                    continue;
                }
                let remaining = self.count - end_picks;
                let inner_counted = if right > left + 1 {
                    counted_prefix[right] - counted_prefix[left + 1]
                } else {
                    0
                };
                if inner_counted < remaining {
                    continue;
                }

                let span = &self.paying[left..=right];
                let bonus_value = self.span_bonus(span, [left_id, right_id], &mut bonus_hexes);
                if self.greedy_stop_sum + bonus_value <= *best {
                    continue;
                }

                let need_token =
                    self.train.require_paying_token && !(left_token || self.stops[right_id].token);
                let Some(inner_sum) = best_inner(self.counted, left, right, remaining, need_token)
                else {
                    continue;
                };
                let right_rev = if pick_right {
                    self.train.revenues[right_id]
                } else {
                    0
                };
                let total = self.uncounted_sum + left_rev + right_rev + inner_sum + bonus_value;
                if total > *best {
                    *best = total;
                }
            }
        }
    }

    fn span_bonus(&self, span: &[usize], ends: [usize; 2], bonus_hexes: &mut Vec<usize>) -> i32 {
        let mut total: i32 = self
            .active_connections
            .iter()
            .filter_map(|&index| {
                connection_bonus_value(&self.train.connection_bonuses[index], span, ends, false)
            })
            .sum();
        if !self.active_interconnections.is_empty() {
            total +=
                interconnection_value(self.train, self.stops, span, self.active_interconnections);
        }
        if self.has_stop_count_bonus {
            let bonus = self.train.stop_count_bonus.as_ref().unwrap();
            bonus_hexes.clear();
            for &id in span {
                if bonus.stops[id] {
                    let hex = self.stops[id].hex;
                    if !bonus_hexes.contains(&hex) {
                        bonus_hexes.push(hex);
                    }
                }
            }
            total += bonus.amounts[bonus_hexes.len().min(bonus.amounts.len() - 1)];
        } else {
            total += self.base_stop_count_bonus;
        }
        total
    }

    fn solve_paid_only(&self, best: &mut i32) {
        let uncounted_ids: Vec<usize> = self
            .paying
            .iter()
            .copied()
            .filter(|&id| self.train.uncounted(id))
            .collect();

        let participates = |id: usize| -> bool {
            self.active_connections.iter().any(|&index| {
                participates_in_connection_bonus(
                    &self.train.connection_bonuses[index],
                    id,
                    self.ends,
                )
            }) || self.active_interconnections.iter().any(|&index| {
                self.train.interconnections[index]
                    .from
                    .contains(&self.stops[id].hex)
            })
        };

        let mut bonus_stops: Vec<Counted> = Vec::new();
        let mut other_stops: Vec<Counted> = Vec::new();
        for &entry in self.counted {
            if participates(entry.id) {
                bonus_stops.push(entry);
            } else {
                other_stops.push(entry);
            }
        }

        let mut forced: Vec<Counted> = Vec::with_capacity(self.count);
        let mut solver = PaidOnlySolver {
            ctx: self,
            uncounted_ids: &uncounted_ids,
            bonus_stops: &bonus_stops,
            other_stops: &other_stops,
            best,
        };
        solver.branch(0, &mut forced, 0, self.uncounted_has_token);
    }
}

fn best_inner(
    counted: &[Counted],
    left: usize,
    right: usize,
    remaining: usize,
    need_token: bool,
) -> Option<i32> {
    if remaining == 0 {
        return (!need_token).then_some(0);
    }
    let mut taken = 0usize;
    let mut sum = 0i32;
    let mut last_rev = 0i32;
    let mut has_token = !need_token;
    for &entry in counted {
        if entry.idx <= left || entry.idx >= right {
            continue;
        }
        if taken < remaining {
            sum += entry.rev;
            last_rev = entry.rev;
            has_token |= entry.token;
            taken += 1;
            if taken == remaining && has_token {
                return Some(sum);
            }
        } else if entry.token {
            return Some(sum - last_rev + entry.rev);
        }
    }
    None
}

struct PaidOnlySolver<'a> {
    ctx: &'a PaymentContext<'a>,
    uncounted_ids: &'a [usize],
    bonus_stops: &'a [Counted],
    other_stops: &'a [Counted],
    best: &'a mut i32,
}

impl PaidOnlySolver<'_> {
    fn branch(&mut self, idx: usize, forced: &mut Vec<Counted>, forced_rev: i32, has_token: bool) {
        let remaining = self.ctx.count - forced.len();
        let available = (self.bonus_stops.len() - idx) + self.other_stops.len();
        if remaining > available {
            return;
        }

        let remaining_bonus_stops = &self.bonus_stops[idx..];
        let (fixed_bonus, max_bonus, settled) =
            self.eval_connection_and_interconnection(forced, remaining_bonus_stops);
        if self.ctx.greedy_stop_sum + max_bonus + self.ctx.max_stop_count_bonus <= *self.best {
            return;
        }

        if idx == self.bonus_stops.len() || remaining == 0 || settled {
            let need_token = self.ctx.train.require_paying_token && !has_token;
            if let Some(pool_value) =
                self.complete_pool(forced, remaining_bonus_stops, remaining, need_token)
            {
                let total = self.ctx.uncounted_sum + forced_rev + fixed_bonus + pool_value;
                if total > *self.best {
                    *self.best = total;
                }
            }
            return;
        }

        let item = self.bonus_stops[idx];
        forced.push(item);
        self.branch(
            idx + 1,
            forced,
            forced_rev + item.rev,
            has_token || item.token,
        );
        forced.pop();

        self.branch(idx + 1, forced, forced_rev, has_token);
    }

    fn eval_connection_and_interconnection(
        &self,
        forced: &[Counted],
        remaining_bonus_stops: &[Counted],
    ) -> (i32, i32, bool) {
        let mut fixed = 0i32;
        let mut upper = 0i32;
        let mut settled = true;

        for &index in self.ctx.active_connections {
            let bonus = &self.ctx.train.connection_bonuses[index];
            let has_fixed = |pred: &dyn Fn(usize) -> bool| -> bool {
                self.uncounted_ids.iter().any(|&id| pred(id)) || forced.iter().any(|c| pred(c.id))
            };
            let has_remaining = |pred: &dyn Fn(usize) -> bool| -> bool {
                remaining_bonus_stops.iter().any(|c| pred(c.id))
            };

            let reqs_fixed = bonus.requires.iter().all(|mask| has_fixed(&|id| mask[id]));
            let reqs_avail = reqs_fixed
                || bonus
                    .requires
                    .iter()
                    .all(|mask| has_fixed(&|id| mask[id]) || has_remaining(&|id| mask[id]));

            let max_from_fixed = self
                .uncounted_ids
                .iter()
                .copied()
                .chain(forced.iter().map(|c| c.id))
                .filter_map(|id| bonus.from[id])
                .max();
            let max_from_remaining = remaining_bonus_stops
                .iter()
                .filter_map(|c| bonus.from[c.id])
                .max();
            let max_from_avail = max_option(max_from_fixed, max_from_remaining);

            let to_value = |id: usize| eligible_to(bonus, id, self.ctx.ends, false);
            let max_to_fixed = self
                .uncounted_ids
                .iter()
                .copied()
                .chain(forced.iter().map(|c| c.id))
                .filter_map(to_value)
                .max();
            let max_to_remaining = remaining_bonus_stops
                .iter()
                .filter_map(|c| to_value(c.id))
                .max();
            let max_to_avail = max_option(max_to_fixed, max_to_remaining);

            if reqs_fixed && let (Some(f), Some(t)) = (max_from_fixed, max_to_fixed) {
                fixed += f + t;
            }
            if reqs_avail && let (Some(f), Some(t)) = (max_from_avail, max_to_avail) {
                upper += (f + t).max(0);
                let from_can_improve =
                    max_from_remaining.is_some_and(|r| max_from_fixed.is_none_or(|f| r > f));
                let to_can_improve =
                    max_to_remaining.is_some_and(|r| max_to_fixed.is_none_or(|t| r > t));
                if !reqs_fixed || from_can_improve || to_can_improve {
                    settled = false;
                }
            }
        }

        if !self.ctx.active_interconnections.is_empty() {
            let mut fixed_interconnection: Option<i32> = None;
            let mut remaining_interconnection: Option<i32> = None;
            for &index in self.ctx.active_interconnections {
                let interconnection = &self.ctx.train.interconnections[index];
                let hit_fixed = self
                    .uncounted_ids
                    .iter()
                    .copied()
                    .chain(forced.iter().map(|c| c.id))
                    .any(|id| interconnection.from.contains(&self.ctx.stops[id].hex));
                if hit_fixed {
                    fixed_interconnection =
                        Some(fixed_interconnection.map_or(interconnection.amount, |cur| {
                            cur.max(interconnection.amount)
                        }));
                } else if remaining_bonus_stops
                    .iter()
                    .any(|c| interconnection.from.contains(&self.ctx.stops[c.id].hex))
                {
                    remaining_interconnection = Some(
                        remaining_interconnection.map_or(interconnection.amount, |cur| {
                            cur.max(interconnection.amount)
                        }),
                    );
                }
            }
            fixed += fixed_interconnection.unwrap_or(0);
            let avail_interconnection =
                max_option(fixed_interconnection, remaining_interconnection);
            upper += avail_interconnection.unwrap_or(0).max(0);
            if remaining_interconnection
                .is_some_and(|r| fixed_interconnection.is_none_or(|f| r > f))
            {
                settled = false;
            }
        }

        (fixed, upper, settled)
    }

    fn complete_pool(
        &self,
        forced: &[Counted],
        remaining_bonus_stops: &[Counted],
        remaining: usize,
        need_token: bool,
    ) -> Option<i32> {
        if !self.ctx.has_stop_count_bonus {
            let sum = best_top_k_two(
                remaining_bonus_stops,
                self.other_stops,
                remaining,
                need_token,
            )?;
            return Some(sum + self.ctx.base_stop_count_bonus);
        }
        let bonus = self.ctx.train.stop_count_bonus.as_ref().unwrap();
        let mut covered_hexes: Vec<usize> = Vec::new();
        for &id in self
            .uncounted_ids
            .iter()
            .chain(forced.iter().map(|c| &c.id))
        {
            if bonus.stops[id] {
                let hex = self.ctx.stops[id].hex;
                if !covered_hexes.contains(&hex) {
                    covered_hexes.push(hex);
                }
            }
        }
        if remaining == 0 {
            if need_token {
                return None;
            }
            return Some(bonus.amounts[covered_hexes.len().min(bonus.amounts.len() - 1)]);
        }

        let pool = merge_sorted(remaining_bonus_stops, self.other_stops);
        if !need_token {
            return Some(best_stop_count_bonus(
                bonus,
                self.ctx.stops,
                &covered_hexes,
                &pool,
                remaining,
            ));
        }

        // Only the highest-revenue token stop among plain/already-covered stops and per new
        // marked hex can be optimal as the forced token stop.
        let mut best: Option<i32> = None;
        let mut tried_plain = false;
        let mut tried_hexes: Vec<usize> = Vec::new();
        for (pos, &entry) in pool.iter().enumerate() {
            if !entry.token {
                continue;
            }
            let hex = self.ctx.stops[entry.id].hex;
            let is_new_marked = bonus.stops[entry.id] && !covered_hexes.contains(&hex);
            if is_new_marked {
                if tried_hexes.contains(&hex) {
                    continue;
                }
                tried_hexes.push(hex);
            } else {
                if tried_plain {
                    continue;
                }
                tried_plain = true;
            }
            let mut next_covered = covered_hexes.clone();
            if is_new_marked {
                next_covered.push(hex);
            }
            let mut sub_pool = Vec::with_capacity(pool.len() - 1);
            sub_pool.extend_from_slice(&pool[..pos]);
            sub_pool.extend_from_slice(&pool[pos + 1..]);
            let val = entry.rev
                + best_stop_count_bonus(
                    bonus,
                    self.ctx.stops,
                    &next_covered,
                    &sub_pool,
                    remaining - 1,
                );
            best = Some(best.map_or(val, |cur| cur.max(val)));
        }
        best
    }
}

fn max_option(a: Option<i32>, b: Option<i32>) -> Option<i32> {
    match (a, b) {
        (Some(x), Some(y)) => Some(x.max(y)),
        (x, y) => x.or(y),
    }
}

fn merge_sorted(a: &[Counted], b: &[Counted]) -> Vec<Counted> {
    let mut pool = Vec::with_capacity(a.len() + b.len());
    let (mut i, mut j) = (0, 0);
    while i < a.len() && j < b.len() {
        if (a[i].rev, a[i].token) >= (b[j].rev, b[j].token) {
            pool.push(a[i]);
            i += 1;
        } else {
            pool.push(b[j]);
            j += 1;
        }
    }
    pool.extend_from_slice(&a[i..]);
    pool.extend_from_slice(&b[j..]);
    pool
}

/// Exact `O(|pool|)` selection for monotonic `StopCountBonus`: the first stop in `pool` for each
/// new marked hex is its representative, so choosing `k` new marked hexes always takes the top `k`
/// representatives plus the top `remaining - k` other stops.
fn best_stop_count_bonus(
    bonus: &StopCountBonus,
    stops: &[Stop],
    covered_hexes: &[usize],
    pool: &[Counted],
    remaining: usize,
) -> i32 {
    let covered_count = covered_hexes.len();
    if remaining == 0 {
        return bonus.amounts[covered_count.min(bonus.amounts.len() - 1)];
    }
    let mut seen_new_hexes: Vec<usize> = Vec::new();
    let mut representatives: Vec<i32> = Vec::new();
    let mut rest: Vec<i32> = Vec::new();
    for &entry in pool {
        if bonus.stops[entry.id] {
            let hex = stops[entry.id].hex;
            if !covered_hexes.contains(&hex) && !seen_new_hexes.contains(&hex) {
                seen_new_hexes.push(hex);
                representatives.push(entry.rev);
                continue;
            }
        }
        rest.push(entry.rev);
    }

    let mut rep_prefix = vec![0i32; representatives.len() + 1];
    for (i, &rev) in representatives.iter().enumerate() {
        rep_prefix[i + 1] = rep_prefix[i] + rev;
    }
    let mut rest_prefix = vec![0i32; rest.len() + 1];
    for (i, &rev) in rest.iter().enumerate() {
        rest_prefix[i + 1] = rest_prefix[i] + rev;
    }

    let min_reps = remaining.saturating_sub(rest.len());
    let max_reps = remaining.min(representatives.len());
    let mut best = i32::MIN;
    for k in min_reps..=max_reps {
        let amount = bonus.amounts[(covered_count + k).min(bonus.amounts.len() - 1)];
        let val = rep_prefix[k] + rest_prefix[remaining - k] + amount;
        if val > best {
            best = val;
        }
    }
    best
}

fn best_top_k_two(a: &[Counted], b: &[Counted], remaining: usize, need_token: bool) -> Option<i32> {
    if remaining == 0 {
        return (!need_token).then_some(0);
    }
    if a.len() + b.len() < remaining {
        return None;
    }
    let (mut i, mut j) = (0usize, 0usize);
    let mut taken = 0usize;
    let mut sum = 0i32;
    let mut last_rev = 0i32;
    let mut has_token = !need_token;
    while taken < remaining {
        let next = match (a.get(i), b.get(j)) {
            (Some(&x), Some(&y)) if (x.rev, x.token) >= (y.rev, y.token) => {
                i += 1;
                x
            }
            (_, Some(&y)) => {
                j += 1;
                y
            }
            (Some(&x), None) => {
                i += 1;
                x
            }
            (None, None) => return None,
        };
        sum += next.rev;
        last_rev = next.rev;
        has_token |= next.token;
        taken += 1;
    }
    if has_token {
        return Some(sum);
    }
    let token_a = a[i..].iter().find(|c| c.token).map(|c| c.rev);
    let token_b = b[j..].iter().find(|c| c.token).map(|c| c.rev);
    let best_token = max_option(token_a, token_b)?;
    Some(sum - last_rev + best_token)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Interconnection, PaidConnectionBonus};

    struct Rng(u64);
    impl Rng {
        fn next(&mut self) -> u64 {
            self.0 = self
                .0
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            self.0 >> 33
        }
        fn below(&mut self, n: usize) -> usize {
            (self.next() % n as u64) as usize
        }
        fn one_in(&mut self, n: usize) -> bool {
            self.below(n) == 0
        }
    }

    fn brute_force_paid_revenue(train: &Train, payment: &Payment) -> i32 {
        let last = payment.visits.len().saturating_sub(1);
        let paying: Vec<usize> = payment
            .visits
            .iter()
            .enumerate()
            .filter(|&(index, &id)| {
                train.blocked_passes == 0
                    || index == 0
                    || index == last
                    || !payment.stops[id].blocked
            })
            .map(|(_, &id)| id)
            .collect();
        let counted: Vec<usize> = paying
            .iter()
            .copied()
            .filter(|&id| !train.uncounted(id))
            .collect();
        let count = train
            .paying_stop_limit
            .unwrap_or(counted.len())
            .min(counted.len());
        let payment = Payment {
            visits: &paying,
            ..*payment
        };
        if count == counted.len() {
            return selected_revenue(train, &payment, &paying);
        }
        let mut best = 0;
        let mut selected = Vec::new();
        fn rec(
            train: &Train,
            payment: &Payment,
            counted: &[usize],
            start: usize,
            count: usize,
            selected: &mut Vec<usize>,
            best: &mut i32,
        ) {
            if selected.len() == count {
                let paid: Vec<usize> = payment
                    .visits
                    .iter()
                    .copied()
                    .filter(|&id| train.uncounted(id) || selected.contains(&id))
                    .collect();
                if !train.require_paying_token || paid.iter().any(|&id| payment.stops[id].token) {
                    *best = (*best).max(selected_revenue(train, payment, &paid));
                }
                return;
            }
            for index in start..=counted.len() - (count - selected.len()) {
                selected.push(counted[index]);
                rec(train, payment, counted, index + 1, count, selected, best);
                selected.pop();
            }
        }
        rec(
            train,
            &payment,
            &counted,
            0,
            count,
            &mut selected,
            &mut best,
        );
        best
    }

    fn make_train(n: usize) -> Train {
        Train {
            fleet: None,
            id: "T".into(),
            distance: 99,
            crossing_costs: [0, 0, 0],
            counted_crossing_cost: 0,
            required_stops: vec![],
            allowed_stops: vec![],
            stop_count_bonus: None,
            requires_city: false,
            visit_costs: vec![1; n],
            revenues: vec![0; n],
            first_bonus: vec![0; n],
            paying_stop_limit: None,
            uncounted: vec![],
            blocked_passes: 0,
            require_paying_token: false,
            bonuses_along_route: false,
            connection_bonuses: vec![],
            major_limit: None,
            offboard_limit: None,
            interconnections: vec![],
            optional: vec![],
            ends: vec![],
            ends_only: false,
            subsidies: vec![],
        }
    }

    #[test]
    fn matches_brute_force_across_random_policies() {
        let mut rng = Rng(0x1880_CAFE_BABE);
        for case in 0..30_000 {
            let n = 2 + rng.below(10);
            let hex_count = 1 + rng.below(n);
            let stops: Vec<Stop> = (0..n)
                .map(|_| Stop {
                    token: rng.one_in(4),
                    blocked: rng.one_in(5),
                    endpoint: true,
                    allowed: true,
                    city: true,
                    town: false,
                    hex: rng.below(hex_count),
                    groups: vec![],
                })
                .collect();
            let mut train = make_train(n);
            train.revenues = (0..n).map(|_| 10 * rng.below(10) as i32 - 10).collect();
            train.paying_stop_limit = if rng.one_in(10) {
                None
            } else {
                Some(rng.below(n + 1))
            };
            train.require_paying_token = rng.one_in(2);
            train.bonuses_along_route = rng.one_in(2);
            train.blocked_passes = if rng.one_in(3) { 1 } else { 0 };
            if rng.one_in(2) {
                train.uncounted = (0..n).map(|_| rng.one_in(4)).collect();
            }
            if rng.one_in(2) {
                let bcount = 1 + rng.below(3);
                for _ in 0..bcount {
                    let from = (0..n)
                        .map(|_| rng.one_in(3).then(|| 10 * rng.below(5) as i32))
                        .collect();
                    let to = (0..n)
                        .map(|_| rng.one_in(3).then(|| 10 * rng.below(5) as i32))
                        .collect();
                    let mut requires = vec![];
                    if rng.one_in(2) {
                        for _ in 0..1 + rng.below(2) {
                            requires.push((0..n).map(|_| rng.one_in(3)).collect());
                        }
                    }
                    train.connection_bonuses.push(PaidConnectionBonus {
                        from,
                        to,
                        ends_only: rng.one_in(3),
                        requires,
                    });
                }
            }
            if rng.one_in(3) {
                let ic_count = 1 + rng.below(2);
                for _ in 0..ic_count {
                    train.interconnections.push(Interconnection {
                        from: (0..hex_count).filter(|_| rng.one_in(3)).collect(),
                        to: (0..hex_count).filter(|_| rng.one_in(2)).collect(),
                        amount: 10 * (1 + rng.below(6) as i32),
                    });
                }
            }
            if rng.one_in(3) {
                let mut amounts = vec![10 * rng.below(2) as i32];
                for _ in 0..1 + rng.below(4) {
                    let prev = *amounts.last().unwrap();
                    amounts.push(prev + 10 * rng.below(5) as i32);
                }
                train.stop_count_bonus = Some(StopCountBonus {
                    stops: (0..n).map(|_| rng.one_in(2)).collect(),
                    amounts,
                });
            }
            let visits: Vec<usize> = (0..n).collect();
            let destination = rng.one_in(2).then(|| rng.below(hex_count));
            let payment = Payment {
                visits: &visits,
                stops: &stops,
                destination,
            };
            let fast = paid_revenue(&train, &payment);
            let brute = brute_force_paid_revenue(&train, &payment);
            assert_eq!(
                fast, brute,
                "mismatch on case {case}: n={n}, limit={:?}, along={}, req_tok={}",
                train.paying_stop_limit, train.bonuses_along_route, train.require_paying_token
            );
        }
    }

    #[test]
    fn fast_on_thirty_stop_8e_route() {
        let n = 30;
        let stops: Vec<Stop> = (0..n)
            .map(|i| Stop {
                token: i == 15,
                blocked: false,
                endpoint: true,
                allowed: true,
                city: true,
                town: false,
                hex: i,
                groups: vec![],
            })
            .collect();
        let mut train = make_train(n);
        train.revenues = (0..n).map(|i| ((i % 7) as i32 + 1) * 10).collect();
        train.paying_stop_limit = Some(8);
        train.require_paying_token = true;
        train.bonuses_along_route = true;
        let mut from = vec![None; n];
        let mut to = vec![None; n];
        from[0] = Some(0);
        to[n - 1] = Some(50);
        train.connection_bonuses.push(PaidConnectionBonus {
            from,
            to,
            ends_only: false,
            requires: vec![],
        });
        let visits: Vec<usize> = (0..n).collect();
        let payment = Payment {
            visits: &visits,
            stops: &stops,
            destination: None,
        };
        let rev = paid_revenue(&train, &payment);
        assert!(rev > 400);
    }
}
