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

