// t302: Hive Rounds and Breakwater are off the menu. Their rules are still in the code, and these tests start them straight from the launcher.
// Call it on the survival setup, in place of a click on the old button: it takes the map, squad and time picked there.
export const startOld = (pg, mode) => pg.evaluate((m) => {
  const v = (id) => document.querySelector(id).value, hive = m === 'hive';
  window.__lobby.onSolo({ map: v('#ov-map'), minutes: 0, bots: hive ? +v('#ov-bots') : 0, hive: hive ? +v('#ov-foes') : 0, [hive ? 'hiveRounds' : 'rounds']: true, time: v('#ov-time') });
}, mode);
