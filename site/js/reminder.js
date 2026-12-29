// Picks reminder text from the player's own progress. Shared by the service worker and tests.
import { dayKey } from './day.js';

export function reminder(note, now) {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const did = note.lastDaily === dayKey(now);
  const away = note.lastPlayed ? Math.floor((now - note.lastPlayed) / 864e5) : 0;
  if (note.streak > 1 && (note.lastDay ?? note.lastDaily) === dayKey(yesterday))
    return { title: `Keep your ${note.streak}-day streak`, body: "Clear any tray today and it lives on.", url: './?daily' };
  if (away >= 4 && note.next)
    return { title: 'Your jellies are getting restless', body: `Level ${note.next} is right where you left it.`, url: './?next' };
  if (note.lastGift !== dayKey(now))
    return { title: 'Your daily gift is ready', body: 'Free sprinkles, no catch.', url: './?gift' };
  if (did && note.next)
    return { title: 'Daily done. One more?', body: `Level ${note.next} is set and wobbling.`, url: './?next' };
  return { title: "Today's tray is ready", body: 'One new puzzle. No timer, no ads.', url: './?daily' };
}
