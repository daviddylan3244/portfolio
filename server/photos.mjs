// What the site knows about its photos, for the codes that are for a group of them
// (src/utils/photoGroups.mjs).
import { readFileSync } from 'node:fs';
import { readPhotosWith } from '../src/utils/photoGroups.mjs';

const FILE = new URL('../src/data/photo-info.json', import.meta.url);

readPhotosWith(() => JSON.parse(readFileSync(FILE, 'utf8')));
