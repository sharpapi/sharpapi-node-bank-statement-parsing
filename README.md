![SharpAPI GitHub cover](https://sharpapi.com/sharpapi-github-php-bg.jpg "SharpAPI Node.js Client")

# Bank Statement Parsing API for Node.js

[![npm version](https://img.shields.io/npm/v/@sharpapi/sharpapi-node-bank-statement-parsing.svg)](https://www.npmjs.com/package/@sharpapi/sharpapi-node-bank-statement-parsing)
[![License](https://img.shields.io/npm/l/@sharpapi/sharpapi-node-bank-statement-parsing.svg)](LICENSE)

Turn a PDF, scan, photo or CSV bank statement into categorized transactions with a balance check. Powered by [SharpAPI](https://sharpapi.com/).

Learn more about the [Bank Statement Parser API](https://sharpapi.com/en/catalog/ai/accounting-finance/bank-statement-parser) on SharpAPI.com.

## Installation

```bash
npm install @sharpapi/sharpapi-node-bank-statement-parsing
```

Get an API key at [sharpapi.com](https://sharpapi.com/).

## Usage

```javascript
const { SharpApiBankStatementParsingService } = require('@sharpapi/sharpapi-node-bank-statement-parsing');

const service = new SharpApiBankStatementParsingService(process.env.SHARP_API_KEY);

async function main() {
  const statusUrl = await service.parseBankStatement('./statement.pdf', { categories: ['Travel', 'Payroll'] });
  const job = await service.fetchResults(statusUrl);
  if (job.getStatus() !== 'success') {
    throw new Error(`Job ${job.getId()} failed`);
  }
  console.log(job.getResultObject().reconciliation.balanced);
}

main().catch(console.error);
```

## `parseBankStatement(filePath, { categories }?)`

| Parameter | Description |
|---|---|
| `filePath` | Text or scanned PDF, JPG/PNG/TIF, or CSV. Max 20 MB, 50 pages, 10,000 CSV rows. |
| `categories` | Up to 50 of your own, replacing the built-in list (`groceries`, `payroll`, `bank_fees`, `other`, ...). No match gives `null`. |

Returns a status URL. `fetchResults()` polls it for up to 900 s (`service.apiJobStatusPollingWait`).

Result (shortened):

```json
{ "account": { "holder": "Example Ltd", "bank": "Example Bank", "iban": null, "currency": "GBP" }, "text_source": "pdf_text",
  "transactions": [{ "date": "2026-11-03", "description": "Cloud hosting", "amount": -42.1, "category": "software_subscriptions", "category_confidence": 0.94 }],
  "reconciliation": { "balanced": true, "difference": 0, "suspect_pages": [] } }
```

- An unbalanced statement still succeeds with `balanced: false` (`null` when no balances are printed).
- Results are deleted after 7 days; fetching later throws. Store them.

## Errors

API errors throw `SharpApiError` (exported by this package) with `statusCode` and `message`: 402 when your quota is too low (`estimatedWords`, `remainingWords`), 422 for an unsupported file or over 50 pages or categories, 408 when polling times out. `fetchResults()` also resolves failed jobs, so check `job.getStatus()`. Billed: statement + transaction words; failed jobs are free.

## Links

- Endpoint: `POST /finance/parse_bank_statement`
- [Issues](https://github.com/sharpapi/sharpapi-node-bank-statement-parsing/issues) · contact@sharpapi.com
- Related APIs: [Invoice Parsing API](https://sharpapi.com/en/catalog/ai/accounting-finance/invoice-parser) · [Resume/CV Parsing API](https://sharpapi.com/en/catalog/ai/hr-tech/resume-cv-parsing) · [Document Translation API](https://sharpapi.com/en/catalog/ai/content-marketing-automation/document-translator)

## License

MIT, see [LICENSE](LICENSE).
