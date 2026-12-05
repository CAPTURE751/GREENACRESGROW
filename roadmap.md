# Roadmap

## Security fixes (selected findings only)
- [x] Restrict role and membership checks, former-member crop access, cross-farm stock movements, spreadsheet formulas, and AI report data exposure.
- [x] Limit image-file listings to farm members or uploaders while preserving public image links.
- [x] Restrict sales and purchase payment-status changes to Admin/Staff without modifying existing records.
- [x] Limit programme-template and stage reads to each template's creator.

## Done
- PDF reporting engine: pdf-charts.ts + module-reports.ts (crops, livestock, finance, budgets) with branded header/footer, KPI tiles, native jsPDF charts
- Download buttons wired: Crops "Charts PDF", Livestock "Charts PDF", Finances "Finance Report", Budget Simulator "All Budgets PDF" (ModuleReportButton)
- Playwright-verified: all 4 PDFs download (~1MB each), Crops PDF visually checked (branding, charts, signature, footer), no console errors; tsgo clean
- Signature (name/role/date/time EAT) on all branded PDFs

## In progress
- Fix farm user enrollment: adding a user from the active farm grants access to that farm, and the invited user does not retain an empty auto-created farm.
- Crop expenses ↔ saved budgets: preserve crop links and persist the selected budget, category, and line item so Budget vs Actual and its PDF use the correct actual amounts.
- Crop yield tracking: enter target yield, compare it with recorded harvests, forecast final yield from lifecycle progress, and include the comparison in crop reports.
- Crops and Finance: add confirmed crop deletion, restore archived crops to a date-appropriate status, and exclude harvested/archived crops from new transaction choices while retaining historical labels

## Open / later
- 7 older export files bypass branded helpers (no signature stamp): report-generators, analytics-export, calendar-export, venture-export, capital-injection-export, pnl-module-export, disbursement-export, notebook-export, inventory-export, EquipmentMaintenanceDialog, Expenses
- BvA name-only matching: differently named items show as Unbudgeted Expenses
