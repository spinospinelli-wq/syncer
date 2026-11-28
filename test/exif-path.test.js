const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const path = require('node:path');

test('EXIF-based destination folders use YYYY/MM/YYYY-MM-DD', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'syncer-exif-'));
  const source = path.join(root, 'src');
  const target = path.join(root, 'dst');
  const scriptPath = path.join(root, 'output.sh');

  mkdirSync(source, { recursive: true });
  mkdirSync(target, { recursive: true });

  const jpegPath = path.join(source, 'test.jpg');
  const pythonScript = `
from PIL import Image
img = Image.new('RGB', (10, 10), color='blue')
exif = Image.Exif()
exif[36867] = '2010:04:06 09:15:00'
img.save(r'${jpegPath}', exif=exif)
`;

  execFileSync('python3', ['-c', pythonScript], { stdio: 'inherit' });

  execFileSync(
    'node',
    ['dist/find-jpg-copy-commands.js', '--source', source, '--target', target, '--output', scriptPath, '--use-exif-dirs'],
    { stdio: 'pipe' },
  );

  const output = readFileSync(scriptPath, 'utf8');
  assert.match(output, /2010[\\/]04[\\/]2010-04-06/);
});

test('multiple --source options are merged into one scan', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'syncer-multi-source-'));
  const sourceA = path.join(root, 'srcA');
  const sourceB = path.join(root, 'srcB');
  const target = path.join(root, 'dst');
  const scriptPath = path.join(root, 'output.sh');

  mkdirSync(sourceA, { recursive: true });
  mkdirSync(sourceB, { recursive: true });
  mkdirSync(target, { recursive: true });

  const jpegA = path.join(sourceA, 'one.jpg');
  const jpegB = path.join(sourceB, 'two.jpg');

  execFileSync('python3', ['-c', `from PIL import Image; Image.new('RGB', (10, 10), color='red').save(r'${jpegA}')`], { stdio: 'inherit' });
  execFileSync('python3', ['-c', `from PIL import Image; Image.new('RGB', (10, 10), color='green').save(r'${jpegB}')`], { stdio: 'inherit' });

  execFileSync(
    'node',
    ['dist/find-jpg-copy-commands.js', '--source', sourceA, '--source', sourceB, '--target', target, '--output', scriptPath],
    { stdio: 'pipe' },
  );

  const output = readFileSync(scriptPath, 'utf8');
  assert.match(output, /cp -v .*one\.jpg/);
  assert.match(output, /cp -v .*two\.jpg/);
});
