// Builds android/out/wobblum.apk with the Android SDK's own tools; no Gradle needed.
// The signing key is made once, kept in android/key/ and never committed. Losing it means players must reinstall to update.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = { code: 1, name: '1.0' };   // raise both when anything in android/ changes
const dir = fileURLToPath(new URL('.', import.meta.url)), out = join(dir, 'out'), key = join(dir, 'key');
const sdk = process.env.ANDROID_HOME, jdk = process.env.JAVA_HOME;
if (!sdk || !jdk) throw new Error('Set ANDROID_HOME and JAVA_HOME first.');
const latest = (d, ok) => readdirSync(join(sdk, d)).filter(n => ok.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
const tools = join(sdk, 'build-tools', latest('build-tools', /^3\d\.[\d.]+$/)), jar = join(sdk, 'platforms', 'android-36', 'android.jar');
const win = process.platform === 'win32', exe = n => (win ? `${n}.exe` : n);
const run = (file, args) => execFileSync(file, args, { stdio: ['ignore', 'inherit', 'inherit'] });
const java = (tool, args) => run(join(jdk, 'bin', exe(tool)), args);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'classes'), { recursive: true });
const res = join(out, 'res.zip'), bare = join(out, 'bare.apk'), apk = join(out, 'wobblum.apk');
run(join(tools, exe('aapt2')), ['compile', '--dir', join(dir, 'res'), '-o', res]);
run(join(tools, exe('aapt2')), ['link', '-I', jar, '--manifest', join(dir, 'AndroidManifest.xml'), '-A', join(dir, 'assets'), '--java', out, '--min-sdk-version', '26', '--target-sdk-version', '36', '--version-code', String(VERSION.code), '--version-name', VERSION.name, '-o', bare, res]);
const r = join(out, 'io', 'github', 'f0rger123', 'wobblum', 'R.java');
java('javac', ['--release', '11', '-Xlint:-options', '-nowarn', '-cp', jar, '-d', join(out, 'classes'), r, ...readdirSync(join(dir, 'src')).map(f => join(dir, 'src', f))]);
const classes = readdirSync(join(out, 'classes'), { recursive: true }).filter(f => f.endsWith('.class')).map(f => join(out, 'classes', f));
java('java', ['-cp', join(tools, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', out, ...classes]);
java('jar', ['uf', bare, '-C', out, 'classes.dex']);
run(join(tools, exe('zipalign')), ['-f', '4', bare, apk]);

const store = join(key, 'wobblum.p12'), pass = join(key, 'password.txt');
if (!existsSync(store)) {
  mkdirSync(key, { recursive: true });
  writeFileSync(pass, randomBytes(24).toString('base64url'));
  java('keytool', ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-storepass:file', pass, '-alias', 'wobblum', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '12000', '-dname', 'CN=Wobblum']);
}
java('java', ['-jar', join(tools, 'lib', 'apksigner.jar'), 'sign', '--ks', store, '--ks-pass', `file:${pass}`, '--out', join(out, 'signed.apk'), apk]);
writeFileSync(apk, readFileSync(join(out, 'signed.apk')));
java('java', ['-jar', join(tools, 'lib', 'apksigner.jar'), 'verify', '--print-certs', apk]);
console.log(`${apk} ${(readFileSync(apk).length / 1024).toFixed(0)} KB`);
