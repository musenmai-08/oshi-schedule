import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';

const productionIgnoreFile = '.trivyignore';
const [productionSource, ciWorkflow, productionWorkflow] = await Promise.all([
  readFile(productionIgnoreFile, 'utf8'),
  readFile('.github/workflows/ci.yml', 'utf8'),
  readFile('.github/workflows/deploy-production.yml', 'utf8'),
]);

const errors = [];

if (
  productionSource.includes('CVE-2026-54874') ||
  productionSource.includes('CVE-2026-63072') ||
  productionSource.includes('CVE-2026-63076')
) {
  errors.push(`${productionIgnoreFile} must not contain the staging-only OpenSSL exceptions`);
}

for (const [name, workflow] of [['ci.yml', ciWorkflow]]) {
  if (!workflow.includes('trivyignores: .trivyignore')) {
    errors.push(`${name} must scan with the production .trivyignore policy`);
  }
  if (workflow.includes('.trivyignore.staging')) {
    errors.push(`${name} must not reference .trivyignore.staging`);
  }
  if (!workflow.includes("cache: 'false'")) {
    errors.push(
      `${name} must disable the Trivy Action cache so each production gate uses a fresh vulnerability database`,
    );
  }
}

if (!productionWorkflow.includes('uses: ./.github/workflows/ci.yml')) {
  errors.push(
    'deploy-production.yml must use the CI workflow, including the production Trivy gate',
  );
}
if (!productionWorkflow.includes('needs: ci')) {
  errors.push('deploy-production.yml must wait for the CI production Trivy gate');
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}

console.log('Production Trivy policy valid');
