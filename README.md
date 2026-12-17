# US Healthcare Providers & Clinics Lead Gen (CMS NPI — MCP Ready)

Extract verified **US doctors, medical practices, clinics, dentists, pharmacies, and hospitals** directly from the official **CMS NPPES NPI Registry API v2.1** — including NPI number, provider/organization name, primary specialty, phone, fax, street address, state, authorized official, and direct registry link.

Fast, keyless, zero-proxy, and **MCP-ready** for HealthTech B2B sales, medical device outbound, healthcare recruiting, and AI agents.

## Why use this Actor?

- **Official US Federal Registry**: Queries `npiregistry.cms.hhs.gov` directly with structured JSON responses and zero proxy overhead.
- **Targeted B2B Lead Gen**: Filter by `taxonomyDescription` (specialty), `enumerationType` (`NPI-1` individuals vs `NPI-2` clinics/hospitals), `organizationName`, `state`, `city`, or `postalCode`.
- **Clean, CRM-Ready Records**: Normalized provider names, primary taxonomy specialty, practice phone/fax, location, and authorized clinic decision-maker when available.
- **MCP & Automation Ready**: Connect directly to Claude, ChatGPT (`https://mcp.apify.com`), Clay, n8n, Make, or Zapier.

## Input Parameters

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `taxonomyDescription` | string | `"Cardiology"` | Medical specialty / taxonomy keyword (e.g., `Dentist`, `Dermatology`, `Internal Medicine`) |
| `organizationName` | string | `""` | Optional clinic/hospital name (supports trailing `*` wildcard) |
| `firstName` | string | `""` | Optional individual provider first name |
| `lastName` | string | `""` | Optional individual provider last name |
| `enumerationType` | string | `ALL` | `ALL`, `NPI-1` (Individuals), or `NPI-2` (Organizations / Clinics) |
| `state` | string | `"CA"` | Optional 2-letter US state code (`CA`, `NY`, `TX`, `FL`) |
| `city` | string | `""` | Optional US city name |
| `postalCode` | string | `""` | Optional 5-digit US ZIP code |
| `maxItems` | integer | `50` | Maximum provider records to extract (`1` to `1200`) |

## Sample Output

```json
{
  "npi": "1982227625",
  "providerName": "TARIQ AL-SALEH",
  "entityType": "Individual",
  "specialty": "Pharmacist, Cardiology",
  "phone": "786-445-2814",
  "location": "El Cajon, CA",
  "state": "CA",
  "status": "Active",
  "registryUrl": "https://npiregistry.cms.hhs.gov/provider-view/1982227625",
  "credential": "BCCP, APH, RPh, PACS",
  "taxonomyCode": "1835C0207X",
  "scrapedAt": "2026-12-17T08:30:00.000Z"
}
```

## Pricing & Data Source

Uses **Pay-Per-Event (PPE)** billing so you only pay for the exact provider records delivered (`apify-default-dataset-item`). Data is retrieved live from the public US **CMS NPPES NPI Registry API v2.1**. This Actor is an independent tool and is not affiliated with CMS or HHS.
