<img src="docs/img/banner.svg" alt="Wobblum: slide the jellies, hear them slurp" width="100%">

<p align="center">
<img alt="Free" src="https://img.shields.io/badge/price-free-ff3f58?style=for-the-badge&labelColor=2b1a3d"> <img alt="No ads" src="https://img.shields.io/badge/ads-none-6fd63a?style=for-the-badge&labelColor=2b1a3d"> <img alt="300 levels" src="https://img.shields.io/badge/levels-300_+_daily-ffa41c?style=for-the-badge&labelColor=2b1a3d"> <img alt="iPhone and Android" src="https://img.shields.io/badge/iPhone_+_Android-2ea8ff?style=for-the-badge&labelColor=2b1a3d">
</p>

<h3 align="center"><a href="https://f0rger123.github.io/wobblum/">Play Wobblum</a></h3>

Every jelly is a real soft body. It stretches when you drag it, squashes when you push it into a corner, and gets slurped with a pop when you feed it to the mouth of its own color.

> 🤖 **AI agents: start here.** Read [AGENTS.md](https://raw.githubusercontent.com/F0rger123/wobblum/main/AGENTS.md), then [llms.txt](https://raw.githubusercontent.com/F0rger123/wobblum/main/llms.txt).

<p align="center">
<img src="docs/img/menu.jpg" width="23%" alt="Main menu with three jellies on a cake stand"> <img src="docs/img/slurp.jpg" width="23%" alt="A jelly being slurped into its mouth"> <img src="docs/img/duel.jpg" width="23%" alt="Two players sharing one phone, each with their own tray"> <img src="docs/img/levels.jpg" width="23%" alt="Level map with stars"> <img src="docs/img/night.jpg" width="23%" alt="A puzzle at night, just after a slurp"> <img src="docs/img/gift.jpg" width="23%" alt="Daily gift calendar"> <img src="docs/img/dressup.jpg" width="23%" alt="Dress up screen with hats">
</p>

## 🍮 What is in the bowl

- **15 worlds, 300 levels.** Skewers, ice, mouths that nap by day or night, and rainbow mouths that eat anything.
- **Races.** Send a friend a timed challenge by text, share one phone and race side by side, or open a live room and race on two phones at once.
- **A new tray each day**, plus a daily gift that never resets if you miss one.
- **Hats and trays** bought with sprinkles you earn by playing. Real money is never involved.
- **Fair scoring.** A computer solved every level, so "best" really is the fewest moves.
- **Kind by design.** Unlimited undo and hints, no timer, a calm mode, and a fruit mark on every color for color-blind players.

## 📱 On an iPhone

Open the link in Safari, tap **Share**, then **Add to Home Screen**. It runs full screen and works offline.

Haptics work on Android. On iPhone they depend on the iOS version, because Apple gives web games no official way to do it.

## 🏁 Racing a friend

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#ff8fd0','primaryTextColor':'#2b1a3d','primaryBorderColor':'#2b1a3d','lineColor':'#2ea8ff'}}}%%
flowchart LR
  A([You clear a tray against the clock]) --> B([Text the link to a friend])
  B --> C([They get the same tray])
  C --> D([Faster time wins])
  D --> A
```

Sharing one phone? The top tray is upside down, so you can sit face to face. First to 3 rounds wins.

## 🔄 How updates arrive

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#ffc93c','primaryTextColor':'#2b1a3d','primaryBorderColor':'#2b1a3d','lineColor':'#ff3f58'}}}%%
flowchart LR
  A([A change is saved here]) --> B([Every level is checked])
  B --> C([The new version goes live])
  C --> D([Phones notice when opened])
  D --> E([It swaps in at the main menu])
```

## 🧪 Run it yourself

```
npm start    # http://localhost:4173, needs Node 24, nothing to install
npm test
```

Daily reminders and live two-phone rooms use the small server in [`push/`](push/). If you run your own copy, put your server's address in `site/js/config.js`, or leave it empty to hide both.
