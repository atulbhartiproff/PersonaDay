const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { after, test } = require('node:test');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const sqlite = new DatabaseSync(':memory:');
const plain = row => row === undefined ? null : { ...row };
const opened = {
  execAsync: async sql => sqlite.exec(sql),
  getFirstAsync: async (sql, ...args) => plain(sqlite.prepare(sql).get(...args)),
  getAllAsync: async (sql, ...args) => sqlite.prepare(sql).all(...args).map(plain),
  runAsync: async (sql, ...args) => sqlite.prepare(sql).run(...args),
  closeAsync: async () => {},
  prepareAsync: async sql => {
    const statement = sqlite.prepare(sql);
    return { executeAsync: async (...args) => statement.run(...args), finalizeAsync: async () => {} };
  },
  withTransactionAsync: async fn => {
    sqlite.exec('BEGIN');
    try { await fn(); sqlite.exec('COMMIT'); }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  },
};

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'personaday-test-'));
const paths = { document: path.join(temp, 'docs'), cache: path.join(temp, 'cache') };
for (const directory of Object.values(paths)) fs.mkdirSync(directory);
const sharedBackup = path.join(temp, 'shared.pday');

class TestFile {
  constructor(parent, name) {
    this.uri = name ? path.join(parent.uri ?? parent, name) : parent;
    this.name = path.basename(this.uri);
  }
  get exists() { return fs.existsSync(this.uri); }
  get size() { return this.exists ? fs.statSync(this.uri).size : 0; }
  create() { fs.writeFileSync(this.uri, '', { flag:'wx' }); }
  delete() { fs.unlinkSync(this.uri); }
  async copy(target) {
    await new Promise(resolve => setImmediate(resolve));
    fs.copyFileSync(this.uri, target.uri);
  }
  async digest() { return createHash('sha256').update(fs.readFileSync(this.uri)).digest('hex'); }
  open() {
    const descriptor = fs.openSync(this.uri, 'r+');
    let offset = 0;
    const size = this.size;
    return { size, close: () => fs.closeSync(descriptor),
      readBytes: async length => {
        const data = new Uint8Array(length);
        const count = fs.readSync(descriptor, data, 0, length, offset);
        offset += count;
        return data.subarray(0, count);
      },
      writeBytes: async data => { offset += fs.writeSync(descriptor, data, 0, data.length, offset); },
    };
  }
}
class TestDirectory {
  constructor(parent, name) { this.uri = path.join(parent, name); }
  get exists() { return fs.existsSync(this.uri); }
  create() { fs.mkdirSync(this.uri, { recursive:true }); }
  list() { return fs.readdirSync(this.uri).map(name => new TestFile(this, name)); }
}
after(() => { sqlite.close(); fs.rmSync(temp, { recursive:true, force:true }); });

const load = Module._load;
Module._load = function (request, ...args) {
  if (request === 'expo-sqlite') return { openDatabaseAsync: async () => opened };
  if (request === 'expo-crypto') return {
    randomUUID, CryptoDigestAlgorithm:{ SHA256:'SHA-256' },
    digest: async (_algorithm, bytes) => Uint8Array.from(createHash('sha256').update(bytes).digest()).buffer,
  };
  if (request === 'expo-file-system') return { File:TestFile, Directory:TestDirectory, Paths:paths };
  if (request === 'expo-sharing') return {
    isAvailableAsync: async () => true, shareAsync: async uri => fs.copyFileSync(uri, sharedBackup),
  };
  if (request === 'expo-document-picker' || request === 'expo-image-picker') return {};
  if (request === '@react-native-async-storage/async-storage') return { __esModule:true, default:{ removeItem:async () => {} } };
  return load.call(this, request, ...args);
};
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};
const activities = require('../src/data/activities.ts');
const people = require('../src/data/people.ts');
const tarot = require('../src/data/tarot.ts');
const { read, write } = require('../src/data/database.ts');
const { migrations, tables } = require('../src/data/schema.ts');
const { getDateKey, addDays, parseDateKey } = require('../src/utils/calendar.ts');
const { dayBounds, parseDateTime, streaks } = require('../src/domain/dates.ts');
const { freshness, tiers } = require('../src/domain/freshness.ts');
const { arcana } = require('../src/domain/arcana.ts');
const { updateMentions } = require('../src/domain/mentions.ts');
const { backupVersion, backupMagic, prefixSize, decodeManifest, encodeManifest } = require('../src/domain/backupFormat.ts');
const { defaults, getReminders, saveReminders } = require('../src/data/preferences.ts');
const draftPerson = name => ({
  name, nickname: null, photo: null, category: 'Friends', birthday: null, phone: null,
  email: null, details: null, interests: null, likes: null, dislikes: null, occupation: null,
  location: null, rank: null, favourite: 0, archived: 0,
});
const draftActivity = (body, occurred, mentions = []) => ({
  title: 'Dinner', body, occurred, mentions, category: 'Meals', tags: ['Food','food','Memory'],
  attachments: [], favourite: 0, pinned: 0, mood: 'Calm',
});

test('migration initializes an empty database, enables foreign keys, and rolls back a failed transaction', async () => {
  assert.equal(await read(async db => (await db.getFirstAsync('PRAGMA user_version')).user_version), migrations.length);
  assert.equal(await read(async db => (await db.getFirstAsync('PRAGMA foreign_keys')).foreign_keys), 1);
  assert.deepEqual(await activities.listActivities({}, 0, 10), []);
  const installed = await opened.getAllAsync("SELECT name FROM sqlite_master WHERE type='table'");
  assert(tables.every(table => installed.some(row => row.name === table)));
  await assert.rejects(write(async db => {
    await db.runAsync('INSERT INTO tags VALUES (?)', 'Rollback');
    await db.runAsync('INSERT INTO activity_tags VALUES (?,?)', 'missing-activity', 'Rollback');
  }), /FOREIGN KEY/);
  assert.equal(await opened.getFirstAsync('SELECT name FROM tags WHERE name=?', 'Rollback'), null);
  assert.equal(await opened.getFirstAsync('SELECT value FROM app_settings WHERE key=?', 'missing'), null);
  assert.deepEqual(await getReminders(), defaults);
  await assert.rejects(saveReminders({ ...defaults, tarot: { enabled: true, time: '24:00' } }), /HH:MM/);
  assert.deepEqual(await getReminders(), defaults);
  const journal = { enabled: true, time: '20:15' };
  await saveReminders({ ...defaults, journal });
  assert.deepEqual((await getReminders()).journal, journal);
});

test('activity and people CRUD keep manual and linked interaction histories consistent', async () => {
  const rahul = await people.savePerson(draftPerson('Rahul'), [{ label:'Language',value:'Tamil' }]);
  const otherRahul = await people.savePerson(draftPerson('Rahul'), []);
  const priya = await people.savePerson(draftPerson('Priya'), []);
  assert.deepEqual((await people.getPerson(rahul)).fields, [{ label:'Language', value:'Tamil' }]);
  assert.equal((await people.getPerson(otherRahul)).person.last, null);
  const early = parseDateTime('2026-11-14', '12:30');
  const later = parseDateTime('2026-12-12', '18:45');
  assert.deepEqual(updateMentions('@Rahul @Rahul', '@Rahul', [
    { person_id:rahul, start:0, label:'@Rahul' },
    { person_id:otherRahul, start:7, label:'@Rahul' },
  ], { start:0, end:7 }), [{ person_id:otherRahul, start:0, label:'@Rahul' }]);
  const body = '@Rahul met @Priya and @Rahul';
  const links = [
    { person_id: rahul, start: 0, label: '@Rahul' },
    { person_id: priya, start: body.indexOf('@Priya'), label: '@Priya' },
    { person_id: rahul, start: body.lastIndexOf('@Rahul'), label: '@Rahul' },
  ];
  const activity = await activities.saveActivity(draftActivity(body, later, links));
  assert.equal((await activities.getActivity(activity)).tags.length, 2);
  assert.equal((await people.getPerson(rahul)).person.count, 1);
  assert.equal((await people.getPerson(priya)).person.count, 1);
  assert.equal((await people.getPerson(otherRahul)).person.count, 0);
  const manual = await people.saveInteraction(rahul, early, 'Phone call', 'Discussed plans');
  const interaction = (await people.personHistory(rahul, 10, 0)).find(item => !item.activity_id);
  assert.equal(manual.changes, 1);
  assert.equal((await people.getManualInteraction(rahul, interaction.id)).body, 'Discussed plans');
  assert.equal((await people.getPerson(rahul)).person.last, later);
  assert.equal((await people.getPerson(rahul)).person.count, 2);
  await people.saveInteraction(rahul, later + 1000, 'Video call', null, interaction.id);
  assert.equal((await people.getPerson(rahul)).person.last, later + 1000);
  await people.deleteInteraction(interaction.id);
  assert.equal((await people.getPerson(rahul)).person.last, later);

  await people.saveNote(rahul, 'First note');
  const note = (await people.getPerson(rahul)).notes[0];
  await people.saveNote(rahul, 'Updated note', note.id);
  assert.equal((await people.getPerson(rahul)).notes[0].created, note.created);
  assert.equal((await people.getPerson(rahul)).notes[0].body, 'Updated note');
  await people.deleteNote(note.id);
  assert.equal((await people.getPerson(rahul)).notes.length, 0);

  await people.savePerson(draftPerson('R. Updated'), [], rahul);
  for (const search of ['R. Updated','Priya','Food','Meals','dinn','met']) {
    assert.equal((await activities.listActivities({ search }, 0, 10))[0].id, activity);
  }
  assert.equal((await activities.listActivities({ person: otherRahul }, 0, 10)).length, 0);
  assert.equal((await activities.listActivities({ from:'2026-12-12', to:'2026-12-12', mood:'Calm', tags:['food'], person:rahul }, 0, 10)).length, 1);
  assert.equal((await activities.listActivities({ image:true }, 0, 10)).length, 0);
  assert.equal((await people.connectionsToday('2026-12-12')).find(p => p.id === rahul).count, 1);

  const updated = '@Rahul met a friend';
  await activities.saveActivity(draftActivity(updated, early, updateMentions(body, updated, links)), activity);
  assert.equal((await people.getPerson(rahul)).person.last, early);
  assert.equal((await people.getPerson(priya)).person.last, null);
  assert.equal((await people.connectionsToday('2026-12-12')).length, 0);

  const pin = await activities.saveActivity({ ...draftActivity('Earlier, pinned', early - 1000), pinned: 1, favourite: 1,
    attachments: [{ id:randomUUID(), kind:'image', file:'fixture.jpg', duration:null }] });
  const final = await activities.saveActivity({ ...draftActivity('Final unpinned', later), title: 'Zebra' });
  assert.deepEqual((await activities.listActivities({ sort:'Newest' }, 0, 3)).map(x => x.id), [pin, final, activity]);
  assert.deepEqual((await activities.listActivities({ sort:'Oldest' }, 0, 3)).map(x => x.id), [pin, activity, final]);
  assert.deepEqual((await activities.listActivities({ sort:'Title' }, 1, 1)).map(x => x.id), [activity]);
  assert.deepEqual((await activities.listActivities({ favourite:true, image:true, pinned:true }, 0, 5)).map(x => x.id), [pin]);
  const statistics = await activities.journalStats('2026-12-12');
  assert.equal(statistics.totals.total, 3);
  assert.equal(statistics.totals.month, 1);
  assert.equal(statistics.current, 1);
  assert.equal((await activities.monthCounts('2026-11-01', '2026-12-01'))[0].count, 2);
  assert.equal((await people.socialStats('2026-11-14')).totals.mentions, 1);

  await people.setArchived(rahul, true);
  assert.equal((await people.getPerson(rahul)).person.count, 1);
  assert.equal((await people.socialStats('2026-11-14')).totals.mentions, 0);
  await people.deletePerson(rahul);
  const historical = await activities.getActivity(activity);
  assert.equal(historical.body, updated);
  assert.equal(historical.mentions[0].person_id, null);
  assert.equal(historical.mentions[0].label, '@Rahul');
  await activities.saveActivity(draftActivity('@Priya', later, [{ person_id:priya, start:0, label:'@Priya' }]), activity);
  await activities.deleteActivity(activity);
  assert.equal(await activities.getActivity(activity), null);
  assert.equal((await people.getPerson(priya)).person.count, 0);
  assert(await activities.getActivity(final));
});

test('all freshness boundaries, no-history profiles, DST, date rollover and reconnect ordering', () => {
  const day = '2026-03-11';
  const date = parseDateKey(day);
  for (const [index, tier] of tiers.entries()) {
    assert.equal(freshness(addDays(date, -tier.min).getTime(), day).label, tier.label);
    if (index < 6) assert.equal(freshness(addDays(date, -(tiers[index + 1].min - 1)).getTime(), day).label, tier.label);
  }
  assert.equal(freshness(null, day).label, 'No interactions yet');
  assert.equal(freshness(addDays(date, 1).getTime(), day).days, 0);
  assert.equal(freshness(addDays(date, -7).getTime(), day).days, 7);
  assert.throws(() => parseDateTime('2026-02-29','12:00'), /valid date/);
  assert.equal(getDateKey(new Date(parseDateTime('2024-02-29','12:00'))), '2024-02-29');
  const [start, end] = dayBounds('2026-03-08');
  assert(end - start === 23 * 3600000 || end - start === 24 * 3600000);
  const people = [
    { id:'recent', last:addDays(date,-27).getTime(), archived:0 },
    { id:'old', last:addDays(date,-29).getTime(), archived:0 },
    { id:'oldest', last:addDays(date,-60).getTime(), archived:0 },
    { id:'archived', last:addDays(date,-90).getTime(), archived:1 },
    { id:'new', last:null, archived:0 },
  ];
  const suggestions = tarot.reconnectPeople(people, dayBounds(getDateKey(addDays(date,-27)))[0]);
  assert.deepEqual(suggestions.overdue.map(x => x.id), ['oldest','old']);
  assert.deepEqual(suggestions.unrecorded.map(x => x.id), ['new']);
  assert.deepEqual(streaks(['2026-03-07','2026-03-08','2026-03-09','2026-03-09','2026-03-11'], '2026-03-11'), { current:1,longest:3 });
  assert.deepEqual(streaks(['2026-03-07','2026-03-08','2026-03-09'], '2026-03-10'), { current:3,longest:3 });
  assert.deepEqual(streaks(['2026-03-07'], '2026-03-11'), { current:0,longest:1 });
});

test('daily tarot is idempotent and preserves history without filling missed dates', async context => {
  context.mock.timers.enable({ apis:['Date'], now:new Date(2026, 11, 12, 13) });
  const firstDay = getDateKey(new Date());
  assert.equal(arcana.length, 22);
  assert.equal(new Set(arcana.map(item => item.interpretation)).size, 22);
  assert.equal(await tarot.getReading(firstDay), null);
  const [first, again] = await Promise.all([tarot.revealReading(firstDay), tarot.revealReading(firstDay)]);
  assert.deepEqual(first, again);
  assert.deepEqual(await tarot.getReading(firstDay), first);
  context.mock.timers.setTime(new Date(2026, 11, 14, 13).getTime());
  const secondDay = getDateKey(new Date());
  await assert.rejects(tarot.revealReading(firstDay), /new day/);
  assert.equal(await tarot.getReading('2026-12-13'), null);
  await tarot.revealReading(secondDay);
  assert.deepEqual((await tarot.readingHistory(10)).map(row => row.day), [secondDay, firstDay]);
});

test('backup manifest round-trips Unicode and rejects invalid versions, lengths and media references', () => {
  const rows = Object.fromEntries(tables.map(table => [table, []]));
  rows.activities.push({ title:'Café ✨' });
  rows.activity_attachments.push({ file:'one.m4a' });
  const original = { version:backupVersion, schema:migrations.length, rows,
    media:[{ name:'one.m4a', size:12, digest:'a'.repeat(64) }] };
  const bytes = encodeManifest(original);
  assert.deepEqual(decodeManifest(bytes, 12), original);
  assert.throws(() => decodeManifest(bytes, 13), /valid PersonaDay backup/);
  assert.throws(() => decodeManifest(encodeManifest({ ...original, version:99 }), 12), /unsupported/);
  assert.throws(() => decodeManifest(encodeManifest({ ...original, media:[{ ...original.media[0], name:'../one.m4a' }] }), 12));
  assert.throws(() => decodeManifest(encodeManifest({ ...original, media:[{ ...original.media[0], name:'orphan.m4a' }] }), 12));
});


test('portable backup restores audio and profile media, and rejects corruption without replacing live records', async () => {
  const { exportBackup, restoreBackup, eraseDiary } = require('../src/services/backup.ts');
  const { reserveMedia, releaseMedia, mediaFile } = require('../src/services/media.ts');
  await eraseDiary();
  const voice = reserveMedia('m4a');
  const photo = reserveMedia('jpg');
  fs.writeFileSync(voice.uri, Buffer.from([9, 8, 7, 6, 5]));
  fs.writeFileSync(photo.uri, Buffer.from([1, 2, 3, 4]));
  const id = await people.savePerson({ ...draftPerson('Éloïse'), photo:photo.name }, []);
  await people.saveNote(id, 'A private note');
  const entry = await activities.saveActivity({ ...draftActivity('@Éloïse', Date.now(), [{ person_id:id,start:0,label:'@Éloïse' }]),
    attachments:[{ id:randomUUID(),kind:'audio',file:voice.name,duration:1100 }] });
  releaseMedia(voice.name);
  releaseMedia(photo.name);
  const progress = [];
  await exportBackup(message => progress.push(message));
  assert(progress.some(message => message.startsWith('Exporting media')));
  const original = fs.readFileSync(sharedBackup);
  const corruptPath = path.join(temp, 'corruption.pday');

  const corruptMedia = Buffer.from(original);
  corruptMedia[corruptMedia.length - 1] ^= 1;
  fs.writeFileSync(corruptPath, corruptMedia);
  await assert.rejects(restoreBackup(new TestFile(corruptPath), () => {}), /media file failed/);
  assert.equal((await people.getPerson(id)).person.photo, photo.name);

  // Construct a valid archive whose invalid foreign key is detected during the database restore.
  const manifestLength = original.readUInt32BE(4);
  const mediaBytes = original.subarray(prefixSize + manifestLength);
  const manifest = decodeManifest(original.subarray(prefixSize, prefixSize + manifestLength), mediaBytes.length);
  manifest.rows.person_notes[0].person_id = randomUUID();
  const bytes = encodeManifest(manifest);
  const prefix = Buffer.alloc(prefixSize);
  prefix.writeUInt32BE(backupMagic, 0);
  prefix.writeUInt32BE(bytes.length, 4);
  createHash('sha256').update(bytes).digest().copy(prefix, 8);
  fs.writeFileSync(corruptPath, Buffer.concat([prefix, bytes, mediaBytes]));
  await assert.rejects(restoreBackup(new TestFile(corruptPath), () => {}), /FOREIGN KEY/);
  assert.equal((await people.getPerson(id)).notes[0].body, 'A private note');
  assert(mediaFile(voice.name).exists);

  await eraseDiary();
  assert.equal(await people.getPerson(id), null);
  await restoreBackup(new TestFile(sharedBackup), () => {});
  const restored = await people.getPerson(id);
  assert.equal(restored.person.name, 'Éloïse');
  assert.equal(restored.person.count, 1);
  assert.equal(restored.notes[0].body, 'A private note');
  assert.notEqual(restored.person.photo, photo.name);
  assert.deepEqual([...fs.readFileSync(mediaFile(restored.person.photo).uri)], [1, 2, 3, 4]);
  const journal = await activities.getActivity(entry);
  assert.equal(journal.mentions[0].person_id, id);
  assert.equal(journal.attachments[0].duration, 1100);
  assert.deepEqual([...fs.readFileSync(mediaFile(journal.attachments[0].file).uri)], [9, 8, 7, 6, 5]);
});

test('media import waits for the asynchronous copy before returning a document reference', async () => {
  const { importMedia, mediaFile, releaseMedia, collectMedia } = require('../src/services/media.ts');
  const source = new TestFile(paths.cache, 'picker.jpg');
  fs.writeFileSync(source.uri, Buffer.from([1, 3, 8]));
  const name = await importMedia(source.uri, 'jpg');
  source.delete();
  assert.deepEqual([...fs.readFileSync(mediaFile(name).uri)], [1, 3, 8]);
  await collectMedia();
  assert(mediaFile(name).exists);
  releaseMedia(name);
  await collectMedia();
  assert.equal(mediaFile(name).exists, false);
});

test('appearance survives backup and wallpaper paths are remapped during restore', async () => {
  const { validBackground, defaultAppearance, readAppearance, appearanceKey } = require('../src/domain/appearance.ts');
  const { getAppPreference, setAppPreference } = require('../src/data/preferences.ts');
  const { importMedia, mediaFile, releaseMedia, collectMedia } = require('../src/services/media.ts');
  const { exportBackup, restoreBackup, eraseDiary } = require('../src/services/backup.ts');
  assert(validBackground('#211629'));
  assert.equal(validBackground('#ffffff'), false);
  assert.equal(readAppearance(JSON.stringify({ ...defaultAppearance, wallpaper:'../photo.jpg' })), null);
  const source = new TestFile(paths.cache, 'background.jpg');
  fs.writeFileSync(source.uri, Buffer.from([42, 11, 20]));
  const wallpaper = await importMedia(source.uri, 'jpg');
  const appearance = { ...defaultAppearance, wallpaper, background:'#211629', reduced:true };
  await setAppPreference(appearanceKey, JSON.stringify(appearance));
  releaseMedia(wallpaper);
  await collectMedia();
  assert(mediaFile(wallpaper).exists);
  await setAppPreference('activity:sort', 'Oldest');
  await setAppPreference('tarot:animate', 'false');
  await exportBackup(() => {});
  await eraseDiary();
  assert.equal(mediaFile(wallpaper).exists, false);
  await restoreBackup(new TestFile(sharedBackup), () => {});
  const restored = readAppearance(await getAppPreference(appearanceKey));
  assert.notEqual(restored.wallpaper, wallpaper);
  assert.deepEqual({ ...restored, wallpaper }, appearance);
  assert.deepEqual([...fs.readFileSync(mediaFile(restored.wallpaper).uri)], [42, 11, 20]);
  assert.equal(await getAppPreference('activity:sort'), 'Oldest');
  assert.equal(await getAppPreference('tarot:animate'), 'false');
});

test('renaming and removing labels preserves the records that reference them', async () => {
  const { listNames, saveName, removeName } = require('../src/data/management.ts');
  const entry = await activities.saveActivity(draftActivity('Shared memory', Date.now()));
  const person = await people.savePerson(draftPerson('Someone'), []);
  await saveName('categories', 'evening meals', 'Meals');
  assert.equal((await activities.getActivity(entry)).category, 'evening meals');
  await saveName('categories', 'Evening Meals', 'evening meals');
  assert.equal((await activities.getActivity(entry)).category, 'Evening Meals');
  await saveName('tags', 'Keepsake', 'Memory');
  assert((await activities.getActivity(entry)).tags.includes('Keepsake'));
  await saveName('relationship_categories', 'Family', 'Friends');
  assert.equal((await people.getPerson(person)).person.category, 'Family');
  await removeName('categories', 'Evening Meals');
  await removeName('tags', 'Keepsake');
  await removeName('relationship_categories', 'Family');
  assert.equal((await activities.getActivity(entry)).category, null);
  assert.equal((await activities.getActivity(entry)).body, 'Shared memory');
  assert.equal((await activities.getActivity(entry)).tags.includes('Keepsake'), false);
  assert.equal((await people.getPerson(person)).person.category, null);
  assert(!(await listNames('categories')).some(item => item.name === 'Evening Meals'));
});
