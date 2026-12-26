
import { useState, useEffect, useRef, useMemo } from 'react';
import type { CSSProperties } from 'react';
import {
  Activity, AlertTriangle, ArrowDown, ArrowRight, BarChart3, BedDouble, BookOpen, Brain,
  CheckCircle2, ChevronDown, Clock3, Coffee, Cpu, Fingerprint, Flame, Gauge, HeartPulse,
  History, Keyboard, LayoutGrid, Lightbulb, MessageSquareText, Mic, Moon, Pause, Play,
  Repeat, RotateCcw, ShieldCheck, Smartphone, Sparkles, Square, Sun, Sunrise, Sunset,
  Target, Timer, TrendingDown, TrendingUp, Volume2, Waves, X, XCircle, Zap,
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════════════════════
   AURA LOG OS — 100% OFFLINE, ON-DEVICE PSYCHOLOGICAL VOICE BRAIN
   Warm Dark Bento edition. Zero external APIs. Zero fetches. Everything runs
   locally in this file:
   • Real-time vocal biomarker DSP  (AudioContext + AnalyserNode)
   • On-device speech-to-text       (native SpeechRecognition + full fallbacks)
   • Local NLP / psychology brain   (analyzeEntryLocally — rule-based, weighted)
   • Multi-timeline pattern graph   (localStorage, Mon–Sun / MM-DD indexing)
   • Offline PWA                    (blob manifest + service worker registration)
   ═══════════════════════════════════════════════════════════════════════════ */

/* ─────────────────────────────── Types ─────────────────────────────── */

type SlotKey = 'Morning' | 'Afternoon' | 'Evening' | 'Night';
type EventKind = 'Completed Task' | 'Missed Goal' | 'Distraction' | 'Energy Crash' | 'Emotional Shift' | 'Note';
type BiomarkerState = 'Calm & Sharp' | 'Peak Flow' | 'High Stress' | 'Cognitive Fatigue';
type View = 1 | 2 | 3 | 4;

interface Acoustics { avgEnergy: number; variance: number; pauseRatio: number; }

interface TimelineEvent { slot: SlotKey; text: string; kind: EventKind; energy: number; }

interface Bias { id: string; name: string; evidence: string; reframe: string; }

interface HabitStatus { id: string; label: string; iconKey: string; status: 'completed' | 'broken' | 'none'; streak: number; }

interface Analysis {
  events: TimelineEvent[];
  energyCurve: (number | null)[];
  primaryProblem: string;
  primaryKind: EventKind;
  rootTriggerLabel: string;
  microFix: string;
  memoryScore: number;
  promises: { text: string; kept: boolean }[];
  stability: number;
  biomarker: BiomarkerState;
  biases: Bias[];
  habits: HabitStatus[];
  causal: { early: string; mid: string; outcome: string };
  acoustics: Acoustics;
  wordCount: number;
  fillerCount: number;
}

interface Entry {
  id: string;
  dateKey: string;   // YYYY-MM-DD
  dayOfWeek: number; // 0 = Sun
  monthDay: string;  // MM-DD
  dom: number;       // day of month
  ts: number;
  label: string;
  transcript: string;
  analysis: Analysis;
}

interface WeekdayStat { dow: number; avg: number; worstSlot: SlotKey; friction: EventKind; n: number; }

interface BIPEvent extends Event { prompt: () => void; userChoice?: Promise<{ outcome: string }>; }

interface SRAlternative { transcript: string; }
interface SRResult { isFinal: boolean; length: number; [index: number]: SRAlternative; }
interface SREvent { resultIndex: number; results: { length: number; [index: number]: SRResult }; }
interface SRErrorEvent { error: string; }
interface SRInstance {
  continuous: boolean; interimResults: boolean; lang: string;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
}
type SRCtor = new () => SRInstance;

/* ─────────────────────── Safe localStorage wrapper ───────────────────────
   Sandboxed previews (opaque origin) throw on localStorage access — fall
   back to an in-memory map so the OS still works, then persist normally
   once installed / deployed. */

const DB_KEY = 'aura_offline_db_v1';
const memStore: Record<string, string> = {};
const safeLS = {
  get(key: string): string | null {
    try { return window.localStorage.getItem(key); } catch { return memStore[key] ?? null; }
  },
  set(key: string, value: string): void {
    try { window.localStorage.setItem(key, value); } catch { memStore[key] = value; }
  },
  del(key: string): void {
    try { window.localStorage.removeItem(key); } catch { delete memStore[key]; }
  },
};

/* ───────────────────────────── Lexicons ───────────────────────────── */

const SLOT_TERMS: Record<SlotKey, string[]> = {
  Morning: ['morning', 'subah', 'fajr', 'sehar', 'breakfast', 'woke up', 'wake up', 'nashta', 'brunch', 'after waking'],
  Afternoon: ['afternoon', 'dopahar', 'midday', 'lunch', 'zuhr', 'zohr', 'noon', 'after lunch'],
  Evening: ['evening', 'shaam', 'sham ', 'maghrib', 'dinner', 'sunset', 'asar', 'asr', 'teatime'],
  Night: ['night', 'raat', 'isha', 'midnight', 'before bed', 'bedtime', 'slept', 'sleep', 'sone', 'sleeping'],
};

const KIND_TERMS: Record<Exclude<EventKind, 'Note'>, string[]> = {
  'Completed Task': [
    'finished', 'completed', 'done', 'studied', 'study', 'revised', 'revision', 'assignment', 'submitted',
    'attended', 'lecture', 'class', 'notes', 'workout', 'gym', 'exercise', 'walk', 'ran', 'prayed', 'namaz',
    'fajr', 'read', 'twenty pages', 'quiz', 'cleaned', 'cooked', 'planned', 'woke up', 'woke', 'breakfast',
    'lunch', 'dinner', 'meeting', 'helped', 'practiced', 'shipped', 'solved', 'one hour', 'two hours',
    'three hours', 'sharp', 'focused', 'productive', 'great', 'refreshing', 'cricket', 'rested', 'alhamdulillah',
  ],
  'Missed Goal': [
    'missed', 'missed', 'skipped', 'skipped', 'forgot', 'forgot', 'procrastinat', 'procrastinat',
    "couldn't", "couldn't", 'could not', "didn't", "didn't", 'did not', 'planned to', 'told myself',
    'was supposed', 'pending', 'left undone', 'der se', 'nahi', 'reh gaya', 'only finished', 'barely',
    'went badly', 'badly', 'ruined', 'wasted',
  ],
  Distraction: [
    'reels', 'scroll', 'instagram', 'tiktok', 'youtube', 'shorts', 'netflix', 'binge', 'watched',
    'phone', 'whatsapp', 'gaming', 'distracted', 'time went', 'timepass',
  ],
  'Energy Crash': [
    'tired', 'exhausted', 'drained', 'sleepy', 'thak', 'headache', 'sar dard', 'burnout', 'crash',
    'low energy', 'weak', 'nap', 'napped', 'no energy', 'heavy', 'zapped',
  ],
  'Emotional Shift': [
    'angry', 'frustrated', 'stressed', 'anxious', 'upset', 'sad', 'happy', 'excited', 'grateful',
    'motivated', 'calm', 'peaceful', 'proud', 'guilt', 'guilty', 'ashamed', 'khush', 'ghussa',
    'pareshan', 'felt', 'lazy', 'annoyed',
  ],
};

const NEG_WINDOW_RE = /\b(not|no|never|nahi|missed|skipped|forgot|barely|hardly)\b|n't\b/i;

const FILLER_RE = /\b(um+|uh+|er+|hmm+|like|you know|i mean|basically|actually|kinda|sort of)\b/gi;
const FORGOT_PHRASES = ['i forgot', 'yaad nahi', 'what was it', 'pata nahi', 'bhool', "can't remember", 'dont remember', "don't remember", 'no idea', 'slipped my mind'];

const STOPWORDS = new Set([
  'will', 'going', 'plan', 'planning', 'promise', 'promised', 'must', 'need', 'have', 'has', 'want',
  'tomorrow', 'next', 'time', 'this', 'that', 'with', 'from', 'while', 'instead', 'build', 'proper',
  'start', 'right', 'after', 'before', 'when', 'then', 'also', 'very', 'really', 'some', 'more', 'than',
  'them', 'they', 'there', 'here', 'been', 'being', 'make', 'made', 'take', 'took', 'get', 'got', 'give',
  'keep', 'kept', 'your', 'you', 'our', 'him', 'her', 'his', 'hers', 'she', 'was', 'were', 'are', 'the',
  'and', 'for', 'not', 'but', 'insha', 'inshallah', 'allah', 'alhamdulillah', 'kal',
]);

const TRIGGERS: { id: string; label: string; terms: string[]; fix: string }[] = [
  {
    id: 'sleep', label: 'Late-night sleep debt', terms: ['slept at', 'slept late', 'sleeping at', 'late night', '2 am', '1 am', '3 am', '4 am', '1:30 am', 'overslept', 'woke up late', 'woke late', 'neend', 'raat ko der'],
    fix: "Anchor a hard wind-down alarm 30 minutes before target sleep time tonight — phone charges outside arm's reach.",
  },
  {
    id: 'phone', label: 'Dopamine scrolling loop', terms: ['reels', 'scroll', 'instagram', 'tiktok', 'youtube', 'shorts', 'netflix', 'binge', 'gaming'],
    fix: 'Run one 25-minute no-phone sprint right after lunch tomorrow — park the phone in another room, not your pocket.',
  },
  {
    id: 'food', label: 'Skipped fuel (breakfast / meals)', terms: ['skipped breakfast', 'no breakfast', 'skipped lunch', 'without breakfast', 'nashta nahi', 'just chai', 'only chai'],
    fix: 'Prep a zero-effort breakfast tonight (bananas, dates, boiled eggs) so tomorrow morning has no excuse.',
  },
  {
    id: 'mood', label: 'Emotional residue carried into the day', terms: ['angry', 'frustrated', 'stressed', 'anxious', 'upset', 'ghussa', 'pareshan', 'irritated'],
    fix: 'Before opening any screen tomorrow, do a 5-minute paper brain-dump — name the emotion, then pick one small win.',
  },
  {
    id: 'chaos', label: 'No morning structure / overwhelm', terms: ['rushed', 'no plan', "didn't know where to start", 'confused', 'overwhelmed', 'chaos', 'kya karu', 'woke past'],
    fix: "Tonight, write tomorrow's ONE keystone task on paper — start it within 30 minutes of waking, before any feed.",
  },
];

const FIX_BY_KIND: Record<string, string> = {
  'Missed Goal': "Break tomorrow's missed goal into a 10-minute starter version and schedule it before 12:00 PM.",
  Distraction: "Batch tomorrow's feeds into two 15-minute windows — outside those, the phone lives in another room.",
  'Energy Crash': 'Front-load protein + water tomorrow and take a 10-minute walk right after lunch instead of a screen nap.',
  'Emotional Shift': "Name yesterday's emotion on paper tonight, then pick one controllable action to neutralize it at 9:00 AM.",
  'Completed Task': 'Tomorrow, protect the streak: repeat the same first win within 30 minutes of waking.',
  Note: 'Pick ONE keystone task for tomorrow and start it before any screen.',
};

const BIAS_DEFS: { id: string; name: string; terms: string[]; reframe: string }[] = [
  {
    id: 'all-or-nothing', name: 'All-or-Nothing Perfectionism',
    terms: ['ruined', 'completely failed', 'all day wasted', 'total disaster', 'sab kharab', 'barbaad', 'completely wasted', 'useless day', 'nothing done', 'zero progress', 'wasted the whole'],
    reframe: 'One broken block is not a broken day — judge tomorrow by your next single action, not your worst hour.',
  },
  {
    id: 'external-locus', name: 'External Locus / Blame Shifting',
    terms: ['because of', 'due to', 'blamed', 'blame the', 'weather', 'traffic', 'kismat', 'bad luck', 'load shedding', 'internet was', 'my mood', 'because he', 'because she', 'because they'],
    reframe: 'Split it: 10% world, 90% response. What was the one controllable lever you skipped today?',
  },
  {
    id: 'decision-fatigue', name: 'Decision Fatigue & Overwhelm',
    terms: ['too much', "didn't know where to start", 'did not know where to start', 'confused', 'overwhelmed', 'so many things', 'kya karu', "couldn't decide", 'no plan', 'chaos'],
    reframe: 'When everything feels urgent, pick the smallest 10-minute version of one task and start it immediately.',
  },
  {
    id: 'dopamine-loop', name: 'Dopamine Loop Trap',
    terms: ['reels', 'shorts', 'scrolling', 'scrolled', 'scroll', 'youtube', 'instagram', 'tiktok', 'netflix', 'binge', 'gaming'],
    reframe: 'The loop is a cue → routine → reward circuit. Change the cue (phone in another room) instead of fighting the urge.',
  },
];

const HABITS: { id: string; label: string; iconKey: string; terms: string[]; invert: boolean }[] = [
  { id: 'fajr', label: 'Fajr / Early Prayer', iconKey: 'moon', terms: ['fajr', 'namaz', 'prayed', 'prayer'], invert: false },
  { id: 'study', label: 'Deep Study Block', iconKey: 'book', terms: ['studied', 'study', 'revised', 'revision', 'assignment', 'lecture', 'notes', 'quiz', 'class'], invert: false },
  { id: 'breakfast', label: 'Breakfast Fueled', iconKey: 'coffee', terms: ['breakfast', 'nashta'], invert: false },
  { id: 'workout', label: 'Movement / Workout', iconKey: 'activity', terms: ['workout', 'gym', 'walk', 'exercise', 'ran ', 'cricket', 'stretch', 'pushups'], invert: false },
  { id: 'sleep', label: 'Lights Out Before Midnight', iconKey: 'bed', terms: ['slept at 1', 'slept at 2', 'slept at 3', 'slept at 4', 'slept late', '1:30 am', '2 am', '3 am', '4 am'], invert: true },
  { id: 'noscroll', label: 'Phone Discipline', iconKey: 'phone', terms: ['reels', 'scroll', 'instagram', 'tiktok', 'netflix', 'binge'], invert: true },
];

const HABIT_ICONS: Record<string, typeof Moon> = { moon: Moon, book: BookOpen, coffee: Coffee, activity: Activity, bed: BedDouble, phone: Smartphone };

/* Warm Dark Bento palette */
const AMBER = '#F5A623';
const TEAL = '#4ECDC4';
const INK = '#121316';

const STATE_COLORS: Record<BiomarkerState, string> = {
  'Calm & Sharp': TEAL,
  'Peak Flow': AMBER,
  'High Stress': '#FF7A59',
  'Cognitive Fatigue': '#A78BFA',
};

const KIND_COLORS: Record<EventKind, string> = {
  'Completed Task': TEAL,
  'Missed Goal': '#F87171',
  Distraction: AMBER,
  'Energy Crash': '#FF6B6B',
  'Emotional Shift': '#A78BFA',
  Note: '#8E929F',
};

const SLOT_ICONS: Record<SlotKey, typeof Sunrise> = { Morning: Sunrise, Afternoon: Sun, Evening: Sunset, Night: Moon };
const SLOT_ORDER: SlotKey[] = ['Morning', 'Afternoon', 'Evening', 'Night'];
const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ───────────────────────────── Helpers ───────────────────────────── */

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pad2 = (n: number) => String(n).padStart(2, '0');
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const dateKeyOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const monthDayOf = (d: Date) => `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (d: Date, n: number) => { const c = new Date(d.getTime()); c.setDate(c.getDate() + n); return c; };
const noonTs = (d: Date) => { const c = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0); return c.getTime(); };
const fmtClock = (s: number) => `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;

function stem(w: string): string {
  if (w.length <= 5) return w;
  let out = w.replace(/ied$/, 'y');
  out = out.replace(/(ing|ed|ies|s)$/, '');
  return out.length >= 3 ? out : w;
}

function getSRCtor(): SRCtor | null {
  const w = window as unknown as Record<string, unknown>;
  return ((w.SpeechRecognition || w.webkitSpeechRecognition) as SRCtor) || null;
}

/* ───────────────────────── On-device NLP brain ───────────────────────── */

function splitClauses(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= 150) { out.push(s); continue; }
    const parts = s.split(/,\s+/);
    let buf = '';
    for (const p of parts) {
      if ((buf + ' ' + p).length > 140 && buf) { out.push(buf.trim()); buf = p; }
      else { buf = buf ? buf + ', ' + p : p; }
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out.filter((c) => c.replace(/[^a-z0-9]/gi, '').length > 2);
}

function slotFor(clause: string, current: SlotKey): SlotKey {
  const lc = clause.toLowerCase();
  // Lexical markers win first (subah / dopahar / shaam / raat / breakfast / night …)
  for (const slot of SLOT_ORDER) {
    if (SLOT_TERMS[slot].some((t) => lc.includes(t))) return slot;
  }
  // Numeric clock time as a fallback signal
  const timeMatch = lc.match(/\b(\d{1,2})\s?(am|pm|a\.m|p\.m)\b/);
  if (timeMatch) {
    const h = parseInt(timeMatch[1], 10);
    const pm = /p/.test(timeMatch[2]);
    const hour24 = pm ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h);
    if (hour24 >= 4 && hour24 < 12) return 'Morning';
    if (hour24 >= 12 && hour24 < 16) return 'Afternoon';
    if (hour24 >= 16 && hour24 < 20) return 'Evening';
    if (hour24 >= 20 || hour24 < 4) return 'Night';
  }
  return current;
}

function countTerms(clause: string, terms: string[]): number {
  const lc = clause.toLowerCase();
  let n = 0;
  for (const t of terms) {
    let idx = lc.indexOf(t);
    while (idx !== -1) {
      const before = lc.slice(Math.max(0, idx - 16), idx);
      if (!NEG_WINDOW_RE.test(before)) n++;
      idx = lc.indexOf(t, idx + t.length);
    }
  }
  return n;
}

const KIND_ORDER: Exclude<EventKind, 'Note'>[] = ['Energy Crash', 'Distraction', 'Missed Goal', 'Completed Task', 'Emotional Shift'];

function classifyClause(clause: string): EventKind {
  let best: Exclude<EventKind, 'Note'> | null = null;
  let bestN = 0;
  for (const k of KIND_ORDER) {
    const n = countTerms(clause, KIND_TERMS[k]);
    if (n > bestN) { bestN = n; best = k; }
  }
  return best || 'Note';
}

const KIND_BASE_ENERGY: Record<EventKind, number> = {
  'Completed Task': 80, 'Missed Goal': 38, Distraction: 30, 'Energy Crash': 20, 'Emotional Shift': 45, Note: 55,
};

function energyFor(clause: string, kind: EventKind, acoustics: Acoustics | null): number {
  const lc = clause.toLowerCase();
  let e = KIND_BASE_ENERGY[kind];
  if (/\b(again|barely|hardly|only)\b/.test(lc)) e -= 6;
  if (/\b(finally|great|sharp|focused|proud|refreshing|alhamdulillah|insha)\b/.test(lc)) e += 6;
  if (acoustics) e += (acoustics.avgEnergy - 55) * 0.12;
  return clamp(Math.round(e), 5, 100);
}

function stateFromAcoustics(a: Acoustics): BiomarkerState {
  if (a.avgEnergy > 72 && a.variance > 26) return 'High Stress';
  if (a.avgEnergy >= 55 && a.variance <= 26) return a.avgEnergy > 68 ? 'Peak Flow' : 'Calm & Sharp';
  if (a.pauseRatio > 0.45 || a.avgEnergy < 40) return 'Cognitive Fatigue';
  return 'Calm & Sharp';
}

function detectBiases(events: TimelineEvent[]): Bias[] {
  const found: Bias[] = [];
  for (const def of BIAS_DEFS) {
    const hit = events.find((e) => def.terms.some((t) => e.text.toLowerCase().includes(t)));
    if (hit) found.push({ id: def.id, name: def.name, evidence: hit.text, reframe: def.reframe });
  }
  return found;
}

function extractPromises(prev: Entry | null): string[] {
  if (!prev) return [];
  const sentences = prev.transcript.split(/(?<=[.!?])\s+/);
  const promiseSentences = sentences.filter(
    (s) => /\b(will|going to|plan to|planning to|promise|must|need to|have to|want to|tomorrow|kal|next time)\b/i.test(s) && s.length < 240
  );
  const out: string[] = [];
  for (const ps of promiseSentences) {
    const frags = ps.split(/\band\b|,|;|,/i).map((f) => f.trim()).filter((f) => f.split(/\s+/).length >= 4);
    if (frags.length > 1) out.push(...frags);
    else out.push(ps);
  }
  return out.slice(0, 4);
}

function promiseTerms(p: string): string[] {
  return p
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w))
    .map(stem)
    .slice(0, 6);
}

function isKept(todayText: string, terms: string[]): boolean {
  // NOTE: tokens are stemmed, so negation markers must match their stemmed forms
  const tokens = todayText.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean).map(stem);
  for (const term of terms) {
    const st = stem(term);
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] === st) {
        const win = tokens.slice(Math.max(0, i - 8), i + 9).join(' ');
        if (!/\b(miss|skip|forgot|could|didn|nahi|fail)\b/.test(win)) return true;
      }
    }
  }
  return false;
}

function streakFor(habitId: string, greenToday: boolean, historyDesc: Entry[]): number {
  let s = greenToday ? 1 : 0;
  for (const e of historyDesc) {
    const h = e.analysis.habits.find((x) => x.id === habitId);
    if (!h) break;
    if (h.status === 'completed') s++;
    else break;
  }
  return s;
}

/* analyzeEntryLocally — the deterministic local psychological engine */
function analyzeEntryLocally(transcript: string, acoustics: Acoustics | null, prev: Entry | null, db: Entry[]): Analysis {
  const text = transcript.replace(/\s+/g, ' ').trim();
  const clauses = splitClauses(text);
  let current: SlotKey = 'Morning';
  const events: TimelineEvent[] = [];
  for (const c of clauses) {
    const slot = slotFor(c, current);
    current = slot;
    const kind = classifyClause(c);
    events.push({ slot, text: c, kind, energy: energyFor(c, kind, acoustics) });
  }

  const energyCurve: (number | null)[] = SLOT_ORDER.map((s) => {
    const evs = events.filter((e) => e.slot === s);
    return evs.length ? Math.round(evs.reduce((acc, e) => acc + e.energy, 0) / evs.length) : null;
  });

  const negKinds: EventKind[] = ['Missed Goal', 'Distraction', 'Energy Crash', 'Emotional Shift'];

  // Same-day causal chain: early triggers ➔ midday behavior ➔ evening outcome
  const earlyClauses = events.filter((e) => e.slot === 'Morning' || e.slot === 'Afternoon');
  let rootTrigger = TRIGGERS[TRIGGERS.length - 1];
  let triggerScore = 0;
  let triggerClause = '';
  for (const t of TRIGGERS) {
    let score = 0;
    let cl = '';
    for (const e of earlyClauses) {
      const hits = t.terms.filter((term) => e.text.toLowerCase().includes(term));
      if (hits.length) { score += hits.length; cl = cl || e.text; }
    }
    if (score > triggerScore) { triggerScore = score; rootTrigger = t; triggerClause = cl; }
  }
  const midday =
    events.filter((e) => e.slot === 'Afternoon' && negKinds.includes(e.kind)).sort((a, b) => a.energy - b.energy)[0] ||
    events.find((e) => negKinds.includes(e.kind)) || null;
  const outcome =
    events.filter((e) => e.slot === 'Evening' && negKinds.includes(e.kind)).sort((a, b) => a.energy - b.energy)[0] ||
    events.filter((e) => e.slot === 'Night' && negKinds.includes(e.kind)).sort((a, b) => a.energy - b.energy)[0] || null;
  const earlyEv: TimelineEvent | undefined = triggerClause
    ? { slot: 'Morning', text: triggerClause, kind: 'Missed Goal', energy: 35 }
    : events[0];
  const causal = {
    early: earlyEv ? earlyEv.text : 'No early friction marker — smooth start',
    mid: midday ? midday.text : 'Midday stayed on track',
    outcome: outcome ? outcome.text : 'Evening closed strong',
  };

  // Primary problem + micro-correction (exclude the clause already shown as root trigger)
  const negatives = events
    .filter((e) => negKinds.includes(e.kind) && e.text !== triggerClause)
    .sort((a, b) => a.energy - b.energy);
  const primary = negatives[0] || null;
  const primaryProblem = primary ? primary.text : 'No major friction cluster detected — steady execution day.';
  const primaryKind: EventKind = primary ? primary.kind : 'Completed Task';
  const microFix = triggerScore > 0 ? rootTrigger.fix : FIX_BY_KIND[primaryKind] || FIX_BY_KIND.Note;
  const rootTriggerLabel = triggerScore > 0 ? rootTrigger.label : 'No dominant early trigger';

  // Psychology mirror
  const biases = detectBiases(events);

  // Memory & recall diagnostics — yesterday's promises vs today's transcript
  const promises = extractPromises(prev).map((p) => ({ text: p, kept: isKept(text, promiseTerms(p)) }));
  const fillerCount = (text.toLowerCase().match(FILLER_RE) || []).length;
  const lcText = text.toLowerCase();
  const forgotCount = FORGOT_PHRASES.reduce((n, p) => n + (lcText.includes(p) ? 1 : 0), 0);
  const penalty = Math.min(45, fillerCount * 5 + forgotCount * 8);
  let memoryScore: number;
  if (promises.length) {
    const keptN = promises.filter((p) => p.kept).length;
    memoryScore = Math.round((keptN / promises.length) * 60 + (100 - penalty) * 0.4);
  } else {
    memoryScore = Math.round(100 - penalty);
  }
  memoryScore = clamp(memoryScore, 5, 100);

  // Cognitive & emotional stability
  let stability = 88;
  for (const e of events) {
    if (e.kind === 'Completed Task') stability += 4;
    else if (e.kind === 'Missed Goal') stability -= 10;
    else if (e.kind === 'Distraction') stability -= 9;
    else if (e.kind === 'Energy Crash') stability -= 13;
    else if (e.kind === 'Emotional Shift') stability -= 7;
  }
  if (acoustics) {
    stability += acoustics.variance > 26 ? -8 : 4;
    if (acoustics.avgEnergy < 45) stability -= 6;
  }
  stability = clamp(Math.round(stability), 8, 98);
  const biomarker: BiomarkerState = acoustics ? stateFromAcoustics(acoustics) : 'Calm & Sharp';

  // Auto-tracked habit pills + streaks from the stored graph
  const todayK = dateKeyOf(new Date());
  const historyDesc = [...db].filter((e) => e.dateKey !== todayK).sort((a, b) => b.ts - a.ts);
  const habits: HabitStatus[] = HABITS.map((h) => {
    const hit = events.find((e) => h.terms.some((t) => e.text.toLowerCase().includes(t)));
    let status: 'completed' | 'broken' | 'none' = 'none';
    if (hit) {
      if (h.invert) {
        const negated = /\b(didn'?t|did not|stopped|quit|avoided|kept the phone|zero scroll)\b/i.test(hit.text);
        status = negated ? 'completed' : 'broken';
      } else {
        status = hit.kind === 'Completed Task' ? 'completed' : 'broken';
      }
    } else if (h.invert) {
      status = 'completed';
    }
    return { id: h.id, label: h.label, iconKey: h.iconKey, status, streak: streakFor(h.id, status === 'completed', historyDesc) };
  });

  const metrics: Acoustics = acoustics ?? { avgEnergy: 55, variance: 20, pauseRatio: 0.3 };

  return {
    events,
    energyCurve,
    primaryProblem,
    primaryKind,
    rootTriggerLabel,
    microFix,
    memoryScore,
    promises,
    stability,
    biomarker,
    biases,
    habits,
    causal,
    acoustics: metrics,
    wordCount: text.split(/\s+/).filter(Boolean).length,
    fillerCount,
  };
}

/* ───────────────────── Multi-timeline pattern matcher ───────────────────── */

function weekdayStats(db: Entry[], todayK: string): WeekdayStat[] {
  const now = Date.now();
  const negKinds: EventKind[] = ['Missed Goal', 'Distraction', 'Energy Crash', 'Emotional Shift'];
  const recent = db.filter((e) => e.dateKey !== todayK && now - e.ts <= 31 * 86400000);
  const buckets: Record<number, Entry[]> = {};
  for (const e of recent) {
    if (!buckets[e.dayOfWeek]) buckets[e.dayOfWeek] = [];
    buckets[e.dayOfWeek].push(e);
  }
  return Object.keys(buckets)
    .map(Number)
    .sort((a, b) => a - b)
    .map((dow) => {
      const list = buckets[dow];
      const allEvs = list.flatMap((e) => e.analysis.events);
      const avg = allEvs.length ? Math.round(allEvs.reduce((a, e) => a + e.energy, 0) / allEvs.length) : 60;
      const negs = allEvs.filter((e) => negKinds.includes(e.kind));
      const slotAvg: Record<string, { sum: number; n: number }> = {};
      const kindCount: Record<string, number> = {};
      for (const e of negs) {
        if (!slotAvg[e.slot]) slotAvg[e.slot] = { sum: 0, n: 0 };
        slotAvg[e.slot].sum += e.energy;
        slotAvg[e.slot].n++;
        kindCount[e.kind] = (kindCount[e.kind] || 0) + 1;
      }
      let worstSlot: SlotKey = 'Afternoon';
      let worstE = Infinity;
      for (const s of SLOT_ORDER) {
        if (slotAvg[s] && slotAvg[s].sum / slotAvg[s].n < worstE) { worstE = slotAvg[s].sum / slotAvg[s].n; worstSlot = s; }
      }
      let friction: EventKind = 'Distraction';
      let bestN = 0;
      for (const k of Object.keys(kindCount)) {
        if (kindCount[k] > bestN) { bestN = kindCount[k]; friction = k as EventKind; }
      }
      return { dow, avg, worstSlot, friction, n: list.length };
    });
}

function findSameWeekdayEntry(db: Entry[], dow: number, todayK: string): Entry | null {
  return db
    .filter((e) => e.dateKey !== todayK && e.dayOfWeek === dow)
    .sort((a, b) => b.ts - a.ts)[0] || null;
}

function findYearAgoEntry(db: Entry[], md: string, todayK: string): Entry | null {
  return db.find((e) => e.monthDay === md && e.dateKey !== todayK) || null;
}

function buildBriefing(e: Entry | null, weekly: WeekdayStat[]): string {
  if (!e) {
    return 'Good morning. No voice log found yet. Speak your first daily dump and Aura will brief you offline every morning.';
  }
  const a = e.analysis;
  const keptN = a.promises.filter((p) => p.kept).length;
  const lowDays = weekly.filter((w) => w.avg < 62).map((w) => DOW_FULL[w.dow]);
  let worstSlotIdx = 0;
  let worstV = Infinity;
  a.energyCurve.forEach((v, i) => { if (v != null && v < worstV) { worstV = v; worstSlotIdx = i; } });
  const riskSlot = SLOT_ORDER[worstSlotIdx];
  return (
    `Good morning. This is your thirty-second Aura briefing, generated entirely on this device. ` +
    `Primary friction detected: ${a.primaryProblem.slice(0, 140)}. Root trigger: ${a.rootTriggerLabel}. ` +
    `Micro-correction for today: ${a.microFix} ` +
    (a.promises.length ? `You kept ${keptN} of ${a.promises.length} promises to yourself, and your memory recall power is ${a.memoryScore} percent. ` : `Your memory recall power is ${a.memoryScore} percent. `) +
    `Your highest-risk window is ${riskSlot.toLowerCase()}, historically where your focus dips first. ` +
    (lowDays.length ? `Watch your recurring ${lowDays.join(' and ')} pattern. ` : 'No weekly trap day detected. ') +
    `Start today with one keystone task before any screen. You have got this.`
  );
}

/* ─────────────────── Pre-seeded 365-day memory graph ─────────────────── */

const SIM_SCRIPT =
  'Okay so, um, I woke up at 8:30 today, missed Fajr again because I slept at 2 AM last night scrolling reels. ' +
  'Skipped breakfast, just grabbed chai and rushed to class. Morning lecture was fine, I took notes. ' +
  'In the afternoon I was so tired, I told myself I would revise two chapters of physics but I only finished one chapter, ' +
  'and then I fell into a scrolling loop on Instagram for like an hour, yaad nahi where the time went. ' +
  'Evening I felt frustrated and angry at myself, the whole study plan for the test feels ruined. ' +
  'At night I finally cleaned my desk and planned tomorrow, but I am exhausted. It was all because of the phone, honestly.';

const SIM_METRICS: Acoustics = { avgEnergy: 74, variance: 34, pauseRatio: 0.36 };

interface SeedSpec { date: Date; label: string; transcript: string; ac: Acoustics; }

function seedDatabase(): Entry[] {
  const now = new Date();
  const lastWeekDow = addDays(now, -7).getDay();
  const seeds: SeedSpec[] = [
    {
      date: new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()),
      label: '1 Year Ago Today',
      transcript:
        'Exactly a year back my days were chaos. Woke past noon most days, skipped breakfast daily. ' +
        "Study happened only at night under deadline panic. I was angry and anxious all the time, scrolling till 3 AM. " +
        "I remember thinking my routine was completely ruined and I didn't know where to start fixing it.",
      ac: { avgEnergy: 35, variance: 20, pauseRatio: 0.55 },
    },
    {
      date: addDays(now, -182),
      label: '6 Months Ago',
      transcript:
        'Slept at 4 AM after gaming all night, woke at noon feeling drained. ' +
        'Afternoon I barely studied one hour, kept getting distracted by my phone. ' +
        'Evening headache from screen time. Night I promised myself I will build a proper routine from tomorrow.',
      ac: { avgEnergy: 76, variance: 30, pauseRatio: 0.33 },
    },
    {
      date: addDays(now, -15),
      label: '15 Days Ago',
      transcript:
        'Skipped breakfast, rushed to university. Morning quiz went badly because I had not revised. ' +
        'Afternoon I was so tired I napped two hours. ' +
        'Evening I blamed the weather for not going to the gym, honestly I just felt lazy. ' +
        'Night scrolled Instagram, slept late. I will fix my sleep schedule this week, insha Allah.',
      ac: { avgEnergy: 44, variance: 24, pauseRatio: 0.48 },
    },
    {
      date: addDays(now, -7),
      label: `Last ${DOW_FULL[lastWeekDow]}`,
      transcript:
        'Weekend. Woke up at 10 feeling rested, had a slow breakfast. ' +
        'Morning I read twenty pages of Atomic Habits, felt calm and sharp. ' +
        'Afternoon cricket with cousins, high energy. ' +
        'Evening I binge watched Netflix for three hours. Night I slept at 1:30 AM after scrolling. ' +
        'Next Saturday I will keep the evening for revision instead of Netflix.',
      ac: { avgEnergy: 78, variance: 14, pauseRatio: 0.18 },
    },
    {
      date: addDays(now, -3),
      label: '3 Days Ago',
      transcript:
        'Subah I woke up late at 9, skipped breakfast again. Morning class was boring, could not focus. ' +
        'In the afternoon I planned to study but fell into a YouTube scrolling loop for two hours, dopahar completely wasted on the phone. ' +
        'Evening I was tired and frustrated with myself. Night I did one hour of revision before sleeping at 1 AM. ' +
        'Tomorrow I will study right after lunch and keep the phone away while working.',
      ac: { avgEnergy: 42, variance: 22, pauseRatio: 0.5 },
    },
    {
      date: addDays(now, -1),
      label: 'Yesterday',
      transcript:
        'Alhamdulillah, a decent day. Woke up at 7 after sleeping at 1 AM, missed Fajr. ' +
        'Had breakfast and attended the 10 AM lecture, took good notes. ' +
        'Afternoon I finished the math assignment, studied two hours for the physics test, felt sharp and focused. ' +
        'Evening walk with friends was refreshing. ' +
        'At night I scrolled reels for almost two hours and slept at 2 AM again. ' +
        'Tomorrow I will wake up at 5:30 for Fajr, and I will revise two chapters of physics before lunch.',
      ac: { avgEnergy: 62, variance: 18, pauseRatio: 0.3 },
    },
  ];

  const ordered = [...seeds].sort((a, b) => noonTs(a.date) - noonTs(b.date));
  const acc: Entry[] = [];
  for (const s of ordered) {
    const analysis = analyzeEntryLocally(s.transcript, s.ac, acc.length ? acc[acc.length - 1] : null, acc);
    acc.push({
      id: uid(),
      dateKey: dateKeyOf(s.date),
      dayOfWeek: s.date.getDay(),
      monthDay: monthDayOf(s.date),
      dom: s.date.getDate(),
      ts: noonTs(s.date),
      label: s.label,
      transcript: s.transcript,
      analysis,
    });
  }
  return acc.sort((a, b) => b.ts - a.ts);
}

function loadDb(): Entry[] | null {
  try {
    const raw = safeLS.get(DB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Entry[];
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch {
    return null;
  }
}

function saveDb(entries: Entry[]): void {
  try { safeLS.set(DB_KEY, JSON.stringify(entries)); } catch { /* memory fallback active */ }
}

/* ───────────────────────── Inline design system ─────────────────────────
   Warm matte-dark bento: #121316 canvas · #1B1D22 cards · #F5A623 amber ·
   #2C5E5A/#4ECDC4 sage teal · #F4F4F6 text · #8E929F muted labels. */

const CSS_TEXT = `
html, body, #root { max-width: 100vw; overflow-x: hidden; }
.glass {
  background: rgba(27,29,34,0.88);
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255,255,255,0.06);
  box-shadow: 0 10px 34px rgba(0,0,0,0.45);
  border-radius: 24px;
}
.card { background: #1B1D22; border: 1px solid rgba(255,255,255,0.06); border-radius: 24px; }
.well { background: #1C1E24; border: 1px solid rgba(255,255,255,0.05); }
.orb-telemetry { animation: orbSpinSlow 26s linear infinite; }
.orb-telemetry-rev { animation: orbSpinRev 18s linear infinite; }
.rec-on .orb-telemetry { animation-duration: 12s; }
.rec-on .orb-telemetry-rev { animation-duration: 9s; }
.orb-glow { animation: eclipseGlow 3.6s ease-in-out infinite; }
.orb-core { animation: coreBreath 2.8s ease-in-out infinite; will-change: transform; }
.orb-idle { animation: idleBreath 4.2s ease-in-out infinite; }
.ripple { opacity: 0; }
.rec-on .ripple { animation: rippleOut 2.6s ease-out infinite; }
.rec-on .ripple.r2 { animation-delay: 1.3s; }
.mesh-a { animation: meshDrift 26s ease-in-out infinite; }
.mesh-b { animation: meshDrift 34s ease-in-out infinite reverse; }
.mesh-c { animation: meshDrift 44s ease-in-out infinite; }
.fade-up { animation: fadeSlideUp .55s cubic-bezier(.22,1,.36,1) both; }
.fadeSlideUp { animation: fadeSlideUp .6s cubic-bezier(.22,1,.36,1) both; }
.stagger > * { animation: fadeSlideUp .6s cubic-bezier(.22,1,.36,1) both; }
.stagger > *:nth-child(2) { animation-delay: .07s; }
.stagger > *:nth-child(3) { animation-delay: .14s; }
.stagger > *:nth-child(4) { animation-delay: .21s; }
.stagger > *:nth-child(5) { animation-delay: .28s; }
.stagger > *:nth-child(6) { animation-delay: .35s; }
.shimmer-line { background: linear-gradient(90deg, transparent, rgba(245,166,35,0.65), transparent); background-size: 200% 100%; animation: shimmer 1.6s linear infinite; }
.eq-bar { transform-origin: bottom; will-change: transform; }
.draw-line { stroke-dasharray: 1; stroke-dashoffset: 1; animation: drawLine 1.5s .25s cubic-bezier(.22,1,.36,1) forwards; }
.spin-slow { animation: orbSpinSlow 1.2s linear infinite; }
.ticker-in { animation: tickerIn .35s ease both; }
.heart-glow { animation: glowPulse 2.4s ease-in-out infinite; }
@keyframes orbSpinSlow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes orbSpinRev { from { transform: rotate(0deg); } to { transform: rotate(-360deg); } }
@keyframes coreBreath { 0%,100% { transform: scale(calc(1 + var(--amp, 0) * 0.14)); } 50% { transform: scale(calc(1 + var(--amp, 0) * 0.28)); } }
@keyframes idleBreath { 0%,100% { transform: scale(1); } 50% { transform: scale(1.035); } }
@keyframes eclipseGlow { 0%,100% { opacity: .75; transform: scale(1); } 50% { opacity: 1; transform: scale(1.06); } }
@keyframes rippleOut { 0% { transform: scale(0.82); opacity: .55; } 100% { transform: scale(1.45); opacity: 0; } }
@keyframes meshDrift { 0% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(5%,-7%,0) scale(1.18); } 100% { transform: translate3d(0,0,0) scale(1); } }
@keyframes fadeSlideUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
@keyframes eqBounce { 0%,100% { transform: scaleY(0.22); } 50% { transform: scaleY(1); } }
@keyframes drawLine { to { stroke-dashoffset: 0; } }
@keyframes tickerIn { from { opacity: 0.25; } to { opacity: 1; } }
@keyframes glowPulse { 0%,100% { opacity: 0.55; } 50% { opacity: 1; } }
`;

/* ───────────────────────────── UI atoms ───────────────────────────── */

const CARD = 'bg-[#1B1D22] border border-white/[0.06] rounded-[24px]';
const WELL = 'bg-[#1C1E24] border border-white/[0.05]';
const LABEL = 'text-[11px] uppercase tracking-[0.2em] text-[#8E929F]';

function CardHeader({ icon: Icon, title, tone = AMBER, right }: { icon: typeof Activity; title: string; tone?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <div className="flex items-center gap-2" style={{ color: '#8E929F' }}>
        <Icon size={14} style={{ color: tone }} />
        <span className={LABEL}>{title}</span>
      </div>
      {right}
    </div>
  );
}

/* Thick rounded-cap radial dial gauge (strokeWidth 12) */
function DialGauge({ value, color, label, sub }: { value: number; color: string; label: string; sub?: string }) {
  const R = 40;
  const SW = 12;
  const C = 2 * Math.PI * R;
  const off = C - (C * clamp(value, 0, 100)) / 100;
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-[132px] h-[132px]">
        <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
          <circle cx="55" cy="55" r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={SW} />
          <circle
            cx="55" cy="55" r={R} fill="none" stroke={color} strokeWidth={SW} strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={off}
            style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)', filter: `drop-shadow(0 0 7px ${color}66)` }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[26px] font-semibold tabular-nums text-[#F4F4F6]">
            {Math.round(value)}<span className="text-sm text-[#8E929F]">%</span>
          </span>
        </div>
      </div>
      <div className="mt-2.5 text-[13px] font-medium text-[#F4F4F6] text-center">{label}</div>
      {sub && <div className="mt-1 text-[11px] leading-snug text-[#8E929F] text-center max-w-[190px]">{sub}</div>}
    </div>
  );
}

/* Animated equalizer bars — always alive, faster while active */
function EQBars({ active, height = 34, bars = 14 }: { active: boolean; height?: number; bars?: number }) {
  const speeds = [0.9, 0.5, 1.1, 0.7, 1.3, 0.6, 1.0, 0.8, 1.15, 0.55, 0.95, 0.65, 1.25, 0.75];
  return (
    <div className="flex items-end gap-[3px] overflow-hidden shrink-0" style={{ height }} aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => {
        const d = speeds[i % speeds.length];
        const teal = i % 2 === 1;
        return (
          <span
            key={i}
            className="eq-bar w-[4px] rounded-full"
            style={{
              height: '100%',
              background: teal ? 'linear-gradient(180deg,#4ECDC4,#2C5E5A)' : 'linear-gradient(180deg,#F5A623,#B06E12)',
              boxShadow: teal ? '0 0 6px rgba(78,205,196,0.35)' : '0 0 6px rgba(245,166,35,0.35)',
              animation: `eqBounce ${(active ? d * 0.55 : d * 1.7).toFixed(2)}s ease-in-out infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

function EnergyCurve({ curve }: { curve: (number | null)[] }) {
  const pts: { x: number; y: number; v: number; i: number }[] = [];
  let last = 55;
  curve.forEach((v, i) => {
    const val = v == null ? last : v;
    last = val;
    pts.push({ x: 34 + i * 118, y: 116 - val, v: val, i });
  });
  const peak = pts.reduce((a, b) => (b.v > a.v ? b : a), pts[0]);
  const crash = pts.reduce((a, b) => (b.v < a.v ? b : a), pts[0]);
  return (
    <svg viewBox="0 0 480 138" className="w-full">
      <defs>
        <linearGradient id="ecg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F5A623" />
          <stop offset="0.55" stopColor="#4ECDC4" />
          <stop offset="1" stopColor="#F5A623" />
        </linearGradient>
      </defs>
      {[30, 60, 90].map((y) => (
        <line key={y} x1="16" x2="464" y1={y} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      ))}
      <polyline
        className="draw-line"
        pathLength={1}
        points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none" stroke="url(#ecg)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"
        style={{ filter: 'drop-shadow(0 0 5px rgba(245,166,35,0.4))' }}
      />
      {pts.map((p) => {
        const isPeak = p.i === peak.i;
        const isCrash = p.i === crash.i && !isPeak;
        const fill = isPeak ? AMBER : isCrash ? '#F87171' : '#2A2D35';
        const stroke = isPeak ? AMBER : isCrash ? '#F87171' : 'rgba(255,255,255,0.25)';
        return (
          <g key={p.i} style={{ animation: 'fadeSlideUp .5s .9s both' }}>
            <circle cx={p.x} cy={p.y} r={isPeak ? 6 : 5} fill={fill} stroke={stroke} strokeWidth="2"
              style={isPeak ? { filter: 'drop-shadow(0 0 8px rgba(245,166,35,0.75))' } : undefined} />
            <text x={p.x} y={130} textAnchor="middle" fontSize="10.5" fill="#8E929F">{SLOT_ORDER[p.i]}</text>
          </g>
        );
      })}
      <text x={peak.x} y={peak.y - 12} textAnchor="middle" fontSize="10" fill={AMBER}>peak {peak.v}</text>
      <text x={crash.x} y={crash.y + 18} textAnchor="middle" fontSize="10" fill="#F87171">crash {crash.v}</text>
    </svg>
  );
}

function CausalNode({ title, text, tone, delay }: { title: string; text: string; tone: string; delay: string }) {
  return (
    <div
      className="rounded-[20px] p-4 flex-1 min-w-0 fadeSlideUp"
      style={{ borderColor: `${tone}30`, background: 'rgba(28,30,36,0.92)', border: `1px solid ${tone}30`, animationDelay: delay }}
    >
      <div className="text-[10px] uppercase tracking-[0.2em] mb-2" style={{ color: tone }}>{title}</div>
      <div className="text-[12.5px] leading-snug text-white/70">{text}</div>
    </div>
  );
}

function HabitCard({ h }: { h: HabitStatus }) {
  const Icon = HABIT_ICONS[h.iconKey] || Activity;
  const green = h.status === 'completed';
  return (
    <div
      className={'rounded-[20px] p-4 border transition-all duration-500 fadeSlideUp'}
      style={{
        background: green ? 'rgba(35,56,54,0.55)' : 'rgba(58,32,35,0.4)',
        borderColor: green ? 'rgba(78,205,196,0.25)' : 'rgba(248,113,113,0.25)',
      }}
    >
      <div className="flex items-center gap-2.5 mb-3">
        <Icon size={16} style={{ color: green ? TEAL : '#F87171' }} />
        <div className="text-[12px] font-medium text-[#F4F4F6] leading-tight flex-1 min-w-0">{h.label}</div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium" style={{ color: green ? TEAL : '#F87171' }}>
          {green ? 'Completed' : 'Missed'} · streak {h.streak}d
        </span>
        {/* animated tactile toggle */}
        <div
          className="w-9 h-[20px] rounded-full p-[2px] flex items-center transition-colors duration-300 shrink-0"
          style={{ background: green ? '#2C5E5A' : '#4A2A2E' }}
        >
          <div
            className="w-4 h-4 rounded-full transition-transform duration-300"
            style={{
              transform: green ? 'translateX(16px)' : 'translateX(0)',
              background: green ? TEAL : '#F87171',
              boxShadow: green ? '0 0 8px rgba(78,205,196,0.5)' : '0 0 8px rgba(248,113,113,0.4)',
            }}
          />
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Main component ─────────────────────────── */

export default function App() {
  /* ---------- state ---------- */
  const [view, setView] = useState<View>(1);
  const [entries, setEntries] = useState<Entry[]>(() => loadDb() ?? seedDatabase());
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [live, setLive] = useState<{ avgEnergy: number; variance: number; pauseRatio: number; state: BiomarkerState } | null>(null);
  const [scanStage, setScanStage] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  /* ---------- refs (imperative DSP layer) ---------- */
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const vitalsIvRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const simIvRef = useRef<number | null>(null);
  const recActiveRef = useRef(false);
  const transcriptRef = useRef('');
  const vitalsRef = useRef<{ frames: number; silent: number; amps: number[] }>({ frames: 0, silent: 0, amps: [] });
  const analyserRef = useRef<AnalyserNode | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timeRef = useRef<Uint8Array | null>(null);
  const micBlockedRef = useRef(false);
  const srRef = useRef<SRInstance | null>(null);
  const ampRef = useRef(0);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const installEvtRef = useRef<BIPEvent | null>(null);

  useEffect(() => { saveDb(entries); }, [entries]);

  /* cleanup on unmount */
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (vitalsIvRef.current) window.clearInterval(vitalsIvRef.current);
      if (simIvRef.current) window.clearInterval(simIvRef.current);
      try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
    };
  }, []);

  /* ---------- PWA: blob manifest + service worker + install prompt capture ---------- */
  useEffect(() => {
    try {
      const icon =
        'data:image/svg+xml,' +
        encodeURIComponent(
          "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><rect width='512' height='512' rx='110' fill='#121316'/><circle cx='256' cy='256' r='150' fill='none' stroke='#F5A623' stroke-width='18'/><circle cx='256' cy='256' r='86' fill='#F5A623' opacity='0.85'/><circle cx='256' cy='256' r='40' fill='#121316'/></svg>"
        );
      const manifest = {
        name: 'AURA LOG OS',
        short_name: 'AURA LOG',
        description: 'Offline on-device psychological voice brain',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#121316',
        theme_color: '#121316',
        icons: [
          { src: icon, sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
          { src: icon, sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
      let link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
      if (!link) { link = document.createElement('link'); link.rel = 'manifest'; document.head.appendChild(link); }
      link.href = url;
    } catch { /* sandboxed preview — install features dormant */ }

    // Service workers are only meaningful for a real deployment origin — never inside
    // sandboxed preview iframes, where registration would just be blocked.
    const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
    if ('serviceWorker' in navigator && !inIframe) {
      (async () => {
        try {
          const swUrl = new URL('sw.js', document.baseURI).href;
          const res = await fetch(swUrl);
          if (res.ok) await navigator.serviceWorker.register(swUrl);
        } catch { /* opaque origin or offline file context */ }
      })();
    }

    const onBip = (e: Event) => {
      e.preventDefault();
      installEvtRef.current = e as BIPEvent;
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  /* ---------- derived graph data ---------- */
  const todayK = dateKeyOf(new Date());
  const todayDow = new Date().getDay();
  const todayMD = monthDayOf(new Date());
  const dateLabel = useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
    []
  );

  const sourceEntry = useMemo(() => {
    return entries.find((e) => e.dateKey === todayK) ||
      entries.find((e) => e.dateKey === dateKeyOf(addDays(new Date(), -1))) ||
      entries[0] || null;
  }, [entries, todayK]);
  const isToday = !!sourceEntry && sourceEntry.dateKey === todayK;

  const weekly = useMemo(() => weekdayStats(entries, todayK), [entries, todayK]);
  const lastWeekEntry = useMemo(() => findSameWeekdayEntry(entries, todayDow, todayK), [entries, todayDow, todayK]);
  const yearAgoEntry = useMemo(() => findYearAgoEntry(entries, todayMD, todayK), [entries, todayMD, todayK]);
  const briefingScript = useMemo(() => buildBriefing(sourceEntry, weekly), [sourceEntry, weekly]);
  const dayScore = useMemo(() => {
    if (!sourceEntry) return 60;
    const evs = sourceEntry.analysis.events;
    return evs.length ? Math.round(evs.reduce((a, e) => a + e.energy, 0) / evs.length) : 60;
  }, [sourceEntry]);

  const liveColor = recording && live ? STATE_COLORS[live.state] : AMBER;
  const auraColor = recording ? liveColor : sourceEntry ? STATE_COLORS[sourceEntry.analysis.biomarker] : AMBER;

  /* ---------- helpers ---------- */
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4600);
  };

  const computeVitals = (): Acoustics | null => {
    const v = vitalsRef.current;
    if (!v.frames) return null;
    const amps = v.amps.length ? v.amps : [0.2];
    const mean = amps.reduce((a, b) => a + b, 0) / amps.length;
    const sd = Math.sqrt(amps.reduce((a, b) => a + (b - mean) * (b - mean), 0) / amps.length);
    return {
      avgEnergy: clamp(Math.round(mean * 240), 5, 100),
      variance: clamp(Math.round(sd * 300), 0, 60),
      pauseRatio: clamp(v.silent / v.frames, 0, 1),
    };
  };

  const loop = (t: number) => {
    if (!recActiveRef.current) return;
    rafRef.current = requestAnimationFrame(loop);
    let amp = 0.14 + 0.1 * Math.sin(t / 430) + 0.08 * Math.sin(t / 137 + 1.4) + Math.random() * 0.045;
    const an = analyserRef.current;
    const td = timeRef.current;
    if (an && td && !micBlockedRef.current) {
      an.getByteTimeDomainData(td);
      let sum = 0;
      for (let i = 0; i < td.length; i += 2) {
        const v = (td[i] - 128) / 128;
        sum += v * v;
      }
      amp = Math.sqrt(sum / (td.length / 2));
    }
    ampRef.current = amp;
    orbRef.current?.style.setProperty('--amp', String(Math.min(1, amp * 2.6)));
    const v = vitalsRef.current;
    v.frames++;
    if (amp < 0.045) v.silent++;
    v.amps.push(amp);
    if (v.amps.length > 240) v.amps.shift();
  };

  const commitEntry = (text: string, metrics: Acoustics) => {
    const tk = dateKeyOf(new Date());
    const yk = dateKeyOf(addDays(new Date(), -1));
    setEntries((prev) => {
      const prevEntry = prev.find((e) => e.dateKey === yk) || null;
      const existing = prev.find((e) => e.dateKey === tk);
      const merged = existing ? `${existing.transcript} ${text}`.trim() : text;
      const analysis = analyzeEntryLocally(merged, metrics, prevEntry, prev);
      if (existing) {
        return prev.map((e) => (e.dateKey === tk ? { ...e, transcript: merged, analysis } : e));
      }
      const now = new Date();
      const entry: Entry = {
        id: uid(), dateKey: tk, dayOfWeek: now.getDay(), monthDay: monthDayOf(now), dom: now.getDate(),
        ts: Date.now(), label: 'Today', transcript: merged, analysis,
      };
      return [entry, ...prev].sort((a, b) => b.ts - a.ts);
    });
    showToast('Daily stream merged — unified analysis regenerated on-device.');
  };

  const beginScan = (onDone: () => void) => {
    setScanStage(1);
    window.setTimeout(() => setScanStage(2), 900);
    window.setTimeout(() => setScanStage(3), 1800);
    window.setTimeout(() => { setScanStage(0); onDone(); setView(2); }, 2750);
  };

  const teardownCapture = () => {
    recActiveRef.current = false;
    setRecording(false);
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (vitalsIvRef.current) window.clearInterval(vitalsIvRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    try { srRef.current?.stop(); } catch { /* noop */ }
    try { streamRef.current?.getTracks().forEach((tr) => tr.stop()); } catch { /* noop */ }
    try { ctxRef.current?.close(); } catch { /* noop */ }
    srRef.current = null;
    streamRef.current = null;
    ctxRef.current = null;
    analyserRef.current = null;
    timeRef.current = null;
    setInterim('');
  };

  const startCapture = async () => {
    if (recording || scanStage > 0) return;
    if (simIvRef.current) { window.clearInterval(simIvRef.current); simIvRef.current = null; }
    transcriptRef.current = '';
    setFinalText('');
    setInterim('');
    setElapsed(0);
    setLive(null);
    vitalsRef.current = { frames: 0, silent: 0, amps: [] };
    recActiveRef.current = true;
    setRecording(true);
    timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    rafRef.current = requestAnimationFrame(loop);
    vitalsIvRef.current = window.setInterval(() => {
      const v = computeVitals();
      if (v) setLive({ ...v, state: stateFromAcoustics(v) });
    }, 700);

    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (navigator.mediaDevices?.getUserMedia && Ctor) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const ctx = new Ctor();
        ctxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.75;
        analyserRef.current = analyser;
        timeRef.current = new Uint8Array(analyser.fftSize);
        ctx.createMediaStreamSource(stream).connect(analyser);
      } else {
        micBlockedRef.current = true;
        showToast('Mic API restricted here — orb runs on visual simulation. Type/Paste still works fully.');
      }
    } catch {
      micBlockedRef.current = true;
      showToast('Microphone restricted in this context — orb runs on visual simulation. Type/Paste still works fully.');
    }

    const SRC = getSRCtor();
    if (SRC) {
      try {
        const rec = new SRC();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (e: SREvent) => {
          let fin = '';
          let int = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            const t = r[0].transcript;
            if (r.isFinal) fin += t + ' ';
            else int += t;
          }
          if (fin) {
            transcriptRef.current = (transcriptRef.current + ' ' + fin).replace(/\s+/g, ' ').trim();
            setFinalText(transcriptRef.current);
          }
          setInterim(int);
        };
        rec.onerror = (ev: SRErrorEvent) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'audio-capture') {
            showToast('OS blocked live speech recognition — use Simulate or Type/Paste instead.');
          }
        };
        rec.onend = () => {
          if (recActiveRef.current) { try { rec.start(); } catch { /* noop */ } }
        };
        srRef.current = rec;
        rec.start();
      } catch {
        showToast('Speech recognition unavailable — use Simulate or Type/Paste instead.');
      }
    } else {
      showToast('No live speech recognition in this browser — use Simulate or Type/Paste. Everything else runs locally.');
    }
  };

  const stopCapture = () => {
    if (!recording || simIvRef.current) return;
    const metrics = computeVitals() ?? { avgEnergy: 55, variance: 20, pauseRatio: 0.3 };
    teardownCapture();
    const text = transcriptRef.current;
    if (!text || text.trim().length < 8) {
      showToast('Nothing captured yet — run the simulator or type/paste your routine.');
      return;
    }
    beginScan(() => commitEntry(text, metrics));
  };

  const runSimulation = () => {
    if (recording || scanStage > 0) return;
    setDrawerOpen(false);
    const words = SIM_SCRIPT.split(' ');
    let i = 0;
    transcriptRef.current = '';
    setFinalText('');
    setInterim('');
    setElapsed(0);
    setLive(null);
    setRecording(true);
    timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    simIvRef.current = window.setInterval(() => {
      i += 3;
      transcriptRef.current = words.slice(0, i).join(' ');
      setFinalText(transcriptRef.current);
      if (i >= words.length && simIvRef.current) {
        window.clearInterval(simIvRef.current);
        simIvRef.current = null;
        if (timerRef.current) window.clearInterval(timerRef.current);
        setRecording(false);
        const text = transcriptRef.current;
        beginScan(() => commitEntry(text, SIM_METRICS));
      }
    }, 70);
  };

  const submitDraft = () => {
    const text = draftText.trim();
    if (text.length < 12) {
      showToast('Write at least a couple of sentences so the local brain has something to scan.');
      return;
    }
    setDrawerOpen(false);
    setDraftText('');
    transcriptRef.current = text;
    setFinalText(text);
    beginScan(() => commitEntry(text, { avgEnergy: 58, variance: 24, pauseRatio: 0.32 }));
  };

  const resetAll = () => {
    if (simIvRef.current) { window.clearInterval(simIvRef.current); simIvRef.current = null; }
    teardownCapture();
    setEntries(seedDatabase());
    setView(1);
    setFinalText('');
    transcriptRef.current = '';
    showToast('Seed memory graph rebuilt — 6 historical entries restored.');
  };

  const toggleBriefing = () => {
    try {
      const synth = window.speechSynthesis;
      if (!synth) {
        showToast('SpeechSynthesis unavailable here — the briefing script is still generated fully on-device below.');
        return;
      }
      if (speaking) {
        synth.cancel();
        setSpeaking(false);
        return;
      }
      const u = new SpeechSynthesisUtterance(briefingScript);
      u.rate = 0.97;
      u.pitch = 1;
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      synth.cancel();
      synth.speak(u);
      setSpeaking(true);
    } catch {
      showToast('Voice synthesis blocked in this sandbox — full briefing script is previewed below.');
    }
  };

  /* ═══════════════════════════ render ═══════════════════════════ */

  const tickerText = interim || finalText || '';
  const analysis = sourceEntry?.analysis ?? null;
  const keptN = analysis ? analysis.promises.filter((p) => p.kept).length : 0;

  const NAV_TABS: { v: View; label: string; icon: typeof Mic }[] = [
    { v: 1, label: 'Pulse', icon: Mic },
    { v: 2, label: 'Bento', icon: LayoutGrid },
    { v: 3, label: 'Radar', icon: BarChart3 },
    { v: 4, label: 'Briefing', icon: Volume2 },
  ];

  const problemDow = weekly.length ? weekly.reduce((a, b) => (b.avg < a.avg ? b : a)).dow : null;

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-hidden text-[#F4F4F6]">
      <style>{CSS_TEXT}</style>

      {/* ambient warm mesh on matte charcoal */}
      <div className="fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0" style={{ background: INK }} />
        <div className="mesh-a absolute w-[62vw] h-[62vw] rounded-full opacity-[0.13] blur-[130px]" style={{ background: 'radial-gradient(circle, #F5A623 0%, transparent 62%)', top: '-14%', left: '-14%' }} />
        <div className="mesh-b absolute w-[56vw] h-[56vw] rounded-full opacity-[0.11] blur-[140px]" style={{ background: 'radial-gradient(circle, #2C5E5A 0%, transparent 62%)', bottom: '-16%', right: '-12%' }} />
        <div className="mesh-c absolute w-[38vw] h-[38vw] rounded-full opacity-[0.06] blur-[120px]" style={{ background: 'radial-gradient(circle, #A78BFA 0%, transparent 60%)', top: '40%', left: '50%' }} />
      </div>

      {/* ───── compact mobile app header ───── */}
      <header className="sticky top-0 z-40 px-4 pt-4 pb-2 w-full max-w-full bg-[#121316]/75 backdrop-blur-xl border-b border-white/[0.04]">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* minimalist glowing amber eclipse emblem */}
            <div
              className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 heart-glow"
              style={{
                background: 'radial-gradient(circle at 34% 30%, #F5A623 0%, #B06E12 58%, #121316 82%)',
                boxShadow: '0 0 22px rgba(245,166,35,0.45)',
              }}
            >
              <div className="w-3.5 h-3.5 rounded-full" style={{ background: INK }} />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold tracking-[0.18em] leading-tight">AURA LOG</div>
              <div className="text-[11px] text-[#8E929F] mt-0.5 truncate">{dateLabel} · on-device brain</div>
            </div>
          </div>

          {/* single sleek status indicator dot — pulses warm amber while listening */}
          <div className="relative flex items-center justify-center w-8 h-8 shrink-0" aria-label={recording ? 'Listening' : 'Idle'}>
            {recording && <span className="absolute inline-flex w-5 h-5 rounded-full bg-[#F5A623]/35 animate-ping" />}
            <span
              className="relative w-2.5 h-2.5 rounded-full transition-all duration-300"
              style={{
                background: recording ? AMBER : 'rgba(255,255,255,0.22)',
                boxShadow: recording ? '0 0 14px rgba(245,166,35,0.85)' : 'none',
              }}
            />
          </div>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-full max-w-5xl mx-auto px-4 md:px-6 pt-5 pb-28">
        {/* ════════ VIEW 1 · THE PULSE ════════ */}
        {view === 1 && (
          <div className="max-w-md mx-auto w-full flex flex-col items-center fade-up">
            <div className="flex items-center gap-2 mb-2 text-[10.5px] tracking-[0.28em] text-[#8E929F] uppercase">
              <Sparkles size={12} className="text-[#F5A623]" />
              Zero-friction capture
            </div>

            {/* Smart Daily Merge Badge */}
            <div className="flex items-center justify-center gap-2 px-4 py-1.5 rounded-full well text-[11px] text-[#8E929F] mb-7 w-full sm:w-auto text-center">
              <Repeat size={12} className="text-[#F5A623] shrink-0" />
              <span>Unified Daily Stream: Appends seamlessly to Today's Log</span>
              {entries.some((e) => e.dateKey === todayK) && <span className="text-[#4ECDC4] font-medium shrink-0">· merged</span>}
            </div>

            {/* Solar-Eclipse Orb — warm amber & sage-teal layers */}
            <div
              ref={orbRef}
              onClick={() => (recording && !simIvRef.current ? stopCapture() : !recording ? startCapture() : undefined)}
              className={
                'relative w-[280px] h-[280px] md:w-[330px] md:h-[330px] select-none cursor-pointer transition-transform duration-200 active:scale-[0.98] ' +
                (recording ? 'rec-on' : '')
              }
              style={{ ['--amp' as string]: 0 } as CSSProperties}
              role="button"
              aria-label={recording ? 'Stop daily voice dump' : 'Start daily voice dump'}
            >
              {/* breathing glow */}
              <div
                className="orb-glow absolute inset-[-64px] rounded-full blur-3xl transition-colors duration-700"
                style={{ background: `radial-gradient(circle, ${auraColor}38 0%, transparent 66%)` }}
              />
              {/* voice-reactive ripple waves */}
              <div className="ripple absolute inset-[10px] rounded-full border-2" style={{ borderColor: `${auraColor}55` }} />
              <div className="ripple r2 absolute inset-[10px] rounded-full border" style={{ borderColor: `${auraColor}33` }} />
              {/* rotating dashed telemetry ring */}
              <div className="orb-telemetry absolute inset-[6px] rounded-full border-2 border-dashed" style={{ borderColor: 'rgba(245,166,35,0.42)' }} />
              {/* sage-teal conic sweep */}
              <div
                className="orb-telemetry-rev absolute inset-[24px] rounded-full"
                style={{ background: 'conic-gradient(from 90deg, transparent 0%, rgba(78,205,196,0.35) 20%, transparent 44%, rgba(78,205,196,0.22) 70%, transparent 92%)', filter: 'blur(6px)' }}
              />
              {/* eclipsed core */}
              <div
                className="absolute inset-[62px] rounded-full orb-core transition-all duration-700"
                style={{
                  background: 'radial-gradient(circle at 34% 28%, #262830 0%, #101116 52%, rgba(245,166,35,0.30) 76%, rgba(245,166,35,0.06) 90%)',
                  boxShadow: `0 0 84px ${auraColor}44, inset 0 0 46px rgba(0,0,0,0.85)`,
                  border: '1px solid rgba(245,166,35,0.22)',
                }}
              >
                <div className="absolute inset-0 rounded-full orb-idle flex items-center justify-center">
                  {recording ? <Square size={24} style={{ color: AMBER }} /> : <Mic size={28} style={{ color: `${AMBER}E6` }} />}
                </div>
              </div>
            </div>

            <div className="mt-3 text-[12px] text-[#8E929F]">
              {recording ? 'Tap the orb to stop & scan' : 'Tap the orb and speak your whole day'}
            </div>

            {/* unified timer + live equalizer card — never overflows on mobile */}
            <div className="mt-5 w-full max-w-full overflow-x-hidden box-border flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#1C1E24] border border-white/5">
              <div className="flex items-center gap-2.5 shrink-0">
                <Timer size={16} style={{ color: AMBER }} />
                <span className="tabular-nums text-xl font-semibold tracking-[0.14em]">{fmtClock(elapsed)}</span>
              </div>
              <EQBars active={recording} height={34} bars={14} />
            </div>

            {/* live vitals chips */}
            <div className="mt-3.5 flex flex-wrap justify-center gap-2 w-full">
              {[
                { k: 'Energy', v: live ? `${live.avgEnergy}%` : '—', c: AMBER },
                { k: 'Variance', v: live ? `${live.variance}` : '—', c: TEAL },
                { k: 'Pauses', v: live ? `${Math.round(live.pauseRatio * 100)}%` : '—', c: '#A78BFA' },
              ].map((m) => (
                <div key={m.k} className="px-3.5 py-1.5 rounded-full well text-[11px] text-[#8E929F]">
                  {m.k} <span className="tabular-nums font-semibold ml-1" style={{ color: m.c }}>{m.v}</span>
                </div>
              ))}
              <div className="px-3.5 py-1.5 rounded-full border text-[11px] font-medium" style={{ borderColor: `${auraColor}44`, color: auraColor, background: `${auraColor}12` }}>
                <HeartPulse size={11} className="inline mr-1 -mt-0.5" />
                {live ? live.state : 'Calm & Sharp'}
              </div>
            </div>

            {/* frosted live transcript ticker */}
            <div className="mt-4 w-full rounded-2xl bg-[#1C1E24] border border-white/5 px-4 py-3.5 min-h-[56px] flex items-center gap-3">
              <Waves size={16} className="shrink-0" style={{ color: auraColor }} />
              <div key={tickerText.length} className="ticker-in text-[13px] leading-snug text-white/70 truncate min-w-0">
                {tickerText || 'Live captions appear here — speak English or Roman Urdu/Hinglish (subah, dopahar, shaam, raat, yaad nahi…).'}
              </div>
            </div>

            {/* test controls */}
            <div className="mt-5 w-full flex flex-col sm:flex-row gap-3">
              <button
                onClick={runSimulation}
                disabled={recording || scanStage > 0}
                className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-full text-[13px] font-semibold text-[#121316] transition-all disabled:opacity-40 active:scale-[0.98]"
                style={{ background: `linear-gradient(135deg, ${AMBER}, #D98B0F)`, boxShadow: '0 0 26px rgba(245,166,35,0.3)' }}
              >
                <Zap size={15} />
                Simulate Realistic Day Dump
              </button>
              <button
                onClick={() => setDrawerOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-full text-[13px] font-medium bg-white/[0.04] border border-white/10 text-white/75 hover:bg-white/[0.08] transition-colors active:scale-[0.98]"
              >
                <Keyboard size={15} />
                Type / Paste Routine
              </button>
            </div>

            <div className="mt-5 flex items-center gap-1.5 text-[10.5px] text-[#8E929F]">
              <ShieldCheck size={12} style={{ color: `${TEAL}B3` }} />
              Audio never leaves this device — DSP + NLP run 100% locally.
            </div>
          </div>
        )}

        {/* ════════ VIEW 2 · DAILY BENTO ════════ */}
        {view === 2 && analysis && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 stagger">
            {!isToday && (
              <div className="md:col-span-12 flex items-center gap-2 text-[12px] text-[#F5C982] rounded-[20px] px-4 py-2.5 fadeSlideUp" style={{ background: 'rgba(245,166,35,0.07)', border: '1px solid rgba(245,166,35,0.22)' }}>
                <History size={14} className="shrink-0" style={{ color: AMBER }} />
                <span>Live capture pending — showing the seeded <span className="font-semibold">{sourceEntry?.label}</span> log. Run a simulation or capture today's dump to analyze live.</span>
              </div>
            )}

            {/* Hero card — warm amber-tinted root-cause diagnostic banner */}
            <div
              className="md:col-span-12 rounded-[24px] p-5 md:p-6 relative overflow-hidden fadeSlideUp"
              style={{ background: 'linear-gradient(135deg, rgba(245,166,35,0.11) 0%, rgba(27,29,34,0.92) 58%)', border: '1px solid rgba(245,166,35,0.25)' }}
            >
              <div className="absolute top-0 left-0 right-0 h-[2px] shimmer-line" />
              <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full blur-3xl opacity-25" style={{ background: `radial-gradient(circle, ${KIND_COLORS[analysis.primaryKind]} 0%, transparent 65%)` }} />
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 flex-1 min-w-[260px]">
                  <div>
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(245,166,35,0.12)', border: '1px solid rgba(245,166,35,0.3)' }}>
                        <Target size={15} style={{ color: AMBER }} />
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.18em] text-[#F5C982]">Root Cause Detected</div>
                    </div>
                    <div className="text-[13px] leading-snug text-white/80">{analysis.primaryProblem}</div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-medium" style={{ background: `${KIND_COLORS[analysis.primaryKind]}1f`, color: KIND_COLORS[analysis.primaryKind] }}>
                      {analysis.primaryKind}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(245,166,35,0.12)', border: '1px solid rgba(245,166,35,0.3)' }}>
                        <Fingerprint size={15} style={{ color: AMBER }} />
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.18em] text-[#F5C982]">Trigger</div>
                    </div>
                    <div className="text-[13px] leading-snug text-white/80">{analysis.rootTriggerLabel}</div>
                    <div className="mt-2 text-[11px] text-white/45 italic line-clamp-2">"{analysis.causal.early.slice(0, 110)}"</div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(78,205,196,0.1)', border: '1px solid rgba(78,205,196,0.3)' }}>
                        <Lightbulb size={15} style={{ color: TEAL }} />
                      </div>
                      <div className="text-[10px] uppercase tracking-[0.18em]" style={{ color: `${TEAL}CC` }}>Tomorrow's Micro-Fix</div>
                    </div>
                    <div className="text-[13px] leading-snug text-white/80">{analysis.microFix}</div>
                  </div>
                </div>
                <div className="well rounded-2xl px-5 py-3 text-center shrink-0">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#8E929F]">Day Score</div>
                  <div className="text-3xl font-semibold tabular-nums mt-1" style={{ color: dayScore >= 70 ? TEAL : dayScore >= 45 ? AMBER : '#F87171' }}>
                    {dayScore}
                  </div>
                  <div className="text-[10px] text-[#8E929F] mt-1">{sourceEntry?.label}</div>
                </div>
              </div>
            </div>

            {/* Card 2 — psychology & memory thick dial gauges */}
            <div className={`${CARD} md:col-span-4 p-5 md:p-6 fadeSlideUp`}>
              <CardHeader icon={Gauge} title="Psychology & Memory" />
              <div className="flex flex-wrap justify-around gap-4">
                <DialGauge
                  value={analysis.memoryScore}
                  color={AMBER}
                  label="Memory & Recall Power"
                  sub={analysis.promises.length ? `Kept ${keptN} of ${analysis.promises.length} promises from ${sourceEntry?.label === 'Today' ? 'yesterday' : 'the previous log'}` : 'No open promises — scored on filler density'}
                />
                <DialGauge
                  value={analysis.stability}
                  color={TEAL}
                  label="Emotional & Cognitive Stability"
                  sub={`${analysis.fillerCount} filler tokens · ${analysis.wordCount} words processed`}
                />
              </div>
              <div className="mt-5 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[12px] font-medium" style={{ background: `${STATE_COLORS[analysis.biomarker]}14`, color: STATE_COLORS[analysis.biomarker], border: `1px solid ${STATE_COLORS[analysis.biomarker]}33` }}>
                <HeartPulse size={14} /> Vocal Biomarker: {analysis.biomarker}
              </div>
              {analysis.promises.length > 0 && (
                <div className="mt-4 space-y-1.5">
                  {analysis.promises.map((p, i) => (
                    <div key={i} className="flex items-start gap-2 text-[11.5px] text-white/55">
                      {p.kept ? <CheckCircle2 size={13} style={{ color: TEAL }} className="mt-0.5 shrink-0" /> : <XCircle size={13} style={{ color: '#F87171' }} className="mt-0.5 shrink-0" />}
                      <span className="line-clamp-2">{p.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Card 3 — chronological routine & energy timeline */}
            <div className={`${CARD} md:col-span-8 p-5 md:p-6 fadeSlideUp`}>
              <CardHeader
                icon={Activity}
                title="Routine & Energy Timeline"
                right={<div className="text-[10.5px] text-[#8E929F] flex items-center gap-1"><Clock3 size={11} /> auto-slotted from speech</div>}
              />
              <EnergyCurve curve={analysis.energyCurve} />
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SLOT_ORDER.map((slot) => {
                  const evs = analysis.events.filter((e) => e.slot === slot);
                  const Icon = SLOT_ICONS[slot];
                  return (
                    <div key={slot} className="rounded-2xl well p-3.5">
                      <div className="flex items-center gap-2 text-[12px] font-medium text-white/75 mb-2">
                        <Icon size={14} style={{ color: AMBER }} /> {slot}
                        <span className="text-[10px] text-[#8E929F] ml-auto">{evs.length} event{evs.length === 1 ? '' : 's'}</span>
                      </div>
                      <div className="space-y-2">
                        {evs.length === 0 && <div className="text-[11.5px] text-[#8E929F] italic">No events captured in this window.</div>}
                        {evs.map((e, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: KIND_COLORS[e.kind], boxShadow: `0 0 8px ${KIND_COLORS[e.kind]}` }} />
                            <div className="min-w-0">
                              <div className="text-[11.5px] leading-snug text-white/65">{e.text}</div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-medium" style={{ background: `${KIND_COLORS[e.kind]}1f`, color: KIND_COLORS[e.kind] }}>{e.kind}</span>
                                <span className="text-[9.5px] text-[#8E929F] tabular-nums">impact {e.energy}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Card 4 — 2x2 tactile smart-home habit cards */}
            <div className={`${CARD} md:col-span-6 p-5 md:p-6 fadeSlideUp`}>
              <CardHeader icon={Flame} title="Auto-Tracked Habits" tone={AMBER} />
              <div className="grid grid-cols-2 gap-3">
                {analysis.habits.filter((h) => h.status !== 'none').map((h) => (
                  <HabitCard key={h.id} h={h} />
                ))}
                {analysis.habits.every((h) => h.status === 'none') && (
                  <div className="col-span-2 text-[12px] text-[#8E929F] italic">No habits detected in this log yet.</div>
                )}
              </div>
            </div>

            {/* Card 5 — cognitive bias mirror + cleaned log */}
            <div className={`${CARD} md:col-span-6 p-5 md:p-6 fadeSlideUp`}>
              <CardHeader
                icon={AlertTriangle}
                title="Cognitive Bias & Excuse Mirror"
                right={
                  <button
                    onClick={() => setLogOpen(!logOpen)}
                    className="flex items-center gap-1.5 text-[11px] text-[#8E929F] hover:text-[#F4F4F6] transition-colors"
                  >
                    <MessageSquareText size={12} /> Full transcript
                    <ChevronDown size={13} className={'transition-transform duration-300 ' + (logOpen ? 'rotate-180' : '')} />
                  </button>
                }
              />
              <div className="space-y-3">
                {analysis.biases.length === 0 && <div className="text-[12px] text-[#8E929F] italic">No psychological traps flagged in this log — clean phrasing.</div>}
                {analysis.biases.map((b) => (
                  <div key={b.id} className="rounded-2xl p-3.5 fadeSlideUp" style={{ background: 'rgba(245,166,35,0.05)', border: '1px solid rgba(245,166,35,0.16)' }}>
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#F5C982]">
                      <AlertTriangle size={13} /> {b.name}
                    </div>
                    <div className="mt-1.5 text-[11.5px] italic text-white/45 line-clamp-2">"{b.evidence}"</div>
                    <div className="mt-2 flex items-start gap-1.5 text-[11.5px] text-white/65">
                      <Lightbulb size={12} style={{ color: TEAL }} className="mt-0.5 shrink-0" />
                      {b.reframe}
                    </div>
                  </div>
                ))}
              </div>
              {logOpen && (
                <div className="mt-4 rounded-2xl bg-[#121316] border border-white/[0.06] p-4 max-h-64 overflow-auto">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#8E929F] mb-2">Unified transcript · {sourceEntry?.label}</div>
                  <div className="text-[12px] leading-relaxed text-white/55 whitespace-pre-wrap">{sourceEntry?.transcript}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════ VIEW 3 · TIME-LOOP RADAR ════════ */}
        {view === 3 && analysis && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 stagger">
            {/* Card A — same-day causal chain */}
            <div className={`${CARD} md:col-span-12 p-5 md:p-6 fadeSlideUp`}>
              <CardHeader
                icon={Zap}
                title="Same-Day Causal Chain"
                right={<div className="text-[10.5px] text-[#8E929F]">{sourceEntry?.label}</div>}
              />
              <div className="flex flex-col md:flex-row items-stretch gap-3">
                <CausalNode title="Early Trigger" text={analysis.causal.early} tone={AMBER} delay="0.05s" />
                <div className="flex md:flex-col items-center justify-center px-1 text-white/20">
                  <ArrowRight size={20} className="hidden md:block" />
                  <ArrowDown size={20} className="md:hidden" />
                </div>
                <CausalNode title="Midday Behavior" text={analysis.causal.mid} tone="#A78BFA" delay="0.15s" />
                <div className="flex md:flex-col items-center justify-center px-1 text-white/20">
                  <ArrowRight size={20} className="hidden md:block" />
                  <ArrowDown size={20} className="md:hidden" />
                </div>
                <CausalNode title="Evening Outcome" text={analysis.causal.outcome} tone="#F87171" delay="0.25s" />
              </div>
            </div>

            {/* Card B — 7-day vertical pill bar chart */}
            <div className={`${CARD} md:col-span-7 p-5 md:p-6 fadeSlideUp`} style={{ animationDelay: '.1s' }}>
              <CardHeader icon={Repeat} title="Weekly Energy Loop" tone={TEAL} />
              <div className="flex items-end justify-between gap-1.5 sm:gap-2 h-[130px] px-0.5">
                {DOW_LABELS.map((d, i) => {
                  const st = weekly.find((w) => w.dow === i);
                  const v = st ? st.avg : 14;
                  const isProblem = problemDow === i && !!st;
                  return (
                    <div key={d} className="flex flex-col items-center gap-1.5 flex-1 min-w-0 fadeSlideUp" style={{ animationDelay: `${0.12 + i * 0.05}s` }}>
                      <span className={'text-[9px] tabular-nums ' + (isProblem ? 'text-[#F5A623] font-semibold' : 'text-[#8E929F]')}>{st ? st.avg : '—'}</span>
                      <div
                        className="w-full rounded-full transition-all duration-700"
                        style={{
                          height: `${Math.max(12, v * 0.92)}px`,
                          background: isProblem ? AMBER : '#2A2D35',
                          boxShadow: isProblem ? '0 0 18px rgba(245,166,35,0.5)' : 'none',
                        }}
                      />
                      <span className={'text-[10px] ' + (isProblem ? 'text-[#F5A623] font-medium' : 'text-[#8E929F]')}>{d}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 rounded-2xl well p-4">
                {weekly.filter((w) => w.avg < 62).length > 0 ? (
                  <div className="text-[12.5px] leading-relaxed text-white/70">
                    Every <span className="font-semibold" style={{ color: AMBER }}>{weekly.filter((w) => w.avg < 62).map((w) => DOW_FULL[w.dow]).join(' & ')}</span>:
                    productivity dips in the <span className="text-white/90 font-medium">{weekly.find((w) => w.avg < 62)?.worstSlot}</span> — top friction:{' '}
                    <span style={{ color: KIND_COLORS[weekly.find((w) => w.avg < 62)?.friction || 'Distraction'] }} className="font-medium">{weekly.find((w) => w.avg < 62)?.friction}</span>.
                  </div>
                ) : (
                  <div className="text-[12.5px] text-white/50 italic">No recurring weekday trap detected in the last 31 days — keep logging to build the loop graph.</div>
                )}
                {lastWeekEntry && (
                  <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-white/50">
                    <span className="text-white/75 font-medium">Same weekday last week ({lastWeekEntry.label}):</span>
                    <span className="tabular-nums">Stability {lastWeekEntry.analysis.stability}%</span>
                    <span className="tabular-nums">Memory {lastWeekEntry.analysis.memoryScore}%</span>
                    <span style={{ color: STATE_COLORS[lastWeekEntry.analysis.biomarker] }}>{lastWeekEntry.analysis.biomarker}</span>
                    <span className="text-white/75">vs Today: {analysis.stability}%</span>
                    <span className="text-white/40">
                      {analysis.stability >= lastWeekEntry.analysis.stability ? <TrendingUp size={12} className="inline" style={{ color: TEAL }} /> : <TrendingDown size={12} className="inline" style={{ color: '#F87171' }} />}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Card C — 365-day yearly cycle */}
            <div className={`${CARD} md:col-span-5 p-5 md:p-6 fadeSlideUp`} style={{ animationDelay: '.2s' }}>
              <CardHeader icon={History} title={`365-Day Cycle · ${todayMD}`} tone="#A78BFA" />
              {yearAgoEntry ? (
                <div className="relative">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl p-4 fadeSlideUp" style={{ background: 'rgba(245,166,35,0.06)', border: '1px solid rgba(245,166,35,0.22)', animationDelay: '.25s' }}>
                      <div className="text-[10px] uppercase tracking-[0.18em] mb-2" style={{ color: `${AMBER}CC` }}>Today</div>
                      <div className="space-y-1.5 text-[11.5px] text-white/65">
                        <div>Day Score <span className="tabular-nums font-semibold text-white/90 float-right">{dayScore}</span></div>
                        <div>Stability <span className="tabular-nums font-semibold text-white/90 float-right">{analysis.stability}%</span></div>
                        <div>Memory <span className="tabular-nums font-semibold text-white/90 float-right">{analysis.memoryScore}%</span></div>
                        <div>Mindset <span className="float-right" style={{ color: STATE_COLORS[analysis.biomarker] }}>{analysis.biomarker}</span></div>
                        <div className="pt-1.5 border-t border-white/[0.06] text-white/45 italic line-clamp-2">"{analysis.primaryProblem.slice(0, 90)}"</div>
                      </div>
                    </div>
                    <div className="rounded-2xl p-4 well fadeSlideUp" style={{ animationDelay: '.35s' }}>
                      <div className="text-[10px] uppercase tracking-[0.18em] text-[#8E929F] mb-2">1 Year Ago</div>
                      <div className="space-y-1.5 text-[11.5px] text-white/65">
                        <div>Day Score <span className="tabular-nums font-semibold text-white/90 float-right">{Math.round(yearAgoEntry.analysis.events.reduce((a, e) => a + e.energy, 0) / Math.max(1, yearAgoEntry.analysis.events.length))}</span></div>
                        <div>Stability <span className="tabular-nums font-semibold text-white/90 float-right">{yearAgoEntry.analysis.stability}%</span></div>
                        <div>Memory <span className="tabular-nums font-semibold text-white/90 float-right">{yearAgoEntry.analysis.memoryScore}%</span></div>
                        <div>Mindset <span className="float-right" style={{ color: STATE_COLORS[yearAgoEntry.analysis.biomarker] }}>{yearAgoEntry.analysis.biomarker}</span></div>
                        <div className="pt-1.5 border-t border-white/[0.06] text-white/45 italic line-clamp-2">"{yearAgoEntry.analysis.primaryProblem.slice(0, 90)}"</div>
                      </div>
                    </div>
                  </div>
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#121316] border border-white/10 flex items-center justify-center text-[9px] font-bold text-[#F5A623] shadow-[0_0_16px_rgba(245,166,35,0.25)]">1Y</div>
                </div>
              ) : (
                <div className="text-[12.5px] text-white/45 italic">No exact MM-DD match stored yet — the yearly comparison unlocks after one full year of logs.</div>
              )}
            </div>
          </div>
        )}

        {/* ════════ VIEW 4 · MORNING BRIEFING ════════ */}
        {view === 4 && (
          <div className="max-w-2xl mx-auto w-full fade-up">
            <div
              className="rounded-[28px] p-6 md:p-7 relative overflow-hidden"
              style={{ background: 'linear-gradient(160deg, #1B1D22 0%, #17181C 100%)', border: '1px solid rgba(255,255,255,0.07)', boxShadow: '0 18px 50px rgba(0,0,0,0.5)' }}
            >
              <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full blur-3xl opacity-20" style={{ background: 'radial-gradient(circle, #F5A623 0%, transparent 65%)' }} />
              <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.24em] text-[#8E929F] mb-1">
                <Volume2 size={13} style={{ color: AMBER }} /> Offline Voice Synthesizer
              </div>
              <h2 className="text-xl font-semibold mb-1 text-[#F4F4F6]">Your 30-Second Morning Audio Briefing</h2>
              <div className="text-[11.5px] text-[#8E929F] mb-6">Synthesized on-device via SpeechSynthesis — no cloud, no API keys. Based on: {sourceEntry?.label}</div>

              <div className="rounded-2xl bg-[#121316] border border-white/[0.06] p-5 max-h-56 overflow-auto text-[13px] leading-relaxed text-white/70">
                {briefingScript}
              </div>

              <div className="mt-6 flex items-center gap-5">
                {/* large honey-amber circular play/pause dial */}
                <button
                  onClick={toggleBriefing}
                  className="w-20 h-20 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95"
                  style={{
                    background: 'linear-gradient(135deg, #F5A623 0%, #C97E12 100%)',
                    boxShadow: '0 0 44px rgba(245,166,35,0.35), inset 0 2px 6px rgba(255,255,255,0.25)',
                  }}
                  aria-label={speaking ? 'Stop voice briefing' : 'Play voice briefing'}
                >
                  {speaking ? <Pause size={26} className="text-[#121316]" /> : <Play size={26} className="text-[#121316] ml-0.5" />}
                </button>
                <EQBars active={speaking} height={38} bars={12} />
                <div className="text-[11.5px] text-[#8E929F] leading-snug min-w-0">
                  {speaking ? 'Speaking your briefing…' : 'Tap play — the script is rebuilt fresh from your latest log every time.'}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { icon: Target, label: 'Root causes', v: analysis ? analysis.rootTriggerLabel : '—' },
                  { icon: XCircle, label: 'Forgotten tasks', v: analysis && analysis.promises.length ? `${analysis.promises.length - keptN} of ${analysis.promises.length} unkept` : 'none open' },
                  { icon: Clock3, label: 'High-risk hour', v: (() => { if (!analysis) return '—'; let wi = 0; let wv = Infinity; analysis.energyCurve.forEach((x, i) => { if (x != null && x < wv) { wv = x; wi = i; } }); return SLOT_ORDER[wi]; })() },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl well p-3.5">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8E929F] mb-1.5">
                      <c.icon size={11} style={{ color: AMBER }} /> {c.label}
                    </div>
                    <div className="text-[12px] text-white/75 leading-snug">{c.v}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === 2 && !analysis && (
          <div className={`${CARD} p-10 text-center fade-up`}>
            <Brain size={28} style={{ color: AMBER }} className="mx-auto mb-3" />
            <div className="text-white/70 mb-4">No log analyzed yet.</div>
            <button onClick={() => setView(1)} className="px-5 py-2.5 rounded-full text-[13px] font-semibold text-[#121316]" style={{ background: AMBER }}>
              Go to The Pulse
            </button>
          </div>
        )}
        {view === 3 && !analysis && (
          <div className={`${CARD} p-10 text-center fade-up`}>
            <Brain size={28} style={{ color: TEAL }} className="mx-auto mb-3" />
            <div className="text-white/70 mb-4">The Time-Loop Radar needs one analyzed log.</div>
            <button onClick={() => setView(1)} className="px-5 py-2.5 rounded-full text-[13px] font-semibold text-[#121316]" style={{ background: TEAL }}>
              Go to The Pulse
            </button>
          </div>
        )}
      </main>

      {/* ───── floating bottom pill dock (mobile-first) ───── */}
      <nav className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-50 rounded-full p-1.5 flex justify-around items-center border border-white/10 shadow-2xl bg-[#1B1D22]/90 backdrop-blur-xl">
        {NAV_TABS.map((t) => {
          const active = view === t.v;
          const Icon = t.icon;
          return (
            <button
              key={t.v}
              onClick={() => setView(t.v)}
              className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-full transition-all duration-300"
              aria-label={t.label}
            >
              <span
                className={'w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ' + (active ? 'scale-105' : '')}
                style={
                  active
                    ? { background: `linear-gradient(135deg, ${AMBER}, #D98B0F)`, boxShadow: '0 0 18px rgba(245,166,35,0.45)' }
                    : { background: 'transparent' }
                }
              >
                <Icon size={18} style={{ color: active ? '#121316' : '#8E929F' }} />
              </span>
              <span className={'text-[9px] font-medium transition-colors duration-300 ' + (active ? 'text-[#F5A623]' : 'text-[#8E929F]/80')}>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ───── type / paste drawer ───── */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setDrawerOpen(false)}>
          <div className="glass w-full md:max-w-xl m-3 md:m-0 p-6 fadeSlideUp" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#8E929F]">
                <Keyboard size={14} style={{ color: AMBER }} /> Silent Entry · Type / Paste Voice Transcript
              </div>
              <button onClick={() => setDrawerOpen(false)} className="text-white/40 hover:text-white transition-colors"><X size={18} /></button>
            </div>
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Dump your whole day here — e.g. 'Subah I woke up late, skipped breakfast… afternoon I studied two hours but then fell into a reels loop… raat I felt tired.'"
              className="w-full h-44 rounded-2xl bg-[#121316] border border-white/[0.08] p-4 text-[13px] leading-relaxed text-white/80 placeholder:text-white/25 focus:outline-none focus:border-[#F5A623]/50 resize-none"
            />
            <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#8E929F]">
              <span>{draftText.trim().split(/\s+/).filter(Boolean).length} words · merged into today's unified log</span>
              <span className="hidden sm:block">Markers auto-slotted: subah / dopahar / shaam / raat</span>
            </div>
            <button
              onClick={submitDraft}
              className="mt-4 w-full py-3 rounded-2xl text-[13.5px] font-semibold text-[#121316] transition-all active:scale-[0.99]"
              style={{ background: `linear-gradient(135deg, ${AMBER}, #D98B0F)`, boxShadow: '0 0 24px rgba(245,166,35,0.25)' }}
            >
              Analyze Routine with Local Brain
            </button>
          </div>
        </div>
      )}

      {/* ───── 3-stage neural scan overlay ───── */}
      {scanStage > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#121316]/90 backdrop-blur-xl px-4">
          <div className="glass w-[min(92vw,560px)] p-8 fadeSlideUp">
            <div className="flex items-center gap-3 mb-6">
              <Cpu size={18} style={{ color: AMBER }} className="spin-slow" />
              <span className="tracking-[0.28em] text-[11px] uppercase" style={{ color: `${AMBER}CC` }}>Neural Diagnostic Sequence</span>
            </div>
            <div className="space-y-4">
              {[
                'Extracting Vocal Biomarkers…',
                'Mapping Same-Day Root Causes…',
                'Correlating 365-Day Memory Graph…',
              ].map((label, i) => {
                const active = scanStage >= i + 1;
                return (
                  <div key={label} className={'flex items-center gap-3 transition-opacity duration-300 ' + (active ? 'opacity-100' : 'opacity-30')}>
                    <span className="tabular-nums text-[12px]" style={{ color: `${AMBER}CC` }}>0{i + 1}.</span>
                    <span className="text-[13.5px] text-white/75 flex-1">{label}</span>
                    {scanStage > i + 1 && <CheckCircle2 size={15} style={{ color: TEAL }} />}
                    {scanStage === i + 1 && <span className="w-4 h-4 rounded-full border-2 border-[#F5A623]/30 spin-slow inline-block" style={{ borderTopColor: AMBER }} />}
                  </div>
                );
              })}
            </div>
            <div className="mt-7 h-[3px] rounded-full bg-white/[0.06] overflow-hidden">
              <div className="shimmer-line h-full w-full" />
            </div>
          </div>
        </div>
      )}

      {/* ───── toast ───── */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 fadeSlideUp w-full max-w-[90vw] flex justify-center">
          <div className="rounded-full px-5 py-3 text-[12.5px] text-white/75 flex items-center gap-2 bg-[#1B1D22]/95 border border-[#F5A623]/30 backdrop-blur-xl shadow-2xl">
            <Sparkles size={13} style={{ color: AMBER }} className="shrink-0" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      <footer className="relative z-10 border-t border-white/[0.04] py-5 px-6 mb-1">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#8E929F]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck size={12} style={{ color: `${TEAL}B3` }} />
            100% on-device · zero cloud APIs · memory graph in localStorage
          </div>
          <button onClick={resetAll} className="flex items-center gap-1.5 hover:text-[#F5A623] transition-colors">
            <RotateCcw size={12} />
            Reset seed data
          </button>
        </div>
      </footer>
    </div>
  );
}
