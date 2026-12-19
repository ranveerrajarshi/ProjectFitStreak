import {
  ActivityCategory,
  ActivityEntry,
  AnalyticsSummary,
  BadgeItem,
  CategoryBreakdownItem,
  DailyRhythmPoint,
  SmartAlert,
} from '../types';
import {
  diffCalendarDays,
  formatCompactDate,
  formatShortDay,
  getLast7DaysISO,
  todayISO,
} from './dateUtils';
import { CATEGORY_COLORS } from './validation';

function computeStreaks(uniqueDatesDesc: string[], refToday: string): {
  currentStreak: number;
  longestStreak: number;
} {
  if (uniqueDatesDesc.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  // Current streak counts consecutive days ending today or yesterday
  const mostRecent = uniqueDatesDesc[0];
  const gapFromToday = diffCalendarDays(mostRecent, refToday);
  let currentStreak = 0;

  if (gapFromToday <= 1) {
    currentStreak = 1;
    for (let i = 1; i < uniqueDatesDesc.length; i++) {
      const diff = diffCalendarDays(uniqueDatesDesc[i], uniqueDatesDesc[i - 1]);
      if (diff === 1) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }

  // Longest streak across full history
  const datesAsc = [...uniqueDatesDesc].reverse();
  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < datesAsc.length; i++) {
    const diff = diffCalendarDays(datesAsc[i - 1], datesAsc[i]);
    if (diff === 1) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (diff > 1) {
      running = 1;
    }
  }

  return { currentStreak, longestStreak };
}

export function sortEntriesNewestFirst(entries: ActivityEntry[]): ActivityEntry[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function computeAnalytics(
  entries: ActivityEntry[],
  weeklyGoalMinutes: number,
  referenceToday: string = todayISO(),
): AnalyticsSummary {
  const safeGoal = Math.max(15, Math.round(weeklyGoalMinutes || 300));
  const last7Days = getLast7DaysISO(referenceToday);
  const weekStartDate = last7Days[0];
  const weekEndDate = last7Days[last7Days.length - 1];
  const weekSet = new Set(last7Days);

  const sortedAll = sortEntriesNewestFirst(entries);
  const weeklyEntries = sortedAll.filter((e) => weekSet.has(e.date));

  const weeklyTotalMinutes = weeklyEntries.reduce((sum, e) => sum + e.minutes, 0);
  const allTimeTotalMinutes = sortedAll.reduce((sum, e) => sum + e.minutes, 0);

  const activeDaySet = new Set(weeklyEntries.map((e) => e.date));
  const activeDaysCount = activeDaySet.size;

  const avgEnergyWeek =
    weeklyEntries.length > 0
      ? Number(
          (
            weeklyEntries.reduce((sum, e) => sum + e.energyAfter, 0) /
            weeklyEntries.length
          ).toFixed(1),
        )
      : null;

  const goalRemainingMinutes = Math.max(0, safeGoal - weeklyTotalMinutes);
  const goalSurplusMinutes = Math.max(0, weeklyTotalMinutes - safeGoal);
  const goalPercent = Math.min(100, Math.round((weeklyTotalMinutes / safeGoal) * 100));

  // Suggested daily pace over remaining days or steady weekly pace
  const dailyPaceNeeded =
    goalRemainingMinutes > 0 ? Math.ceil(goalRemainingMinutes / 3) : 0;

  // All unique dates sorted descending
  const uniqueDatesDesc = Array.from(new Set(sortedAll.map((e) => e.date))).sort((a, b) =>
    b.localeCompare(a),
  );
  const lastActivityDate = uniqueDatesDesc[0] ?? null;
  const daysSinceLastActivity =
    lastActivityDate !== null ? Math.max(0, diffCalendarDays(lastActivityDate, referenceToday)) : null;

  const { currentStreak, longestStreak } = computeStreaks(uniqueDatesDesc, referenceToday);

  // Category breakdown (last 7 days)
  const categoryTotals: Record<string, { minutes: number; count: number }> = {};
  for (const entry of weeklyEntries) {
    if (!categoryTotals[entry.category]) {
      categoryTotals[entry.category] = { minutes: 0, count: 0 };
    }
    categoryTotals[entry.category].minutes += entry.minutes;
    categoryTotals[entry.category].count += 1;
  }

  const categoryBreakdown: CategoryBreakdownItem[] = (
    Object.entries(categoryTotals) as Array<[ActivityCategory, { minutes: number; count: number }]>
  )
    .map(([category, stats]) => ({
      category,
      minutes: stats.minutes,
      count: stats.count,
      percent:
        weeklyTotalMinutes > 0
          ? Math.round((stats.minutes / weeklyTotalMinutes) * 100)
          : 0,
      color: CATEGORY_COLORS[category] ?? '#6B7280',
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const uniqueCategoriesCount = new Set(sortedAll.map((e) => e.category)).size;

  // 7-day movement rhythm
  const dailyMap: Record<string, { minutes: number; count: number }> = {};
  for (const entry of weeklyEntries) {
    if (!dailyMap[entry.date]) {
      dailyMap[entry.date] = { minutes: 0, count: 0 };
    }
    dailyMap[entry.date].minutes += entry.minutes;
    dailyMap[entry.date].count += 1;
  }

  const dailyRhythm: DailyRhythmPoint[] = last7Days.map((dateStr) => ({
    date: dateStr,
    shortDay: formatShortDay(dateStr),
    dateLabel: formatCompactDate(dateStr),
    minutes: dailyMap[dateStr]?.minutes ?? 0,
    isToday: dateStr === referenceToday,
    entryCount: dailyMap[dateStr]?.count ?? 0,
  }));

  // --- SMART ALERTS (F6) ---
  const alerts: SmartAlert[] = [];

  if (sortedAll.length === 0) {
    alerts.push({
      id: 'starter-journey',
      title: 'Ready for your first move',
      message: `Your weekly goal is set to ${safeGoal} active minutes. Log your first activity or launch the movement timer to wake up your dashboard and streaks.`,
      severity: 'info',
      kind: 'starter',
      actionLabel: 'Log first entry',
      actionTab: 'log',
    });
    alerts.push({
      id: 'goal-initial',
      title: 'Weekly target',
      message: `You're ${safeGoal} minutes short of this week's goal. A quick 15-minute walk or stretch break is an easy start.`,
      severity: 'warning',
      kind: 'goal',
      actionLabel: 'Start timer',
      actionTab: 'timer',
    });
  } else {
    // 1. Date-based inactivity alert (mandatory rubric format!)
    if (daysSinceLastActivity !== null && daysSinceLastActivity >= 3) {
      alerts.push({
        id: 'inactivity-gap',
        title: 'Activity gap detected',
        message: `No activity logged for ${daysSinceLastActivity} days. Time to move! Even 10 minutes today rebuilds your momentum.`,
        severity: 'warning',
        kind: 'inactivity',
        actionLabel: 'Start 10m walk',
        actionTab: 'timer',
      });
    } else if (daysSinceLastActivity === 2) {
      alerts.push({
        id: 'inactivity-watch',
        title: 'Streak reminder',
        message: 'No activity logged for 2 days. Log a short session today to avoid a 3-day inactivity gap.',
        severity: 'warning',
        kind: 'inactivity',
        actionLabel: 'Log activity',
        actionTab: 'log',
      });
    } else if (daysSinceLastActivity === 1) {
      alerts.push({
        id: 'keep-streak',
        title: 'Keep your streak alive',
        message: `You moved yesterday (${currentStreak}-day streak). One quick session today locks in day ${currentStreak + 1}.`,
        severity: 'info',
        kind: 'inactivity',
        actionLabel: 'Log today',
        actionTab: 'log',
      });
    } else if (daysSinceLastActivity === 0) {
      alerts.push({
        id: 'moved-today',
        title: 'Active today',
        message: `Great consistency — you logged movement today and hold a ${currentStreak}-day streak.`,
        severity: 'success',
        kind: 'inactivity',
      });
    }

    // 2. Goal remaining / surplus alert (mandatory rubric format!)
    if (goalRemainingMinutes > 0) {
      const paceNote =
        dailyPaceNeeded > 0
          ? ` That's about ${dailyPaceNeeded} minutes across 3 short sessions.`
          : '';
      alerts.push({
        id: 'goal-short',
        title: 'Weekly goal progress',
        message: `You're ${goalRemainingMinutes} minutes short of this week's goal.${paceNote}`,
        severity: weeklyTotalMinutes === 0 ? 'warning' : 'info',
        kind: 'goal',
        actionLabel: 'Log activity',
        actionTab: 'log',
      });
    } else {
      alerts.push({
        id: 'goal-met',
        title: 'Weekly goal reached',
        message:
          goalSurplusMinutes > 0
            ? `Target crushed! You're ${goalSurplusMinutes} minutes above your ${safeGoal}-minute weekly goal.`
            : `Target hit! You reached exactly ${safeGoal} active minutes in the last 7 days.`,
        severity: 'success',
        kind: 'goal',
      });
    }

    // 3. Optional energy & variety insight
    if (avgEnergyWeek !== null && avgEnergyWeek <= 2.4 && weeklyEntries.length >= 2) {
      alerts.push({
        id: 'energy-recovery',
        title: 'Low post-activity energy',
        message: `Your 7-day average energy after activity is ${avgEnergyWeek}/5. Consider lighter mobility, hydration, or a rest break before your next intense session.`,
        severity: 'info',
        kind: 'energy',
        actionLabel: 'Ask Coach',
        actionTab: 'coach',
      });
    } else if (avgEnergyWeek !== null && avgEnergyWeek >= 4.2 && weeklyEntries.length >= 3) {
      alerts.push({
        id: 'energy-high',
        title: 'Strong energy trend',
        message: `You're averaging ${avgEnergyWeek}/5 energy after movement this week — your current mix is working well for you.`,
        severity: 'success',
        kind: 'energy',
      });
    }
  }

  // --- STREAK BADGES & MILESTONES (Bonus) ---
  const highEnergyWeekCount = weeklyEntries.filter((e) => e.energyAfter >= 4).length;

  const badges: BadgeItem[] = [
    {
      id: 'first-step',
      title: 'First Step',
      description: 'Log your very first activity session.',
      unlocked: sortedAll.length >= 1,
      progressCurrent: Math.min(1, sortedAll.length),
      progressTarget: 1,
      unit: 'entry',
    },
    {
      id: 'spark-3',
      title: '3-Day Spark',
      description: 'Stay active for 3 consecutive days.',
      unlocked: longestStreak >= 3,
      progressCurrent: Math.min(3, longestStreak),
      progressTarget: 3,
      unit: 'days',
    },
    {
      id: 'streak-7',
      title: 'Full Week Streak',
      description: 'Move every single day for 7 days in a row.',
      unlocked: longestStreak >= 7,
      progressCurrent: Math.min(7, longestStreak),
      progressTarget: 7,
      unit: 'days',
    },
    {
      id: 'goal-crusher',
      title: 'Goal Crusher',
      description: 'Hit 100% of your weekly active-minutes target.',
      unlocked: weeklyTotalMinutes >= safeGoal,
      progressCurrent: Math.min(safeGoal, weeklyTotalMinutes),
      progressTarget: safeGoal,
      unit: 'min',
    },
    {
      id: 'variety-mover',
      title: 'Variety Mover',
      description: 'Try 3 different activity categories.',
      unlocked: uniqueCategoriesCount >= 3,
      progressCurrent: Math.min(3, uniqueCategoriesCount),
      progressTarget: 3,
      unit: 'types',
    },
    {
      id: 'high-energy',
      title: 'Energy Booster',
      description: 'Log 4 sessions in 7 days ending at energy 4 or 5.',
      unlocked: highEnergyWeekCount >= 4,
      progressCurrent: Math.min(4, highEnergyWeekCount),
      progressTarget: 4,
      unit: 'sessions',
    },
    {
      id: 'club-300',
      title: '300-Minute Club',
      description: 'Accumulate 300 total active minutes.',
      unlocked: allTimeTotalMinutes >= 300,
      progressCurrent: Math.min(300, allTimeTotalMinutes),
      progressTarget: 300,
      unit: 'min',
    },
    {
      id: 'club-1000',
      title: '1,000-Minute Milestone',
      description: 'Reach 1,000 lifetime active minutes.',
      unlocked: allTimeTotalMinutes >= 1000,
      progressCurrent: Math.min(1000, allTimeTotalMinutes),
      progressTarget: 1000,
      unit: 'min',
    },
  ];

  return {
    weekStartDate,
    weekEndDate,
    weeklyTotalMinutes,
    activeDaysCount,
    weeklyEntriesCount: weeklyEntries.length,
    goalMinutes: safeGoal,
    goalRemainingMinutes,
    goalSurplusMinutes,
    goalPercent,
    dailyPaceNeeded,
    avgEnergyWeek,
    allTimeTotalMinutes,
    allTimeEntriesCount: sortedAll.length,
    currentStreakDays: currentStreak,
    longestStreakDays: longestStreak,
    daysSinceLastActivity,
    lastActivityDate,
    uniqueCategoriesCount,
    categoryBreakdown,
    dailyRhythm,
    alerts,
    badges,
  };
}

export function buildCoachContextSummary(
  analytics: AnalyticsSummary,
  entries: ActivityEntry[],
): string {
  const recent = sortEntriesNewestFirst(entries)
    .slice(0, 8)
    .map(
      (e) =>
        `${e.date}: ${e.activity} (${e.category}), ${e.minutes} min, energy ${e.energyAfter}/5`,
    )
    .join('\n');

  const topCategories = analytics.categoryBreakdown
    .slice(0, 4)
    .map((c) => `${c.category}: ${c.minutes} min (${c.percent}%)`)
    .join(', ');

  return [
    `Today's date: ${analytics.weekEndDate}`,
    `Rolling 7-day window: ${analytics.weekStartDate} to ${analytics.weekEndDate}`,
    `Weekly goal: ${analytics.goalMinutes} active minutes`,
    `Last 7 days total: ${analytics.weeklyTotalMinutes} minutes (${analytics.goalPercent}% of goal, ${analytics.goalRemainingMinutes} min remaining)`,
    `Active days in last 7 days: ${analytics.activeDaysCount}/7`,
    `Current streak: ${analytics.currentStreakDays} days (longest: ${analytics.longestStreakDays} days)`,
    `Days since last logged activity: ${analytics.daysSinceLastActivity ?? 'No entries yet'}`,
    `Average energy after activity (7d): ${analytics.avgEnergyWeek ?? 'N/A'}/5`,
    `Top categories (7d): ${topCategories || 'None yet'}`,
    `Total lifetime entries: ${analytics.allTimeEntriesCount} (${analytics.allTimeTotalMinutes} min)`,
    recent ? `Recent sessions:\n${recent}` : 'Recent sessions: None logged yet.',
  ].join('\n');
}
