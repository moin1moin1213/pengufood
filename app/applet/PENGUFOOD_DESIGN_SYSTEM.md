# PENGUFOOD V2.0 — PHASE 2: GLOBAL DESIGN SYSTEM & TOKENS SPECIFICATION

**Document Role:** Design System Specification & Implementation Reference  
**Scope:** Global Design Tokens, Typography, Spacing, Component Standards, Button Hierarchy, Accessibility, and Theme Support.

---

## 1. Brand Identity & Color Tokens

PenguFood uses a rigorous, professional color palette designed for high-contrast food delivery logistics, reliability, and ease of use in mobile and desktop environments.

### Primary Palette
- **Primary Brand Orange (`--brand-orange`):** `#FF6B1A` (Used for primary CTA buttons, active state badges, brand logos, key highlights).
- **Orange Hover / Active (`--brand-orange-hover`):** `#E85B0D` (Used for interactive active and hover states).
- **Charcoal (`--brand-charcoal`):** `#202124` (Used for primary headings, body text, and high-emphasis labels).
- **Surface Background (`--brand-bg`):** `#F3F4F6` / `#FAFAFC` (Used for clean neutral backgrounds, card wrappers, and structural separation).
- **White (`--white`):** `#FFFFFF` (Used for card foregrounds, modals, and input containers).

### Semantic & Feedback Colors
- **Success / Delivered:** `#10B981` (Emerald Green)
- **Warning / Pending:** `#F59E0B` (Amber Gold)
- **Error / Destructive:** `#EF4444` (Rose / Red)
- **Info / Delivery:** `#06B6D4` (Cyan)

---

## 2. Typography System

PenguFood implements a dual-script typography stack ensuring crystal-clear readability for both Bengali (বাংলা) and English content.

### Font Family Stack
- **Bengali Primary:** `"Hind Siliguri", sans-serif`
- **English Primary:** `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Display Headings:** `"Plus Jakarta Sans", "Inter", sans-serif`
- **Monospace (Prices, OTP, Codes):** `"JetBrains Mono", monospace`

### Scale & Hierarchy
- **Heading 1 (`text-2xl sm:text-3xl font-extrabold`):** Major page titles.
- **Heading 2 (`text-lg sm:text-xl font-bold`):** Section titles and modal headers.
- **Heading 3 (`text-sm sm:text-base font-extrabold`):** Card titles and item names.
- **Body (`text-xs sm:text-sm font-medium`):** Description text and metadata.
- **Captions & Badges (`text-[10px] sm:text-xs font-bold`):** Status tags, delivery times, and micro-labels.

---

## 3. Spacing & Layout Grid

- **Max Container Width:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` for desktop dashboards; `max-w-md sm:max-w-lg` for focused flows (Checkout, Auth, Cart).
- **Standard Spacing Scale (Tailwind Grid/Flex):**
  - Tight: `space-y-2` or `gap-2` (8px)
  - Moderate: `space-y-4` or `gap-4` (16px)
  - Relaxed: `space-y-6` or `gap-6` (24px)
  - Section Padding: `py-6 sm:py-8`
- **Border Radius Standards:**
  - Cards & Modals: `rounded-2xl` to `rounded-3xl`
  - Buttons & Badges: `rounded-full` or `rounded-xl`
  - Inputs: `rounded-xl`

---

## 4. Component Standards & Button Hierarchy

### Button Hierarchy Rules
1. **Primary Action:** One dominant `#FF6B1A` button per section (e.g., "Checkout", "Confirm Order", "Save Changes"). Uses rounded-full or rounded-xl with subtle shadow (`shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]`).
2. **Secondary Action:** White or light gray background with slate text (`bg-white border border-slate-200 text-slate-700 hover:bg-slate-50`).
3. **Destructive Action:** Rose/red background or text (`text-rose-500 hover:bg-rose-50`).
4. **Icon-Only Buttons:** Must always include `title` and `aria-label` attributes for screen reader accessibility.

### Reusable UI Primitives
- **Inputs & Selects:** `w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#FF6B1A] transition-colors`
- **Badges & Tags:** `px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold`

---

## 5. Accessibility & Theme Support

- **Focus States:** Visible outline and border ring (`focus:ring-2 focus:ring-[#FF6B1A]/30`) on all interactive inputs and buttons.
- **Contrast Ratios:** Compliant WCAG AA contrast for text on primary orange and neutral light backgrounds.
- **Touch Targets:** Minimum 40px × 40px touch targets for mobile thumb navigation.
- **Theme Support:** Clean light mode layout with high-contrast surfaces (`#FAFAFC` and `#FFFFFF`).

---
*Documentation saved successfully to `/app/applet/PENGUFOOD_DESIGN_SYSTEM.md`.*
