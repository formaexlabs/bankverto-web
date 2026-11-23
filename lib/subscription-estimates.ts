/** Projections are indicative only: transaction history cannot confirm a charge.
 * Do not show dates from missed cycles as "upcoming" or extrapolate indefinitely.
 * All source and reference dates are calendar dates, not local timestamps.
 */
const DAY_MS = 86_400_000;

function utcDay(value: string): number | null {
 if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;
 const date = new Date(value + 'T00:00:00Z');
 const time = date.getTime();
 return Number.isFinite(time) && date.toISOString().slice(0,10) === value ? time : null;
}

/** First *non-past* estimate after an observed payment, with limited staleness.
 * At most one missing payment cycle may be projected; older patterns must be
 * re-established from new transactions rather than presented as active.
 */
export function nextObservedSubscriptionDate(
 latestPaymentDate: string,
 intervalDays: string | null,
 todayDate: string,
): Date | null {
 const observed=utcDay(latestPaymentDate),today=utcDay(todayDate);
 if(observed===null||today===null||observed>today||intervalDays===null)return null;
 const interval=Number(intervalDays);
 if(!Number.isFinite(interval)||interval<1||interval>400)return null;
 const days=Math.round(interval);
 const elapsed=(today-observed)/DAY_MS;
 if(elapsed>days*2)return null;
 const cycles=Math.max(1,Math.ceil(elapsed/days));
 const next=new Date(observed+cycles*days*DAY_MS);
 return Number.isFinite(next.getTime())&&next.getTime()>=today?next:null;
}
