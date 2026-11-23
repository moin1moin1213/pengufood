# PENGUFOOD V2.0 — PHASE 5: GLOBAL ACTION INVENTORY & PLACEMENT PLAN

**Auditor Role:** Senior UX Architect & Product Workflow Designer  
**Objective:** Enforce the core principle **"ONE ACTION = ONE DESIGNATED LOCATION"** across all PenguFood portals (Customer, Admin, Restaurant Partner, Kitchen, and Rider).

---

## 1. Core Principle & Philosophy

Every interactive action across PenguFood must have a single, logical, and unambiguous home. While navigation links (such as "Go to Cart" or "View Menu") can appear as helpful shortcuts, actual operational actions (such as "Edit Profile", "Add Food", "Approve Restaurant", or "Dispatch Order") must belong to their designated functional owner.

---

## 2. Complete Action Inventory & Proposed Ownership

### A. Customer Portal Actions
| Action Name | Current Location(s) | Action Purpose | Designated Owner / Location | Duplicate Status | Action Plan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Edit Profile** | Profile Page, Settings modal | Update customer name, address, and phone | Customer Profile Page (`/profile`) | Duplicate | Keep primary in Profile page; remove redundant duplicate modals. |
| **Change Password** | Profile Page | Update customer password credentials | Customer Profile / Security Section | Clean | Keep in Profile security sub-view. |
| **Logout** | Profile Page, Navbar menu | Terminate customer active session | Customer Profile Page | Duplicate | Keep logout button in Profile page; remove redundant duplicate triggers in minor sub-menus. |
| **Add to Cart** | Food Card, Food Modal, Menu Page | Add food item with quantity to cart | Product Cards & Food Modal | Necessary Shortcut | Retain across catalog and modal for smooth purchasing flow. |
| **Toggle Favorite** | Food/Restaurant cards, Navbar | Save item/restaurant to favorites | Product & Restaurant Cards | Necessary Shortcut | Retain across discovery cards. |

### B. Admin Panel Actions
| Action Name | Current Location(s) | Action Purpose | Designated Owner / Location | Duplicate Status | Action Plan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Add / Edit Food** | Admin Foods Page | Create or modify catalog food items | Admin Foods Page (`/admin/foods`) | Clean | Designated owner. |
| **Approve Restaurant** | Admin Restaurants Page | Approve or reject partner applications | Admin Restaurants Page (`/admin/restaurants`) | Clean | Designated owner. |
| **Assign Rider** | Admin Orders Page, Admin Riders Page | Dispatch delivery rider to an order | Admin Orders & Dispatch Panel | Duplicate | Consolidate dispatch action into Admin Orders management panel; remove duplicate dispatch triggers from overview widgets. |
| **Broadcast Notification** | Admin Promotions Page | Send push notifications / SMS to users | Admin Notifications Hub (`/admin/notifications`) | Clean | Designated owner. |
| **Update Delivery Fees** | Admin Delivery Settings | Configure delivery tier rates | Admin Delivery Settings (`/admin/delivery`) | Clean | Designated owner. |

### C. Restaurant Partner & Kitchen Portal Actions
| Action Name | Current Location(s) | Action Purpose | Designated Owner / Location | Duplicate Status | Action Plan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Accept / Reject Order** | Restaurant Dashboard | Confirm incoming customer order | Restaurant Dashboard (`/restaurant/dashboard`) | Clean | Designated owner. |
| **Update KDS Status** | Kitchen Panel, Dashboard | Advance order preparation stage | Kitchen Panel (`/restaurant/kitchen`) | Duplicate | Keep primary in Kitchen Panel; retain quick status toggle in Dashboard for small screen convenience. |
| **Print POS Receipt** | Restaurant Dashboard, KDS | Print thermal receipt for order | POS Receipt Modal | Clean | Designated owner. |

### D. Rider Portal Actions
| Action Name | Current Location(s) | Action Purpose | Designated Owner / Location | Duplicate Status | Action Plan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Accept Order Pool** | Rider Portal | Claim an available delivery order | Rider Portal (`/rider/portal`) | Clean | Designated owner. |
| **Toggle Duty Status** | Rider Portal Header | Set online/offline availability for dispatch | Rider Portal Header | Clean | Designated owner. |

---

## 3. Proposed Duplication Elimination Plan

1. **Remove Redundant Action Triggers:** Eliminate duplicate shortcut buttons that perform state mutations (like profile edits or order cancellations) outside their designated management screens.
2. **Clarify Navigation vs. Action:** Ensure that navigation links ("Go to Menu", "View Orders") are clearly distinguished from action execution buttons ("Save", "Submit", "Delete", "Dispatch").
3. **Role-Based Permission Enforcement:** Ensure that administrative and partner actions are strictly guarded by role permissions and never leaked into customer-facing views.

---

## 4. Strict Stop Condition Notice

As instructed by Phase 5 guidelines:
- **No application code has been modified during this reporting step.**
- Awaiting review and explicit approval of this Action Inventory and Placement Plan before proceeding with any code refactoring.
