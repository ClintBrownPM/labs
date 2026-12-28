# UK Self Assessment Tax Calculator (England & Wales)

A single-file, client-side HTML tool for preparing UK Self Assessment working papers (`SA100`, `SA102`, `SA106`, `SA108`) from local payroll and brokerage PDFs.

- **[Interactive Explainer](https://clintbrownpm.github.io/labs/TaxTools/UK%20Tax%20Calculator%20%E2%80%94%20Explainer%20Video.html)**
- **[Live Tool](https://clintbrownpm.github.io/labs/TaxTools/TaxTools.html)**

---

## Privacy & Local Processing

- **100% client-side:** All PDF parsing and tax calculations execute locally in your browser. No files, payslips, or financial figures are uploaded or transmitted to any server.
- **Portable storage:** Workspace state persists in browser `localStorage` and can be exported as JSON or a self-contained offline `.html` backup.
- **Offline note:** Layout-aware PDF extraction loads `pdf.js` from `cdnjs.cloudflare.com`; a built-in binary stream fallback runs if opened without network access.

---

## Supported Documents

| Source | Document Types |
| :--- | :--- |
| **BDO (Pay Dashboard Ltd.)** | UK monthly payslips (Payments, Deductions, Benefits — excludes cumulative `This Period` / `Year To Date` summaries) and P60 End of Year Certificates |
| **Morgan Stanley / E*TRADE** | Trade Confirmations (legacy E*TRADE and Morgan Stanley Smith Barney batch PDFs), Stock Plan / RSU Release Confirmations, ESPP / Option Confirmations, and Monthly/Quarterly Statements |
| **Manual Entries** | Foreign Income (`SA106`), Pension Contributions (`SA100 TR4`), UK Savings Interest, UK Dividends, and Opening Section 104 Share Pools |

---

## Tax & Calculation Coverage

- **Jurisdiction & Years:** England & Wales published HMRC rates from `2021/22` through `2027/28`, with an inline Tax Year Manager for adding `2028/29+`.
- **Capital Gains (`SA108`):** Implements UK TCGA 1992 share identification rules (Same-Day s.105, 30-Day Bed & Breakfast s.106A, Section 104 GBP pooling, and s.119A FMV equity basis) rather than US FIFO/1099-B figures.
- **FX Conversion:** Defaults to HMRC monthly USD/GBP exchange rates ([UK Trade Tariff](https://www.trade-tariff.service.gov.uk/exchange_rates)) with per-row override and CSV import support.

---

## Reference Data

- [HMRC Self Assessment Tax Return Forms (`SA100`, `SA102`, `SA106`, `SA108`)](https://www.gov.uk/self-assessment-tax-return-forms)
- [UK Trade Tariff Monthly Exchange Rates](https://www.trade-tariff.service.gov.uk/exchange_rates)

---

## Disclaimer

This tool produces estimation working papers for personal use only and does not constitute regulated tax advice. Verify all figures against official HMRC guidance or a qualified UK tax adviser before filing.
