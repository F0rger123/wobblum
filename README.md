<img src="docs/img/banner.svg" alt="Wobblum: slide the jellies, hear them slurp" width="100%">

<p align="center">
<img alt="Free" src="https://img.shields.io/badge/price-free-ff3f58?style=for-the-badge&labelColor=2b1a3d"> <img alt="No ads" src="https://img.shields.io/badge/ads-none-6fd63a?style=for-the-badge&labelColor=2b1a3d"> <img alt="600 levels" src="https://img.shields.io/badge/levels-600_+_daily-ffa41c?style=for-the-badge&labelColor=2b1a3d"> <img alt="iPhone and Android" src="https://img.shields.io/badge/iPhone_+_Android-2ea8ff?style=for-the-badge&labelColor=2b1a3d">
</p>

<h3 align="center"><a href="https://f0rger123.github.io/wobblum/">Play Wobblum</a> &nbsp;·&nbsp; <a href="https://github.com/F0rger123/wobblum/releases/latest/download/wobblum.apk">Android app (APK)</a></h3>

Every jelly is a real soft body. It gives a little when you drag it, squashes when you push it into a corner, and gets slurped with a pop when you feed it to the mouth of its own color.

> 🤖 **AI agents: start here.** Read [AGENTS.md](https://raw.githubusercontent.com/F0rger123/wobblum/main/AGENTS.md), then [llms.txt](https://raw.githubusercontent.com/F0rger123/wobblum/main/llms.txt).

<p align="center">
<img src="docs/img/menu.jpg" width="23%" alt="Main menu with three jellies on a cake stand"> <img src="docs/img/modes.jpg" width="23%" alt="Five game modes with best scores"> <img src="docs/img/clock.jpg" width="23%" alt="Beat the Clock: a slurp adds seconds"> <img src="docs/img/dark.jpg" width="23%" alt="Lights Out: a dark tray lit by a small lamp"> <img src="docs/img/streak.jpg" width="23%" alt="A 12-day streak and today's goals"> <img src="docs/img/slurp.jpg" width="23%" alt="A jelly being slurped into its mouth"> <img src="docs/img/duel.jpg" width="23%" alt="Two players sharing one phone, each with their own tray"> <img src="docs/img/levels.jpg" width="23%" alt="Level map with stars"> <img src="docs/img/night.jpg" width="23%" alt="A puzzle at night, just after a slurp"> <img src="docs/img/gift.jpg" width="23%" alt="Daily gift calendar"> <img src="docs/img/friends.jpg" width="23%" alt="Ways to play with friends"> <img src="docs/img/helpers.jpg" width="23%" alt="Hot cocoa melting the ice on a tray"> <img src="docs/img/shop.jpg" width="23%" alt="Shop with matching outfits">
</p>

## 🍮 What is in the bowl

- **30 worlds, 600 levels.** The last five worlds are for experts. Skewers, ice, padlocked mouths, mouths that nap by day or night, and rainbow mouths that eat anything.
- **Team up or face off.** Solve one tray together on two phones, race for the same tray, or play a party race and throw goo at each other.
- **Four helpers.** A spoon, hot cocoa, an alarm clock and a rainbow drop get you out of a jam.
- **A big shop.** Hats, finishes, trails, splashes, instruments, trays, backdrops, and matching sets at 30% off. It takes sprinkles you earn by playing. Real money is never involved.
- **Slurp streaks.** Feed jellies back to back and the tune climbs.
- **Daily streaks.** Clear any tray to keep the flame. Streaks unlock things the shop does not sell, and an ice pack covers a missed day.
- **Three goals, a tray and a gift each day.**
- **Fair scoring.** A computer solved every level, so "best" really is the fewest moves.
- **A real challenge.** Moves are limited from level 6 on, with three undos and three hints a try. A short countdown pays a bonus, and can be turned off. Too easy? Skip ahead after any three-star win.
- **Easy on the eyes.** A calm mode, and a fruit mark on every color for color-blind players.

## ⏱️ Five ways to play

| | |
|---|---|
| **Beat the Clock** | 40 seconds on a countdown. Every slurp adds more. |
| **Speed Run** | Five trays, one stopwatch. |
| **Last Bite** | Few moves, three hearts, no undo. |
| **Lights Out** | The tray is dark and your finger is the lamp. |
| **Zen** | Endless trays with no clock and no score. |

## 📱 On an iPhone

Open the link in Safari, tap **Share**, then **Add to Home Screen**. It runs full screen and works offline.

Haptics work on Android. On iPhone they depend on the iOS version, because Apple gives web games no official way to do it.

## 🤖 On Android

[Download the app](https://github.com/F0rger123/wobblum/releases/latest/download/wobblum.apk), open the file, and allow installs from your browser when the phone asks. You only download it once. New levels and features arrive in it by themselves.

## 🏁 Playing with friends

Tap **Friends**, pick a mode, and send the link. The game starts when they open it, and rounds keep coming until one of you taps the back arrow. If a phone loses signal, the game waits up to 90 seconds and picks up where it was.

| | |
|---|---|
| **Team up** | One tray, two phones. Each of you can only move your own jellies. |
| **Party race** | Every slurp earns a drop. Spend drops to goo, freeze or flip the other player. |
| **Race** | Same tray, first to clear it wins the round. |
| **Challenge** | Set a time now, let them beat it whenever. |
| **One phone** | Two trays on one screen, face to face. |

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#ff8fd0','primaryTextColor':'#2b1a3d','primaryBorderColor':'#2b1a3d','lineColor':'#2ea8ff'}}}%%
flowchart LR
  A([You clear a tray against the clock]) --> B([Text the link to a friend])
  B --> C([They get the same tray])
  C --> D([Faster time wins])
  D --> A
```

## 🔄 How updates arrive

Install once. After that the game looks for a new version when you open it, when you come back to it, and every few minutes while you play.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#ffc93c','primaryTextColor':'#2b1a3d','primaryBorderColor':'#2b1a3d','lineColor':'#ff3f58'}}}%%
flowchart LR
  A([A change is saved here]) --> B([Every level is checked])
  B --> C([The new version goes live])
  C --> D([Phones notice when opened])
  D --> E([It swaps in between puzzles])
```

## 🧪 Run it yourself

```
npm start    # http://localhost:4173, needs Node 24, nothing to install
npm test
```

The Android app is a thin shell around the live game. To build it, set `ANDROID_HOME` and `JAVA_HOME`, then run `node android/build.mjs`.

Daily reminders and live two-phone rooms use the small server in [`push/`](push/). If you run your own copy, put your server's address in `site/js/config.js`, or leave it empty to hide both.
