#!/usr/bin/env node
/**
 * URL Checker Script
 *
 * This script checks URLs for availability and reports their HTTP status.
 * It detects broken links, redirects, and other HTTP issues.
 *
 * Features:
 * - Checks standard URLs using HEAD requests
 * - Reports HTTP status codes (2xx, 3xx, 4xx, 5xx)
 * - Tests redirect destinations
 * - Color-coded output for easy identification of issues
 * - Multiple output modes (default, verbose, redirects-only, summary, slack draft)
 */
import http from 'node:http';
import { stdin as input, stdout as output } from 'node:process';
import readline from 'node:readline/promises';
import fetch from 'node-fetch';
import ProgressBar from 'progress';

import {
  findContactByKey,
  findContactForUrl,
  getDownloadContacts,
  updateSlackChannels,
} from '../src/common/downloadContacts.mjs';
import {
  countKnownFalsePositives,
  errorMarker,
  formatSummaryStatusLine,
  getActionableErrorCount,
  getKnownFalsePositiveNote,
  getKnownFalsePositiveNoteForBrokenLink,
  isRedirectTestError,
  STATUS_MARKER,
} from '../src/common/knownFalsePositives.mjs';
import { parseSlackSelection } from '../src/common/parseSlackSelection.mjs';
import { getAllExternalLinks } from '../src/common/urlUtils.mjs';

// ======================================================================
// CONFIGURATION
// ======================================================================

// Command-line arguments processing
const args = process.argv.slice(2);
const verboseMode = args.includes('-v') || args.includes('--verbose');
const helpMode = args.includes('-h') || args.includes('--help');
const redirectsMode = args.includes('-r') || args.includes('--redirects');
const summaryMode = args.includes('--summary');
const slackMode = args.includes('--slack');
const listChannelsMode = args.includes('-l') || args.includes('--list-channels');
const updateChannelIndex = args.indexOf('--update-channel');
const updateChannelMode = updateChannelIndex !== -1;

// Constants
const LINE_LENGTH = 80;
const COLOR = {
  RED: '\x1b[31m',
  GREEN: '\x1b[32m',
  YELLOW: '\x1b[33m',
  RESET: '\x1b[0m',
};

// Rate-limiting configuration
const MAX_CONCURRENT_GLOBAL = 15;
const MAX_CONCURRENT_PER_HOST = 3;
const MAX_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 1500;
const RETRYABLE_STATUSES = new Set([403, 429, 503]);
const INTER_REQUEST_DELAY_MS = 200;
const MAX_REDIRECTS = 20;

const GET_FALLBACK_TIMEOUT_MS = 10000;

const CHECK_LINKS_WAF_HEADERS_ENV = 'CHECK_LINKS_WAF_HEADERS';
const DOCS_REDHAT_ORIGIN = 'https://docs.redhat.com';
const INVALID_WAF_HEADER_WARNING = `${CHECK_LINKS_WAF_HEADERS_ENV} contains an invalid HTTP header name or value; continuing without WAF headers`;

/**
 * Returns true when name and value are safe to pass to node-fetch.
 * @param {string} name
 * @param {string} value
 * @returns {boolean}
 */
function isValidHttpHeader(name, value) {
  try {
    http.validateHeaderName(name);
    http.validateHeaderValue(name, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads optional WAF-allowlist headers from CHECK_LINKS_WAF_HEADERS.
 * @returns {{ headers: Record<string, string>, warning: string|null }}
 */
function loadCheckLinksWafHeaders() {
  const raw = process.env[CHECK_LINKS_WAF_HEADERS_ENV];
  if (!raw) {
    return {
      headers: {},
      warning: `${CHECK_LINKS_WAF_HEADERS_ENV} is not set; docs.redhat.com checks may return 403`,
    };
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        headers: {},
        warning: `${CHECK_LINKS_WAF_HEADERS_ENV} must be a JSON object of HTTP headers`,
      };
    }

    const headers = Object.fromEntries(
      Object.entries(parsed)
        .filter(([, value]) => value != null)
        .map(([key, value]) => [key, String(value)]),
    );

    const hasInvalidHeader = Object.entries(headers).some(
      ([name, value]) => !isValidHttpHeader(name, value),
    );
    if (hasInvalidHeader) {
      return { headers: {}, warning: INVALID_WAF_HEADER_WARNING };
    }

    return { headers, warning: null };
  } catch {
    return {
      headers: {},
      warning: `${CHECK_LINKS_WAF_HEADERS_ENV} is not valid JSON; continuing without WAF headers`,
    };
  }
}

const { headers: WAF_HEADERS, warning: WAF_HEADERS_WARNING } = loadCheckLinksWafHeaders();

/**
 * Returns request headers, including WAF headers only for https://docs.redhat.com.
 * @param {string} url
 * @param {Record<string, string>} [requestHeaders]
 * @returns {Record<string, string>}
 */
function headersForUrl(url, requestHeaders = {}) {
  let wafHeaders = {};
  try {
    if (new URL(url).origin === DOCS_REDHAT_ORIGIN) {
      wafHeaders = WAF_HEADERS;
    }
  } catch {
    wafHeaders = {};
  }

  return { ...wafHeaders, ...requestHeaders };
}

// ======================================================================
// CONCURRENCY CONTROL
// ======================================================================

class Semaphore {
  constructor(max) {
    this.max = max;
    this.current = 0;
    this.queue = [];
  }

  acquire() {
    if (this.current < this.max) {
      this.current += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.queue.push(resolve);
    });
  }

  release() {
    this.current -= 1;
    if (this.queue.length > 0) {
      this.current += 1;
      this.queue.shift()();
    }
  }
}

const globalSemaphore = new Semaphore(MAX_CONCURRENT_GLOBAL);
const hostSemaphores = new Map();

function getHostSemaphore(url) {
  try {
    const { hostname } = new URL(url);
    if (!hostSemaphores.has(hostname)) {
      hostSemaphores.set(hostname, new Semaphore(MAX_CONCURRENT_PER_HOST));
    }
    return hostSemaphores.get(hostname);
  } catch {
    return new Semaphore(MAX_CONCURRENT_PER_HOST);
  }
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// ======================================================================
// HELP INFORMATION
// ======================================================================

/**
 * Displays help information
 */
function displayHelp() {
  console.log(`
URL Checker (check-links.mjs)
=============================

Description:
  This script checks a list of URLs for availability and reports their HTTP status.
  It detects broken links, redirects, and other HTTP issues.

Usage:
  node check-links.mjs [options]

Options:
  -h, --help     Show this help message and exit
  -v, --verbose  Show detailed URL listings for all categories
                 (By default, only error URLs are displayed)
  -r, --redirects Show ONLY redirected URLs with their redirect targets
  --summary      Print summary table and broken links only
  --slack        List real 4xx broken links (false positives excluded),
                 then draft copy/paste Slack messages for selected URLs
  -l, --list-channels
                 Print downloadContacts.json entries (key, name, channels)
  --update-channel <key> <channel(s)>
                 Overwrite slackChannels for <key> and write downloadContacts.json.
                 Quote channels (e.g. "#forum-rosa-eng"). Multiple: "#a,#b"

Environment:
  CHECK_LINKS_WAF_HEADERS
                 Optional JSON object of HTTP headers for docs.redhat.com WAF
                 allowlisting. Sent only to
                 https://docs.redhat.com. Set via GitHub Actions secret or
                 export locally. If unset/invalid, checks still run without
                 those headers.

Output:
  The script categorizes URLs by their HTTP status:
  - Success (200 OK)
  - Redirects (3xx)
  - Client errors (4xx)
  - Server errors (5xx)
  - Other errors (network issues, timeouts, etc.)

  Client errors, server errors, and request errors are always displayed in detail.

HTTP Status Codes:
  The script recognizes and reports on the following HTTP status codes:

  Success (2xx):
    200 - OK (Request succeeded)
    201 - Created (New resource created)
    204 - No Content (Success with no body)

  Redirects (3xx):
    301 - Moved Permanently (Resource at new location)
    302 - Found (Resource temporarily at different URL)
    303 - See Other (Response at another URI)
    307 - Temporary Redirect (Resource temporarily moved)
    308 - Permanent Redirect (Resource permanently moved)

  Client Errors (4xx):
    400 - Bad Request (Client error in request)
    401 - Unauthorized (Authentication required)
    403 - Forbidden (Server refuses authorization)
    404 - Not Found (Resource not found)
    405 - Method Not Allowed (Request method not supported)
    408 - Request Timeout (Server timeout)
    429 - Too Many Requests (Rate limit exceeded)

  Server Errors (5xx):
    500 - Internal Server Error (Server error)
    501 - Not Implemented (Function not supported)
    502 - Bad Gateway (Invalid response from upstream)
    503 - Service Unavailable (Server temporarily unavailable)
    504 - Gateway Timeout (Upstream server timeout)
  `);
}

if (helpMode) {
  displayHelp();
  process.exit(0);
}

/**
 * Prints every downloadContacts.json entry: key, display name, Slack channel(s).
 */
function listDownloadChannels() {
  const contacts = getDownloadContacts();
  const keyWidth = Math.max('KEY'.length, ...contacts.map((entry) => entry.key.length));
  const nameWidth = Math.max(
    'DISPLAY NAME'.length,
    ...contacts.map((entry) => entry.displayName.length),
  );

  console.log(`${'KEY'.padEnd(keyWidth)}  ${'DISPLAY NAME'.padEnd(nameWidth)}  SLACK CHANNEL(S)`);

  contacts.forEach((entry) => {
    const channels = entry.slackChannels.length > 0 ? entry.slackChannels.join(', ') : '(none)';
    console.log(
      `${entry.key.padEnd(keyWidth)}  ${entry.displayName.padEnd(nameWidth)}  ${channels}`,
    );
  });
}

/**
 * Overwrites slackChannels for --update-channel <key> <channel(s)>.
 * @returns {boolean} Whether the update succeeded
 */
function applyChannelUpdate() {
  const key = args[updateChannelIndex + 1];
  const channelsRaw = args[updateChannelIndex + 2];

  if (!key || !channelsRaw || channelsRaw.startsWith('-')) {
    console.error('Usage: node check-links.mjs --update-channel <key> <channel(s)>');
    return false;
  }

  if (!findContactByKey(key)) {
    console.error(`Unknown key "${key}". Valid keys:`);
    getDownloadContacts().forEach((entry) => {
      console.error(`  ${entry.key}`);
    });
    return false;
  }

  const slackChannels = channelsRaw
    .split(',')
    .map((channel) => channel.trim())
    .filter(Boolean);

  if (slackChannels.length === 0) {
    console.error('Error: at least one channel is required. Use "#channel" format.');
    return false;
  }

  const updated = updateSlackChannels(key, slackChannels);

  if (updated.noChange) {
    console.log(
      `${key} slackChannels already set to ${JSON.stringify(updated.slackChannels)}; no file changes.`,
    );
    return true;
  }

  console.log(`Updated ${key} slackChannels to ${JSON.stringify(updated.slackChannels)}`);
  console.log('');
  console.log('This command does not commit, push, or open a PR.');
  console.log('Next steps:');
  console.log('  git diff src/common/downloadContacts.json');
  console.log('  git checkout -b <branch>');
  console.log('  git add src/common/downloadContacts.json && git commit');
  console.log('  # push and open a PR');
  return true;
}

if (listChannelsMode) {
  listDownloadChannels();
  process.exit(0);
}

if (updateChannelMode) {
  const succeeded = applyChannelUpdate();
  process.exit(succeeded ? 0 : 1);
}

// ======================================================================
// UTILITY FUNCTIONS
// ======================================================================

/**
 * Returns a human-readable description for HTTP status codes
 * @param {number} statusCode - The HTTP status code
 * @returns {string} Human-readable description
 */
function getStatusCodeDescription(statusCode) {
  const descriptions = {
    // 2xx - Success
    200: 'OK (Request succeeded)',
    201: 'Created (New resource created)',
    204: 'No Content (Success with no body)',

    // 3xx - Redirects
    301: 'Moved Permanently (Resource at new location)',
    302: 'Found (Resource temporarily at different URL)',
    303: 'See Other (Response at another URI)',
    307: 'Temporary Redirect (Resource temporarily moved)',
    308: 'Permanent Redirect (Resource permanently moved)',

    // 4xx - Client Errors
    400: 'Bad Request (Client error in request)',
    401: 'Unauthorized (Authentication required)',
    403: 'Forbidden (Server refuses authorization)',
    404: 'Not Found (Resource not found)',
    405: 'Method Not Allowed (Request method not supported)',
    408: 'Request Timeout (Server timeout)',
    429: 'Too Many Requests (Rate limit exceeded)',

    // 5xx - Server Errors
    500: 'Internal Server Error (Server error)',
    501: 'Not Implemented (Function not supported)',
    502: 'Bad Gateway (Invalid response from upstream)',
    503: 'Service Unavailable (Server temporarily unavailable)',
    504: 'Gateway Timeout (Upstream server timeout)',
  };

  return descriptions[statusCode] || 'Unknown Status';
}

/**
 * Gets color-coded status text based on HTTP status code
 * @param {number|string} status - The HTTP status code or error message
 * @returns {string} Color-coded status text
 */
function getColorCodedStatus(status) {
  // If status is a string (error message), return in red
  if (typeof status === 'string') {
    return `${COLOR.RED}${status}${COLOR.RESET}`;
  }

  // Color code based on status code range
  if (status >= 200 && status < 300) {
    return `${COLOR.GREEN}${status}${COLOR.RESET}`; // Green for success
  }
  if (status >= 300 && status < 400) {
    return `${COLOR.YELLOW}${status}${COLOR.RESET}`; // Yellow for redirects
  }
  if (status >= 400) {
    return `${COLOR.RED}${status}${COLOR.RESET}`; // Red for client/server errors
  }

  return status.toString(); // Default case
}

/**
 * Prints a section header with a right-aligned count
 * @param {string} title - Section title
 * @param {number} count - Count of items
 */
function printHeader(title, count) {
  const countStr = `${count} URLs`;
  const padding = Math.max(0, LINE_LENGTH - title.length - countStr.length);
  console.log(`\n${title}${' '.repeat(padding)}${countStr}`);
}

/**
 * Creates a color-coded count string
 * @param {number} count - The count to display
 * @param {boolean} useRed - Whether to use red for non-zero values
 * @returns {string} Formatted count string
 */
function formatCount(count, useRed = false) {
  const countStr = count.toString().padStart(6);
  if (useRed && count > 0) {
    return `${COLOR.RED}${countStr}${COLOR.RESET}`;
  }
  return countStr;
}

/**
 * Categorizes URL results into different types
 * @param {Object} results - URL checking results
 * @returns {Object} Categorized results
 */
function categorizeResults(results) {
  const success = [];
  const redirects = [];
  const clientErrors = [];
  const serverErrors = [];
  const errors = [];
  const skipped = [];

  Object.keys(results).forEach((url) => {
    const result = results[url];

    if (result === 'not checked') {
      skipped.push({ url, status: 'skipped' });
    } else if (typeof result === 'number') {
      if (result === 200) {
        success.push({ url, status: result });
      } else if (result >= 300 && result < 400) {
        redirects.push({ url, status: result });
      } else if (result >= 400 && result < 500) {
        clientErrors.push({ url, status: result });
      } else if (result >= 500) {
        serverErrors.push({ url, status: result });
      }
    } else if (typeof result === 'string') {
      if (result.includes('->')) {
        // Handle redirect strings like "301 -> https://example.com"
        const parts = result.split('->');
        const status = parseInt(parts[0].trim(), 10);
        const location = parts[1].trim();
        redirects.push({
          url,
          status,
          redirectUrl: location,
        });
      } else {
        // This is likely an error message
        errors.push({
          url,
          error: true,
          errorMessage: result,
        });
      }
    }
  });

  return { success, redirects, clientErrors, serverErrors, errors, skipped };
}

/**
 * Fetches a URL with HEAD, falling back to GET when HEAD cannot be trusted.
 * A 4xx/5xx HEAD is retried with GET when GET returns a different status
 * (IBM Cloud returns 400 for HEAD and 200 or 308 for GET; some hosts return
 * 404/405 for HEAD only). `options.method === 'GET'` skips HEAD.
 * @param {string} url - The URL to fetch
 * @param {Object} options - Fetch options (e.g., redirect: 'manual', method)
 * @returns {Promise<{ response: Response, method: 'HEAD' | 'GET' }>}
 */
async function fetchWithFallback(url, options = {}) {
  const merged = {
    ...options,
    headers: headersForUrl(url, options.headers),
  };

  if (options.method === 'GET') {
    const response = await fetch(url, { ...merged, method: 'GET' });
    return { response, method: 'GET' };
  }

  try {
    const headResponse = await fetch(url, { ...merged, method: 'HEAD' });
    if (headResponse.status < 400) {
      return { response: headResponse, method: 'HEAD' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GET_FALLBACK_TIMEOUT_MS);
    try {
      const getResponse = await fetch(url, {
        ...merged,
        method: 'GET',
        signal: controller.signal,
      });
      if (getResponse.status !== headResponse.status) {
        return { response: getResponse, method: 'GET' };
      }
    } catch {
      // GET failed or timed out. Keep the HEAD status instead of failing the URL.
    } finally {
      clearTimeout(timer);
    }
    return { response: headResponse, method: 'HEAD' };
  } catch (headError) {
    try {
      const response = await fetch(url, { ...merged, method: 'GET' });
      return { response, method: 'GET' };
    } catch {
      throw headError;
    }
  }
}

/**
 * Wraps fetchWithFallback with per-host rate limiting, global concurrency
 * control, and retry with exponential backoff for transient errors.
 * @param {string} url - The URL to fetch
 * @param {Object} options - Fetch options
 * @returns {Promise<{ response: Response, method: 'HEAD' | 'GET' }>}
 */
async function rateLimitedFetch(url, options = {}) {
  const hostSem = getHostSemaphore(url);
  await globalSemaphore.acquire();
  await hostSem.acquire();
  try {
    let lastResult;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      if (attempt > 0) {
        // eslint-disable-next-line no-await-in-loop -- intentional backoff between retries
        await sleep(RETRY_BACKOFF_MS * attempt);
      }
      // eslint-disable-next-line no-await-in-loop -- each attempt depends on the previous result
      lastResult = await fetchWithFallback(url, options);
      if (!RETRYABLE_STATUSES.has(lastResult.response.status) || attempt === MAX_ATTEMPTS - 1) {
        return lastResult;
      }
    }
    return lastResult;
  } finally {
    await sleep(INTER_REQUEST_DELAY_MS);
    hostSem.release();
    globalSemaphore.release();
  }
}

/**
 * Follows redirects one hop at a time so headersForUrl runs for each URL.
 * WAF headers stay on https://docs.redhat.com and are omitted on any other hop.
 * After a GET fallback, later hops stay on GET. A 303 response also switches to GET.
 * @param {string} url - The first redirect destination
 * @returns {Promise<Response>} The response after redirects are exhausted
 */
async function fetchFinalRedirect(url) {
  let current = url;
  let method = 'HEAD';

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    // eslint-disable-next-line no-await-in-loop -- each hop depends on the previous Location
    const result = await rateLimitedFetch(current, { redirect: 'manual', method });
    const { response } = result;
    const location = response.headers.get('location');
    const isRedirect = response.status >= 300 && response.status < 400 && location;

    if (!isRedirect) {
      return response;
    }
    if (hop === MAX_REDIRECTS) {
      break;
    }
    // 303 switches to GET. Any other redirect keeps the method that produced it,
    // so a HEAD 405 → GET 302 chain does not send HEAD again on the next hop.
    method = response.status === 303 ? 'GET' : result.method;
    current = new URL(location, response.url || current).toString();
  }

  throw new Error(`maximum redirect reached at: ${current}`);
}

/**
 * Tests redirect URLs to check their final status
 * @param {Object} statusByUrl - Status results by URL
 * @returns {Promise<Array>} Results of redirect tests
 */
async function testRedirectUrls(statusByUrl) {
  const redirectItems = [];

  // Identify redirect URLs
  Object.keys(statusByUrl).forEach((url) => {
    const result = statusByUrl[url];
    if (typeof result === 'string' && result.includes('->')) {
      const parts = result.split('->');
      const status = parseInt(parts[0].trim(), 10);
      const redirectUrl = parts[1].trim();
      redirectItems.push({
        originalUrl: url,
        redirectUrl,
        status,
        finalStatus: null,
        error: null,
      });
    }
  });

  if (redirectItems.length === 0) {
    return redirectItems;
  }

  // Test redirect destinations
  if (!summaryMode) {
    console.log('\nTesting redirect destinations...');
  }

  // Create a progress bar for redirect testing
  const testBar = new ProgressBar(':bar :current/:total redirect URLs tested (:percent)', {
    total: redirectItems.length,
    width: 30,
    complete: '█',
    incomplete: '░',
    clear: true,
  });

  // Test each redirect URL with rate limiting
  await Promise.all(
    redirectItems.map(async (item) => {
      try {
        const { status: finalStatus } = await fetchFinalRedirect(item.redirectUrl);
        Object.assign(item, { finalStatus });
      } catch (e) {
        Object.assign(item, { error: e.toString() });
      }
      testBar.tick();
    }),
  );

  return redirectItems;
}

/**
 * Displays a redirect status group
 * @param {string} status - HTTP status code
 * @param {Array} items - Redirect items
 * @param {Object} redirectTestMap - Map of redirect test results
 * @param {boolean} verbose - Whether to show verbose output
 */
function displayRedirectStatusGroup(status, items, redirectTestMap, verbose) {
  const description = getStatusCodeDescription(parseInt(status, 10));
  const statusTitle = `[Status ${status} - ${description}]`;
  const countStr = `${items.length} URLs`;
  const targetColumn = LINE_LENGTH - countStr.length;
  const padding = Math.max(1, targetColumn - statusTitle.length - 3);

  console.log();
  console.log(`${statusTitle} - ${' '.repeat(padding)}${countStr}`);
  console.log();

  // Classify test results
  const successfulTests = [];
  const failedTests = [];

  // Sort items into successful and failed tests
  items.forEach((r) => {
    const testResult = redirectTestMap[r.url];

    if (testResult && testResult.error) {
      failedTests.push({ ...r, testResult });
    } else if (testResult && testResult.finalStatus) {
      const { finalStatus } = testResult;
      if (finalStatus >= 200 && finalStatus < 300) {
        successfulTests.push({ ...r, testResult });
      } else {
        failedTests.push({ ...r, testResult });
      }
    } else {
      // No test result available
      failedTests.push({ ...r, testResult: { error: 'No test result available' } });
    }
  });

  // Always display success and error summaries
  if (successfulTests.length > 0) {
    console.log(
      `  ${COLOR.GREEN}✓ ${successfulTests.length} redirect URLs tested successfully${COLOR.RESET}`,
    );
  }

  if (failedTests.length > 0) {
    console.log(`  ${COLOR.RED}X ${failedTests.length} redirect URLs had errors${COLOR.RESET}`);
    console.log();

    // Display the failed URLs
    failedTests.forEach((r) => {
      const note = getKnownFalsePositiveNoteForBrokenLink(r.url, r.redirectUrl);
      console.log(`  ${errorMarker(note)} [Original URL] ${r.url}`);
      if (r.redirectUrl) {
        console.log(`  [Redirect URL] ${r.redirectUrl}`);

        // Show test result details
        if (r.testResult.error) {
          console.log(
            `  [Redirect URL Test] ${COLOR.RED}${r.testResult.error.substring(0, 60)}${COLOR.RESET}`,
          );
        } else if (r.testResult.finalStatus) {
          let statusText;
          const testStatus = r.testResult.finalStatus;
          if (testStatus >= 300 && testStatus < 400) {
            statusText = `${COLOR.YELLOW}${testStatus}${COLOR.RESET}`;
          } else {
            statusText = `${COLOR.RED}${testStatus}${COLOR.RESET}`;
          }
          console.log(`  [Redirect URL Test] ${statusText}`);
        }
      }
      if (note) {
        console.log(`  ${COLOR.YELLOW}[Note] ${note}${COLOR.RESET}`);
      }
      console.log();
    });
  } else if (successfulTests.length > 0) {
    // Add a line break after successful tests summary if there are no failed tests
    console.log();
  }

  // In verbose mode, also display successful URLs if requested
  if (verbose && successfulTests.length > 0) {
    console.log('  Successful redirect details:');
    console.log();

    successfulTests.forEach((r) => {
      console.log(`  [Original URL] ${r.url}`);
      if (r.redirectUrl) {
        console.log(`  [Redirect URL] ${r.redirectUrl}`);

        // Show test result details
        if (r.testResult.finalStatus) {
          const testStatus = r.testResult.finalStatus;
          // Use getColorCodedStatus to fix "defined but never used" error
          console.log(`  [Redirect URL Test] ${getColorCodedStatus(testStatus)}`);
        }
      }
      console.log();
    });
  }
}

/**
 * Displays redirects only (for redirects mode)
 * @param {Array} redirects - Redirect URLs
 * @param {Object} redirectTestMap - Map of redirect test results
 */
function displayRedirectsOnly(redirects, redirectTestMap) {
  if (redirects.length === 0) {
    console.log('\nNo redirects found');
    return;
  }

  // Group by status code
  const redirectsByStatus = {};
  redirects.forEach((r) => {
    const { status } = r;
    if (!redirectsByStatus[status]) {
      redirectsByStatus[status] = [];
    }
    redirectsByStatus[status].push(r);
  });

  // Sort status codes numerically
  const sortedStatusCodes = Object.keys(redirectsByStatus).sort(
    (a, b) => parseInt(a, 10) - parseInt(b, 10),
  );

  // Print each status group
  sortedStatusCodes.forEach((status) => {
    const items = redirectsByStatus[status];
    displayRedirectStatusGroup(status, items, redirectTestMap, true);
  });
}

/**
 * Displays redirects section with test results
 * @param {Array} redirects - Redirect URLs
 * @param {Object} redirectTestMap - Map of redirect test results
 * @param {boolean} verbose - Whether to show verbose output
 */
function displayRedirectsSection(redirects, redirectTestMap, verbose) {
  printHeader('REDIRECTS:', redirects.length);

  if (redirects.length === 0) {
    console.log('No redirects found');
    return;
  }

  // Group by status code
  const redirectsByStatus = {};
  redirects.forEach((r) => {
    const { status } = r;
    if (!redirectsByStatus[status]) {
      redirectsByStatus[status] = [];
    }
    redirectsByStatus[status].push(r);
  });

  // Sort status codes numerically
  const sortedStatusCodes = Object.keys(redirectsByStatus).sort(
    (a, b) => parseInt(a, 10) - parseInt(b, 10),
  );

  // Print each status group
  sortedStatusCodes.forEach((status) => {
    const items = redirectsByStatus[status];
    displayRedirectStatusGroup(status, items, redirectTestMap, verbose);
  });
}

/**
 * Displays error section (client or server errors)
 * @param {string} title - Section title
 * @param {Array} errorItems - Error items
 */
function displayErrorSection(title, errorItems) {
  printHeader(title, errorItems.length);

  if (errorItems.length === 0) {
    console.log(`No ${title.toLowerCase().replace(':', '')} found`);
    return;
  }

  // Group by status code
  const errorsByStatus = {};
  errorItems.forEach((r) => {
    const { status } = r;
    if (!errorsByStatus[status]) {
      errorsByStatus[status] = [];
    }
    errorsByStatus[status].push(r);
  });

  // Sort status codes numerically
  const sortedStatusCodes = Object.keys(errorsByStatus).sort(
    (a, b) => parseInt(a, 10) - parseInt(b, 10),
  );

  // Print each status group
  sortedStatusCodes.forEach((status) => {
    const items = errorsByStatus[status];
    const statusInt = parseInt(status, 10);
    const description = getStatusCodeDescription(statusInt);
    const plainTitle = `[Status ${status} - ${description}]`;
    const statusTitle = `[Status ${COLOR.RED}${status}${COLOR.RESET} - ${description}]`;
    const countStr = `${items.length} URLs`;
    const targetColumn = LINE_LENGTH - countStr.length;
    const padding = Math.max(1, targetColumn - plainTitle.length - 3);

    console.log();
    console.log(`${statusTitle} - ${' '.repeat(padding)}${countStr}`);

    if (RETRYABLE_STATUSES.has(statusInt)) {
      console.log(
        `  ${COLOR.YELLOW}(${MAX_ATTEMPTS} attempts were made; may be transient — re-run to confirm)${COLOR.RESET}`,
      );
    }
    console.log();

    if (items.length > 0) {
      items.forEach((r) => {
        const note = getKnownFalsePositiveNote(r.url);
        console.log(`  ${errorMarker(note)} [Original URL] ${r.url}`);
        if (note) {
          console.log(`  ${COLOR.YELLOW}[Note] ${note}${COLOR.RESET}`);
        }
        console.log();
      });
    }
  });
}

/**
 * Displays request error section
 * @param {Array} errors - Error items
 */
function displayRequestErrorsSection(errors) {
  printHeader('REQUEST ERRORS:', errors.length);

  if (errors.length === 0) {
    console.log('No request errors found');
    return;
  }

  // Group errors by first word of error message (rough error type)
  const errorsByType = {};
  errors.forEach((r) => {
    const errorType = r.errorMessage.split(' ')[0].replace(':', '');
    if (!errorsByType[errorType]) {
      errorsByType[errorType] = [];
    }
    errorsByType[errorType].push(r);
  });

  // Print each error type group
  Object.entries(errorsByType).forEach(([errorType, items]) => {
    const typeTitle = `[${errorType}]`;
    const countStr = `${items.length} URLs`;
    const targetColumn = LINE_LENGTH - countStr.length;
    const padding = Math.max(1, targetColumn - typeTitle.length - 3);

    console.log();
    console.log(`${typeTitle} - ${' '.repeat(padding)}${countStr}`);
    console.log();

    if (items.length > 0) {
      items.forEach((r) => {
        const note = getKnownFalsePositiveNote(r.url);
        console.log(`  ${errorMarker(note)} [Original URL] ${r.url}`);
        console.log(`  [Error] ${r.errorMessage}`);
        if (note) {
          console.log(`  ${COLOR.YELLOW}[Note] ${note}${COLOR.RESET}`);
        }
        console.log();
      });
    }
  });
}

/**
 * Displays skipped URLs section
 * @param {Array} skipped - Skipped items
 * @param {boolean} verbose - Whether to show verbose output
 */
function displaySkippedSection(skipped, verbose) {
  printHeader('SKIPPED:', skipped.length);

  if (skipped.length === 0) {
    console.log('No URLs were skipped');
    return;
  }

  if (verbose) {
    skipped.forEach((r) => {
      console.log(`  [Original URL] ${r.url}`);
      console.log();
    });
  } else {
    console.log('URLs that were skipped (e.g., mailto: links)');
  }
}

/**
 * Displays grand total of URLs
 * @param {number} grandTotal - Total URLs
 */
function displayGrandTotal(grandTotal) {
  console.log(`\n${'-'.repeat(LINE_LENGTH)}`);
  const grandTotalTitle = 'Total URLs checked:';
  const grandCountStr = `${grandTotal} URLs`;
  const grandPadding = Math.max(0, LINE_LENGTH - grandTotalTitle.length - grandCountStr.length);
  console.log(`${grandTotalTitle}${' '.repeat(grandPadding)}${grandCountStr}`);
  console.log('-'.repeat(LINE_LENGTH));
}

/**
 * Displays usage notes
 * @param {boolean} verbose - Whether in verbose mode
 */
function displayUsageNotes(verbose) {
  if (!verbose) {
    console.log(
      '\nNote: Run with -v or --verbose to see URLs for successful requests and redirects',
    );
    console.log('      Run with -r or --redirects to see ONLY redirected URLs with targets');
    console.log('      Run with --slack to draft Slack messages for broken download links');
    console.log('      Run with -h or --help for more information');
  } else {
    console.log('\nNote: Run with -r or --redirects to see ONLY redirected URLs with targets');
    console.log('      Run with --slack to draft Slack messages for broken download links');
    console.log('      Run with -h or --help for more information');
  }
}

const SUMMARY_MAX_BROKEN_LINK_ENTRIES = 12;
const SUMMARY_MAX_REPORT_LENGTH = 2800;

/**
 * Formats a count for plain text output (no ANSI).
 * @param {number} count - The count to display
 * @returns {string} Formatted count string
 */
function formatPlainCount(count) {
  return count.toString().padStart(6);
}

/**
 * Prefixes a broken-link entry with 🟡/🔴 and appends the false positive reason when present.
 * @param {'simple'|'redirect'} kind
 * @param {string[]} lines - Body lines; first line is the URL (no indent)
 * @param {string|null} note - Known false positive reason
 * @returns {{ kind: 'simple'|'redirect', text: string }}
 */
function formatBrokenLinkEntry(kind, lines, note) {
  const [first, ...rest] = lines;
  const markedLines = [`  ${errorMarker(note)} ${first}`, ...rest];
  if (note) {
    markedLines.push(`     ${note}`);
  }
  return { kind, text: markedLines.join('\n') };
}

/**
 * Formats a list of broken links for the Slack summary.
 * @param {Object} categories - Categorized results
 * @param {Array} testedRedirects - Results of redirect testing
 * @param {number} [maxBrokenEntries] - Maximum broken links to include
 * @returns {string} Broken links section, or empty string if none
 */
function formatBrokenLinksList(
  categories,
  testedRedirects,
  maxBrokenEntries = SUMMARY_MAX_BROKEN_LINK_ENTRIES,
) {
  const { clientErrors, serverErrors, errors } = categories;
  /** @type {Array<{ kind: 'simple' | 'redirect', text: string }>} */
  const entries = [];

  clientErrors.forEach(({ url, status }) => {
    entries.push(
      formatBrokenLinkEntry('simple', [`${url} (${status})`], getKnownFalsePositiveNote(url)),
    );
  });

  serverErrors.forEach(({ url, status }) => {
    entries.push(
      formatBrokenLinkEntry('simple', [`${url} (${status})`], getKnownFalsePositiveNote(url)),
    );
  });

  errors.forEach(({ url, errorMessage }) => {
    const shortError = errorMessage.length > 80 ? `${errorMessage.slice(0, 77)}...` : errorMessage;
    entries.push(
      formatBrokenLinkEntry('simple', [`${url} (${shortError})`], getKnownFalsePositiveNote(url)),
    );
  });

  testedRedirects.forEach((item) => {
    if (!isRedirectTestError(item)) {
      return;
    }

    const note = getKnownFalsePositiveNoteForBrokenLink(item.originalUrl, item.redirectUrl);

    if (item.error) {
      const shortError = item.error.length > 60 ? `${item.error.slice(0, 57)}...` : item.error;
      entries.push(
        formatBrokenLinkEntry(
          'redirect',
          [item.originalUrl, `  -> ${item.redirectUrl}`, `  (redirect error: ${shortError})`],
          note,
        ),
      );
    } else {
      entries.push(
        formatBrokenLinkEntry(
          'redirect',
          [item.originalUrl, `  -> ${item.redirectUrl} (${item.finalStatus})`],
          note,
        ),
      );
    }
  });

  if (entries.length === 0) {
    return '';
  }

  const shown = entries.slice(0, maxBrokenEntries);
  const omitted = entries.length - shown.length;

  const sections = [];
  shown.forEach((entry, index) => {
    if (index > 0 && entry.kind === 'redirect') {
      sections.push('');
    }
    sections.push(entry.text);
  });

  if (omitted > 0) {
    sections.push('');
    sections.push(`  ... and ${omitted} more broken link${omitted === 1 ? '' : 's'}`);
  }

  return ['', 'Broken links:', ...sections].join('\n');
}

/**
 * Formats the summary table as a string.
 * @param {Object} categories - Categorized results
 * @param {number} totalChecked - Total checked URLs
 * @param {number} redirectErrorCount - Count of redirect errors
 * @param {Object} [options] - Formatting options
 * @param {boolean} [options.plain] - Omit ANSI color codes from counts
 * @param {boolean} [options.includeBrokenLinks] - Append broken link URLs when any exist
 * @param {Array} [options.testedRedirects] - Redirect test results for counts and broken link list
 * @param {number} [options.maxBrokenEntries] - Maximum broken links to include in Slack output
 * @returns {string} Summary report text
 */
function formatSummaryReport(categories, totalChecked, redirectErrorCount, options = {}) {
  const {
    plain = false,
    includeBrokenLinks = false,
    testedRedirects = [],
    maxBrokenEntries = SUMMARY_MAX_BROKEN_LINK_ENTRIES,
  } = options;
  const count = plain
    ? (value) => formatPlainCount(value)
    : (value, useRed = false) => formatCount(value, useRed);

  const { success, redirects, clientErrors, serverErrors, errors, skipped } = categories;
  const totalErrors =
    redirectErrorCount + clientErrors.length + serverErrors.length + errors.length;
  const knownFalsePositives = countKnownFalsePositives(categories, testedRedirects);
  const actionableErrors = getActionableErrorCount(totalErrors, knownFalsePositives);
  const statusLine = formatSummaryStatusLine(knownFalsePositives, actionableErrors);

  const lines = [
    statusLine,
    '',
    'Category                           Count',
    '---------------------------------- ------',
    `Total URLs skipped                ${count(skipped.length)}`,
    `Success                           ${count(success.length)}`,
    `Redirects                         ${count(redirects.length)}`,
    `Redirects errors                  ${count(redirectErrorCount, true)}`,
    `Client errors (4xx)               ${count(clientErrors.length, true)}`,
    `Server errors (5xx)               ${count(serverErrors.length, true)}`,
    `Request errors                    ${count(errors.length, true)}`,
    '---------------------------------- ------',
    `Total URLs checked                ${count(totalChecked)}`,
    `Total errors                      ${count(totalErrors, true)}`,
    `Known false positives             ${count(knownFalsePositives)}  ${STATUS_MARKER.knownFalsePositive}`,
    `Actionable errors                 ${count(actionableErrors, true)}  ${STATUS_MARKER.actionable}`,
  ];

  if (includeBrokenLinks && totalErrors > 0) {
    const brokenLinks = formatBrokenLinksList(categories, testedRedirects, maxBrokenEntries);
    if (brokenLinks) {
      lines.push(brokenLinks);
    }
  }

  return lines.join('\n');
}

/**
 * Builds --summary output (summary table + broken links), reducing entries if needed for size limits.
 * @param {Object} categories - Categorized results
 * @param {number} totalChecked - Total checked URLs
 * @param {number} redirectErrorCount - Count of redirect errors
 * @param {Array} testedRedirects - Redirect test results
 * @returns {string} Plain-text summary report
 */
function buildSummaryReport(categories, totalChecked, redirectErrorCount, testedRedirects) {
  let maxBrokenEntries = SUMMARY_MAX_BROKEN_LINK_ENTRIES;

  while (maxBrokenEntries >= 0) {
    const report = formatSummaryReport(categories, totalChecked, redirectErrorCount, {
      plain: true,
      includeBrokenLinks: maxBrokenEntries > 0,
      testedRedirects,
      maxBrokenEntries,
    });

    if (report.length <= SUMMARY_MAX_REPORT_LENGTH || maxBrokenEntries === 0) {
      return report;
    }

    maxBrokenEntries -= 1;
  }

  return formatSummaryReport(categories, totalChecked, redirectErrorCount, {
    plain: true,
    includeBrokenLinks: false,
    testedRedirects,
  });
}

/**
 * Displays the summary table of results
 * @param {Object} categories - Categorized results
 * @param {number} totalChecked - Total checked URLs
 * @param {number} redirectErrorCount - Count of redirect errors
 * @param {Array} testedRedirects - Redirect test results (needed to classify redirect false positives)
 */
function displaySummaryTable(categories, totalChecked, redirectErrorCount, testedRedirects) {
  const summary = formatSummaryReport(categories, totalChecked, redirectErrorCount, {
    testedRedirects,
  });

  console.log('\nURL CHECK RESULTS');
  console.log(summary);
}

/**
 * Displays the success section
 * @param {Array} success - Successful URLs
 * @param {boolean} verbose - Whether to show verbose output
 */
function displaySuccessSection(success, verbose) {
  printHeader('SUCCESS:', success.length);

  if (success.length > 0) {
    console.log(`All these URLs returned status code 200 (OK)`);
    if (verbose) {
      success.forEach((r) => {
        console.log(`  [Original URL] ${r.url}`);
        console.log();
      });
    }
  } else {
    console.log('No successful URLs found');
  }
}

/**
 * Displays results of URL checking
 * @param {Object} results - URL checking results
 * @param {Array} testedRedirects - Results of redirect testing
 * @param {boolean} verbose - Whether to show verbose output
 * @param {boolean} redirectsMode - Whether to only show redirects
 */
function displayResults(results, testedRedirects, verbose = false, redirectsMode = false) {
  // Create lookup map for redirect test results
  const redirectTestMap = {};
  testedRedirects.forEach((item) => {
    redirectTestMap[item.originalUrl] = item;
  });

  // Categorize results
  const categories = categorizeResults(results);
  const { success, redirects, clientErrors, serverErrors, errors, skipped } = categories;

  // In redirects mode, only show redirect information
  if (redirectsMode) {
    displayRedirectsOnly(redirects, redirectTestMap);
    return;
  }

  // Calculate totals
  const totalChecked =
    success.length + redirects.length + clientErrors.length + serverErrors.length + errors.length;
  const grandTotal = totalChecked + skipped.length;

  const redirectErrorCount = testedRedirects.filter(isRedirectTestError).length;

  // In --summary mode, print only the summary table and broken links
  if (summaryMode) {
    console.log('\nURL CHECK RESULTS');
    console.log(buildSummaryReport(categories, totalChecked, redirectErrorCount, testedRedirects));
    return;
  }

  // Display summary table
  displaySummaryTable(categories, totalChecked, redirectErrorCount, testedRedirects);

  // Display detailed sections
  displaySuccessSection(success, verbose);
  displayRedirectsSection(redirects, redirectTestMap, verbose);
  displayErrorSection('CLIENT ERRORS (4xx):', clientErrors);
  displayErrorSection('SERVER ERRORS (5xx):', serverErrors);
  displayRequestErrorsSection(errors);
  displaySkippedSection(skipped, verbose);

  // Display grand total
  displayGrandTotal(grandTotal);

  // Display usage notes
  displayUsageNotes(verbose);
}

/**
 * 4xx errors + failed redirects that are not known false positives
 * @param {Object} categories - Categorized results
 * @param {Array} testedRedirects - Results of testRedirectUrls
 * @returns {Array<{url: string, status: number|string}>}
 */
function getSlackDraftCandidates(categories, testedRedirects) {
  // Direct 4xx errors
  const directErrors = categories.clientErrors.filter(({ url }) => !getKnownFalsePositiveNote(url));

  // Failed redirects
  const failedRedirects = testedRedirects
    .filter((item) => {
      const isBroken =
        item.error || (item.finalStatus && item.finalStatus >= 400 && item.finalStatus < 500);
      // Skip false positives on redirect URL
      return (
        isBroken &&
        !getKnownFalsePositiveNote(item.originalUrl) &&
        !getKnownFalsePositiveNote(item.redirectUrl)
      );
    })
    .map((item) => ({
      url: item.originalUrl,
      redirectUrl: item.redirectUrl,
      status: item.error ? `redirect error` : `${item.status} → ${item.finalStatus}`,
    }));

  return [...directErrors, ...failedRedirects];
}

/**
 * @param {number} count
 * @returns {Promise<number[]>}
 */
async function promptSlackSelection(count) {
  if (!input.isTTY) {
    console.log('\nNo TTY detected; skipping Slack draft selection.');
    return [];
  }

  const rl = readline.createInterface({ input, output });
  const prompt =
    'Select which to draft a Slack message for (e.g. "1,2" or "all"), Enter to skip:\n> ';
  try {
    let parsed;
    do {
      // eslint-disable-next-line no-await-in-loop -- re-prompt until selection is valid or skipped
      const answer = await rl.question(prompt);
      parsed = parseSlackSelection(answer, count);
      if (parsed.status === 'invalid') {
        console.log(`  ${parsed.message}`);
      }
    } while (parsed.status === 'invalid');
    return parsed.status === 'skip' ? [] : parsed.indices;
  } finally {
    rl.close();
  }
}

/**
 * Prints a copy/paste Slack draft, or a fallback notice when unmapped/deprecated.
 * @param {number} displayNumber
 * @param {{url: string, status: number}} item
 * @param {Object|null} contact
 */
function printSlackDraft(displayNumber, item, contact) {
  if (!contact) {
    console.log(`\n[${displayNumber}] ${item.url}`);
    console.log('  no owner mapped');
    return;
  }

  if (contact.deprecated || contact.slackChannels.length === 0) {
    console.log(`\n[${displayNumber}] ${item.url}`);
    console.log('  no active owner (deprecated)');
    return;
  }

  const divider = '─'.repeat(LINE_LENGTH);
  const channels = contact.slackChannels.join(', ');
  console.log(`\n${divider}`);
  console.log(`[${displayNumber}] Post to: ${channels}   (${contact.displayName})`);
  console.log(divider);
  console.log('Hey team 👋 — our weekly link checker found a broken');
  console.log('download link served by OCM UI (console.redhat.com/openshift).');
  console.log(`Broken URL (${item.status}):`);
  console.log(item.url);
  if (item.redirectUrl) {
    console.log(`  ↳ redirects to: ${item.redirectUrl}`);
  }
  console.log(divider);
  console.log(
    `Wrong channel? Execute: node check-links.mjs --update-channel ${contact.key} "#new-channel"`,
  );
}

/**
 * --slack flow: numbered 4xx list → user selection → Slack drafts (never posts).
 * @param {Object} categories
 * @param {Array} testedRedirects
 */
async function runSlackDraftFlow(categories, testedRedirects = []) {
  const broken = getSlackDraftCandidates(categories, testedRedirects);

  console.log('\nBroken links (4xx, false positives excluded):');
  if (broken.length === 0) {
    console.log('  None');
    return;
  }

  broken.forEach((item, index) => {
    console.log(`  [${index + 1}] ${item.status}  ${item.url}`);
  });
  console.log('');

  const selected = await promptSlackSelection(broken.length);
  if (selected.length === 0) {
    return;
  }

  const contacts = getDownloadContacts();
  selected.forEach((index) => {
    const item = broken[index];
    printSlackDraft(index + 1, item, findContactForUrl(item.url, contacts));
  });
}

// ======================================================================
// URL PROCESSING FUNCTIONS
// ======================================================================

/**
 * Processes URLs and tests redirects
 */
async function main() {
  if (WAF_HEADERS_WARNING) {
    console.warn(`${COLOR.YELLOW}${WAF_HEADERS_WARNING}${COLOR.RESET}`);
  }

  if (!summaryMode) {
    console.log('Checking URLs...');
  }

  // Get URLs to check
  const urls = await getAllExternalLinks();
  if (!summaryMode) {
    console.log(`Found ${urls.length} URLs to check`);
  }

  // Create a progress bar
  const bar = new ProgressBar(':bar :current/:total URLs checked (:percent)', {
    total: urls.length,
    width: 30,
    complete: '█',
    incomplete: '░',
    clear: true,
  });

  // Results object
  const statusByUrl = {};

  // Process all URLs with rate limiting
  await Promise.all(
    urls.map(async (url) => {
      if (url.startsWith('mailto:')) {
        statusByUrl[url] = 'not checked';
      } else {
        try {
          const { response } = await rateLimitedFetch(url, { redirect: 'manual' });
          if (response.status === 200) {
            statusByUrl[url] = 200;
          } else {
            statusByUrl[url] = response.status;
            if (response.status >= 300 && response.status < 400) {
              const locationURL = new URL(response.headers.get('location'), response.url);
              statusByUrl[url] = `${response.status} ->\t${locationURL}`;
            }
          }
        } catch (e) {
          statusByUrl[url] = e.toString();
        }
      }
      bar.tick();
    }),
  );

  // Gather redirect URLs for testing
  const redirectItems = await testRedirectUrls(statusByUrl);

  if (slackMode) {
    await runSlackDraftFlow(categorizeResults(statusByUrl), redirectItems);
    return;
  }

  // Display the results
  displayResults(statusByUrl, redirectItems, verboseMode, redirectsMode);
}

// ======================================================================
// SCRIPT EXECUTION
// ======================================================================

// Run the main function and handle errors
main()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error running script:', error);
    process.exit(1);
  });
