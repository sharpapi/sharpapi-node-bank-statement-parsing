const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');
const { SharpApiError } = require('@sharpapi/sharpapi-node-core');
const { SharpApiBankStatementParsingService } = require('../src');
const { version } = require('../package.json');

jest.mock('axios');

const STATUS_URL = 'https://sharpapi.com/api/v1/job/status/123';
const statement = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bank-statement-')), 'statement.csv');
fs.writeFileSync(statement, 'Date,Description,Amount\n2026-11-02,Coffee,-3.50\n');

function createService() {
  const service = new SharpApiBankStatementParsingService('test-api-key');
  service.throttleRequests = false;
  return service;
}

function httpError(status, data) {
  return Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data, headers: {} } });
}

function statusResponse(status, result = null) {
  return { headers: {}, data: { data: { id: '123', attributes: { type: 'finance_parse_bank_statement', status, result } } } };
}

afterEach(() => jest.restoreAllMocks());

describe('parseBankStatement', () => {
  test('uploads the file and returns the status URL', async () => {
    const service = createService();
    const makeRequest = jest.spyOn(service, 'makeRequest').mockResolvedValue({ data: { status_url: STATUS_URL } });

    await expect(service.parseBankStatement(statement)).resolves.toBe(STATUS_URL);

    expect(makeRequest).toHaveBeenCalledWith('POST', '/finance/parse_bank_statement', {}, statement);
  });

  test('sends custom categories as a JSON string', async () => {
    const service = createService();
    const makeRequest = jest.spyOn(service, 'makeRequest').mockResolvedValue({ data: { status_url: STATUS_URL } });

    await service.parseBankStatement(statement, { categories: ['Office supplies', 'Travel'] });

    expect(makeRequest).toHaveBeenCalledWith('POST', '/finance/parse_bank_statement', { categories: '["Office supplies","Travel"]' }, statement);
  });

  test('a 402 for insufficient quota carries the word counts', async () => {
    axios.post.mockRejectedValueOnce(httpError(402, {
      message: 'Parsing this statement needs about 4000 words, but only 500 words are left.',
      reason: 'insufficient_quota',
      estimated_words: 4000,
      remaining_words: 500,
    }));

    const error = await createService().parseBankStatement(statement).catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.statusCode).toBe(402);
    expect(error.estimatedWords).toBe(4000);
    expect(error.remainingWords).toBe(500);
  });

  test('a 422 carries the API message', async () => {
    axios.post.mockRejectedValueOnce(httpError(422, { message: 'The CSV file has no rows.' }));

    const error = await createService().parseBankStatement(statement).catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.statusCode).toBe(422);
    expect(error.message).toBe('The CSV file has no rows.');
  });
});

describe('fetchResults', () => {
  test('waits up to 900 seconds by default', () => {
    expect(createService().apiJobStatusPollingWait).toBe(900);
  });

  test('a statement that does not add up still succeeds', async () => {
    const result = { transactions: [], reconciliation: { balanced: false, difference: 12.5, suspect_pages: [2] } };
    axios.get.mockResolvedValueOnce(statusResponse('success', JSON.stringify(result)));

    const job = await createService().fetchResults(STATUS_URL);

    expect(job.getStatus()).toBe('success');
    expect(job.getResultObject().reconciliation).toEqual({ balanced: false, difference: 12.5, suspect_pages: [2] });
  });

  test('a failed job resolves with status failed', async () => {
    axios.get.mockResolvedValueOnce(statusResponse('failed'));

    const job = await createService().fetchResults(STATUS_URL);

    expect(job.getStatus()).toBe('failed');
  });

  test('an expired result throws instead of returning an empty result', async () => {
    const expired = { expired: true, message: 'This result was deleted after the retention period of this endpoint.' };
    axios.get.mockResolvedValueOnce(statusResponse('success', JSON.stringify(expired)));

    const error = await createService().fetchResults(STATUS_URL).catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.message).toBe('Bank statement results are deleted after 7 days. Run the job again.');
    expect(error.details).toEqual(expired);
  });

  test('sends the package version in the User-Agent', () => {
    expect(createService().userAgent).toBe(`@sharpapi/sharpapi-node-bank-statement-parsing/${version}`);
  });
});
