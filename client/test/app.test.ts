import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const file = (path: string): string => fileURLToPath(new URL(path, root));
const read = (path: string): string => readFileSync(file(path), 'utf8');

interface Manifest {
  readonly id: string;
  readonly display: string;
  readonly orientation: string;
  readonly background_color: string;
  readonly icons: readonly {
    readonly src: string;
    readonly sizes: string;
    readonly type: string;
    readonly purpose?: string;
  }[];
}

const manifest = JSON.parse(read('client/public/manifest.webmanifest')) as Manifest;

/** Width and height are at the same place in every PNG. */
function sizeOf(path: string): string {
  const png = readFileSync(file(path));
  expect(png.toString('latin1', 1, 4)).toBe('PNG');
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
}

describe('the site as an app', () => {
  it('opens sideways over the whole screen', () => {
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.id).toBe('/');
  });

  it('has the icons that Android asks for, in the size they claim', () => {
    const pictures = manifest.icons.filter(({ type }) => type === 'image/png');
    for (const { src, sizes } of pictures) expect(sizeOf(`client/public${src}`)).toBe(sizes);
    const has = (sizes: string, purpose: string): boolean =>
      pictures.some((icon) => icon.sizes === sizes && (icon.purpose ?? 'any') === purpose);
    expect(has('192x192', 'any')).toBe(true);
    expect(has('512x512', 'any')).toBe(true);
    expect(has('512x512', 'maskable')).toBe(true);
  });

  it.each(['index.html', 'public/privacy.html', 'public/terms.html', 'public/delete-account.html'])(
    'shows its icon in the tab of %s',
    (page) => {
      const [, icon, size] =
        /<link rel="icon" href="([^"]+)" type="image\/png" sizes="([^"]+)"/.exec(
          read(`client/${page}`),
        ) ?? [];
      expect(sizeOf(`client/public${icon}`)).toBe(size);
    },
  );
});

describe('the Android app', () => {
  const gradle = read('android/app/build.gradle.kts');
  const strings = read('android/app/src/main/res/values/strings.xml');
  const colors = read('android/app/src/main/res/values/colors.xml');
  const text = (name: string): string =>
    new RegExp(`<string name="${name}"[^>]*>([^<]*)</string>`).exec(strings)?.[1] ?? '';

  it('opens the site it claims to belong to', () => {
    const site = text('site');
    expect(site).toMatch(/^https:\/\/[a-z0-9.-]+$/);
    expect(text('host')).toBe(new URL(site).host);
    const [statement] = JSON.parse(text('asset_statements').replaceAll('\\"', '"')) as [
      { target: { site: string } },
    ];
    expect(statement.target.site).toBe(site);
  });

  it('has the parts that the library switches on when it opens, or else it closes at once', () => {
    const app = read('android/app/src/main/AndroidManifest.xml');
    for (const part of ['ManageDataLauncherActivity', 'FocusActivity'])
      expect(app).toContain(`android:name="com.google.androidbrowserhelper.trusted.${part}"`);
  });

  it('has one icon only, in the test version too', () => {
    const icons = ['main', 'debug'].map(
      (part) =>
        read(`android/app/src/${part}/AndroidManifest.xml`).split('category.LAUNCHER').length - 1,
    );
    expect(icons).toEqual([1, 0]);
  });

  it('starts in the colour of the site', () => {
    expect(colors).toContain(`<color name="background">${manifest.background_color}</color>`);
  });

  it('is known to the site as soon as there is a key', () => {
    const links = 'client/public/.well-known/assetlinks.json';
    if (!existsSync(file(links))) return;
    const id = /applicationId = "([^"]+)"/.exec(gradle)?.[1];
    const statements = JSON.parse(read(links)) as {
      target: { package_name: string; sha256_cert_fingerprints: string[] };
    }[];
    for (const { target } of statements) {
      expect(target.package_name).toBe(id);
      for (const print of target.sha256_cert_fingerprints) {
        expect(print).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
      }
    }
  });
});
