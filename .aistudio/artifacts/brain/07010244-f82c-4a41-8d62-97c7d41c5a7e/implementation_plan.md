# PenguFood – Food Delivery Platform for Mathbaria, Bangladesh

A complete, production-grade food delivery web application built for Mathbaria, Bangladesh, uniting a high-converting customer storefront and an operational admin dashboard under a unified design system and shared Supabase-ready data engine.

### User Review & Critical Decisions

> [!IMPORTANT]
> The following critical architectural decisions have been synthesized from your project brief and Phase 1 interactive clarifications:

- **Brand Header Mark**: Using the uploaded cute penguin mascot (`file_00000000f0dc82089e50a4110908cc57_dfba1997.png`) paired seamlessly with the clean horizontal `PenguFood` wordmark (`20261025_005057_60f940d2.jpg`).
- **Shared Data & Supabase Client**: Direct client-side Supabase client (`@supabase/supabase-js`) equipped with an in-app Supabase Connection & Credentials manager, complete one-click PostgreSQL schema/RLS generator, and automatic fallback to an in-memory/localStorage synchronized reactive store so the app is 100% interactive immediately even prior to pasting credentials.
- **Admin Initialization**: Pre-seeded master administrator account (`admin@pengufood.com` / `admin123`) with a dedicated "Demo Admin Quick-Fill" button on `/admin/login` and full credentials management inside the Admin Settings panel.
- **Bilingual & Currency Default**: Default language is Bangla (`বাংলা`) with seamless instant toggle to English (`EN`), with prices in Bangladeshi Taka (`৳ 120`) and localized Mathbaria area pickers (e.g., Station Road, Bandar Bazar, Hospital Road, Mirukhali, Tuskhali, Shapleza).

---

### 1. Overview & Core Concept

- **What It Does**: PenguFood enables residents of Mathbaria, Bangladesh to browse local restaurants, search dishes, customize cart items, calculate verified delivery charges based on Mathbaria delivery distance tiers, and place Cash on Delivery (COD) orders with instant unique tracking IDs. Simultaneously, authorized administrators manage menus, categories, restaurants, delivery fee thresholds, customer databases, and live order statuses with instant customer tracking synchronization.
- **Target Audience / Persona**:
  - *Local Customers*: Mobile-first diners in Mathbaria seeking fast, delicious meals from favorite local eateries, wanting an intuitive Bangla/English interface and real-time status updates without complex payment gateways.
  - *Restaurant Delivery Admin*: Store managers and dispatchers requiring a clean, charcoal-styled command center to monitor live incoming orders, dispatch drivers, manage item availability, and tune delivery zones.
- **Key Value**: Replaces scattered phone/social media ordering with a reliable, commercial-grade digital food delivery infrastructure tailored specifically to the geography and commerce of Mathbaria.

---

### 2. User Experience & Visual Design

#### Key User Flows
1. **Customer Discovery & Order Flow**:
   - Hero banner with Mathbaria location tag (`মঠবাড়িয়া, বাংলাদেশ`), search bar, and active promo discounts.
   - Category carousel (Biryani, Burger, Fast Food, Bengali Thali, Sweets & Bakery, Drinks).
   - Food card click opens Food Detail modal/page with allergen notes, restaurant affiliation, quantity stepper, and "Add to Cart" feedback.
   - Bottom mobile bar badge or top shopping bag updates count instantly.
   - Cart review displays itemized subtotal, admin-configured delivery fee based on selected Mathbaria zone, and Grand Total.
   - Checkout collects recipient name, Bangladeshi phone number (`01XXXXXXXXX`), address, area dropdown, and optional cooking notes; generates a unique Order ID (`PF-XXXXXX`) and redirects to `/orders/:id` with animated step tracker.
2. **Admin Command Flow**:
   - Secure login at `/admin/login` with role verification.
   - KPI Overview with live counters for Total Orders, Today's Orders, Revenue, Pending Orders, and Active Foods.
   - Order Dispatcher: Filter by status (`Pending`, `Confirmed`, `Preparing`, `Ready for Pickup`, `Out for Delivery`, `Delivered`, `Cancelled`), view customer details, and transition order stages with real-time broadcast.
   - Menu & Catalog Editor: Real-time toggles for food item availability (`In Stock` / `Sold Out`), featured flags, price editing, and category/restaurant bindings.
   - Delivery Rules Manager: Live editing of distance-based delivery pricing (0–2 km, 2–3 km, 3–8 km).

#### Visual Identity & Theme
- **Color Palette**:
  - Primary Orange: `#FF6B1A` (Primary buttons, active indicators, brand accent)
  - Charcoal Black: `#202124` (Admin sidebar, dark typography, primary text)
  - Pure White: `#FFFFFF` (Customer backdrop, surface cards)
  - Light Background: `#F3F4F6` (Card contrast surfaces, neutral borders)
  - Muted Text: `#777777` (Secondary descriptions, metadata)
  - Status Success: `#16A34A` (Delivered, In Stock)
  - Status Warning/Progress: `#FF6B1A` / `#F59E0B` (Preparing, Out for Delivery)
  - Status Danger: `#DC2626` (Cancelled, Sold Out)
- **Typography**:
  - English: `Inter` and `Plus Jakarta Sans` for clean, modern readability.
  - Bangla: `Hind Siliguri` (loaded via Google Fonts) for Bengali script rendering.
  - Tabular Numbers: `font-mono tabular-nums` for all price tags (`৳ 120`), order numbers, and timestamp columns.
- **Mobile-First Customer Navigation**:
  - Fixed mobile bottom navigation with 4 dedicated tabs: **Home**, **Cart** (with reactive counter pill), **Orders**, and **Profile**.
  - Admin dashboard features a collapsible charcoal sidebar on desktop and an intuitive slide-out mobile drawer on smaller viewports.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Direct Client-Side Supabase Client with Resilient Reactive Local Store Fallback**
  - *Chosen Approach*: Implement a dual-mode repository layer (`src/services/supabase.ts` + `src/services/store.ts`). If the user configures their `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, all operations query live Supabase PostgreSQL and subscribe to Supabase Realtime channels. If unconfigured or in preview mode, it seamlessly operates on an in-memory & `localStorage` reactive data engine with cross-tab `BroadcastChannel` synchronization.
  - *Why*: Guarantees zero crashes and 100% interactive functionality on first load, while providing full production readiness for Supabase without mock stubs. Includes an in-app "Supabase SQL Setup" drawer containing the complete DDL schema script with RLS policies ready to copy-paste into the Supabase SQL editor.
- **Decision 2: Distance-Tier Delivery Rule Engine**
  - *Chosen Approach*: Admin-configured delivery rules table with defaults:
    - Tier 1: 0–2 km (৳40)
    - Tier 2: 2–3 km (৳60)
    - Tier 3: 3–8 km (Special Delivery / ৳100 or Contact Admin)
    In customer checkout, customers select their Mathbaria delivery area (e.g. Sadar Road, Thana Road, Mirukhali, Dhanisafa), which dynamically maps to the admin's active delivery rule table.
  - *Why*: Eliminates hardcoded fees, prevents checkout discrepancies, and fulfills the prompt requirement that customers cannot tamper with delivery charges.
- **Decision 3: Snapshot Pricing on Order Items**
  - *Chosen Approach*: When an order is placed, `order_items` stores `unit_price`, `quantity`, and `subtotal` frozen at the exact time of order placement.
  - *Why*: Prevents historical order values or admin revenue metrics from mutating when restaurant item prices are updated in the future.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

#### Architecture & Component Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PenguFood Single-SPA Root                       │
│                                                                        │
│   ┌────────────────────────────────┐  ┌────────────────────────────┐   │
│   │   Language Context (BN / EN)   │  │   Auth & Session Context   │   │
│   └────────────────────────────────┘  └────────────────────────────┘   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
          ┌─────────────────────────┴─────────────────────────┐
          ▼                                                   ▼
┌───────────────────────────────────┐       ┌───────────────────────────────────┐
│     Customer Website Routes       │       │      Admin Dashboard Routes       │
│                                   │       │                                   │
│  • / (Home, Categories, Feat.)    │       │  • /admin/login (Auth Guard)      │
│  • /menu (Filterable Food Menu)   │       │  • /admin (KPI Metric Cards)      │
│  • /food/:id (Details Modal/Page) │       │  • /admin/orders (Live Dispatch)  │
│  • /cart (Subtotal & Delivery)    │       │  • /admin/foods (Menu CRUD)       │
│  • /checkout (COD Order Submit)   │       │  • /admin/categories (Cat. CRUD)  │
│  • /orders (Customer History)     │       │  • /admin/restaurants (Rest. CRUD)│
│  • /orders/:id (Live Step Tracker)│       │  • /admin/customers (User List)   │
│  • /profile & /login & /signup    │       │  • /admin/delivery (Fee Tiers)    │
│  • Mobile Bottom Tab Bar (4 tabs) │       │  • /admin/settings (Site Config)  │
└─────────────────┬─────────────────┘       └─────────────────┬─────────────────┘
                  │                                           │
                  └─────────────────────┬─────────────────────┘
                                        │
                                        ▼
┌────────────────────────────────────────────────────────────────────────┐
│                 Shared Data Layer & Real-Time Sync                     │
│                                                                        │
│   ┌───────────────────────────────┐   ┌────────────────────────────┐   │
│   │    Live Supabase Client       │   │  Reactive Fallback Engine  │   │
│   │    (PostgreSQL & Realtime)    │   │  (LocalStorage + Broadcast)│   │
│   └───────────────────────────────┘   └────────────────────────────┘   │
│                                                                        │
│   Tables: profiles | restaurants | categories | foods                  │
│           orders   | order_items | delivery_settings | site_settings   │
└────────────────────────────────────────────────────────────────────────┘
```

#### Relational Schema Architecture (PostgreSQL / Supabase DDL)

1. `profiles`: `id (uuid, PK)`, `full_name (text)`, `phone (text)`, `role (text: 'customer' | 'admin')`, `address (text)`, `created_at (timestamptz)`
2. `restaurants`: `id (uuid, PK)`, `name (text)`, `name_bn (text)`, `image_url (text)`, `rating (numeric)`, `delivery_time (text)`, `address (text)`, `is_active (boolean)`, `created_at (timestamptz)`
3. `categories`: `id (uuid, PK)`, `name (text)`, `name_bn (text)`, `icon (text)`, `image_url (text)`, `sort_order (int)`, `is_active (boolean)`
4. `foods`: `id (uuid, PK)`, `restaurant_id (uuid, FK)`, `category_id (uuid, FK)`, `name (text)`, `name_bn (text)`, `description (text)`, `price (numeric)`, `image_url (text)`, `is_available (boolean)`, `is_popular (boolean)`, `created_at (timestamptz)`
5. `orders`: `id (uuid, PK)`, `order_code (text, unique)`, `customer_id (uuid, FK)`, `customer_name (text)`, `customer_phone (text)`, `delivery_address (text)`, `delivery_area (text)`, `special_instructions (text)`, `subtotal (numeric)`, `delivery_charge (numeric)`, `total_amount (numeric)`, `status (text: 'pending'|'confirmed'|'preparing'|'ready'|'out_for_delivery'|'delivered'|'cancelled')`, `payment_method (text: 'cod')`, `created_at (timestamptz)`
6. `order_items`: `id (uuid, PK)`, `order_id (uuid, FK)`, `food_id (uuid, FK)`, `food_name (text)`, `unit_price (numeric)`, `quantity (int)`, `total_price (numeric)`
7. `delivery_settings`: `id (uuid, PK)`, `tier_name (text)`, `tier_name_bn (text)`, `distance_range (text)`, `delivery_fee (numeric)`, `is_active (boolean)`
8. `site_settings`: `id (uuid, PK)`, `business_name (text)`, `contact_number (text)`, `service_area (text)`, `announcement (text)`, `announcement_bn (text)`, `banner_url (text)`

#### Interactive Component & State Mapping

- **Cart & Order Validation Engine**: Client checks item availability and prices against the authoritative catalog, locks submission button during in-flight order creation to prevent accidental double-clicks, and stores active orders into customer session history.
- **Real-Time Order Status Tracker**: When an order status transitions from `Pending` $\to$ `Confirmed` $\to$ `Preparing` $\to$ `Out for Delivery` $\to$ `Delivered` in the Admin Dashboard, the customer's `/orders/:id` page immediately updates via Supabase Realtime subscription or cross-tab BroadcastChannel with celebratory status animation.
- **Admin Management Modals**: Complete forms for Foods, Restaurants, Categories, and Delivery rules with input validation, image URL pickers, and instant table reactivity.
