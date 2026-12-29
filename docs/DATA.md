# IncubAI Data Specification

## 1. Synthetic Historical Dataset (`server/src/engines/synthetic.js`)
- **Generator:** Deterministic `mulberry32` PRNG + Box-Muller normal sampler.
- **Default Size:** 800 records (`seed = 42`).
- **Outcome Definition:** Binary `1` if the startup reached sustainable revenue or follow-on funding within 18 months, `0` otherwise.
- **Provenance:** Every record is tagged `source: "synthetic"`, and every trained model carries a `datasetHash` (SHA-256 prefix) and plain-language disclaimer.

## 2. Historical CSV Import Format (`POST /api/historical/import`)
Admins may import real historical records via CSV (up to 1 MB body, 5,000 total records in database).

### Required Columns (or mapped via `mapping`)
| Column | Type | Range / Values |
|---|---|---|
| `teamSize` | integer | `>= 1` |
| `founderExperienceYears` | number | `>= 0` |
| `priorStartups` | integer | `>= 0` |
| `hasTechCofounder` | boolean/01 | `0`, `1`, `true`, `false` |
| `hasPrototype` | boolean/01 | `0`, `1`, `true`, `false` |
| `hasIP` | boolean/01 | `0`, `1`, `true`, `false` |
| `monthlyRevenueINR` | number | `>= 0` |
| `monthlyBurnINR` | number | `>= 0` |
| `cashOnHandINR` | number | `>= 0` |
| `customers` | integer | `>= 0` |
| `monthlyGrowthPct` | number | finite number |
| `marketSizeCroresINR` | number | `>= 0` |
| `outcome` | integer | `0` or `1` |
| `evaluationAverage` | number (optional) | `1` to `5` or blank |

## 3. CSV Formula-Injection Protection
All exported CSV files (`server/src/utils/csv.js`) prefix cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) so spreadsheet applications cannot execute formulas.
