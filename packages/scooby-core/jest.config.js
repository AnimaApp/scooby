/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testPathIgnorePatterns: ["/node_modules/", ".*shared.test.*"],
  // the browser-rendering suites share a 2-CPU CI machine; a slow run passed 120 s and failed main
  testTimeout: 300000,
};
