// Gives an AI the same page as everybody, and writes down for the dashboard that it came. Only
// requests that say they are from one are sent here (vercel.json), visitors never are.
import { hasDatabase } from '../server/database.mjs';
import { writeAi } from '../server/notes.mjs';
import { aiOf } from '../src/utils/ais.mjs';

const PAGES = {
  '': 'Home',
  portfolio: 'Portfolio',
  photography: 'Photography',
  'design-work': 'Design Work',
  resume: 'Resume',
  store: 'Store',
  // their addresses of before
  clothing: 'Photography',
  graffiti: 'Design Work',
};
const OTHER = 'a wrong address';

const writeDown = async (request, address) => {
  const ai = aiOf(request.headers);
  if (!ai || !hasDatabase()) return;
  const page = Object.hasOwn(PAGES, address) ? PAGES[address] : OTHER;
  try {
    await writeAi({ at: Date.now(), ai, page });
  } catch (error) {
    console.error('An AI was not written down:', error.message);
  }
};

export async function GET(request) {
  const { origin, searchParams } = new URL(request.url);
  const address = (searchParams.get('opened') || '').replace(/\/+$/, '');
  const [page] = await Promise.all([fetch(`${origin}/index.html`), writeDown(request, address)]);
  return new Response(await page.text(), {
    status: page.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}
