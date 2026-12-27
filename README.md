# Service Station Management System (SSMS)

Offline desktop application for Omega Engineers Service Station in Niyamgamdora, Kothmale. Built for the EER4189 Software Design in Group course.

![Course](https://img.shields.io/badge/Course-EER4189%20Software%20Design%20in%20Group-orange.svg)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20(64--bit)-blue.svg)
![Electron](https://img.shields.io/badge/Electron-44-47848F.svg)
![React](https://img.shields.io/badge/React-19.2-61DAFB.svg)
![SQLite](https://img.shields.io/badge/SQLite-SQLCipher-003B57.svg)

## Overview

Omega Engineers Service Station previously tracked vehicle servicing, repairs, spare-parts sales, and customer billing on paper registers. Paper books caused misplaced job cards, untracked stock balances, manual billing errors, and delays whenever the owner was away from the workshop.

This application replaces those registers with a local Windows desktop system. It runs without an internet connection, stores all data on the workshop machine in an encrypted SQLite database, and prints A4 invoices, 80mm thermal receipts, and windshield service reminder stickers directly through the OS print dialog.

## Objectives

1. Track the full job lifecycle from customer intake and appointment booking through technician assignment, task progress, parts issuance, and billing.
2. Separate staff duties with role-based access control (RBAC), PBKDF2 salted password hashing, idle screen locking, and step-up authentication for sensitive actions.
3. Control spare parts through batch receiving, FIFO cost deduction on job issuance, negative-stock blocking, and low-stock threshold alerts.
4. Calculate itemized invoices (labor plus issued parts minus discounts) with partial payment tracking and dual-format printing.
5. Produce offline financial summaries, CSV exports, printable reports, and encrypted local and USB backups.

## Modules

### User management and security
- Four roles: `admin_owner`, `receptionist_service_advisor`, `mechanic`, and `inventory_billing`.
- PBKDF2 salted password hashing and login throttling after failed attempts.
- First-run owner setup wizard that generates an offline recovery key.
- Main-process `webContents` session tracking with role checks on IPC handlers.
- Hash-chained security and action audit log, idle screen lock, and admin step-up verification.

### Job cards and workshop operations
- Customer directory with Sri Lankan phone normalization and duplicate-phone warnings (allowing explicit override for shared family or fleet numbers).
- Sinhala and English name support during customer intake and search.
- Monthly appointment calendar with bay capacity limits and double-booking prevention.
- Sequential job cards (`JC-xxxx`) tracking vehicle mileage, reported defects, assigned mechanic, tasks, and status transitions (`pending`, `in_progress`, `completed`, `cancelled`).
- Automatic FIFO stock restoration when a job card is cancelled.

### Inventory and suppliers
- Categorized parts catalog with SKU, buying cost per batch, retail price, and minimum reorder levels.
- Supplier directory and purchase batch (GRN) history.
- FIFO deduction across purchase batches when parts are issued to a job card, blocking negative stock.
- Low-stock danger list highlighting items at or below their reorder minimum.

### Billing, invoicing, and printing
- Invoice calculation from labor charges, FIFO-priced parts, and discounts.
- Full, partial, and split-tender payment recording (cash, card, bank transfer) with outstanding due tracking.
- A4 official invoice layout and 80mm POS thermal receipt layout.
- Detachable windshield service reminder sticker showing vehicle registration, next due date, and target mileage.

### Reports and backups
- Daily summary showing service revenue, parts revenue, FIFO parts COGS, gross profit, operating expenses, and net profit.
- Job card, sales, inventory valuation, and mechanic performance reports.
- CSV export and print/PDF output.
- Encrypted `.obak` backup creation (manual, 24-hour scheduled auto-backup, and weekly external USB backup) with disk inspection and cross-PC recovery key support.

## Architecture and stack

The app uses Electron's multi-process IPC architecture. The React renderer never imports `fs`, `path`, or SQLite directly; it calls named methods exposed on `window.omega` by the preload script.

```text
React Renderer (React 19, Vite 8, Tailwind CSS v4, Radix UI)
        |
Context Isolation & Preload Bridge (window.omega)
        |
Electron Main Process (Node.js CommonJS, IPC auth guards, PBKDF2)
        |
Embedded SQLite (better-sqlite3-multiple-ciphers, WAL, foreign keys)
```

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Desktop shell | Electron 44 | Window lifecycle, IPC isolation, native OS printing |
| UI | React 19.2, Vite 8, Tailwind CSS v4 | Single-page desktop interface and `@media print` layouts |
| UI primitives | Radix UI, Lucide icons, Sonner | Accessible dialogs, selects, tooltips, icons, and toasts |
| Database | SQLite (`better-sqlite3-multiple-ciphers`) | Local encrypted persistence with WAL mode and ACID transactions |
| Security | Node.js `crypto` (PBKDF2, SHA-256) | Salted password hashing, `.obak` encryption, and audit hash chain |
| Packaging | `electron-builder` (NSIS) | Windows 64-bit setup executable |

## Commercial comparison

| Criteria | Shopmonkey | Tekmetric | AutoFluent | Omega SSMS |
| :--- | :---: | :---: | :---: | :---: |
| Architecture | Cloud SaaS | Cloud SaaS | Client-Server | Offline standalone desktop |
| Internet required | Yes | Yes | Local network / WAN | No |
| Recurring fees | Monthly subscription | Monthly subscription | License fee | None |
| Data location | Cloud | Cloud | Local server | Local encrypted SQLite |
| Reminder sticker | Add-on | Add-on | Add-on | Built-in |

## Project structure

```text
omega-engineers-sms/
├── assets/                   # Icons, logos, and branding images
├── designs/                  # Wireframes, navigation specs, and design notes
├── docs/                     # Project documentation
│   ├── contributions/        # Individual JIRA/SCRUM contribution records
│   ├── diagrams/             # Editable Draw.io architecture and UML diagrams
│   └── presentation/         # Final slide decks (PPTX/PDF), generator, and assets
├── scripts/                  # Dev bridge, sample data seed, test runner, package verifier
├── source/                   # Original proposal PDF and initial HTML wireframes
├── src/
│   ├── database/             # SQLite connection, schema.sql, seed.sql
│   ├── main/
│   │   ├── ipc/              # Domain IPC handlers and role authorization guards
│   │   ├── services/         # Domain business logic (auth, jobs, FIFO, billing, backups)
│   │   ├── utils/            # Coercion, phone validation, audit chain, logging
│   │   └── main.cjs          # Electron entry point
│   ├── preload/preload.cjs   # Context-isolated window.omega bridge
│   ├── renderer/
│   │   ├── components/       # Shared modals, sidebar, topbar, confirmation provider
│   │   │   └── ui/           # Adapted Radix UI / shadcn-style primitives (.jsx)
│   │   ├── lib/utils.js      # cn() class-merging helper
│   │   ├── pages/            # 15 role-gated screens and print view
│   │   ├── styles/           # Tailwind theme tokens (index.css) and print rules (print.css)
│   │   ├── utils/            # UI permissions and customer validation
│   │   ├── App.jsx           # Root shell and role-based routing
│   │   └── main.jsx          # Renderer entry point
│   └── shared/permissions.cjs# Shared role and module permission definitions
├── tests/                    # Automated unit, security, and integration test suites
├── electron-builder.yml      # Windows NSIS build config
├── package.json              # Scripts and dependencies
├── THIRD_PARTY_NOTICES.md    # Open-source dependency attribution
└── vite.config.js            # Vite build configuration
```

## Getting started

### Prerequisites
- Windows 10 or Windows 11 (64-bit)
- Node.js 18+ or 20+ (LTS recommended)
- npm 9+

### Install
```bash
git clone https://github.com/Comadu68/omega-engineers-sms.git
cd omega-engineers-sms
npm install
```

### Run in development
```bash
npm run dev
```

### Run tests
Run the core integration suite:
```bash
npm test
```

Run all 12 automated test suites:
```bash
npm run test:all
```

### Build and package
Build the renderer bundle:
```bash
npm run build
```

Package and verify the Windows NSIS installer:
```bash
npm run dist
```

## Milestones

| Milestone | Date | Deliverable | Status |
| :---: | :---: | :--- | :---: |
| M01 | 25 June 2026 | Client requirement gathering at Omega Engineers | Completed |
| M02 | 30 June 2026 | Proposed project presentation slides | Completed |
| M03 | 30 August 2026 | Revised project proposal and SRS | Completed |
| M04 | 20 September 2026 | UI prototyping, database schema, and core modules | Completed |
| M05 | 10 October 2026 | Progress review presentation and interim demo | Completed |
| M06 | 07 December 2026 | Integration and QA testing, NSIS installer, and final report | Completed |
| M07 | 08 December 2026 | Final presentation and live offline demonstration | Completed |

## Third-party libraries and attribution

Open-source packages and UI primitive patterns used by this project (including Radix UI, shadcn/ui component patterns adapted into `src/renderer/components/ui/`, Lucide icons, Sonner, Tailwind CSS, Electron, React, Vite, and `better-sqlite3-multiple-ciphers`) are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

Developed for academic evaluation under the EER4189 Software Design in Group curriculum and operational use at Omega Engineers Service Station. All rights reserved.
