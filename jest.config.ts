// jest.config.ts
import type { JestConfigWithTsJest } from 'ts-jest';

// secretlint-disable-next-line
const coverage = process.env.CI ? 90 : 20;

// Sync object
const config: JestConfigWithTsJest = {
  preset: 'ts-jest',
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        useESM: true,
      },
    ],
  },
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  extensionsToTreatAsEsm: ['.ts'],
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  testEnvironment: 'node',
  collectCoverageFrom: ['**/*.(t|j)s'],
  coveragePathIgnorePatterns: [
    'src/local.ts',
    '.enum.ts',
    '.dto.ts',
    '.interface.ts'
  ],
  coverageReporters: ['text', 'text-summary', 'clover', 'cobertura'],
  coverageDirectory: '../coverage',
  coverageThreshold: {
    global: {
      branches: coverage,
      functions: coverage,
      lines: coverage,
      statements: coverage,
    },
  },
  reporters: [
    'default',
    [
      'jest-junit',
      {
        suiteName: 'jest tests',
        outputDirectory: './test/',
        outputName: 'junit.xml',
      },
    ],
  ],
};

export default config;