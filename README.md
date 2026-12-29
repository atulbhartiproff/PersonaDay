# PersonaDay

PersonaDay is an offline diary, relationship journal, and daily tarot companion. Activity holds dated journal entries, Social Link keeps private profiles and interaction histories, and Tarots offers a daily card for entertainment and personal reflection. The diagonal calendar and welcome animations use an Obsidian and metallic-gold palette before handing off to the native tabs.

## Run on a physical iPhone

Use Node.js 24 LTS or later, npm, and the version of Expo Go that supports SDK 58.

```sh
npm ci
npx expo start
```

Connect the phone and computer to the same network, then scan the terminal QR code on the phone. If the project is already open in Expo Go, reload it after changing branches. Metro supplies the development bundle. Once loaded, PersonaDay reads and writes its data locally, including photos and recordings.

```sh
npx expo lint
npx tsc --noEmit
npm test
TZ=America/New_York npm test
```

On a fresh checkout, start Expo once before typechecking so Expo Router can generate typed routes. Tests use Node's built-in SQLite and test runner with adapters for device APIs. The extra timezone run covers a daylight-saving transition.

## Main workflows

- **Activity** supports dated entries, pinned items, favourites, moods, categories, tags, photos, and voice notes. Use **Calendar** to browse or write on a specific date. Multiple tag filters require every selected tag. Pinned entries appear first, with the selected sort applied within the pinned and unpinned groups.
- **Mentions** appear when you type `@` in the journal body. Choose a profile by name, nickname, avatar, and profile details. A profile counts once per entry, even if you mention it repeatedly. A deleted profile's historical mention text stays readable. **Formatted preview** in the writing-tools menu shows simple bold, italic, and linked mention styling.
- **Social Link** supports custom relationship categories and profile details, private notes, manual interactions, and archived profiles. Archive keeps history and removes the profile from active relationship statistics and reconnect suggestions. Freshness uses recorded interaction signals and elapsed local calendar days.
- **Tarots** persists a card as soon as you reveal it. Revisiting the date shows the same reading. Missed dates have no reading. Today's connections use recorded Activity mentions and manual interactions. Reconnect prioritizes profiles last contacted at least 28 calendar days ago and shows people without recorded interactions in their own section.
- **Settings** opens from the gold gear on each tab. Dedicated pages cover appearance, reminders, journal labels, relationships, tarot, storage, and data deletion. Appearance offers six presets, dark custom hex colours, and a dimmable local wallpaper. Reminder switches start off. A weekly Sunday check-in is scheduled if an active profile is in one of the oldest freshness tiers. Birthday reminders look ahead 30 days and group birthdays on the same date. A February 29 birthday is scheduled on February 29 in leap years. The OS controls notification delivery.
- **Backup** exports a single `.pday` file through the share sheet. Save it to Files or another destination you trust. Import replaces the current diary after confirmation. It includes journal entries, relationships, private notes, interactions, tarot history, preferences, and referenced media, including the active wallpaper. Exports are **unencrypted** and contain private information.

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/app/` | Expo Router entry points, native tabs, and detail routes |
| `src/components/calendar/`, `src/components/splash/` | Existing launch animations and calendar components |
| `src/components/diary/` | Shared dark UI, date fields, image viewer, and voice controls |
| `src/screens/` | Activity, Social Link, Tarots, statistics, and settings screens |
| `src/hooks/` | Loading states, local date changes, and app maintenance |
| `src/data/` | SQLite initialization, migrations, and repositories |
| `src/domain/` | Record types, theme, dates, freshness, mentions, backup format, and editable Arcana content |
| `src/services/` | Persistent media, local reminders, backup export and restoration |
| `tests/` | SQLite, calendar, cross-module, and backup tests |

## Data and migrations

The app opens `personaday.sqlite` with SQLite foreign-key enforcement and write-ahead logging. The initial migration is version 1, recorded by SQLite's `PRAGMA user_version`. Migrations run in order inside transactions and a database with a newer schema is rejected. The launch calendar continues to use its existing AsyncStorage visit date. AsyncStorage also keeps the latest new-entry text draft.

| Records | Tables |
| --- | --- |
| Journal | `activities`, `activity_attachments`, `categories`, `tags`, `activity_tags`, `activity_mentions` |
| Relationships | `people`, `relationship_categories`, `person_notes`, `person_custom_fields`, `manual_interactions` |
| Readings and preferences | `daily_tarot_readings`, `app_settings` |

Stable IDs link records across features. The `interactions` view combines manual interactions with one row per person and journal entry. Counts and the latest interaction come from these records. Activity deletion cascades through attachments, tags, and mentions. Person deletion cascades through private notes, manual interactions, and custom fields, and sets the person reference on historical mentions to null.

Activity and manual interaction timestamps are stored as epoch milliseconds. Calendar boundaries use the device timezone, weeks start on Monday, and freshness compares calendar days across daylight-saving changes. Daily readings have a unique local date key and store the interpretation that was shown. A current streak stays active through the following calendar day and resets after a full day without an entry.

Media files live under `diary-media` in the app's persistent documents directory. SQLite stores file names and attachment metadata. Cleanup checks journal attachments, profile photos, the active wallpaper, and unsaved imports before deleting an unreferenced file. V2 stores new preferences in the existing settings table and uses the same schema version. New backups containing V2 preferences require V2 to restore them.

The versioned backup contains a binary header, a JSON manifest, and original media bytes. SHA-256 covers the manifest and each media file. Import validates the versions, file lengths, record shape, and references. It stages media under new file names before applying the SQLite transaction. If validation or insertion fails, the previous data remains available. Old media is reclaimed only after a successful commit.

## V2 typography and artwork

The app loads four locally bundled fonts with the existing `expo-font` dependency before the in-app calendar appears. No new runtime dependencies were added for V2.

| Font | Use | Licence |
| --- | --- | --- |
| UnifrakturMaguntia | Display headings and calendar date | [OFL 1.1](assets/fonts/Display-OFL.txt) |
| Cinzel Decorative | Welcome and Major Arcana names | [OFL 1.1](assets/fonts/Ornament-OFL.txt) |
| Cinzel Medium | Section headings, names, and dates | [OFL 1.1](assets/fonts/Heading-OFL.txt) |
| Cormorant Garamond Medium | Journal text, notes, and interpretations | [OFL 1.1](assets/fonts/Reading-OFL.txt) |

The 22 original line illustrations and the card back are defined in [ArcanaArt](src/components/diary/ArcanaArt.tsx). The app keeps detailed artwork on the current and historical reading screens. Diary motion respects system Reduce Motion and the optional app preference. The startup animation sequence keeps its original timing and uses Obsidian regardless of wallpaper.

## Attachment fix

The importer called SDK 58's asynchronous `File.copy` and immediately inspected the destination size. That could reject both picker images and completed recordings while the copy was still pending. The importer now awaits the copy, validates the resulting file, and only then returns the persistent filename. Picker image extensions prefer the returned URI over the original library filename, since the picker can re-encode the original. Playback distinguishes loading from a reported native playback error and offers a retry. Device-level permissions, microphone interruptions, and actual encoding still require the iPhone checks below.

## Existing Expo dependencies

| Package | Installed version | Purpose |
| --- | --- | --- |
| `expo-sqlite` | 58.0.18 | Structured local data, transactions, and migrations |
| `expo-file-system` | 58.0.14 | Persistent media and chunked backup I/O |
| `expo-image-picker` | 58.0.10 | Photo library and camera |
| `expo-audio` | 58.0.12 | Voice recording and playback |
| `expo-notifications` | 58.1.9 | Local reminders |
| `expo-document-picker` | 58.0.5 | Backup import from Files |
| `expo-sharing` | 58.0.23 | Backup export through the share sheet |
| `expo-crypto` | 58.0.8 | Stable UUIDs and backup integrity |
| `eslint`, `eslint-config-expo` | 9, 58 | Development lint tooling |

The app also uses the project's existing Expo UI package for the iOS date and time picker. The Expo modules match the bundled native versions referenced by the project’s Expo SDK. See the [SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/) and [local notifications support](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

## iPhone verification

- Cold-launch on the same day and after a date change. Check the gold calendar, moon, welcome, dark transition, and delayed Liquid Glass tab bar. Check the final row of each tab can scroll above the bar.
- Add multiple photos from the library and a camera capture. Record two voice notes, interrupt one, and check play, pause, edit, remove, and reopening after saving. Test denial of camera and microphone permissions and cancelling the picker. With the keyboard open, check that Save, writing tools, and mention suggestions stay reachable.
- Create two people with the same name. Select one by profile, add the same person twice to an entry, edit the date, remove a mention, and delete the profile. Verify counts, history, and surviving mention text.
- Draw a card, switch tabs, and restart Expo Go on the same local date. Verify the reveal with Reduce Motion enabled as well as disabled.
- Change presets, apply a custom colour, replace a wallpaper, and adjust its dimming. Relaunch and confirm that appearance persists while startup stays Obsidian. Enable a reminder for an upcoming time. Export to Files, restore the archive, and verify the wallpaper, profile photos, and audio.
- After loading the bundle, disconnect the device from the network and exercise journal and Social Link edits.

Device tests are necessary for native permissions, picker and share-sheet behavior, presentation, and notification delivery. The automated tests use a real SQLite database and filesystem adapters but do not exercise the Expo Go native bridge.

## Known limits

Draft recovery covers new-entry text and fields. Attachments added to an unsaved draft and edits to an existing entry require saving. Recording is foreground-only. The backup manifest has a 32 MiB metadata limit, while media is copied in chunks. Exports report missing referenced files so the user can remove or replace them before exporting. This project targets the Expo Go mobile runtime. Web storage and mobile media workflows have not been verified for browsers.

## V2 implementation checklist

- [x] Audit and fix attachment import and playback handling.
- [x] Bundle typography, establish shared visual styles, and recolour the calendar and welcome sequences.
- [x] Redesign Activity, the composer, and Social Link.
- [x] Illustrate every Arcana and refine the reading and reveal layouts.
- [x] Add hierarchical settings, persistent appearance, and wallpaper-aware backups.
- [x] Run typechecking, lint, SQLite tests, and Expo Go bundle validation.
- [ ] Run the native-device verification checklist on a physical iPhone.
