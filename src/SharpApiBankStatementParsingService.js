const { SharpApiCoreService, SharpApiError } = require('@sharpapi/sharpapi-node-core');
const { name, version } = require('../package.json');

/**
 * Service for parsing bank statements into categorized transactions using SharpAPI.com.
 */
class SharpApiBankStatementParsingService extends SharpApiCoreService {
  /**
   * Creates a new SharpApiBankStatementParsingService instance
   * @param {string} apiKey - Your SharpAPI API key
   * @param {string} [apiBaseUrl='https://sharpapi.com/api/v1'] - API base URL
   */
  constructor(apiKey, apiBaseUrl = 'https://sharpapi.com/api/v1') {
    super(apiKey, apiBaseUrl, `${name}/${version}`);
    // A 50-page scan goes through OCR first and can take several minutes.
    this.apiJobStatusPollingWait = 900;
  }

  /**
   * Uploads a bank statement for parsing.
   *
   * Supported formats: text or scanned PDF, JPG/PNG/TIF, CSV; max 20 MB, 50 pages, CSV max 10,000 rows.
   *
   * @param {string} filePath - Path to the statement.
   * @param {object} [options]
   * @param {string[]} [options.categories] - Up to 50 of your own categories (e.g. your chart of accounts),
   *   replacing the built-in list.
   * @returns {Promise<string>} - The status URL for polling results.
   */
  async parseBankStatement(filePath, { categories } = {}) {
    const data = {};
    // Multipart fields are strings, so the list is sent as JSON.
    if (categories && categories.length > 0) data.categories = JSON.stringify(categories);

    const response = await this.makeRequest('POST', '/finance/parse_bank_statement', data, filePath);
    return this.parseStatusUrl(response);
  }

  /**
   * Polls the job until it finishes. A statement that does not add up still succeeds:
   * check `result.reconciliation.balanced` and `suspect_pages`.
   *
   * @param {string} statusUrl
   * @returns {Promise<import('@sharpapi/sharpapi-node-core').SharpApiJob>}
   * @throws {SharpApiError} When the result was already erased (7 days after the job was created).
   */
  async fetchResults(statusUrl) {
    const job = await super.fetchResults(statusUrl);

    const result = job.getStatus() === 'success' ? job.getResultObject() : null;
    if (result && result.expired) {
      throw new SharpApiError('Bank statement results are deleted after 7 days. Run the job again.', null, result);
    }

    return job;
  }
}

module.exports = { SharpApiBankStatementParsingService };
