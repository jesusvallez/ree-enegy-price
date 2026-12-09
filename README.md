<div id="top"></div>

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![LinkedIn][linkedin-shield]][linkedin-url]

# 💡 REE Energy Price

Real-time Spanish electricity price (**PVPC 2.0TD**) web app powered by official [Red Eléctrica de España (REE)](https://www.esios.ree.es/es) public data. Live at **[energia.jesusvallez.com](https://energia.jesusvallez.com)**.

![ree-astro-screenshot](https://raw.githubusercontent.com/jesusvallez/ree-enegy-price/refs/heads/master/assets/screenshot.jpg)

## ✨ Features

- **Live PVPC Telemetry Rail** — Current hourly price, cheapest hour, most expensive hour, and daily average in `€/kWh`.
- **Interactive Hourly Chart** — Built with ApexCharts, highlighting the 4 cheapest hours (green), 4 most expensive hours (red), daily average reference line, current-hour marker, and a shaded band wrapping the best consecutive window.
- **Instant Traffic-Light Advice** — Real-time consumption recommendation (_Barato_, _Moderado_, _Espera_, _Caro_) showing exact savings and wait time (e.g. _"Espera 2 h: a las 14:00 baja un 40%"_).
- **Best Consecutive Window Finder (`1 h` / `2 h` / `3 h`)** — Finds the cheapest remaining consecutive slots for appliances or EV charging, highlighted in both the chart and hourly table.
- **Cheap-Window Reminders** — Browser notification scheduled 5 minutes before the best window starts (with in-page alert, subtle Web Audio chime, tab title badge, and `localStorage` persistence) plus one-click `.ics` calendar export with a 5-minute `VALARM`.
- **Historical & Tomorrow Navigation** — Browse any date since `2021-06-01` via buttons or date picker, synced with `?date=YYYY-MM-DD`, with automatic access to tomorrow's prices once published by REE (~20:30 CET / 19:30 WET).
- **Spain Geo Zones & DST Support** — Auto-detects `Europe/Madrid` (CET/CEST) vs `Atlantic/Canary` (WET/WEST) with a discreet top-bar switcher (_Península_, _Baleares_, _Canarias_, _Ceuta y Melilla_) and full support for 23-hour and 25-hour daylight saving time days.
- **Automatic Hourly & Daily Refresh** — Syncs the active slot, chart marker, and table on top-of-the-hour rollovers, reloads at midnight, checks for tomorrow's prices after 20:30 CET, and catches up on `visibilitychange`.
- **2.0TD Tariff Schedule & Detailed Table** — Visual reference for Valle / Llano / Punta periods and an hourly breakdown with hour-over-hour price variation.
- **Keyboard Shortcuts & Accessible Theming** — Fast keyboard navigation, `auto` / `light` / `dark` theme switcher, `aria-live` announcements, and `prefers-reduced-motion` support.

## ⌨️ Keyboard Shortcuts

| Key       | Action                                           |
| :-------- | :----------------------------------------------- |
| `←` / `→` | Go to previous / next day                        |
| `H` / `T` | Jump back to today                               |
| `1`–`3`   | Switch best-window duration (`1h` / `2h` / `3h`) |

## 🛠️ Tech Stack

- **[Astro 7](https://astro.build/)** — Static site generation with zero-framework client TypeScript
- **[Tailwind CSS 4](https://tailwindcss.com/)** — Custom Rim design tokens with light & dark palettes
- **[TypeScript](https://www.typescriptlang.org/)** — Strict mode with runtime validation for REE API payloads
- **[ApexCharts](https://apexcharts.com/)** — Dynamically imported interactive bar chart
- **[REE Public API](https://www.ree.es/es/datos/apidatos)** — Official `precios-mercados-tiempo-real` endpoint (no API key or backend required)
- **Tooling** — ESLint 10, Prettier, Husky, `lint-staged`, Commitlint (Conventional Commits), and `~/` path aliases

## 🧞 Commands

All commands are run from the root of the project:

| Command                 | Action                                         |
| :---------------------- | :--------------------------------------------- |
| `pnpm install`          | Installs dependencies                          |
| `pnpm dev`              | Starts local dev server at `localhost:4321`    |
| `pnpm build`            | Builds the production static site to `./dist/` |
| `pnpm preview`          | Previews the production build locally          |
| `pnpm astro`            | Runs Astro CLI commands                        |
| `pnpm prepare`          | Sets up Husky git hooks                        |
| `pnpm eslint-inspector` | Opens the visual ESLint flat config inspector  |

## 📄 License

Distributed under the MIT License. See [`LICENSE`](./LICENSE) for more information.

[contributors-shield]: https://img.shields.io/github/contributors/jesusvallez/ree-enegy-price.svg?style=for-the-badge
[contributors-url]: https://github.com/jesusvallez/ree-enegy-price/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/jesusvallez/ree-enegy-price.svg?style=for-the-badge
[forks-url]: https://github.com/jesusvallez/ree-enegy-price/network/members
[stars-shield]: https://img.shields.io/github/stars/jesusvallez/ree-enegy-price.svg?style=for-the-badge
[stars-url]: https://github.com/jesusvallez/ree-enegy-price/stargazers
[issues-shield]: https://img.shields.io/github/issues/jesusvallez/ree-enegy-price.svg?style=for-the-badge
[issues-url]: https://github.com/jesusvallez/ree-enegy-price/issues
[license-shield]: https://img.shields.io/github/license/jesusvallez/ree-enegy-price.svg?style=for-the-badge
[license-url]: https://github.com/jesusvallez/ree-enegy-price/blob/master/LICENSE
[linkedin-shield]: https://img.shields.io/badge/-LinkedIn-black.svg?style=for-the-badge&logo=linkedin&colorB=555
[linkedin-url]: https://linkedin.com/in/jesusvallez
