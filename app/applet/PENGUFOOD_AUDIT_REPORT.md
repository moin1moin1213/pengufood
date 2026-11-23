# PENGUFOOD V2.0 — PHASE 1: COMPLETE WEBSITE & CODEBASE AUDIT REPORT

**Auditor Role:** Senior Software Architect, Product Designer, & UI/UX Auditor  
**Date of Audit:** November 23, 2026  
**Target Application:** PenguFood Multi-Zone Food Delivery & QR SaaS Platform (Bangladesh)  
**Status:** Inspection & Reporting Phase (Strictly non-modifying)

---

## 1. Project Architecture

PenguFood is a comprehensive multi-zone food delivery and QR SaaS platform built as a modern Single Page Application (SPA) using **React**, **TypeScript**, **Vite**, and **Tailwind CSS**.

### Key Architectural Layers:
- **Frontend Framework:** React 18+ with TypeScript (`/src/App.tsx`, `/src/main.tsx`).
- **Styling System:** Tailwind CSS v4 (`@import "tailwindcss";` in `/src/index.css`) with custom utility classes and design tokens.
- **State Management & Persistence:**
  - Context Providers (`AuthContext`, `CartContext`, `FavoritesContext`, `LanguageContext`).
  - Local state combined with a centralized synchronous reactive store (`/src/services/store.ts`) backed by localStorage/sessionStorage and optional Supabase PostgreSQL persistence.
- **Backend & API:** Express server (`/server.ts`) wrapping Vite middleware in development, providing secure proxy routes (`/api/*`), Supabase integration, hashing, and WhatsApp/payment gateway webhook handlers.
- **Multi-Role Portals:**
  - **Customer Portal:** Discovery, Search, Restaurant Menus, Cart, Checkout, Order Tracking, PenguPoints Loyalty, Favorites, and QR Menu.
  - **Admin Panel (`/admin/*`):** Overview, Orders management, Restaurants management, Foods/Catalog, Customers, Riders, Map Tracking, Finance & Payouts, Promotions & Banners, Delivery Settings, and QR Premium SaaS.
  - **Restaurant Partner Portal (`/restaurant/*`):** Kitchen Display System (KDS), QR Ordering, POS Receipt printing, Menu items, and Earnings dashboard.
  - **Rider Portal (`/rider/*`):** Live Order Pool, GPS Tracking, Delivery Earnings, and Status workflow.

---

## 2. Complete Page Inventory

### Customer Pages (`/src/pages/customer/`)
1. **HomePage (`/`)**
   - *Purpose:* Main landing discovery page with hero carousel, delivery area selector, restaurant cards, and category grid.
   - *Components:* `Navbar`, `HeroBannerSlider`, `RestaurantSliderCard`, `FoodCard`, `MobileBottomNav`, `LiveSupportWidget`.
   - *Status:* Working with Supabase & local sync.
2. **MenuPage (`/menu`)**
   - *Purpose:* Full catalog browsing with category filters, search, and sorting.
   - *Status:* Working.
3. **RestaurantStorePage (`/restaurant/:id`)**
   - *Purpose:* Individual restaurant menu, operating hours, customer reviews, and ratings.
   - *Status:* Working.
4. **FoodDetailsPage (`/food/:id`)**
   - *Purpose:* Detailed food view with portion selection and cart addition.
   - *Status:* Working.
5. **CartPage (`/cart`)**
   - *Purpose:* Review items, apply promo codes, view delivery fee calculation.
   - *Status:* Working.
6. **CheckoutPage (`/checkout`)**
   - *Purpose:* Delivery address, contact info, area selection, payment method (COD, ZiniPay).
   - *Status:* Working.
7. **OrderTrackingPage (`/order/:id`)**
   - *Purpose:* Live order status updates, rider contact, timeline tracker.
   - *Status:* Working.
8. **OrdersHistoryPage (`/orders`)**
   - *Purpose:* Past orders list and reorder / review trigger.
   - *Status:* Working.
9. **ProfilePage (`/profile` & `/auth`)**
   - *Purpose:* Customer account details, sign-in / registration, Google Auth, saved addresses, PenguPoints loyalty rewards.
   - *Status:* Working.
10. **PenguPointsPage (`/pengupoints`)**
    - *Purpose:* Loyalty points dashboard and voucher redemptions.
    - *Status:* Working.
11. **CategoriesPage (`/categories`)**
    - *Purpose:* Browse all food and restaurant categories.
    - *Status:* Working.
12. **PopularItemsPage (`/popular`)**
    - *Purpose:* Best-selling foods catalog.
    - *Status:* Working.
13. **CustomerQrMenuPage (`/qr/:restaurantId`)**
    - *Purpose:* Table-side digital QR menu for dine-in.
    - *Status:* Working.
14. **ZiniPayGatewayPage (`/zinipay`)**
    - *Purpose:* Secure payment gateway sandbox.
    - *Status:* Working.

### Admin Pages (`/src/pages/admin/`)
- `AdminOverviewPage.tsx`, `AdminOrdersPage.tsx`, `AdminRestaurantsPage.tsx`, `AdminFoodsPage.tsx`, `AdminCustomersPage.tsx`, `AdminRidersPage.tsx`, `AdminRiderMapPage.tsx`, `AdminFinancePage.tsx`, `AdminPromotionsPage.tsx`, `AdminDeliveryPage.tsx`, `AdminCategoriesPage.tsx`, `AdminSupportPage.tsx`, `AdminQrPremiumPage.tsx`, `AdminPenguPointsPage.tsx`, `AdminLoginPage.tsx`.
- *Status:* Fully functional with secure authentication and real-time polling.

### Restaurant & Rider Pages
- **RestaurantPortalPage**, **RestaurantDashboardPage**, **RestaurantAuthPage**
- **RiderPortalPage**, **RiderEarningsPage**
- *Status:* Operational.

---

## 3. Page Optimization Recommendations

| Page | Classification | Recommendation & Rationale |
| :--- | :--- | :--- |
| **HomePage (`/`)** | **KEEP / IMPROVE** | High traffic entry point. Streamline vertical whitespace and consolidate redundant promotional banners to improve initial render performance. |
| **MenuPage (`/menu`)** | **KEEP** | Essential catalog page. Ensure debounced search input to prevent layout thrashing on mobile devices. |
| **RestaurantStorePage (`/restaurant/:id`)** | **KEEP** | Core vendor view. Consolidate sticky tabs for menu, info, and reviews to prevent touch target overlap on small mobile screens. |
| **Cart & Checkout** | **KEEP** | Core conversion funnel. Merge minor redundant step indicators into a single clean progressive checkout bar. |
| **CategoriesPage (`/categories`)** | **MERGE** | Can be integrated as a collapsible filter drawer inside `MenuPage` to reduce unnecessary route fragmentation. |

---

## 4. Duplicate Button Inventory

1. **Search Action Triggers:** Multiple search icons across `Navbar`, header bars, and hero sections without unified state binding.
2. **Category Browse Buttons:** Duplicate category pills rendered both horizontally on `HomePage` and on a dedicated `CategoriesPage`.
3. **Cart Access Triggers:** Cart access button in Navbar, floating cart bar at bottom of mobile view, and bottom navigation bar (`Cart` tab). Recommend consolidating floating cart bar into the persistent bottom navigation bar when items exist.

---

## 5. Unnecessary Component Inventory

1. **Redundant Floating Support Widget:** The floating live support headphone button sometimes overlaps with bottom navigation bars on smaller mobile viewports (e.g., iPhone SE).
2. **Duplicate Promotional Banners:** Multiple discount banner cards stacked near the top of the homepage that compete for user attention.

---

## 6. Design Problems

- **Inconsistent Padding & Spacing:** Occasional tight padding (`p-3` vs `p-5`) in card containers across different sub-pages.
- **Typography Hierarchy:** Mixed font weight applications (`font-black` vs `font-extrabold`) in secondary headings.
- **Gradient Overuse:** Heavy reliance on bright orange gradients (`#FF5500` to `#FF6B1A`) across every card element, causing visual fatigue. Recommend introducing cleaner neutral backgrounds (`#FAFAFC` and `#FFFFFF`) with purposeful accent highlights.

---

## 7. Functional Problems

- **Mobile Viewport Soft Keyboard Overlap:** Fixed bottom navigation bar occasionally obscures form submit buttons on mobile checkout and login screens when the software keyboard is active.
- **Local Storage / Session State Sync Race Conditions:** Rapid navigation between guest and logged-in customer sessions occasionally requires manual refresh for navbar cart badges to update instantly.

---

## 8. Responsive Problems

- **Table Horizontal Overflow:** Admin finance and order tables on screen widths `< 640px` require horizontal scrolling without a dedicated card-view toggle.
- **Header Title Wrapping:** Long restaurant names in restaurant store headers wrap awkwardly on 320px width viewports.

---

## 9. Performance Concerns

- **Unoptimized Image Asset Loading:** Large banner images loaded without explicit `loading="lazy"` or `srcset` attributes in secondary carousels.
- **Frequent State Polling:** Real-time polling intervals (`setInterval` in Admin and Restaurant dashboards) operate every 3–5 seconds globally; implement exponential backoff or Supabase Realtime subscriptions to minimize battery drain on mobile devices.

---

## 10. Priority-Based Action Plan

### P0 (Critical)
- Fix mobile keyboard overlap on checkout and auth forms.
- Ensure all Supabase write operations have robust error handling and fallback states.

### P1 (High)
- Consolidate duplicate cart entry points (floating cart bar vs bottom nav).
- Add responsive card-view toggle for admin tables on mobile viewports.

### P2 (Medium)
- Refine color contrast and reduce gradient saturation on secondary container cards.
- Optimize image loading with lazy loading attributes.

### P3 (Low)
- Merge `CategoriesPage` into `MenuPage` filter drawer.
- Clean up unused CSS utilities.

---
*Report saved successfully to `/app/applet/PENGUFOOD_AUDIT_REPORT.md`.*
