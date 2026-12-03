# Restaurant QR Ordering

A single-restaurant QR-based ordering application with three React frontends and one Spring Boot API.

## Project structure

- `apps/customer-app` — public menu and customer ordering experience
- `apps/manager-app` — manager dashboard for order processing and menu catalogue
- `apps/admin-app` — separate admin dashboard for live operations, completed-order history and revenue reporting
- `backend` — Java 21, Spring Boot and PostgreSQL API

## Current status

The customer app loads its live menu from the backend, supports search, category filtering, cart and checkout. Customers enter their table number, name and 10-digit phone number at checkout. The backend validates current menu/category availability and calculates the authoritative total. Orders are created with `PENDING_ACCEPTANCE` status for the manager to review. A demo menu is inserted by Flyway for a fresh database. The manager app provides authenticated order viewing, accept/reject actions, kitchen status updates, and menu management for categories and dishes. Managers can add/edit categories and dishes, update prices and descriptions, and activate/deactivate categories or individual dishes. Inactive categories and unavailable dishes are excluded from the customer menu and rejected during order submission. After checkout, customers receive an order number and private tracking token; the customer app saves these tracking details in the browser and refreshes order status automatically.

## Run the customer app

Set `VITE_API_BASE_URL` only if the backend is not running at `http://localhost:8080` (for example, create `apps/customer-app/.env.local`).

```bash
cd apps/customer-app
npm install
npm run dev
```

## Run the manager app

```bash
cd apps/manager-app
npm install
npm run dev -- --port 5174
```

## Run the admin dashboard

The Admin dashboard is a separate frontend and uses a separate `ADMIN` role. From a second terminal:

```bash
cd apps/admin-app
npm install
npm run dev
```

Open `http://localhost:5175`. Configure the backend environment variables `ADMIN_USERNAME` and `ADMIN_PASSWORD` for admin access. The local defaults are `admin` and `admin-change-me-now`; replace them before deployment. Manager credentials do not grant access to admin APIs, and admin credentials do not grant access to manager APIs.

The dashboard refreshes every five seconds and shows counts for each order status, details for active orders, and completed-order history filtered by day, week or month. Revenue is calculated from completed orders only. Reporting periods use `Asia/Kolkata` by default; override with `APP_REPORTING_ZONE` only if the reporting timezone differs.

## Run the backend

For local manager access, the defaults are username `manager` and password `change-me-now`. Override these with `MANAGER_USERNAME` and `MANAGER_PASSWORD`; never use the defaults in a deployed environment. Manager APIs require HTTP Basic authentication. Flyway applies the database migrations, including customer-entered table number/phone fields and demo menu data.

Requirements: Java 21 and PostgreSQL. Configure `DB_URL` (default `jdbc:postgresql://localhost:5432/restaurant_db`), `DB_USERNAME` (default `postgres`) and `DB_PASSWORD`, then run:

```bash
cd backend
./gradlew bootRun
```


## Admin reporting API

- `GET /api/admin/dashboard?period=DAY`
- `GET /api/admin/dashboard?period=WEEK`
- `GET /api/admin/dashboard?period=MONTH`

These endpoints require the Admin role. The response includes all-time order counts by status, current active order details, completed-order details for the selected period, period revenue and lifetime completed revenue. A completed order's `updated_at` timestamp is treated as its completion time because the MVP does not yet store a separate `completed_at` column. Reporting period boundaries use the configured restaurant timezone.

## Manager menu API

All endpoints below require manager authentication:

- `GET /api/manager/menu/categories` and `POST /api/manager/menu/categories`
- `PUT /api/manager/menu/categories/{categoryId}` and `DELETE /api/manager/menu/categories/{categoryId}` (empty categories only)
- `PATCH /api/manager/menu/categories/{categoryId}/active`
- `GET /api/manager/menu/items` and `POST /api/manager/menu/items`
- `PUT /api/manager/menu/items/{itemId}` and `DELETE /api/manager/menu/items/{itemId}`
- `PATCH /api/manager/menu/items/{itemId}/availability`

Menu categories and items use the existing schema; no database migration is required for this phase.

## Replace the menu from an Excel workbook

The menu importer reads the `Full Menu` worksheet with the columns `Category`, `Menu Item` and `Price (INR)`. It replaces the current menu catalogue in one backend transaction. Existing order history is preserved: order item names and prices are stored as snapshots, and deleted menu-item links are set to null by the database foreign key.

Start the backend, then run this once from the repository root in PowerShell:

```powershell
py -m pip install openpyxl
$env:MANAGER_USERNAME = "manager"
$env:MANAGER_PASSWORD = "change-me-now"
py .\scripts\import_menu_from_excel.py "C:\path\to\Cafe_Durga_Hinjawadi_Menu.xlsx"
```

The importer uses the last price when a cell contains slash-separated prices; for this workbook, Jeera Rice is imported at ₹80 only. The script prints the category and item counts after a successful replacement. The operation requires manager authentication and the backend running at `http://localhost:8080` (override with `API_BASE_URL` if needed).

## Product direction

The MVP starts with one restaurant, a shared backend and one PostgreSQL database. Customers scan one common restaurant QR code (the same QR for every table), browse the menu, enter their table number and contact details at checkout, and submit an order. The manager app authenticates separately and displays incoming orders. Online payment integration is out of scope for the current MVP and is not on the project roadmap. Orders are submitted directly and wait for manager acceptance. The next development step is operational testing and hardening.

### Menu image uploads

Managers can select a JPG, PNG or GIF image from their device while adding or editing a dish. The backend validates the image, limits uploads to 5 MB, stores it in the configured `APP_UPLOAD_DIR` directory (default: `uploads` relative to the backend working directory), and saves its public `/uploads/{filename}` path in the menu item. Set `APP_UPLOAD_DIR` to a persistent writable directory in deployment; local filesystem uploads are intended for a single backend instance and should be moved to object storage before horizontal scaling.
