<div align="center">

# ✦ PersonaDay ✦

### A chronicle of your days, the bonds you forge, and the arcana that guide your reflections.

*Your life. Your connections. Your story.*

![Expo](https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Local First](https://img.shields.io/badge/Local_First-D4AF37?style=flat-square&logoColor=black)

[Overview](#overview) · [Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Getting Started](#getting-started) · [Roadmap](#roadmap)

</div>

---

## Overview

**PersonaDay** is a local-first personal journal, relationship tracker and daily tarot companion inspired by the calendar transitions and Social Link mechanics of the Persona series.

Rather than treating life as a checklist, PersonaDay brings memories, meaningful connections and daily reflection into one private space. Record what happened, remember the people who matter, and discover a daily Major Arcana reading.

The interface combines gothic typography, metallic gold accents, celestial ornamentation and modern iOS navigation. The application is designed to work offline, without accounts, subscriptions or remote AI services.

## Screenshots

<div align="center">
<table>
<tr>
<td align="center"><b>Activity</b></td>
<td align="center"><b>Social Link</b></td>
<td align="center"><b>Daily Arcana</b></td>
</tr>
<tr>
<td><img src="./Demo/Activity.jpeg" width="250" alt="Activity journal screen" /></td>
<td><img src="./Demo/Social-link.jpeg" width="250" alt="Social Link directory" /></td>
<td><img src="./Demo/Tarot1.jpeg" width="250" alt="Daily Major Arcana reading" /></td>
</tr>
<tr>
<td align="center">Capture your memories</td>
<td align="center">Nurture your connections</td>
<td align="center">Reflect on your day</td>
</tr>
</table>
<table>
<tr>
<td align="center"><b>Daily Connections</b></td>
<td align="center"><b>Appearance Settings</b></td>
</tr>
<tr>
<td><img src="./Demo/Tarot2.jpeg" width="250" alt="Tarot reflections and reconnect suggestions" /></td>
<td><img src="./Demo/Theme-settings.jpeg" width="250" alt="Theme customization settings" /></td>
</tr>
</table>
</div>

## Features

### Activity — Your personal chronicle

- Create, view, edit and delete journal entries with custom dates and times.
- Organize memories using categories, tags, moods, favourites and pinned entries.
- Search entries and combine filters with sorting options.
- Browse chronological entries and calendar-based views.
- Associate memories with people using inline `@mentions`.
- Attach photographs and voice notes to preserve more than text.
- Explore journaling statistics and streaks.

### Social Link — The bonds you forge

- Create personal profiles with optional photographs, nicknames, birthdays, relationship categories and personal details.
- Maintain private notes and interaction histories for each person.
- Log interactions manually without creating a journal entry.
- Track interactions automatically through Activity mentions.
- View relationship freshness, interaction counts and last interaction dates.
- Search, filter, sort and archive profiles.

#### Connected memories

Mentioning a person in an Activity entry links that memory to their Social Link profile. The interaction history can then reference the original journal entry.

```text
Activity: Had dinner with @Alex today.
                       │
                       ▼
Social Link: Alex → Mentioned on 30/12/2026
                       │
                       ▼
             Interaction freshness updated
```

Mentions reference stable person identities. Repeated mentions within one entry represent one linked interaction per person. Editing or deleting a memory should update its associated interaction history rather than leaving stale records.

#### Relationship freshness

| Colour | Days since last interaction | Status |
| :--- | ---: | :--- |
| 🟢 Green | 0–6 | Recent |
| 🔵 Blue | 7–13 | Some time |
| 🟡 Yellow | 14–20 | Quite a while |
| 🟠 Orange | 21–27 | Growing distant |
| 🔴 Red | 28–34 | Neglected |
| 🟣 Purple | 35–41 | Fading bond |
| ⚫ Black | 42+ | Dormant |

Freshness is calculated from recorded interactions using local calendar dates. Profiles without interactions have a separate initial state. These indicators are reminders to reconnect, not measurements of friendship quality.

### Tarots — Your daily arcana

- One daily draw from the 22 Major Arcana cards.
- Persistent daily readings that do not reroll when reopening the app.
- Predefined interpretations, keywords, reflection prompts and suggested actions.
- Relationship-oriented reflections and reading history.
- Today's Connections: people mentioned or manually logged today.
- Reconnect suggestions drawn from the three oldest freshness tiers, prioritizing longer periods without recorded interaction and excluding archived profiles.

<details>
<summary><b>The 22 Major Arcana</b></summary>

| Number | Card | Number | Card |
| --- | --- | --- | --- |
| 0 | The Fool | XI | Justice |
| I | The Magician | XII | The Hanged Man |
| II | The High Priestess | XIII | Death |
| III | The Empress | XIV | Temperance |
| IV | The Emperor | XV | The Devil |
| V | The Hierophant | XVI | The Tower |
| VI | The Lovers | XVII | The Star |
| VII | The Chariot | XVIII | The Moon |
| VIII | Strength | XIX | The Sun |
| IX | The Hermit | XX | Judgement |
| X | Wheel of Fortune | XXI | The World |

</details>

Tarot readings are intended for entertainment and personal reflection, not factual predictions.

### Animated experience

PersonaDay opens with a custom Persona-inspired calendar animation. The calendar remembers the last visited date and advances through elapsed days on the next launch, accompanied by lunar phase indicators and animated celestial ripples. A welcome sequence leads into the main interface with a fade and delayed native tab bar entrance.

The visual direction extends this motion language to card entrances, selection feedback, skeleton loading, sheets and tarot reveals, using restrained animations rather than distracting effects.

### Personalization and settings

- Gothic display typography with more readable type for journal content and controls.
- Black-and-metallic-gold visual identity.
- Background presets and customizable appearance.
- Hierarchical settings for appearance, notifications, journal preferences, Social Links, tarot and data management.
- Local reminders for journaling, daily tarot, birthdays and relationship check-ins.
- Local backup and restore workflow for personal records and associated media.

## Technology stack

| Technology | Role |
| --- | --- |
| Expo / React Native | Mobile application runtime and UI |
| TypeScript | Typed application logic and data models |
| Expo Router / NativeTabs | File-based routing and native tab navigation |
| React Native Reanimated / Worklets | Calendar, transitions and interaction animations |
| React Native SVG | Calendar geometry and celestial artwork |
| Expo SQLite | Structured local data and relational queries |
| AsyncStorage | Lightweight preferences and last-visited date tracking |
| SunCalc | Lunar phase calculations |
| Expo media and filesystem APIs | Photo, audio and persistent local file handling |
| Expo notification APIs | Local reminders |

The repository's `package.json` is the authoritative dependency list. No custom native build is intended for the current Expo Go workflow.

## Architecture

The application is designed around three interconnected modules with a shared local data layer.

```mermaid
flowchart TD
    S[Calendar splash and welcome] --> N[Expo Router NativeTabs]
    N --> A[Activity]
    N --> L[Social Link]
    N --> T[Tarots]
    A --> M[Activity mentions]
    M --> I[Interaction history]
    L --> I
    I --> F[Freshness calculation]
    I --> T
    F --> T
    A --> D[(Local SQLite)]
    L --> D
    T --> D
    A --> P[Persistent media storage]
    L --> P
    C[Settings and appearance] --> N
    C --> D
```

### Data and persistence

| Domain | Stored information |
| --- | --- |
| Activity | Journal entries, timestamps, moods, tags, categories and attachment references |
| Social Link | Person profiles, private notes and relationship categories |
| Interactions | Manual logs and relational links between people and activities |
| Tarot | Daily card selections and historical readings |
| Media | Images, profile pictures and voice recordings in application storage |
| Preferences | Appearance, reminders and startup state |

SQLite is intended to hold structured records, while media files live in persistent application storage. The interaction model connects journal entries and people without duplicating the journal itself.

### Navigation

```text
App launch
 └── Calendar splash
      └── Welcome animation
           └── Native tabs
                ├── Activity
                ├── Social Link
                └── Tarots
                     
Settings and detail screens are accessed from the main interface.
```

## Getting started

### Prerequisites

- Node.js compatible with the repository's Expo SDK (an active LTS release is recommended).
- npm and Git.
- Expo Go installed on a compatible iOS or Android device.
- A device and development computer connected to the same network for LAN development.

The current development workflow targets Expo Go on iPhone. Android-specific behaviour has not been independently verified.

### Installation

Clone this repository using its GitHub **Code → HTTPS or SSH** URL, then open the cloned directory.

```bash
npm install
npx expo start
```

Scan the displayed QR code with the iPhone Camera app or Expo Go, as appropriate for your device.

If the local network prevents the device from connecting, try:

```bash
npx expo start --tunnel
```

To clear Metro's cache:

```bash
npx expo start --clear
```

### Development checks

```bash
# Check Expo dependency compatibility
npx expo install --check

# Diagnose common Expo project issues
npx expo-doctor

# Check TypeScript
npx tsc --noEmit
```

Use the lint and test scripts defined in `package.json`, if available. Install additional Expo packages with `npx expo install` to keep their versions aligned with the project's SDK.

### Device permissions

Photo selection, camera capture, voice recording and reminders may require device permissions. Grant the relevant permission when prompted. Expo Go support depends on the installed SDK and platform; test media persistence and notification delivery on a physical device.

## Privacy and offline operation

PersonaDay is designed to keep journal entries, personal profiles, interactions and readings on the device. It does not require an account, a remote database or an AI service for its core experience.

- Personal data is stored locally.
- Tarot interpretations are predefined rather than fetched from an AI service.
- Media and appearance assets are intended to be available offline once stored locally.
- Local notifications depend on operating-system permissions and scheduling behaviour.
- Exported backups may contain sensitive personal information; store them securely.

Local storage is not equivalent to encrypted storage. Removing the application or clearing its data may erase local records. Keep backups of important memories. Development through Expo Go may require a connection to Metro to load the JavaScript bundle; this is distinct from the app's offline-first data architecture.

## Roadmap

Potential future improvements:

- [ ] Relationship-specific freshness intervals.
- [ ] Optional Social Link ranks, XP and broader Persona-inspired progression.
- [ ] Expanded tarot interpretations and artwork collections.
- [ ] More advanced relationship and journal analytics.
- [ ] Optional encrypted backups.
- [ ] Optional cross-device synchronization, while retaining local-first operation.
- [ ] Standalone application distribution and broader platform testing.

## Contributing

Keep changes focused and preserve existing local data, navigation and splash behaviour. Prefer Expo Go-compatible dependencies, reusable theme tokens and non-destructive database migrations. Test changes involving media, date rollover and interaction history on a physical device where possible.

## Credits

- Inspired by the calendar presentation and Social Link concepts of the Persona series.
- Built using Expo, React Native and the open-source ecosystem.
- Tarot symbolism is based on the traditional Major Arcana.

PersonaDay is an independent project and is not affiliated with ATLUS or SEGA. Third-party fonts, artwork and libraries remain subject to their respective licences. See repository licence files where available; no additional project licence is asserted here.

<div align="center">

---

**✦ Every day leaves a trace. Make yours worth remembering. ✦**

</div>
