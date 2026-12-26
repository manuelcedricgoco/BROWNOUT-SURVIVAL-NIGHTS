// Makes the icons of the site and of the Android app out of one picture: npm run icons
import { join } from 'node:path';
import { runInBlender } from './blender.mjs';

runInBlender(join('assets-src', 'icon', 'icons.py'));
