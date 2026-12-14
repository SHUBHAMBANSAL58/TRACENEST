import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diffRegulationVersions,
  evaluateCyberSupportStatus,
  evaluateObligationStatus,
  parseSbomJson,
} from './apex';

test('parseSbomJson parses CycloneDX 1.5 JSON with components, licenses, purls, and dependencies', () => {
  const sample = JSON.stringify({
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    metadata: {
      component: { name: 'AeroPure-Firmware', version: '2.4.1' },
    },
    components: [
      {
        'bom-ref': 'pkg-mbedtls',
        name: 'mbedtls',
        version: '3.5.1',
        purl: 'pkg:generic/mbedtls@3.5.1',
        licenses: [{ license: { id: 'Apache-2.0' } }],
        supplier: { name: 'Trusted Firmware' },
      },
      {
        'bom-ref': 'pkg-lwip',
        name: 'lwip',
        version: '2.2.0',
        licenses: [{ license: { id: 'BSD-3-Clause' } }],
      },
    ],
    dependencies: [{ ref: 'pkg-mbedtls', dependsOn: ['pkg-lwip'] }],
  });

  const parsed = parseSbomJson(sample);
  assert.equal(parsed.format, 'cyclonedx_json');
  assert.equal(parsed.title, 'AeroPure-Firmware 2.4.1 (CycloneDX 1.5)');
  assert.equal(parsed.components.length, 2);
  assert.equal(parsed.components[0].license, 'Apache-2.0');
  assert.equal(parsed.components[0].purl, 'pkg:generic/mbedtls@3.5.1');
  assert.equal(parsed.components[0].supplier, 'Trusted Firmware');
  assert.deepEqual(parsed.dependencies, [{ ref: 'pkg-mbedtls', dependsOn: ['pkg-lwip'] }]);
});

test('parseSbomJson parses SPDX 2.3 JSON packages and relationships', () => {
  const sample = JSON.stringify({
    spdxVersion: 'SPDX-2.3',
    name: 'SmartHub-Gateway-SBOM',
    packages: [
      {
        SPDXID: 'SPDXRef-openssl',
        name: 'openssl',
        versionInfo: '3.0.13',
        licenseConcluded: 'Apache-2.0',
        supplier: 'Organization: OpenSSL Foundation',
        externalRefs: [
          {
            referenceCategory: 'PACKAGE-MANAGER',
            referenceType: 'purl',
            referenceLocator: 'pkg:generic/openssl@3.0.13',
          },
        ],
      },
      {
        SPDXID: 'SPDXRef-zlib',
        name: 'zlib',
        versionInfo: '1.3.1',
        licenseDeclared: 'Zlib',
        supplier: 'NOASSERTION',
      },
    ],
    relationships: [
      {
        spdxElementId: 'SPDXRef-openssl',
        relationshipType: 'DEPENDS_ON',
        relatedSpdxElement: 'SPDXRef-zlib',
      },
    ],
  });

  const parsed = parseSbomJson(sample);
  assert.equal(parsed.format, 'spdx_json');
  assert.equal(parsed.title, 'SmartHub-Gateway-SBOM (SPDX-2.3)');
  assert.equal(parsed.components.length, 2);
  assert.equal(parsed.components[0].supplier, 'OpenSSL Foundation');
  assert.equal(parsed.components[1].supplier, undefined);
  assert.deepEqual(parsed.dependencies, [{ ref: 'SPDXRef-openssl', dependsOn: ['SPDXRef-zlib'] }]);
});

test('parseSbomJson rejects malformed JSON, empty components, and unknown formats', () => {
  assert.throws(() => parseSbomJson(''), /empty/i);
  assert.throws(() => parseSbomJson('{bad json'), /invalid json/i);
  assert.throws(() => parseSbomJson(JSON.stringify({ hello: 'world' })), /unrecognized sbom/i);
  assert.throws(
    () => parseSbomJson(JSON.stringify({ bomFormat: 'CycloneDX', components: [] })),
    /no valid components/i,
  );
});

test('evaluateCyberSupportStatus distinguishes supported, ending_soon, end_of_support, and unrecorded', () => {
  assert.equal(evaluateCyberSupportStatus(undefined, '2026-06-01').status, 'unrecorded');
  assert.equal(evaluateCyberSupportStatus('2025-12-31', '2026-06-01').status, 'end_of_support');
  assert.equal(evaluateCyberSupportStatus('2026-07-15', '2026-06-01').status, 'ending_soon');
  assert.equal(evaluateCyberSupportStatus('2028-06-01', '2026-06-01').status, 'supported');
});

test('diffRegulationVersions highlights added, removed, and unchanged clauses accurately', () => {
  const v1 = [
    'Clause 1: Maintain software inventory.',
    'Clause 2: Provide 2 years security updates.',
    'Clause 3: Disclose support contact.',
  ].join('\n');
  const v2 = [
    'Clause 1: Maintain software inventory and CycloneDX SBOM.',
    'Clause 2: Provide 2 years security updates.',
    'Clause 3: Disclose support contact.',
    'Clause 4: Report actively exploited vulnerabilities within 24 hours.',
  ].join('\n');

  const diff = diffRegulationVersions(v1, v2);
  assert.equal(diff.some((d) => d.type === 'removed' && d.text.includes('Maintain software inventory.')), true);
  assert.equal(diff.some((d) => d.type === 'added' && d.text.includes('CycloneDX SBOM')), true);
  assert.equal(diff.some((d) => d.type === 'added' && d.text.includes('24 hours')), true);
  assert.equal(diff.filter((d) => d.type === 'unchanged').length, 2);
});

test('evaluateObligationStatus flags overdue obligations unless already approved', () => {
  const overdue = evaluateObligationStatus('2026-05-01', 'in_progress', '2026-06-01');
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.effectiveStatus, 'overdue');

  const approvedPast = evaluateObligationStatus('2026-05-01', 'approved', '2026-06-01');
  assert.equal(approvedPast.isOverdue, false);
  assert.equal(approvedPast.effectiveStatus, 'approved');

  const upcoming = evaluateObligationStatus('2026-06-15', 'evidence_ready', '2026-06-01');
  assert.equal(upcoming.isOverdue, false);
  assert.equal(upcoming.daysRemaining, 14);
});
