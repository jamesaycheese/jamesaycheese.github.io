/**
 * UsageGuard: a Durable Object that keeps the money-related counters.
 *
 * Why a Durable Object and not KV? There is exactly one instance, and it
 * handles requests one at a time, so counts are exact. With KV, many visitors
 * asking at once could each read "299" and all slip past a 300 cap.
 *
 * What it tracks
 *   day:   { date, total, spendUsd, perIp: { <hashed ip>: count } }   resets each UTC day
 *   month: { month, spendUsd }                               resets each UTC month
 *   indexedIds: vector ids from the last re-index (so stale ones can be deleted)
 */
import { DurableObject } from 'cloudflare:workers';

export class UsageGuard extends DurableObject {
  /**
   * Count one question if it is within all limits.
   * Returns { ok: true } or { ok: false, message }.
   */
  async reserve(ipKey, limits) {
    const now = new Date();
    const today = now.toISOString().slice(0, 10); // e.g. 2026-12-11
    const thisMonth = today.slice(0, 7); // e.g. 2026-12

    const month = await this.#month(thisMonth);
    if (month.spendUsd >= limits.monthlyBudgetUsd) {
      return { ok: false, message: 'The chat has reached its monthly limit. Please come back next month.' };
    }

    const day = await this.#day(today);
    if (day.spendUsd >= limits.dailyBudgetUsd) {
      return { ok: false, message: 'The chat has reached its limit for today. Please come back tomorrow.' };
    }
    if (day.total >= limits.globalDaily) {
      return { ok: false, message: 'The chat has reached its limit for today. Please come back tomorrow.' };
    }
    const mine = day.perIp[ipKey] || 0;
    if (mine >= limits.perIpDaily) {
      return { ok: false, message: 'You have reached today’s question limit. Please come back tomorrow.' };
    }

    day.total += 1;
    day.perIp[ipKey] = mine + 1;
    await this.ctx.storage.put('day', day);
    return { ok: true };
  }

  /** Add the estimated cost of one Claude call to today's and this month's totals. */
  async recordSpend(usd) {
    const today = new Date().toISOString().slice(0, 10);
    const day = await this.#day(today);
    const month = await this.#month(today.slice(0, 7));
    day.spendUsd += usd;
    month.spendUsd += usd;
    await this.ctx.storage.put({ day, month });
  }

  /** Read-only view for GET /admin/usage. */
  async usage() {
    const today = new Date().toISOString().slice(0, 10);
    const day = await this.#day(today);
    const month = await this.#month(today.slice(0, 7));
    return {
      date: day.date,
      questionsToday: day.total,
      visitorsToday: Object.keys(day.perIp).length,
      estimatedSpendTodayUsd: Number(day.spendUsd.toFixed(4)),
      month: month.month,
      estimatedSpendMonthUsd: Number(month.spendUsd.toFixed(4)),
    };
  }

  async getIndexedIds() {
    return (await this.ctx.storage.get('indexedIds')) || [];
  }

  async setIndexedIds(ids) {
    await this.ctx.storage.put('indexedIds', ids);
  }

  // Load today's counters, starting fresh when the date has changed.
  async #day(today) {
    const day = await this.ctx.storage.get('day');
    return day && day.date === today ? day : { date: today, total: 0, spendUsd: 0, perIp: {} };
  }

  async #month(thisMonth) {
    const month = await this.ctx.storage.get('month');
    return month && month.month === thisMonth ? month : { month: thisMonth, spendUsd: 0 };
  }
}
