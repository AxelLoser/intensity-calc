import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '../..');

describe('Project configuration smoke checks', () => {
  it('declares intensity-calc as an ES module under MIT license', () => {
    const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'intensity-calc');
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.license, 'MIT');
  });

  it('defines users, athletes, and target_times tables with RBAC roles in sql/schema.sql', () => {
    const schema = readFileSync(resolve(rootDir, 'sql/schema.sql'), 'utf8');
    assert.match(schema, /CREATE TABLE IF NOT EXISTS users/i);
    assert.match(schema, /ENUM\('admin', 'coach', 'athlete'\)/);
    assert.match(schema, /CREATE TABLE IF NOT EXISTS athletes/i);
    assert.match(schema, /CREATE TABLE IF NOT EXISTS target_times/i);
  });
});
