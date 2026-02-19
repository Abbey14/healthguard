# HEALTHGUARD DESIGN SYSTEM EXTRACTION
## Complete React UI → Angular Migration Reference

> **Source:** `healthguard-react/` (React 18 + Tailwind CSS v4 + Framer Motion)
> **Target:** Angular 19 + Tailwind CSS v4 + Angular Animations
> **Extracted:** 2026-02-20
> **Pages Analyzed:** 29 | **Components:** 7 | **CSS Variables:** 60+

---

## TABLE OF CONTENTS

1. [Design Tokens (CSS Variables)](#1-design-tokens)
2. [Color System](#2-color-system)
3. [Typography System](#3-typography-system)
4. [Spacing & Layout System](#4-spacing--layout-system)
5. [Shadow & Elevation System](#5-shadow--elevation-system)
6. [Border Radius System](#6-border-radius-system)
7. [Animation & Transition System](#7-animation--transition-system)
8. [Icon System](#8-icon-system)
9. [Gradient System](#9-gradient-system)
10. [Glass Morphism System](#10-glass-morphism-system)
11. [Component Library](#11-component-library)
12. [Page-by-Page Extraction (29 pages)](#12-page-by-page-extraction)
13. [App Shell & Navigation Architecture](#13-app-shell--navigation-architecture)
14. [State Patterns (Empty, Loading, Error)](#14-state-patterns)
15. [React → Angular Page Mapping](#15-react--angular-page-mapping)
16. [Angular-Ready Tailwind Config](#16-angular-ready-tailwind-config)
17. [Angular-Ready Global CSS](#17-angular-ready-global-css)
18. [Component Pattern Library (Angular Snippets)](#18-component-pattern-library-angular-snippets)
19. [Missing Pages & Gap Analysis](#19-missing-pages--gap-analysis)
20. [Summary & Quick Reference](#20-summary--quick-reference)

---

## 1. DESIGN TOKENS

### Tailwind CSS v4 Configuration (CSS-based, NOT tailwind.config.ts)

The React project uses **Tailwind CSS v4** with `@theme` directive in `index.css`. All tokens are CSS custom properties using the **oklch** color space.

```css
@import "tailwindcss";

@theme {
  /* ═══ PRIMARY — Ocean Blue (hue 220) ═══ */
  --color-primary-50:  oklch(0.97 0.01 220);
  --color-primary-100: oklch(0.94 0.02 220);
  --color-primary-200: oklch(0.88 0.04 220);
  --color-primary-300: oklch(0.78 0.08 220);
  --color-primary-400: oklch(0.66 0.12 220);
  --color-primary-500: oklch(0.55 0.16 220);
  --color-primary-600: oklch(0.48 0.18 220);
  --color-primary-700: oklch(0.40 0.16 220);
  --color-primary-800: oklch(0.33 0.12 220);
  --color-primary-900: oklch(0.28 0.08 220);
  --color-primary-950: oklch(0.20 0.06 220);

  /* ═══ ACCENT — Emerald (hue 160) ═══ */
  --color-accent-50:  oklch(0.97 0.02 160);
  --color-accent-100: oklch(0.94 0.04 160);
  --color-accent-200: oklch(0.88 0.08 160);
  --color-accent-300: oklch(0.78 0.14 160);
  --color-accent-400: oklch(0.68 0.18 160);
  --color-accent-500: oklch(0.58 0.16 160);
  --color-accent-600: oklch(0.50 0.14 160);
  --color-accent-700: oklch(0.42 0.12 160);
  --color-accent-800: oklch(0.35 0.10 160);
  --color-accent-900: oklch(0.30 0.08 160);
  --color-accent-950: oklch(0.22 0.06 160);

  /* ═══ SEMANTIC COLORS ═══ */
  --color-success-50:  oklch(0.97 0.02 145);
  --color-success-500: oklch(0.55 0.14 145);
  --color-success-600: oklch(0.48 0.12 145);

  --color-warning-50:  oklch(0.98 0.03 85);
  --color-warning-500: oklch(0.75 0.15 75);
  --color-warning-600: oklch(0.65 0.14 65);

  --color-danger-50:  oklch(0.97 0.02 25);
  --color-danger-500: oklch(0.55 0.20 25);
  --color-danger-600: oklch(0.48 0.18 25);

  /* ═══ HEALTH PILLAR COLORS ═══ */
  --color-pillar-cardio:   oklch(0.65 0.18 10);   /* Red-Orange */
  --color-pillar-recovery: oklch(0.60 0.16 275);  /* Purple */
  --color-pillar-fitness:  oklch(0.62 0.16 145);  /* Green */
  --color-pillar-stress:   oklch(0.68 0.15 55);   /* Amber */
  --color-pillar-body:     oklch(0.58 0.14 220);  /* Blue */

  /* ═══ FONTS ═══ */
  --font-sans:    'DM Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-display: 'Fraunces', Georgia, serif;

  /* ═══ SHADOWS ═══ */
  --shadow-soft:         0 2px 8px -2px oklch(0.20 0.02 220 / 0.08), 0 4px 16px -4px oklch(0.20 0.02 220 / 0.06);
  --shadow-medium:       0 4px 12px -2px oklch(0.20 0.02 220 / 0.12), 0 8px 24px -4px oklch(0.20 0.02 220 / 0.08);
  --shadow-elevated:     0 8px 24px -4px oklch(0.20 0.02 220 / 0.16), 0 16px 48px -8px oklch(0.20 0.02 220 / 0.12);
  --shadow-glow-primary: 0 0 20px oklch(0.55 0.16 220 / 0.3);
  --shadow-glow-accent:  0 0 20px oklch(0.58 0.16 160 / 0.3);

  /* ═══ BORDER RADIUS ═══ */
  --radius-sm:   0.5rem;    /* 8px */
  --radius-md:   0.75rem;   /* 12px */
  --radius-lg:   1rem;      /* 16px */
  --radius-xl:   1.25rem;   /* 20px */
  --radius-2xl:  1.5rem;    /* 24px */
  --radius-full: 9999px;

  /* ═══ TRANSITIONS ═══ */
  --transition-fast:   150ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-normal: 250ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-slow:   400ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-spring: 500ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
```

---

## 2. COLOR SYSTEM

### 2.1 Semantic Color Usage (by frequency in codebase)

| Tailwind Class | Count | Usage |
|---|---|---|
| `text-gray-900` | 156 | Primary text, headings |
| `text-gray-500` | 140 | Secondary text, descriptions |
| `text-gray-400` | 106 | Tertiary text, timestamps, labels |
| `text-gray-300` | 42 | Dividers, disabled icons |
| `bg-gray-100` | 38 | Icon backgrounds, inactive tabs |
| `bg-gray-50` | 28 | Hover states, list backgrounds |
| `text-primary-600` | 30 | Primary links, active states, CTA text |
| `bg-primary-500` | 19 | Active filter pills, toggle ON state |
| `bg-primary-50` | 15 | Active nav item bg, info bg |
| `text-success-600` | 12 | Positive values, completed states |
| `text-warning-600` | 8 | Warning values, elevated states |
| `text-danger-600` | 6 | Danger labels, decline actions |
| `bg-white` | 80+ | Card backgrounds, input backgrounds |
| `text-white` | 60+ | Text on gradient backgrounds, buttons |

### 2.2 Hex Colors (ProgressRing gradients)

```
Cardio:   ['#e11d48', '#f97316']  — Rose to Orange
Recovery: ['#7c3aed', '#a855f7']  — Violet to Purple
Fitness:  ['#10b981', '#22c55e']  — Emerald to Green
Stress:   ['#f59e0b', '#fbbf24']  — Amber to Yellow
Body:     ['#3b82f6', '#6366f1']  — Blue to Indigo
Primary:  ['#0d9488', '#3b82f6']  — Teal to Blue
```

### 2.3 Color Patterns

- **Background body**: `linear-gradient(135deg, oklch(0.99 0.005 220) 0%, oklch(0.97 0.01 180) 100%)`
- **Status colors**: success-50/500/600, warning-50/500/600, danger-50/500/600
- **Semantic icon bgs**: `bg-{color}-100 text-{color}-600` pattern throughout
- **Active pill buttons**: `bg-primary-500 text-white` (inactive: `bg-white text-gray-600 border border-gray-100`)
- **Card borders**: `border-gray-100` (subtle), `border-gray-50` (section dividers inside cards)

---

## 3. TYPOGRAPHY SYSTEM

### 3.1 Fonts

| Token | Font | Usage |
|---|---|---|
| `font-sans` / `--font-sans` | **DM Sans** | Body text, labels, descriptions |
| `font-display` / `--font-display` | **Fraunces** | Page titles, card titles, hero headings |

**Google Fonts URL:**
```
https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900&display=swap
```

### 3.2 Text Sizes (by frequency)

| Class | Count | Usage |
|---|---|---|
| `text-sm` (14px) | 155 | Descriptions, secondary text, form labels |
| `text-xs` (12px) | 148 | Metadata, timestamps, badges, captions |
| `text-2xl` (24px) | 60 | Page titles (`font-display text-2xl font-bold`) |
| `text-base` (16px) | 12 | Body text, large button text |
| `text-lg` (18px) | 8 | Sidebar logo text, ProgressRing XL |
| `text-xl` (20px) | 14 | Stat values, profile name |
| `text-3xl` (30px) | 3 | Auth hero title |
| `text-5xl` (48px) | 1 | Glucose hero value |
| `text-[10px]` | 18 | Nav labels, stagger classes, tiny badges |
| `text-[9px]` | 1 | Desktop nav badge |

### 3.3 Font Weights

| Class | Count | Usage |
|---|---|---|
| `font-semibold` | 86 | Card titles, section headings, button text |
| `font-bold` | 83 | Page titles, stat values, hero numbers |
| `font-medium` | 82 | List item titles, nav items, form labels |

### 3.4 Typography Pattern: Page Header

```html
<h1 class="font-display text-2xl font-bold text-gray-900">Page Title</h1>
<p class="text-sm text-gray-500 mt-1">Subtitle description</p>
```

### 3.5 Typography Pattern: Card Title

```html
<h3 class="font-display font-semibold text-gray-900">Card Heading</h3>
```

### 3.6 Typography Pattern: Section Header

```html
<h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">SECTION</h3>
```

---

## 4. SPACING & LAYOUT SYSTEM

### 4.1 Padding (by frequency)

| Class | Count | Context |
|---|---|---|
| `p-2` | 104 | Inline buttons, small cards |
| `p-3` | 75 | Card padding="sm", nav items |
| `p-4` | 68 | Card padding="md" (default), page container |
| `p-5` | 12 | Card padding="lg", sidebar sections |
| `p-6` | 8 | Auth card, onboarding card |
| `py-2` | 48 | Filter buttons, list items |
| `py-3` | 35 | Form inputs, settings items |
| `px-4` | 62 | Form inputs, buttons, list items |
| `px-3` | 45 | Filter pills, badges |
| `px-2` | 38 | Small badges, tags |

### 4.2 Gaps (by frequency)

| Class | Count | Context |
|---|---|---|
| `gap-2` | 96 | Filter rows, badge groups, icon+text |
| `gap-3` | 63 | Card lists, flex rows, settings items |
| `gap-4` | 45 | Summary cards, metric rows |
| `gap-1` | 32 | Icon+text inline, tight groups |
| `gap-1.5` | 12 | Tab buttons, filter pill icon+text |
| `gap-6` | 6 | Progress ring + text pairs |

### 4.3 Margin (key patterns)

| Pattern | Usage |
|---|---|
| `mt-1` | Subtitle after title, description after heading |
| `mt-2` | Meta info below content, time slots |
| `mt-3` | Action buttons below content |
| `mt-4` | Section gaps inside cards |
| `mb-2` | Label above input, section header above content |
| `mb-3` | Card header above content |
| `mb-4` | Card header above list |
| `mb-6` | Form section gap |
| `space-y-3` | Default vertical list spacing |
| `space-y-4` | Larger section spacing |
| `space-y-5` | Page section spacing (most pages) |
| `space-y-6` | Dashboard, Profile page sections |

### 4.4 Page Container

```html
<div class="max-w-2xl mx-auto px-4 py-4 lg:py-6">
  <!-- page content -->
</div>
```

### 4.5 Grid Patterns

| Pattern | Usage |
|---|---|
| `grid grid-cols-2 gap-3` | Body comp metrics, quick tap items |
| `grid grid-cols-3 gap-3` | Stat cards (Profile, Glucose, Wearable) |
| `grid grid-cols-2 sm:grid-cols-5 gap-3` | Health pillar cards |
| `grid grid-cols-2 sm:grid-cols-3 gap-2` | Quick tap items (Diary) |

---

## 5. SHADOW & ELEVATION SYSTEM

| Token | CSS Value | Usage |
|---|---|---|
| `shadow-soft` | `0 2px 8px -2px ... 0.08, 0 4px 16px -4px ... 0.06` | Default card shadow, record cards |
| `shadow-medium` | `0 4px 12px -2px ... 0.12, 0 8px 24px -4px ... 0.08` | Hover state, glass card elevation |
| `shadow-elevated` | `0 8px 24px -4px ... 0.16, 0 16px 48px -8px ... 0.12` | FAB, hero icons |
| `shadow-glow-primary` | `0 0 20px oklch(0.55 0.16 220 / 0.3)` | Auth logo glow |
| `shadow-glow-accent` | `0 0 20px oklch(0.58 0.16 160 / 0.3)` | Accent element glow |
| `shadow-lg shadow-primary-500/25` | Tailwind default + color | Primary buttons, gradient CTA |
| `shadow-lg shadow-primary-200` | Tailwind default + color | Add button in checklist |

### Elevation Hierarchy

```
Level 0: No shadow (flat elements, dividers)
Level 1: shadow-soft (cards, list items)
Level 2: shadow-medium (elevated cards, glass panels)
Level 3: shadow-elevated (FAB, hero elements)
Level 4: shadow-glow-* (auth logo, special elements)
```

---

## 6. BORDER RADIUS SYSTEM

| Class | Count | Value | Usage |
|---|---|---|---|
| `rounded-xl` | 80 | 1.25rem/20px | **Primary radius** — cards inner, buttons, inputs, nav items, icon containers |
| `rounded-full` | 64 | 9999px | Badges, pills, avatar circles, progress rings, toggle buttons |
| `rounded-2xl` | 24 | 1.5rem/24px | **Card outer radius** — all Card components, pillar cards |
| `rounded-lg` | 29 | 1rem/16px | Auth tab buttons, small buttons, alternative list items |
| `rounded-md` | 5 | 0.75rem | Chat bubble modified corners |

### Border Radius Hierarchy

```
Card outer:      rounded-2xl (1.5rem)
Card inner:      rounded-xl  (1.25rem)
Buttons/Inputs:  rounded-xl  (1.25rem)
Small buttons:   rounded-lg  (1rem)
Badges/Pills:    rounded-full (9999px)
Chat bubble:     rounded-2xl + rounded-tl-md (modified corner)
```

---

## 7. ANIMATION & TRANSITION SYSTEM

### 7.1 CSS Keyframe Animations

```css
@keyframes fade-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}

@keyframes scale-in {
  from { opacity: 0; transform: scale(0.95); }
  to   { opacity: 1; transform: scale(1); }
}

@keyframes shimmer {
  0%   { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

@keyframes pulse-ring {
  0%   { transform: scale(0.95); opacity: 1; }
  50%  { transform: scale(1); opacity: 0.8; }
  100% { transform: scale(0.95); opacity: 1; }
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-4px); }
}
```

### 7.2 Animation Classes (by frequency)

| Class | Count | Usage |
|---|---|---|
| `transition-all` | 35 | Buttons, filter pills, all interactive |
| `transition-colors` | 24 | Hover color changes, nav items |
| `animate-shimmer` | 16 | Skeleton loading states |
| `animate-pulse` | 5 | Online indicator, typing dots |
| `animate-bounce` | 3 | Typing indicator dots |
| `animate-spin` | 2 | Loader2 icon, sync icon |
| `animate-float` | 2 | Decorative elements |
| `animate-pulse-ring` | 2 | AI badge icon, pulsing indicators |

### 7.3 Stagger Animation Delays

```css
.stagger-1 { animation-delay: 50ms; }
.stagger-2 { animation-delay: 100ms; }
.stagger-3 { animation-delay: 150ms; }
.stagger-4 { animation-delay: 200ms; }
.stagger-5 { animation-delay: 250ms; }
```

### 7.4 Framer Motion Patterns → Angular Animation Equivalents

| React (Framer Motion) | Angular Equivalent |
|---|---|
| `initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}` | `[@fadeInUp] trigger` |
| `initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}` | `[@fadeInDown] trigger` |
| `initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}` | `[@slideInLeft] trigger` |
| `initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}` | `[@scaleIn] trigger` |
| `initial={{ scale: 0 }} animate={{ scale: 1 }}` | `[@popIn] trigger` |
| `whileHover={{ y: -2 }}` | `[@hoverLift] trigger on mouseenter/mouseleave` |
| `whileTap={{ scale: 0.97 }}` | CSS `active:scale-[0.97]` |
| `transition={{ delay: index * 0.05 }}` | `stagger(50, [...])` |
| `AnimatePresence mode="popLayout"` | Angular `@routeAnimations` or `*ngIf` animations |
| `layoutId="nav-indicator"` | Angular shared element transition |

### 7.5 Transition Tokens

```
Fast:   150ms  — Hover states, color changes
Normal: 250ms  — Page transitions, slide in/out
Slow:   400ms  — Complex animations, accordion expand
Spring: 500ms cubic-bezier(0.34, 1.56, 0.64, 1) — Bounce/overshoot effects
```

---

## 8. ICON SYSTEM

### Library: `lucide-react` → Angular: `lucide-angular`

### 8.1 Icons by Usage Frequency

**Navigation (Layout.tsx):**
```
LayoutDashboard, FileText, MessageCircle, BookOpen, User,
Stethoscope, Pill, FlaskConical, Sparkles, ChevronRight,
Trophy, Scale, Calendar, Settings, CheckSquare, Activity,
Watch, TrendingUp, Database, Search, Download, Users,
Smartphone, Heart
```

**High Frequency Across Pages:**
```
ChevronRight (28 files), Sparkles (6), TrendingUp (5),
AlertTriangle (5), Plus (7), Upload (3), Search (5),
Filter (4), Clock (6), Calendar (5), Check (3),
CheckCircle2 (5), Loader2 (3), Info (3), X (2)
```

**Page-Specific Icons:**
```
Chat:     Send, Mic, Camera, Bot, User
Diary:    Flame, Coffee, Pill, Activity, Heart, Camera, Mic
Glucose:  Droplet, TrendingUp, TrendingDown
Wearable: Watch, Battery, Footprints, Moon, Flame, Zap, RefreshCw
Body:     Scale, Target, Camera
Settings: Bell, Shield, Moon, Volume2, Lock, Trash2, Palette, Globe
Treatment: Apple, Dumbbell, RotateCcw
Onboarding: User, Activity, Heart, Target, CheckCircle2
```

### 8.2 Icon Sizing

| Size Class | Usage |
|---|---|
| `w-3 h-3` / `w-3.5 h-3.5` | Inline metadata icons (Clock, Calendar in list items) |
| `w-4 h-4` | Button icons, filter tab icons, small indicators |
| `w-5 h-5` | Standard icons in cards, nav items, settings items |
| `w-6 h-6` | Card hero icons, large button icons |
| `w-7 h-7` / `w-8 h-8` | Section hero icons (inside gradient bg) |
| `w-10 h-10` / `w-12 h-12` | Empty state icons |

### 8.3 Icon Container Pattern

```html
<!-- Small: 8x8 or 10x10 rounded-lg/xl with colored bg -->
<div class="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
  <Icon class="w-4 h-4 text-white" />
</div>

<!-- Medium: 10x10 or 12x12 rounded-xl with semantic bg -->
<div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600">
  <Icon class="w-5 h-5" />
</div>

<!-- Large: 14x14 rounded-2xl with gradient -->
<div class="w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center">
  <Icon class="w-7 h-7 text-white" />
</div>
```

---

## 9. GRADIENT SYSTEM

### 9.1 Named Gradients (CSS classes)

```css
.gradient-primary {
  background: linear-gradient(135deg, var(--color-primary-500) 0%, var(--color-primary-600) 50%, var(--color-accent-500) 100%);
}

.gradient-cardio {
  background: linear-gradient(135deg, oklch(0.70 0.18 10) 0%, oklch(0.55 0.14 350) 100%);
}

.gradient-recovery {
  background: linear-gradient(135deg, oklch(0.65 0.16 275) 0%, oklch(0.50 0.12 260) 100%);
}

.gradient-fitness {
  background: linear-gradient(135deg, oklch(0.68 0.16 145) 0%, oklch(0.52 0.12 160) 100%);
}

.gradient-stress {
  background: linear-gradient(135deg, oklch(0.72 0.15 55) 0%, oklch(0.58 0.12 40) 100%);
}

.gradient-body {
  background: linear-gradient(135deg, oklch(0.62 0.14 220) 0%, oklch(0.48 0.10 240) 100%);
}

.gradient-mesh {
  background:
    radial-gradient(at 40% 20%, oklch(0.95 0.03 180 / 0.5) 0px, transparent 50%),
    radial-gradient(at 80% 0%,  oklch(0.95 0.02 220 / 0.4) 0px, transparent 50%),
    radial-gradient(at 0% 50%,  oklch(0.95 0.02 160 / 0.3) 0px, transparent 50%),
    radial-gradient(at 80% 50%, oklch(0.95 0.03 280 / 0.2) 0px, transparent 50%),
    radial-gradient(at 0% 100%, oklch(0.95 0.02 200 / 0.3) 0px, transparent 50%);
}
```

### 9.2 Gradient Usage

| Gradient | Usage |
|---|---|
| `gradient-primary` | Primary CTA buttons, nav indicator, FAB, hero icons, progress bars |
| `gradient-mesh` | App shell background, Card variant="gradient" overlay |
| `gradient-cardio` | Cardio pillar card, cardio ProgressRing bg |
| `gradient-recovery` | Recovery pillar card |
| `gradient-fitness` | Fitness pillar card |
| `gradient-stress` | Stress pillar card |
| `gradient-body` | Body pillar card |
| `bg-gradient-to-br from-primary-400 to-accent-400` | User avatar fallback |
| `bg-gradient-to-r from-blue-50 to-teal-50` | CTA dashed cards (add measurement, Samsung Health) |

---

## 10. GLASS MORPHISM SYSTEM

```css
.glass {
  background: oklch(1 0 0 / 0.7);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid oklch(1 0 0 / 0.2);
}

.glass-dark {
  background: oklch(0.20 0.02 220 / 0.8);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid oklch(1 0 0 / 0.1);
}
```

**Usage:**
- Mobile bottom navigation bar
- Card variant="glass"
- Overall health score card (HealthPillars)
- Pillar cards overlay (absolute positioned `bg-white/60 backdrop-blur-sm rounded-2xl`)

---

## 11. COMPONENT LIBRARY

### 11.1 Button

**Variants:** `primary` | `secondary` | `outline` | `ghost` | `danger`
**Sizes:** `sm` | `md` | `lg`

```
primary:   gradient-primary text-white shadow-lg shadow-primary-500/25 hover:shadow-xl active:scale-[0.98]
secondary: bg-gray-100 text-gray-900 hover:bg-gray-200 active:scale-[0.98]
outline:   border-2 border-primary-500 text-primary-600 hover:bg-primary-50 active:scale-[0.98]
ghost:     text-gray-600 hover:bg-gray-100 hover:text-gray-900 active:scale-[0.98]
danger:    bg-danger-500 text-white hover:bg-danger-600 active:scale-[0.98]

sm: px-3 py-1.5 text-sm font-medium rounded-lg gap-1.5
md: px-4 py-2.5 text-sm font-semibold rounded-xl gap-2
lg: px-6 py-3 text-base font-semibold rounded-xl gap-2
```

**Features:** loading spinner (Loader2), icon left/right, disabled state, framer-motion whileTap scale

### 11.2 Card

**Variants:** `default` | `glass` | `elevated` | `gradient`
**Padding:** `none` | `sm` (p-3) | `md` (p-4, default) | `lg` (p-5)

```
default:  bg-white border border-gray-100
glass:    .glass class (backdrop-blur)
elevated: bg-white shadow-medium
gradient: gradient-mesh bg-white/80
```

**Base:** `rounded-2xl shadow-soft`
**Hover prop:** `whileHover={{ y: -2, transition: { duration: 0.2 } }}`

**Sub-components:**
- `CardHeader`: `flex items-center justify-between mb-3`
- `CardTitle`: `font-display font-semibold text-gray-900`
- `CardContent`: Passthrough div

### 11.3 Badge

**Variants:** `default` | `success` | `warning` | `danger` | `info` | `outline`
**Sizes:** `sm` (px-2 py-0.5 text-xs) | `md` (px-2.5 py-1 text-xs) | `lg` (px-3 py-1.5 text-sm)

```
default: bg-gray-100 text-gray-700 border-gray-200
success: bg-success-50 text-success-600 border-success-200
warning: bg-warning-50 text-warning-600 border-warning-200
danger:  bg-danger-50 text-danger-600 border-danger-200
info:    bg-primary-50 text-primary-600 border-primary-200
outline: bg-transparent border-gray-300 text-gray-600
```

**Base:** `inline-flex items-center gap-1 font-medium rounded-full border`
**StatusBadge presets:** excellent, good, fair, poor, critical, normal, high, low

### 11.4 ProgressRing

**Sizes:** `sm` (48px) | `md` (64px) | `lg` (80px) | `xl` (96px)
**Gradients:** primary, cardio, recovery, fitness, stress, body, custom

SVG-based circular progress with:
- Background circle (text-gray-100)
- Gradient-stroked progress arc (linearGradient with hex colors)
- Animated strokeDashoffset (framer-motion)
- Center value display (font-display font-bold)

### 11.5 StatusBadge (pre-configured Badge)

```
excellent: success variant, "Excellent", emoji ✨
good:      success variant, "Good", emoji 👍
fair:      warning variant, "Fair", emoji ⚠️
poor:      danger variant, "Poor", emoji 🔴
critical:  danger variant, "Critical", emoji 🚨
normal:    success variant, "Normal", emoji ✓
high:      warning variant, "High", emoji ↑
low:       warning variant, "Low", emoji ↓
```

---

## 12. PAGE-BY-PAGE EXTRACTION

### 12.1 Auth Page (`/auth`)

**Layout:** Full-screen, no app shell. `min-h-screen gradient-mesh` centered content.

```
┌─────────────────────────┐
│                         │
│     [🛡️ Logo 80x80]     │
│     gradient-primary    │
│     shadow-glow-primary │
│                         │
│     HealthGuard         │  font-display text-3xl font-bold
│     Subtitle            │  text-gray-500 text-sm
│                         │
│  ┌─────────────────┐    │
│  │ glass rounded-2xl│    │
│  │ ┌──────┬──────┐ │    │  Segmented control: bg-gray-100 rounded-xl p-1
│  │ │Sign In│Sign Up│ │    │  Active: bg-white text-gray-900 shadow-sm
│  │ └──────┴──────┘ │    │
│  │                  │    │
│  │ [📧 Email input] │    │  pl-11 pr-4 py-3 rounded-xl border-gray-200
│  │ [🔒 Pass input]  │    │  focus:ring-2 focus:ring-primary-500
│  │                  │    │
│  │ [▉▉ Sign In ▉▉]  │    │  Button variant="primary" size="lg" w-full
│  │                  │    │
│  │ ──── or ────     │    │  h-px bg-gray-200 + text-xs text-gray-400
│  │                  │    │
│  │ [G Continue]     │    │  Button variant="outline" size="lg" w-full
│  └─────────────────┘    │
│                         │
│  Terms text             │  text-xs text-gray-400
└─────────────────────────┘
```

**Key patterns:**
- Icon-prefixed inputs: `relative` wrapper, icon `absolute left-3 top-1/2 -translate-y-1/2`
- Input style: `w-full pl-11 pr-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all`
- Segmented control: `bg-gray-100 rounded-xl p-1` with active `bg-white shadow-sm rounded-lg`
- Divider: `flex items-center gap-3` > `flex-1 h-px bg-gray-200` + `text-xs text-gray-400`

### 12.2 Onboarding Page (`/onboarding`)

**Layout:** Full-screen, no app shell. Multi-step wizard with progress bar.

```
┌─────────────────────────┐
│ Step 1 of 4      25%    │  Progress bar: h-2 bg-gray-200 rounded-full
│ ▉▉▉▉▉▉░░░░░░░░░░░░░░  │  Inner: gradient-primary rounded-full (animated width)
│                         │
│  ┌─────────────────┐    │
│  │  [Icon 80x80]   │    │  w-20 h-20 rounded-2xl gradient-primary
│  │  gradient-primary│    │
│  │                  │    │
│  │  Step Title      │    │  font-display text-2xl font-bold text-center
│  │  Description     │    │  text-gray-500 text-center
│  │                  │    │
│  │  [Form fields]   │    │  text inputs, selects
│  │  OR              │    │
│  │  [Grid buttons]  │    │  grid grid-cols-2 gap-2 (conditions)
│  │  OR              │    │
│  │  [Stack buttons] │    │  space-y-2 (goals)
│  │                  │    │
│  │  [Back] [Next]   │    │  flex gap-3, outline + primary buttons
│  └─────────────────┘    │
│                         │
│     ●●○○                │  Step indicators: w-2 h-2 rounded-full
└─────────────────────────┘  Active: w-6 bg-primary-300, Complete: w-6 gradient-primary
```

**Key patterns:**
- Multi-select buttons: `px-4 py-3 rounded-xl border-2 border-gray-200 hover:border-primary-500`
- Step indicator dots: variable width (`w-2` idle → `w-6` active/complete)
- Completion screen: `w-24 h-24 rounded-full gradient-primary` with CheckCircle2

### 12.3 Dashboard Page (`/`, `/dashboard`)

```
┌─────────────────────────┐
│ Monday, 20 Feb          │  text-xs text-gray-400 font-medium
│ Good morning, Abhishek  │  font-display text-2xl font-bold
│                         │  text-primary-600 for name
│ ┌─────────────────────┐ │
│ │ [Ring]  Overall 82   │ │  glass rounded-2xl, ProgressRing xl
│ │         Good         │ │  font-display text-2xl font-bold
│ │ Based on 5 pillars   │ │
│ └─────────────────────┘ │
│                         │
│ ┌──┐ ┌──┐ ┌──┐ ┌──┐┌──┐│  grid grid-cols-2 sm:grid-cols-5 gap-3
│ │❤️│ │💜│ │💚│ │🧡││💙││  Each: gradient-{pillar} + white/60 overlay
│ │82│ │75│ │68│ │55││70││  ProgressRing md inside
│ └──┘ └──┘ └──┘ └──┘└──┘│
│                         │
│ ← [Upload] [Ask Dr] [→]│  Horizontal scroll: flex gap-2 overflow-x-auto
│                         │  Each: px-4 py-2.5 rounded-xl bg-white shadow-soft
│ ┌─────────────────────┐ │
│ │ [✨] AI Health      │ │  Card variant="glass" hover
│ │ Insights            │ │
│ │ ┌────────────────┐  │ │  Insight cards: p-3 rounded-xl border
│ │ │ [i] VitD up 15%│  │ │  bg-primary-50 border-primary-100 (info)
│ │ └────────────────┘  │ │  bg-warning-50 border-warning-100 (warning)
│ │ ┌────────────────┐  │ │
│ │ │ [!] Fiber low  │  │ │
│ │ └────────────────┘  │ │
│ └─────────────────────┘ │
│                         │
│                    [＋] │  FAB: fixed right-4 bottom-24 w-14 h-14
│                         │  rounded-full gradient-primary shadow-elevated
└─────────────────────────┘
```

### 12.4 Records Page (`/records`)

```
┌─────────────────────────┐
│ Medical Records         │  Standard page header
│ Your lab reports        │
│                         │
│ [🔍 Search records...] [Filter] │  flex gap-2
│                         │
│ ┌─────────────────────┐ │  Card variant="gradient"
│ │ [📤] Upload Report  │ │  Icon: w-14 h-14 rounded-xl gradient-primary
│ │      PDF/image 10MB  │ │
│ │              [Upload]│ │  Button size="sm"
│ └─────────────────────┘ │
│                         │
│ Recent Reports (5)      │  Section header + count
│                         │
│ ┌─────────────────────┐ │  Card hover, RecordCard pattern
│ │ [📄] Annual Checkup │ │  Icon: w-12 h-12 rounded-xl bg-primary-50
│ │      SRL Diagnostics │ │
│ │ 📅 15 Feb  ✅ Done  │ │  Status badge: rounded-full bg+text
│ │ [45 tests] [3 abnl] │ │  Stat pills: px-2.5 py-1 rounded-lg bg-gray-50
│ │        View Details →│ │  text-xs text-primary-600
│ └─────────────────────┘ │
│ (repeat for each record)│
│                         │
│ Empty: [📄 icon]        │  w-12 h-12 text-gray-300
│ "No records found"      │  text-gray-500 + text-sm text-gray-400
└─────────────────────────┘
```

### 12.5 Diagnosis Page (`/diagnosis`)

```
┌─────────────────────────┐
│ AI Diagnosis            │
│ Multi-specialist AI     │
│                         │
│ ┌─────────────────────┐ │  Card variant="gradient"
│ │ Diagnosis Pipeline   │ │
│ │ ✅ Completed        │ │  Badge variant="success"
│ │                      │ │
│ │ [D1]──[Spec]──[Rx]──[CMO] │  Pipeline steps
│ │ Each: w-10 h-10 rounded-xl │  bg-success-100 text-success-600
│ │ Connector: w-8 h-0.5 bg-success-200 │
│ └─────────────────────┘ │
│                         │
│ Key Findings            │
│ ┌─────────────────────┐ │  FindingCard: Card padding="sm" hover
│ │ [11.2] Hemoglobin   │ │  Value pill: px-2.5 py-1.5 rounded-lg
│ │ Hematology          │ │  statusColors: success/warning/danger bg+text
│ │ Mild anemia detected│ │
│ └─────────────────────┘ │
│                         │
│ Specialist Analysis     │
│ ┌─────────────────────┐ │  SpecialistCard: Card padding="sm" hover
│ │ [🩸] Hematologist   │ │  Emoji icon: w-10 h-10 rounded-xl bg-gray-100
│ │ ✅ 92%              │ │  CheckCircle2 + text-xs font-medium
│ │ • Mild anemia       │ │  Bullet: w-1.5 h-1.5 rounded-full bg-primary-400
│ │ • Suggest iron      │ │
│ └─────────────────────┘ │
│                         │
│ ┌─────────────────────┐ │  CMO card: border-l-4 border-l-primary-500
│ │ [🧑‍⚕️] CMO Summary    │ │  gradient icon + content
│ │ Assessment text...   │ │  leading-relaxed
│ │ [View Report] [→]   │ │  Two action buttons
│ └─────────────────────┘ │
└─────────────────────────┘
```

### 12.6 Treatment Page (`/treatment`)

```
┌─────────────────────────┐
│ Treatment Plan          │
│ Personalized recs       │
│                         │
│ ┌─────────────────────┐ │  Card variant="gradient"
│ │ [Ring] 3/6 accepted │ │  ProgressRing lg
│ │ Treatment Progress   │ │
│ │ 3 pending review     │ │
│ └─────────────────────┘ │
│                         │
│ ← [All(6)] [T1] [T2] [T3] → │  Horizontal scroll filter pills
│                         │       Active: bg-primary-500 text-white
│ ┌─────────────────────┐ │      Inactive: bg-white border border-gray-100
│ │ [💊] Vit B12 [T1]   │ │  TreatmentItemCard
│ │ Methylcobalamin      │ │  accepted: border-success-200 bg-success-50/30
│ │ ℹ For: B12 Deficiency│ │  ✓ icon: w-6 h-6 rounded-full bg-success-500
│ │ 🕐 Daily after meal  │ │
│ │ [✓ Accept][✕ Decline]│ │  Action buttons (pending items)
│ │ [↻ Alternatives]     │ │  ghost variant button
│ └─────────────────────┘ │
│                         │
│ [✨ Finalize Plan]      │  Full-width primary button (when all accepted)
└─────────────────────────┘
```

### 12.7 Chat Page (`/chat`)

**Layout:** Full-height flex column `h-[calc(100vh-120px)]`

```
┌─────────────────────────┐
│ [👨‍⚕️] Dr. Arjun       │  Header: gradient-primary icon + info
│ General Physician       │  Online: bg-success-50 + animate-pulse dot
│                  🟢 On  │
├─────────────────────────┤
│                         │  Messages area: flex-1 overflow-y-auto
│ [🤖] AI bubble          │  bg-white shadow-soft border-gray-100 rounded-2xl rounded-tl-md
│                         │
│          User bubble [👤]│  bg-primary-500 text-white rounded-2xl rounded-tr-md
│                         │
│ [🤖] AI bubble with     │
│ **bold**, bullets, list │
│ 10:30                   │  text-[10px] text-gray-400 / text-primary-100
│                         │
│ [●●●] typing...         │  Three animated dots: animate-bounce staggered
├─────────────────────────┤
│ ← [Check vitals] [Explain report] [Diet] → │  Quick action pills
│ rounded-full bg-white border-gray-200       │  hover:border-primary-300
├─────────────────────────┤
│ [+][📷] [Message input......] [→]/[🎤] │  Input area
│ p-2.5 rounded-xl bg-gray-100             │  Send: gradient-primary rounded-xl
│                                           │  Mic: bg-gray-100 (when no input)
└─────────────────────────┘
```

### 12.8 Medications Page (`/medications`)

Same list pattern as Records with:
- Summary card with ProgressRing (adherence %)
- Search + Add button
- Status filter pills: active/completed/all
- MedicationCard: icon colored by category (medication: rose, supplement: purple, herbal: green)
- Time slot badges: `bg-amber-100 text-amber-600` (morning), `bg-indigo-100 text-indigo-600` (evening), etc.
- Adherence color: `≥90: text-success-600, ≥70: text-warning-600, <70: text-danger-600`

### 12.9 Diary Page (`/diary`)

- Tab bar: horizontal scroll, icon+text, `bg-primary-500 text-white shadow-lg shadow-primary-500/25`
- Quick Tap grid: `grid grid-cols-2 sm:grid-cols-3 gap-2`, `border border-gray-100 hover:border-primary-200 hover:bg-primary-50`
- Natural language input: Card variant="gradient", `bg-white/80 backdrop-blur` input
- Voice/Camera buttons: `bg-white/80 backdrop-blur` rounded-xl
- Entry cards: emoji icon in `w-12 h-12 rounded-xl bg-gray-50`

### 12.10 Insights Page (`/insights`)

- Summary Card variant="gradient" with Sparkles hero icon
- Category filter: horizontal scroll pills with icon+label
- InsightCard: `Card padding="sm" hover border-l-4 {severity.color}`
  - Category icon: `w-10 h-10 rounded-xl bg-{cat}-100 text-{cat}-600`
  - Trend indicator: TrendingUp/Down/Minus with percentage
  - Action: Button size="sm" variant="ghost" with ChevronRight

### 12.11 Checklist Page (`/checklist`)

- ProgressRing in Card variant="gradient" (today's completion %)
- Filter pills: all/pending/completed
- Checklist items: Card padding="sm" with CheckCircle2/Circle toggle
  - Category badge: `px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-{cat}-100 text-{cat}-600`
  - Priority dot: `w-2 h-2 rounded-full bg-{priority color}`
  - Completed: `opacity-60 text-gray-400 line-through`

### 12.12 Body Composition Page (`/body-composition`)

- Latest summary: Card variant="gradient" with `grid grid-cols-3 gap-4`
- Metric toggle: `px-3 py-1.5 rounded-lg text-xs` (small pills, not xl)
- Goal progress: ProgressRing + Current/Target/Started labels
- Additional metrics: `grid grid-cols-2 gap-3` simple stat cards
- History list: row items with Calendar icon, `border-b border-gray-100`
- CTA: dashed border card `border-2 border-dashed border-blue-200 bg-gradient-to-r from-blue-50 to-teal-50`

### 12.13 Wearable Data Page (`/wearable-data`)

- Connected devices: Card with list of `p-3 rounded-xl bg-gray-50` rows
- Device icon: `bg-gradient-to-br from-blue-100 to-cyan-100`
- Battery indicator: colored by level (>50 success, >20 amber, <20 red)
- Quick stats: `grid grid-cols-3 gap-3` with ProgressRing/icon
- Detailed metrics: list with icon, value, progress bar
  - Progress bar: `h-1.5 bg-gray-100 rounded-full` → inner `gradient-primary`
- Add device CTA: `border-2 border-dashed border-gray-200`
- Samsung Health CTA: `border-2 border-dashed border-blue-200 bg-gradient-to-r from-blue-50 to-cyan-50`

### 12.14 Glucose Tracker Page (`/glucose`)

- Hero reading: Card variant="gradient" with `text-5xl font-bold` value
- Droplet icon: `w-20 h-20 rounded-2xl gradient-primary`
- Stats grid: `grid grid-cols-3 gap-3`
- Time in Range bars: horizontal bars with percentage labels
- Filter: small pills `rounded-lg text-xs`
- Reading list: emoji icons in status-colored backgrounds
- FAB: `fixed bottom-24 right-4 w-14 h-14 rounded-2xl gradient-primary`

### 12.15 Settings Page (`/settings`)

- Profile card: Card variant="gradient" with avatar gradient + Badge "Premium"
- Settings sections: `h3` uppercase tracking-wider header + Card padding="none"
- Setting items: `flex items-center gap-4 px-4 py-3` with border-b
- Icon containers: `w-10 h-10 rounded-xl bg-gray-100 text-gray-600`
- Toggle switch: `w-12 h-7 rounded-full` with animated `w-5 h-5 bg-white rounded-full shadow` thumb
- Danger zone: `border-danger-200` Card with `bg-red-100 text-red-600` icon, `text-red-600` text

### 12.16 Profile Page (`/profile`)

- Profile card: Card variant="gradient" with large avatar `w-16 h-16 rounded-2xl gradient-primary`
- Profile switcher: collapsible panel `border-t border-white/20`
- Stats grid: `grid grid-cols-3 gap-3` emoji + number + label
- Menu sections: grouped by Card padding="none" with MenuItems
  - MenuItem: `w-10 h-10 rounded-xl bg-gray-100 text-gray-600` icon + label + description
  - Badge count: `px-2 py-0.5 rounded-full bg-primary-100 text-primary-700`
  - Danger item: `bg-danger-50 text-danger-500` icon, `text-danger-600` text
  - ChevronRight trailing icon

### 12.17-12.29 Remaining Pages (Patterns Summary)

All remaining pages follow the same structural patterns:

| Page | Route | Key Pattern |
|---|---|---|
| **Profiles** | `/profiles` | Profile list + add button, family member cards |
| **MyRoutine** | `/my-routine` | Timeline/schedule view, time-based grouping |
| **Longitudinal** | `/longitudinal` | Biomarker trend charts, date range selector |
| **MyHealthData** | `/my-health-data` | Data table/grid, search + filter |
| **Timeline** | `/timeline` | Vertical timeline, event cards with dates |
| **Screening** | `/screening` | Test categories, recommendation cards |
| **Research** | `/research` | Article cards, search, category filter |
| **MedicineDatabase** | `/medicine-database` | Search-focused, medicine detail cards |
| **Achievements** | `/achievements` | Badge/trophy grid, progress tracking |
| **SamsungHealth** | `/samsung-health` | Integration status, data categories |
| **SamsungImport** | `/samsung-import` | Import wizard, progress indicator |
| **WomensHealth** | `/womens-health` | Cycle tracker, calendar view |
| **Export** | `/export` | Export options, format selection |

---

## 13. APP SHELL & NAVIGATION ARCHITECTURE

### 13.1 App Shell Structure

```
┌──────────────────────────────────────────────────┐
│ [Desktop Only: Sidebar w-64]   │  Main Content    │
│                                 │  max-w-2xl       │
│  Logo + branding               │  mx-auto px-4    │
│  Nav groups (7 sections)       │  py-4 lg:py-6    │
│  User profile bottom           │                   │
│                                 │  pb-20 lg:pb-0   │
│  fixed left-0 top-0 bottom-0  │  lg:pl-64         │
│  bg-white border-r             │                   │
│  hidden lg:flex                │                   │
├──────────────────────────────────────────────────┤
│ [Mobile Only: Bottom Nav]      │                   │
│ fixed bottom-0 z-50 lg:hidden  │                   │
│ glass + safe-bottom            │                   │
│ 5 items: Home, Records, Chat, Diary, Me           │
│ Active: text-primary-600 + animated indicator      │
│ Indicator: layoutId="nav-indicator" gradient-primary│
└──────────────────────────────────────────────────┘
```

### 13.2 Mobile Bottom Nav Items

```
Home (LayoutDashboard) → /dashboard
Records (FileText)     → /records
Chat (MessageCircle)   → /chat
Diary (BookOpen)       → /diary
Me (User)              → /profile
```

- Active state: `text-primary-600` + animated top bar (`w-8 h-1 rounded-full gradient-primary`)
- Inactive: `text-gray-400`
- Icon: `w-5 h-5`
- Label: `text-[10px] font-medium`
- Touch target: `w-16 py-2`
- Spacing: `flex items-center justify-around h-16`

### 13.3 Desktop Sidebar Navigation Groups

```
Overview:          Dashboard, AI Insights(NEW), Timeline, Daily Checklist
Health Data:       Medical Records, Biomarkers, Biomarker Trends, Lifestyle Diary,
                   Screening Tests, Body Composition, Glucose Tracker
Health Management: Medications, My Routine, Diagnosis, Treatment, Women's Health
Connected Devices: Wearable Data, Samsung Health
Resources:         Research, Medicine Database
Progress:          Achievements
Data & Account:    Family Profiles, Export Data, Settings, Profile
```

- Active: `bg-primary-50 text-primary-600 font-medium`
- Inactive: `text-gray-600 hover:bg-gray-50 hover:text-gray-900`
- Badge: `px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary-100 text-primary-600`
- Group header: `text-[10px] font-semibold text-gray-400 uppercase tracking-wider`

### 13.4 Routes (No Layout)

- `/auth` — Full-screen auth page
- `/onboarding` — Full-screen wizard

### 13.5 Safe Area Handling

```css
.safe-bottom { padding-bottom: env(safe-area-inset-bottom, 0); }
.safe-top    { padding-top: env(safe-area-inset-top, 0); }
```

### 13.6 Page Transition Pattern

Every page section uses staggered entrance animation:
```
Section 1: delay 0.0 → opacity:0,y:20 → opacity:1,y:0
Section 2: delay 0.1 → opacity:0,y:20 → opacity:1,y:0
Section 3: delay 0.2 → opacity:0,y:20 → opacity:1,y:0
Section 4: delay 0.3 → opacity:0,y:20 → opacity:1,y:0
```

Header always animates with `y: -10` (slides down from above).

---

## 14. STATE PATTERNS

### 14.1 Loading (Skeleton)

```html
<!-- Shimmer skeleton block -->
<div class="h-4 w-3/4 rounded animate-shimmer"></div>

<!-- Shimmer gradient CSS -->
.animate-shimmer {
  background: linear-gradient(90deg, oklch(0.94 0.01 220) 0%, oklch(0.98 0.01 220) 50%, oklch(0.94 0.01 220) 100%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}

<!-- Skeleton for a card list -->
<div class="space-y-3">
  @for (item of [1,2,3]; track item) {
    <div class="flex items-start gap-3 p-3 rounded-xl bg-gray-50">
      <div class="w-5 h-5 rounded animate-shimmer"></div>
      <div class="flex-1 space-y-2">
        <div class="h-4 w-3/4 rounded animate-shimmer"></div>
        <div class="h-3 w-full rounded animate-shimmer"></div>
        <div class="h-3 w-2/3 rounded animate-shimmer"></div>
      </div>
    </div>
  }
</div>

<!-- Skeleton for ProgressRing -->
<div class="w-24 h-24 rounded-full animate-shimmer"></div>
```

### 14.2 Empty State

```html
<div class="text-center py-12">
  <Icon class="w-12 h-12 mx-auto text-gray-300 mb-3" />
  <p class="text-gray-500">No {items} found</p>
  <p class="text-sm text-gray-400 mt-1">Try a different search term</p>
</div>
```

Variations:
- **Records empty:** FileText icon + "No records found" + "Try different search"
- **Medications empty:** Pill icon + "No medications found"
- **Diary empty:** Plus icon in `w-16 h-16 rounded-2xl bg-gray-100` + "No entries yet" + "Start logging!"
- **Checklist empty:** CheckCircle2 `w-16 h-16 text-gray-300` + "No tasks to show"
- **Insights empty:** Filter icon + "No insights found" + "Try a different filter"
- **AI Insights empty:** Sparkles `w-8 h-8 opacity-50` + "No insights available yet" + "Upload a health report"

### 14.3 Loading Button State

```html
<button [disabled]="loading" class="... disabled:opacity-50 disabled:cursor-not-allowed">
  @if (loading) {
    <lucide-icon name="loader-2" class="w-4 h-4 animate-spin"></lucide-icon>
  }
  {{ loading ? '' : 'Submit' }}
</button>
```

### 14.4 Typing Indicator (Chat)

```html
<div class="flex items-center gap-1">
  <span class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0ms"></span>
  <span class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 150ms"></span>
  <span class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 300ms"></span>
</div>
```

---

## 15. REACT → ANGULAR PAGE MAPPING

| # | React Page | React Route | Angular Route | Angular Component | Notes |
|---|---|---|---|---|---|
| 1 | Auth | `/auth` | `/auth` | `AuthComponent` | Standalone, no layout |
| 2 | Onboarding | `/onboarding` | `/onboarding` | `OnboardingComponent` | Standalone, no layout |
| 3 | Dashboard | `/`, `/dashboard` | `/dashboard` | `DashboardComponent` | Default route, app shell |
| 4 | Records | `/records` | `/records` | `RecordsComponent` | List + upload CTA |
| 5 | Chat | `/chat` | `/chat` | `ChatComponent` | Full-height flex layout |
| 6 | Diary | `/diary` | `/diary` | `DiaryComponent` | Tabbed + quick tap |
| 7 | Profile | `/profile` | `/profile` | `ProfileComponent` | Menu list pattern |
| 8 | Diagnosis | `/diagnosis` | `/diagnosis` | `DiagnosisComponent` | Pipeline + findings |
| 9 | Treatment | `/treatment` | `/treatment` | `TreatmentComponent` | Accept/decline items |
| 10 | Screening | `/screening` | `/screening` | `ScreeningComponent` | Recommendation cards |
| 11 | Insights | `/insights` | `/insights` | `InsightsComponent` | Category filter + cards |
| 12 | Medications | `/medications` | `/medications` | `MedicationsComponent` | List + adherence |
| 13 | Achievements | `/achievements` | `/achievements` | `AchievementsComponent` | Badge grid |
| 14 | BodyComposition | `/body-composition` | `/body-composition` | `BodyCompositionComponent` | Metrics + goals |
| 15 | Timeline | `/timeline` | `/timeline` | `TimelineComponent` | Vertical timeline |
| 16 | Settings | `/settings` | `/settings` | `SettingsComponent` | Grouped settings |
| 17 | Checklist | `/checklist` | `/checklist` | `ChecklistComponent` | Toggle items |
| 18 | Glucose | `/glucose` | `/glucose` | `GlucoseComponent` | Readings + stats |
| 19 | MyRoutine | `/my-routine` | `/my-routine` | `MyRoutineComponent` | Schedule view |
| 20 | WearableData | `/wearable-data` | `/wearable-data` | `WearableDataComponent` | Devices + metrics |
| 21 | Longitudinal | `/longitudinal` | `/longitudinal` | `LongitudinalComponent` | Trend charts |
| 22 | MyHealthData | `/my-health-data` | `/my-health-data` | `MyHealthDataComponent` | Biomarker table |
| 23 | Research | `/research` | `/research` | `ResearchComponent` | Article search |
| 24 | MedicineDatabase | `/medicine-database` | `/medicine-database` | `MedicineDatabaseComponent` | Drug search |
| 25 | Export | `/export` | `/export` | `ExportComponent` | Export options |
| 26 | Profiles | `/profiles` | `/profiles` | `ProfilesComponent` | Family profiles |
| 27 | SamsungHealth | `/samsung-health` | `/samsung-health` | `SamsungHealthComponent` | Integration |
| 28 | SamsungImport | `/samsung-import` | `/samsung-import` | `SamsungImportComponent` | Import wizard |
| 29 | WomensHealth | `/womens-health` | `/womens-health` | `WomensHealthComponent` | Cycle tracker |

### Angular Route Structure

```typescript
export const routes: Routes = [
  { path: 'auth', component: AuthComponent },
  { path: 'onboarding', component: OnboardingComponent },
  {
    path: '',
    component: LayoutComponent,
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashboardComponent },
      { path: 'records', component: RecordsComponent },
      { path: 'chat', component: ChatComponent },
      // ... all 27 child routes
    ]
  }
];
```

---

## 16. ANGULAR-READY TAILWIND CONFIG

Since Tailwind CSS v4 uses CSS-based configuration (NOT `tailwind.config.ts`), the Angular project should use the same `@theme` block in its global stylesheet. Copy the entire `@theme { ... }` block from Section 1 into your Angular `styles.css`.

**Angular `styles.css` should start with:**
```css
@import "tailwindcss";

@theme {
  /* Copy ALL tokens from Section 1 */
}

/* Copy ALL utility classes from Section 17 */
```

---

## 17. ANGULAR-READY GLOBAL CSS

```css
@import "tailwindcss";

/* ═══════════════════════════════════════ */
/* HEALTHGUARD DESIGN SYSTEM — ANGULAR    */
/* ═══════════════════════════════════════ */

@theme {
  /* PRIMARY — Ocean Blue (hue 220) */
  --color-primary-50:  oklch(0.97 0.01 220);
  --color-primary-100: oklch(0.94 0.02 220);
  --color-primary-200: oklch(0.88 0.04 220);
  --color-primary-300: oklch(0.78 0.08 220);
  --color-primary-400: oklch(0.66 0.12 220);
  --color-primary-500: oklch(0.55 0.16 220);
  --color-primary-600: oklch(0.48 0.18 220);
  --color-primary-700: oklch(0.40 0.16 220);
  --color-primary-800: oklch(0.33 0.12 220);
  --color-primary-900: oklch(0.28 0.08 220);
  --color-primary-950: oklch(0.20 0.06 220);

  /* ACCENT — Emerald (hue 160) */
  --color-accent-50:  oklch(0.97 0.02 160);
  --color-accent-100: oklch(0.94 0.04 160);
  --color-accent-200: oklch(0.88 0.08 160);
  --color-accent-300: oklch(0.78 0.14 160);
  --color-accent-400: oklch(0.68 0.18 160);
  --color-accent-500: oklch(0.58 0.16 160);
  --color-accent-600: oklch(0.50 0.14 160);
  --color-accent-700: oklch(0.42 0.12 160);
  --color-accent-800: oklch(0.35 0.10 160);
  --color-accent-900: oklch(0.30 0.08 160);
  --color-accent-950: oklch(0.22 0.06 160);

  /* SUCCESS */
  --color-success-50:  oklch(0.97 0.02 145);
  --color-success-500: oklch(0.55 0.14 145);
  --color-success-600: oklch(0.48 0.12 145);

  /* WARNING */
  --color-warning-50:  oklch(0.98 0.03 85);
  --color-warning-500: oklch(0.75 0.15 75);
  --color-warning-600: oklch(0.65 0.14 65);

  /* DANGER */
  --color-danger-50:  oklch(0.97 0.02 25);
  --color-danger-500: oklch(0.55 0.20 25);
  --color-danger-600: oklch(0.48 0.18 25);

  /* HEALTH PILLARS */
  --color-pillar-cardio:   oklch(0.65 0.18 10);
  --color-pillar-recovery: oklch(0.60 0.16 275);
  --color-pillar-fitness:  oklch(0.62 0.16 145);
  --color-pillar-stress:   oklch(0.68 0.15 55);
  --color-pillar-body:     oklch(0.58 0.14 220);

  /* FONTS */
  --font-sans:    'DM Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-display: 'Fraunces', Georgia, serif;

  /* SHADOWS */
  --shadow-soft:         0 2px 8px -2px oklch(0.20 0.02 220 / 0.08), 0 4px 16px -4px oklch(0.20 0.02 220 / 0.06);
  --shadow-medium:       0 4px 12px -2px oklch(0.20 0.02 220 / 0.12), 0 8px 24px -4px oklch(0.20 0.02 220 / 0.08);
  --shadow-elevated:     0 8px 24px -4px oklch(0.20 0.02 220 / 0.16), 0 16px 48px -8px oklch(0.20 0.02 220 / 0.12);
  --shadow-glow-primary: 0 0 20px oklch(0.55 0.16 220 / 0.3);
  --shadow-glow-accent:  0 0 20px oklch(0.58 0.16 160 / 0.3);

  /* BORDER RADIUS */
  --radius-sm:   0.5rem;
  --radius-md:   0.75rem;
  --radius-lg:   1rem;
  --radius-xl:   1.25rem;
  --radius-2xl:  1.5rem;
  --radius-full: 9999px;

  /* TRANSITIONS */
  --transition-fast:   150ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-normal: 250ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-slow:   400ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-spring: 500ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* ═══ BASE STYLES ═══ */

* {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}

html {
  scroll-behavior: smooth;
  -webkit-text-size-adjust: 100%;
}

body {
  font-family: var(--font-sans);
  background: linear-gradient(135deg, oklch(0.99 0.005 220) 0%, oklch(0.97 0.01 180) 100%);
  min-height: 100vh;
  min-height: 100dvh;
  overscroll-behavior: none;
}

/* ═══ SAFE AREAS ═══ */

.safe-bottom { padding-bottom: env(safe-area-inset-bottom, 0); }
.safe-top    { padding-top: env(safe-area-inset-top, 0); }

/* ═══ GRADIENTS ═══ */

.gradient-primary {
  background: linear-gradient(135deg, var(--color-primary-500) 0%, var(--color-primary-600) 50%, var(--color-accent-500) 100%);
}
.gradient-cardio {
  background: linear-gradient(135deg, oklch(0.70 0.18 10) 0%, oklch(0.55 0.14 350) 100%);
}
.gradient-recovery {
  background: linear-gradient(135deg, oklch(0.65 0.16 275) 0%, oklch(0.50 0.12 260) 100%);
}
.gradient-fitness {
  background: linear-gradient(135deg, oklch(0.68 0.16 145) 0%, oklch(0.52 0.12 160) 100%);
}
.gradient-stress {
  background: linear-gradient(135deg, oklch(0.72 0.15 55) 0%, oklch(0.58 0.12 40) 100%);
}
.gradient-body {
  background: linear-gradient(135deg, oklch(0.62 0.14 220) 0%, oklch(0.48 0.10 240) 100%);
}
.gradient-mesh {
  background:
    radial-gradient(at 40% 20%, oklch(0.95 0.03 180 / 0.5) 0px, transparent 50%),
    radial-gradient(at 80% 0%,  oklch(0.95 0.02 220 / 0.4) 0px, transparent 50%),
    radial-gradient(at 0% 50%,  oklch(0.95 0.02 160 / 0.3) 0px, transparent 50%),
    radial-gradient(at 80% 50%, oklch(0.95 0.03 280 / 0.2) 0px, transparent 50%),
    radial-gradient(at 0% 100%, oklch(0.95 0.02 200 / 0.3) 0px, transparent 50%);
}

/* ═══ GLASS MORPHISM ═══ */

.glass {
  background: oklch(1 0 0 / 0.7);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid oklch(1 0 0 / 0.2);
}
.glass-dark {
  background: oklch(0.20 0.02 220 / 0.8);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid oklch(1 0 0 / 0.1);
}

/* ═══ ANIMATIONS ═══ */

@keyframes fade-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes scale-in {
  from { opacity: 0; transform: scale(0.95); }
  to   { opacity: 1; transform: scale(1); }
}
@keyframes shimmer {
  0%   { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
@keyframes pulse-ring {
  0%   { transform: scale(0.95); opacity: 1; }
  50%  { transform: scale(1); opacity: 0.8; }
  100% { transform: scale(0.95); opacity: 1; }
}
@keyframes float {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-4px); }
}

.animate-fade-in    { animation: fade-in 0.3s ease-out forwards; }
.animate-scale-in   { animation: scale-in 0.25s ease-out forwards; }
.animate-shimmer {
  background: linear-gradient(90deg, oklch(0.94 0.01 220) 0%, oklch(0.98 0.01 220) 50%, oklch(0.94 0.01 220) 100%);
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}
.animate-pulse-ring { animation: pulse-ring 2s ease-in-out infinite; }
.animate-float      { animation: float 3s ease-in-out infinite; }

.stagger-1 { animation-delay: 50ms; }
.stagger-2 { animation-delay: 100ms; }
.stagger-3 { animation-delay: 150ms; }
.stagger-4 { animation-delay: 200ms; }
.stagger-5 { animation-delay: 250ms; }

/* ═══ SCROLLBAR ═══ */

::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: oklch(0.70 0.02 220 / 0.3); border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: oklch(0.60 0.02 220 / 0.4); }

/* ═══ UTILITIES ═══ */

.text-balance  { text-wrap: balance; }
.font-display  { font-family: var(--font-display); }
.scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
.scrollbar-hide::-webkit-scrollbar { display: none; }

/* ═══ BOTTOM SHEET ═══ */

.bottom-sheet {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
  box-shadow: 0 -4px 24px oklch(0.20 0.02 220 / 0.15);
}
```

---

## 18. COMPONENT PATTERN LIBRARY (ANGULAR SNIPPETS)

### 18.1 Page Header Pattern

```html
<!-- page-header.component.html -->
<header class="space-y-1" @fadeInDown>
  <h1 class="font-display text-2xl font-bold text-gray-900">{{ title }}</h1>
  @if (subtitle) {
    <p class="text-sm text-gray-500 mt-1">{{ subtitle }}</p>
  }
</header>
```

### 18.2 Summary Card Pattern (Card variant="gradient" + ProgressRing)

```html
<div class="rounded-2xl shadow-soft gradient-mesh bg-white/80 p-4" @fadeInUp>
  <div class="flex items-center gap-4">
    <app-progress-ring [value]="score" size="lg" gradient="primary" />
    <div class="flex-1">
      <h3 class="font-semibold text-gray-900">{{ title }}</h3>
      <p class="text-sm text-gray-500 mt-0.5">{{ description }}</p>
    </div>
  </div>
</div>
```

### 18.3 Filter Pills Pattern

```html
<div class="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
  @for (option of filterOptions; track option.value) {
    <button
      (click)="setFilter(option.value)"
      [class]="activeFilter === option.value
        ? 'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap bg-primary-500 text-white'
        : 'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap bg-white text-gray-600 border border-gray-100'"
    >
      {{ option.label }} ({{ option.count }})
    </button>
  }
</div>
```

### 18.4 Search + Action Bar Pattern

```html
<div class="flex gap-2">
  <div class="flex-1 relative">
    <lucide-icon name="search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
    <input
      type="text"
      [placeholder]="placeholder"
      [(ngModel)]="searchQuery"
      class="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-gray-100 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
    />
  </div>
  <button class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-primary-500 text-primary-600 text-sm font-semibold hover:bg-primary-50 transition-all active:scale-[0.98]">
    <lucide-icon name="filter" class="w-4 h-4" />
    Filter
  </button>
</div>
```

### 18.5 List Item Card Pattern

```html
<div class="rounded-2xl shadow-soft bg-white border border-gray-100 p-3 cursor-pointer hover:shadow-medium transition-all" @fadeInUp>
  <div class="flex items-start gap-3">
    <!-- Icon -->
    <div class="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0">
      <lucide-icon name="file-text" class="w-6 h-6 text-primary-600" />
    </div>

    <!-- Content -->
    <div class="flex-1 min-w-0">
      <h4 class="font-medium text-gray-900 truncate">{{ title }}</h4>
      <p class="text-sm text-gray-500 mt-0.5">{{ subtitle }}</p>

      <!-- Meta row -->
      <div class="flex items-center gap-3 mt-2">
        <span class="flex items-center gap-1 text-xs text-gray-400">
          <lucide-icon name="calendar" class="w-3.5 h-3.5" />
          {{ date }}
        </span>
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
              [ngClass]="statusClasses">
          {{ statusLabel }}
        </span>
      </div>
    </div>

    <lucide-icon name="chevron-right" class="w-5 h-5 text-gray-300 shrink-0" />
  </div>
</div>
```

### 18.6 Empty State Pattern

```html
<div class="text-center py-12">
  <lucide-icon [name]="icon" class="w-12 h-12 mx-auto text-gray-300 mb-3" />
  <p class="text-gray-500">{{ message }}</p>
  <p class="text-sm text-gray-400 mt-1">{{ hint }}</p>
</div>
```

### 18.7 Settings Toggle Pattern

```html
<div class="rounded-2xl shadow-soft bg-white border border-gray-100 overflow-hidden">
  @for (item of items; track item.id; let last = $last) {
    <div class="flex items-center gap-4 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors"
         [class.border-b]="!last"
         [class.border-gray-100]="!last"
         (click)="item.toggle && toggleSetting(item.id)">
      <div class="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600">
        <lucide-icon [name]="item.icon" class="w-5 h-5" />
      </div>
      <div class="flex-1">
        <p class="font-medium text-gray-900">{{ item.label }}</p>
        <p class="text-xs text-gray-500">{{ item.description }}</p>
      </div>
      @if (item.toggle) {
        <button [class]="item.value ? 'w-12 h-7 rounded-full bg-primary-500' : 'w-12 h-7 rounded-full bg-gray-300'"
                class="relative transition-colors">
          <div class="absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all"
               [style.left.px]="item.value ? 24 : 4"></div>
        </button>
      } @else {
        <lucide-icon name="chevron-right" class="w-5 h-5 text-gray-400" />
      }
    </div>
  }
</div>
```

### 18.8 FAB (Floating Action Button) Pattern

```html
<button class="fixed right-4 bottom-24 lg:hidden w-14 h-14 rounded-full gradient-primary shadow-elevated flex items-center justify-center z-40 active:scale-90 transition-transform">
  <lucide-icon name="plus" class="w-6 h-6 text-white" />
</button>
```

---

## 19. MISSING PAGES & GAP ANALYSIS

### 19.1 Angular Pages Already Built (from existing Angular project)

Check against these React pages to ensure full coverage. The Angular project should have matching components for all 29 React pages.

### 19.2 Features in React NOT Yet in Angular (potential gaps)

| Feature | React Location | Notes |
|---|---|---|
| Onboarding wizard | `/onboarding` | Multi-step with animated transitions |
| Profile switcher | Profile page | Collapsible family profile selector |
| Quick tap diary | `/diary` | Quick-tap grid for frequent entries |
| Natural language diary input | `/diary` | With mic + camera buttons |
| Treatment accept/decline/alternatives | `/treatment` | Interactive item management |
| Diagnosis pipeline visualization | `/diagnosis` | Step progress with connectors |
| Chat typing indicator | `/chat` | Animated bouncing dots |
| Chat quick action pills | `/chat` | Horizontal scroll suggestions |
| Toggle switch animation | `/settings` | Spring-animated thumb |
| ProgressRing SVG component | Shared | Reusable across 8+ pages |
| Shimmer loading skeletons | Dashboard, Insights | CSS-only shimmer animation |

### 19.3 Angular-Specific Additions Needed

| Addition | Purpose |
|---|---|
| `lucide-angular` package | Icon library matching React |
| Angular animations module | Replace Framer Motion |
| `@angular/cdk` (optional) | Accessibility, overlays |
| Shared animation triggers file | `fadeInUp`, `fadeInDown`, `scaleIn`, `slideInLeft` |
| Signal-based stores | Replace Zustand (authStore, profileStore) |
| Route animations | Page transition effects |

---

## 20. SUMMARY & QUICK REFERENCE

### Design Language Summary

| Aspect | Value |
|---|---|
| **Aesthetic** | Modern glassmorphism + gradient mesh, clean white cards |
| **Color space** | oklch (perceptually uniform) |
| **Primary hue** | 220 (Ocean Blue) |
| **Accent hue** | 160 (Emerald) |
| **Body font** | DM Sans (variable weight) |
| **Display font** | Fraunces (variable weight, serif) |
| **Card radius** | rounded-2xl (1.5rem / 24px) |
| **Button radius** | rounded-xl (1.25rem / 20px) |
| **Badge shape** | rounded-full (pill) |
| **Primary shadow** | shadow-soft (all cards) |
| **Hover shadow** | shadow-medium |
| **Elevated shadow** | shadow-elevated (FAB, modals) |
| **Page container** | max-w-2xl mx-auto px-4 |
| **Page spacing** | space-y-5 (between sections) |
| **List spacing** | space-y-3 (between items) |
| **Animation style** | Staggered fade-in + slide-up |
| **Active filter** | bg-primary-500 text-white rounded-xl |
| **Inactive filter** | bg-white text-gray-600 border border-gray-100 |
| **Status pattern** | bg-{status}-50 text-{status}-600 |
| **Icon sizing** | w-5 h-5 standard, w-4 h-4 buttons, w-3.5 h-3.5 inline |
| **Icon bg pattern** | w-10 h-10 rounded-xl bg-gray-100 |

### Quick Copy-Paste Classes

```
Page title:      font-display text-2xl font-bold text-gray-900
Subtitle:        text-sm text-gray-500 mt-1
Section header:  text-xs font-semibold text-gray-400 uppercase tracking-wider
Card title:      font-display font-semibold text-gray-900
Item title:      font-medium text-gray-900
Description:     text-sm text-gray-500
Metadata:        text-xs text-gray-400
Tiny label:      text-[10px] text-gray-400

Card:            rounded-2xl shadow-soft bg-white border border-gray-100 p-4
Glass card:      rounded-2xl shadow-soft glass p-4
Gradient card:   rounded-2xl shadow-soft gradient-mesh bg-white/80 p-4
Input:           w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm
Primary button:  gradient-primary text-white px-4 py-2.5 text-sm font-semibold rounded-xl shadow-lg shadow-primary-500/25 active:scale-[0.98]
Filter pill:     px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all
Status badge:    inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full border
Icon container:  w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600
Gradient icon:   w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center
Divider:         border-b border-gray-100
Empty state:     text-center py-12 (icon w-12 text-gray-300, text text-gray-500)
```

---

*End of Design System Extraction*
*Generated from 29 React pages, 7 UI components, and complete CSS analysis*
