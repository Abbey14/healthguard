import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { NotificationService } from './notification.service';
import { BADGE_DEFINITIONS, BadgeDefinition } from '../data/badge-definitions';

// ============================
// INTERFACES
// ============================

export interface DailyHealthScore {
  id?: string;
  date: string;
  total_score: number;
  medication_score: number;
  diary_score: number;
  checklist_score: number;
  activity_score: number;
  sleep_score: number;
  weight_score: number;
  details: ScoreDetails;
}

export interface ScoreDetails {
  medication?: { total: number; taken: number; rate: number };
  diary?: { entries: number; logged: boolean };
  checklist?: { total: number; completed: number; rate: number };
  activity?: { steps: number; goal: number };
  sleep?: { hours: number; goal: number };
  weight?: { logged_this_week: boolean };
}

export interface StreakData {
  streak_type: string;
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
  streak_start_date: string | null;
}

export interface EarnedBadge {
  id: string;
  badge_id: string;
  badge_name: string;
  badge_description: string;
  badge_icon: string;
  badge_category: string;
  badge_tier: string;
  earned_at: string;
  notified: boolean;
}

// ============================
// SERVICE
// ============================

@Injectable({ providedIn: 'root' })
export class GamificationService {
  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);
  private toast = inject(NotificationService);

  // State
  todayScore = signal<DailyHealthScore | null>(null);
  streaks = signal<StreakData[]>([]);
  earnedBadges = signal<EarnedBadge[]>([]);
  newlyEarnedBadges = signal<EarnedBadge[]>([]);
  loading = signal(false);
  scoreHistory = signal<DailyHealthScore[]>([]);

  // Computed
  totalBadges = computed(() => this.earnedBadges().length);

  primaryStreak = computed(() => {
    const active = this.streaks().filter(s => s.current_streak > 0);
    if (active.length === 0) return null;
    return active.reduce((best, s) => s.current_streak > best.current_streak ? s : best);
  });

  medicationStreak = computed(() => this.streaks().find(s => s.streak_type === 'medication'));
  diaryStreak = computed(() => this.streaks().find(s => s.streak_type === 'diary'));
  activityStreak = computed(() => this.streaks().find(s => s.streak_type === 'activity'));
  checklistStreak = computed(() => this.streaks().find(s => s.streak_type === 'checklist'));
  overallStreak = computed(() => this.streaks().find(s => s.streak_type === 'overall'));

  // ============ MAIN INITIALIZATION ============

  async initialize(): Promise<void> {
    this.loading.set(true);
    try {
      const profileId = this.getProfileId();
      if (!profileId) return;

      // Run all computations in parallel
      await Promise.all([
        this.computeTodayScore(),
        this.computeAllStreaksOptimized(),
        this.loadEarnedBadges(),
        this.loadScoreHistory(14),
      ]);

      // Check for new badges (must run after streaks + score are computed)
      await this.checkAndAwardBadges();

      // Show celebrations for newly earned badges
      this.showCelebrations();
    } catch (err) {
      console.error('[Gamification] Init failed:', err);
    } finally {
      this.loading.set(false);
    }
  }

  // ============ DAILY HEALTH SCORE ============

  async computeTodayScore(): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    const today = new Date().toISOString().split('T')[0];
    const score: DailyHealthScore = {
      date: today,
      total_score: 0,
      medication_score: 0,
      diary_score: 0,
      checklist_score: 0,
      activity_score: 0,
      sleep_score: 0,
      weight_score: 0,
      details: {},
    };

    // Load all data in parallel for today's score
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split('T')[0];

    const [currentMeds, adherenceToday, diaryResult, checklistAdherence, wearableToday, weightRecent] = await Promise.all([
      this.supabase.client
        .from('medications_tracker')
        .select('id, frequency')
        .eq('profile_id', profileId)
        .eq('status', 'current')
        .then(r => r.data || []),

      this.supabase.client
        .from('medication_adherence')
        .select('medication_id, status')
        .eq('profile_id', profileId)
        .eq('date', today)
        .then(r => r.data || []),

      this.supabase.client
        .from('lifestyle_diary')
        .select('id', { count: 'exact', head: true })
        .eq('profile_id', profileId)
        .gte('created_at', today + 'T00:00:00')
        .lte('created_at', today + 'T23:59:59'),

      this.supabase.client
        .from('checklist_adherence')
        .select('total_items, completed_items, adherence_pct')
        .eq('user_id', userId)
        .eq('date', today)
        .maybeSingle()
        .then(r => r.data),

      this.supabase.client
        .from('wearable_data')
        .select('steps, sleep_duration_minutes')
        .eq('profile_id', profileId)
        .eq('date', today)
        .maybeSingle()
        .then(r => r.data),

      this.supabase.client
        .from('body_composition')
        .select('id', { count: 'exact', head: true })
        .eq('profile_id', profileId)
        .gte('measured_at', sevenDaysAgoStr),
    ]);

    // --- MEDICATION (max 25 points) ---
    const dueMeds = currentMeds.filter(m => m.frequency !== 'as_needed');
    if (dueMeds.length > 0) {
      const takenCount = adherenceToday.filter(a => a.status === 'taken').length;
      const rate = Math.round((takenCount / dueMeds.length) * 100);
      score.medication_score = Math.round((rate / 100) * 25);
      score.details.medication = { total: dueMeds.length, taken: takenCount, rate };
    } else {
      score.medication_score = 25;
      score.details.medication = { total: 0, taken: 0, rate: 100 };
    }

    // --- DIARY (max 15 points) ---
    const diaryCount = diaryResult.count || 0;
    const diaryLogged = diaryCount > 0;
    score.diary_score = diaryLogged ? 15 : 0;
    score.details.diary = { entries: diaryCount, logged: diaryLogged };

    // --- CHECKLIST (max 15 points) ---
    if (checklistAdherence && checklistAdherence.total_items > 0) {
      const checklistRate = Number(checklistAdherence.adherence_pct) || 0;
      score.checklist_score = Math.round((checklistRate / 100) * 15);
      score.details.checklist = {
        total: checklistAdherence.total_items,
        completed: checklistAdherence.completed_items,
        rate: Math.round(checklistRate),
      };
    } else {
      score.checklist_score = 15;
      score.details.checklist = { total: 0, completed: 0, rate: 100 };
    }

    // --- ACTIVITY (max 20 points) ---
    const steps = wearableToday?.steps || 0;
    const stepsGoal = 7000;
    const stepsRate = Math.min(steps / stepsGoal, 1);
    score.activity_score = Math.round(stepsRate * 20);
    score.details.activity = { steps, goal: stepsGoal };

    // --- SLEEP (max 20 points) ---
    const sleepMinutes = wearableToday?.sleep_duration_minutes || 0;
    const sleepHours = sleepMinutes / 60;
    const sleepGoal = 7.5;
    if (sleepHours > 0) {
      let sleepRate = 0;
      if (sleepHours >= 7 && sleepHours <= 9) {
        sleepRate = 1;
      } else if (sleepHours < 7) {
        sleepRate = sleepHours / 7;
      } else {
        sleepRate = Math.max(0.5, 1 - (sleepHours - 9) * 0.15);
      }
      score.sleep_score = Math.round(sleepRate * 20);
    } else {
      score.sleep_score = 0;
    }
    score.details.sleep = { hours: parseFloat(sleepHours.toFixed(1)), goal: sleepGoal };

    // --- WEIGHT (max 5 points) ---
    const weightLogged = (weightRecent.count || 0) > 0;
    score.weight_score = weightLogged ? 5 : 0;
    score.details.weight = { logged_this_week: weightLogged };

    // --- TOTAL ---
    score.total_score = score.medication_score + score.diary_score + score.checklist_score +
                        score.activity_score + score.sleep_score + score.weight_score;

    // Save to DB (upsert)
    await this.supabase.client
      .from('daily_health_scores')
      .upsert({
        user_id: userId,
        profile_id: profileId,
        date: today,
        total_score: score.total_score,
        medication_score: score.medication_score,
        diary_score: score.diary_score,
        checklist_score: score.checklist_score,
        activity_score: score.activity_score,
        sleep_score: score.sleep_score,
        weight_score: score.weight_score,
        details: score.details,
      }, { onConflict: 'profile_id,date' });

    this.todayScore.set(score);
  }

  // ============ STREAKS (OPTIMIZED BATCH) ============

  async computeAllStreaksOptimized(): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    const today = new Date();
    const yearAgo = new Date(today);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    const yearAgoStr = yearAgo.toISOString().split('T')[0];
    const todayStr = today.toISOString().split('T')[0];

    // Batch load ALL data in parallel
    const [meds, adherence, diaryDates, checklistData, wearableData, existingStreaks] = await Promise.all([
      this.supabase.client
        .from('medications_tracker')
        .select('id, frequency')
        .eq('profile_id', profileId)
        .eq('status', 'current')
        .then(r => r.data || []),

      this.supabase.client
        .from('medication_adherence')
        .select('date, status')
        .eq('profile_id', profileId)
        .gte('date', yearAgoStr)
        .then(r => r.data || []),

      this.supabase.client
        .from('lifestyle_diary')
        .select('created_at')
        .eq('profile_id', profileId)
        .gte('created_at', yearAgoStr)
        .then(r => (r.data || []).map((d: { created_at: string }) => d.created_at.split('T')[0])),

      this.supabase.client
        .from('checklist_adherence')
        .select('date, total_items, completed_items, adherence_pct')
        .eq('user_id', userId)
        .gte('date', yearAgoStr)
        .then(r => r.data || []),

      this.supabase.client
        .from('wearable_data')
        .select('date, steps, sleep_duration_minutes')
        .eq('profile_id', profileId)
        .gte('date', yearAgoStr)
        .then(r => r.data || []),

      this.supabase.client
        .from('user_streaks')
        .select('streak_type, longest_streak')
        .eq('profile_id', profileId)
        .then(r => r.data || []),
    ]);

    // Pre-process into date-keyed maps
    const dueMedCount = meds.filter(m => m.frequency !== 'as_needed').length;

    // Adherence by date
    const adherenceByDate = new Map<string, { taken: number; total: number }>();
    for (const a of adherence) {
      if (!adherenceByDate.has(a.date)) adherenceByDate.set(a.date, { taken: 0, total: 0 });
      const day = adherenceByDate.get(a.date)!;
      day.total++;
      if (a.status === 'taken' || a.status === 'skipped') day.taken++;
    }

    // Diary dates set
    const diaryDatesSet = new Set(diaryDates);

    // Checklist by date
    const checklistByDate = new Map<string, { total: number; completed: number; pct: number }>();
    for (const c of checklistData) {
      checklistByDate.set(c.date, {
        total: c.total_items || 0,
        completed: c.completed_items || 0,
        pct: Number(c.adherence_pct) || 0,
      });
    }

    // Wearable by date
    const wearableByDate = new Map<string, { steps: number; sleep_minutes: number }>();
    for (const w of wearableData) {
      wearableByDate.set(w.date, {
        steps: w.steps || 0,
        sleep_minutes: w.sleep_duration_minutes || 0,
      });
    }

    // Existing longest streaks map
    const longestMap = new Map<string, number>();
    for (const s of existingStreaks) {
      longestMap.set(s.streak_type, s.longest_streak);
    }

    // Streak computation helper (in-memory, zero DB calls)
    function computeStreakFromMap(
      type: string,
      isDayActive: (dateStr: string) => boolean,
    ): StreakData {
      let streak = 0;
      let startDate: string | null = null;
      let lastActive: string | null = null;

      for (let i = 0; i < 365; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];

        if (isDayActive(dateStr)) {
          streak++;
          if (i === 0) lastActive = dateStr;
          startDate = dateStr;
        } else {
          if (i === 0) continue; // today may be incomplete
          break;
        }
      }

      const longest = Math.max(streak, longestMap.get(type) || 0);

      return {
        streak_type: type,
        current_streak: streak,
        longest_streak: longest,
        last_active_date: lastActive,
        streak_start_date: startDate,
      };
    }

    // Medication streak
    const medStreak = computeStreakFromMap('medication', (date) => {
      if (dueMedCount === 0) return true;
      const day = adherenceByDate.get(date);
      if (!day) return false;
      return day.taken >= dueMedCount;
    });

    // Diary streak
    const diaryStreak = computeStreakFromMap('diary', (date) => diaryDatesSet.has(date));

    // Checklist streak (80%+ completion)
    const clStreak = computeStreakFromMap('checklist', (date) => {
      const day = checklistByDate.get(date);
      if (!day || day.total === 0) return true; // no items = maintained
      return day.pct >= 80;
    });

    // Activity streak (5000+ steps)
    const actStreak = computeStreakFromMap('activity', (date) => {
      const w = wearableByDate.get(date);
      return (w?.steps || 0) >= 5000;
    });

    // Sleep streak (7+ hours)
    const sleepStreak = computeStreakFromMap('sleep_7h', (date) => {
      const w = wearableByDate.get(date);
      return ((w?.sleep_minutes || 0) / 60) >= 7;
    });

    // Weekly weight streak
    const weightStreak = await this.computeWeeklyWeightStreak(profileId, longestMap.get('weekly_weight') || 0);

    // Overall streak (all active on same days)
    const overallStreak = computeStreakFromMap('overall', (date) => {
      const medActive = dueMedCount === 0 || ((adherenceByDate.get(date)?.taken || 0) >= dueMedCount);
      const diaryActive = diaryDatesSet.has(date);
      const clDay = checklistByDate.get(date);
      const clActive = !clDay || clDay.total === 0 || clDay.pct >= 80;
      const actActive = (wearableByDate.get(date)?.steps || 0) >= 5000;
      return medActive && diaryActive && clActive && actActive;
    });

    const allStreaks = [medStreak, diaryStreak, clStreak, actStreak, sleepStreak, weightStreak, overallStreak];

    // Save all streaks to DB
    for (const streak of allStreaks) {
      await this.supabase.client
        .from('user_streaks')
        .upsert({
          user_id: userId,
          profile_id: profileId,
          streak_type: streak.streak_type,
          current_streak: streak.current_streak,
          longest_streak: streak.longest_streak,
          last_active_date: streak.last_active_date,
          streak_start_date: streak.streak_start_date,
        }, { onConflict: 'profile_id,streak_type' });
    }

    this.streaks.set(allStreaks);
  }

  private async computeWeeklyWeightStreak(profileId: string, prevLongest: number): Promise<StreakData> {
    // Check if weight was logged each of the last N weeks
    let streak = 0;
    let startDate: string | null = null;
    let lastActive: string | null = null;

    for (let w = 0; w < 52; w++) {
      const weekEnd = new Date();
      weekEnd.setDate(weekEnd.getDate() - (w * 7));
      const weekStart = new Date(weekEnd);
      weekStart.setDate(weekStart.getDate() - 6);

      const { count } = await this.supabase.client
        .from('body_composition')
        .select('id', { count: 'exact', head: true })
        .eq('profile_id', profileId)
        .gte('measured_at', weekStart.toISOString().split('T')[0])
        .lte('measured_at', weekEnd.toISOString().split('T')[0] + 'T23:59:59');

      if ((count || 0) > 0) {
        streak++;
        if (w === 0) lastActive = weekEnd.toISOString().split('T')[0];
        startDate = weekStart.toISOString().split('T')[0];
      } else {
        if (w === 0) continue; // this week may not have happened yet
        break;
      }
    }

    return {
      streak_type: 'weekly_weight',
      current_streak: streak,
      longest_streak: Math.max(streak, prevLongest),
      last_active_date: lastActive,
      streak_start_date: startDate,
    };
  }

  // ============ BADGE CHECKING ============

  async loadEarnedBadges(): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const { data } = await this.supabase.client
      .from('user_achievements')
      .select('*')
      .eq('profile_id', profileId)
      .order('earned_at', { ascending: false });

    this.earnedBadges.set(data || []);
  }

  async checkAndAwardBadges(): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    const earned = new Set(this.earnedBadges().map(b => b.badge_id));
    const newBadges: EarnedBadge[] = [];

    for (const badge of BADGE_DEFINITIONS) {
      if (earned.has(badge.id)) continue;

      const unlocked = await this.checkBadgeCondition(badge, profileId, userId);

      if (unlocked) {
        const { data, error } = await this.supabase.client
          .from('user_achievements')
          .insert({
            user_id: userId,
            profile_id: profileId,
            badge_id: badge.id,
            badge_name: badge.name,
            badge_description: badge.description,
            badge_icon: badge.icon,
            badge_category: badge.category,
            badge_tier: badge.tier,
            notified: false,
          })
          .select()
          .single();

        if (data && !error) {
          newBadges.push(data);
        }
      }
    }

    if (newBadges.length > 0) {
      this.newlyEarnedBadges.set(newBadges);
      await this.loadEarnedBadges();
    }
  }

  private async checkBadgeCondition(badge: BadgeDefinition, profileId: string, userId: string): Promise<boolean> {
    const { type, metric, threshold } = badge.condition;

    switch (type) {
      case 'streak': {
        const streak = this.streaks().find(s => s.streak_type === metric);
        return (streak?.longest_streak || 0) >= threshold;
      }

      case 'count': {
        let count = 0;
        switch (metric) {
          case 'medical_records': {
            const r = await this.supabase.client
              .from('medical_records')
              .select('id', { count: 'exact', head: true })
              .eq('profile_id', profileId);
            count = r.count || 0;
            break;
          }
          case 'medication_reviews': {
            const r = await this.supabase.client
              .from('medication_reviews')
              .select('id', { count: 'exact', head: true })
              .eq('profile_id', profileId);
            count = r.count || 0;
            break;
          }
          case 'lifestyle_summaries': {
            const r = await this.supabase.client
              .from('lifestyle_summaries')
              .select('id', { count: 'exact', head: true })
              .eq('profile_id', profileId)
              .eq('status', 'completed');
            count = r.count || 0;
            break;
          }
          case 'health_profiles': {
            const r = await this.supabase.client
              .from('health_profiles')
              .select('id', { count: 'exact', head: true })
              .eq('auth_user_id', userId);
            count = r.count || 0;
            break;
          }
        }
        return count >= threshold;
      }

      case 'milestone': {
        if (metric === 'onboarding_completed') {
          const { data } = await this.supabase.client
            .from('user_settings')
            .select('onboarding_completed')
            .eq('user_id', userId)
            .maybeSingle();
          return data?.onboarding_completed === true;
        }
        return false;
      }

      case 'score': {
        const s = this.todayScore();
        if (!s) return false;
        return s.total_score >= threshold;
      }

      default:
        return false;
    }
  }

  // ============ CELEBRATIONS ============

  showCelebrations(): void {
    const newBadges = this.newlyEarnedBadges();
    if (newBadges.length === 0) return;

    for (let i = 0; i < newBadges.length; i++) {
      const badge = newBadges[i];
      const badgeDef = BADGE_DEFINITIONS.find(b => b.id === badge.badge_id);

      setTimeout(() => {
        this.toast.success(
          `${badgeDef?.celebrationEmoji || '\u{1F389}'} New Badge: ${badge.badge_name}! \u{2014} ${badge.badge_description}`
        );
      }, i * 2000);

      // Mark as notified
      this.supabase.client
        .from('user_achievements')
        .update({ notified: true })
        .eq('id', badge.id)
        .then(() => {});
    }
  }

  // ============ SCORE HISTORY ============

  async loadScoreHistory(days: number): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data } = await this.supabase.client
      .from('daily_health_scores')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', startDate.toISOString().split('T')[0])
      .order('date', { ascending: true });

    this.scoreHistory.set(data || []);
  }

  // ============ REFRESH (call after user actions) ============

  async refresh(): Promise<void> {
    await this.computeTodayScore();
    await this.computeAllStreaksOptimized();
    await this.checkAndAwardBadges();
    this.showCelebrations();
  }

  // ============ HELPERS ============

  private getProfileId(): string | null {
    return this.profileService.activeProfileId() || null;
  }

  private async getUserId(): Promise<string | null> {
    const { data: { user } } = await this.supabase.client.auth.getUser();
    return user?.id || null;
  }
}
