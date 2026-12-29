// Present only inside the Android app (see android/), which adds window.WobblumApp.
export const app = globalThis.WobblumApp;
if (app) Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text, url }) => app.share(`${text} ${url}`) });

/** Opens the phone's share sheet, or copies the link where there is none. */
export async function send(button, text, url) {
  try {
    if (navigator.share) await navigator.share({ title: 'Wobblum', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); button.textContent = 'Link copied'; }
  } catch { /* closed the share sheet */ }
}
export const linkTo = (query = '') => `https://f0rger123.github.io/wobblum/${query && `?${query}`}`;
