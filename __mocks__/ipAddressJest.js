/* eslint-disable no-undef, @typescript-eslint/no-require-imports -- CJS Jest shim */
/**
 * Jest/babel interop shim for `ip-address`.
 *
 * `ip-address` sets `__esModule: true` but does not provide a `default` export.
 * When babel-jest transforms ESM packages such as `ip-cidr` that use
 * `import ipAddress from 'ip-address'`, the compiled code reads `.default`,
 * which is undefined without this shim.
 *
 * Requires the real package by path so Jest's `moduleNameMapper` for
 * `^ip-address$` does not recurse into this file.
 */
const actual = require('../node_modules/ip-address/dist/ip-address.js');

module.exports = {
  __esModule: true,
  default: actual,
  Address4: actual.Address4,
  Address6: actual.Address6,
  AddressError: actual.AddressError,
  v6: actual.v6,
};
