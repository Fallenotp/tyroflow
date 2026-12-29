// The only code that touches the record. It can read and add a line; it cannot replace or remove anything that anybody was ever told of. See docs/saving.md.
const whole = (line) => { try { return !!JSON.parse(line); } catch { return false; } };   // a line that was cut off is no change; the device that made it sends it again
// read: all of its bytes. add: puts text behind it. settle: comes back when everything in it is really on the disk.
// cut: makes it this many bytes long. All four throw when it cannot be done.
export function recordFile({ read, add, settle, cut }) {
  let turn = Promise.resolve(), settled = false;   // nobody knows what the last start left behind
  const inTurn = (job) => { const mine = turn.then(job, job); turn = mine.catch(() => {}); return mine; };
  // what is told to anybody, that it is there or that it is saved, is on the disk: a device lets go of its own copy when it hears that
  const sure = async () => {
    let bytes = await read(); const end = bytes.lastIndexOf(10) + 1, tail = bytes.subarray(end).toString();   // counted in bytes: some of them may be no letters
    // A last line that was cut off (the disk was full, the power went) was never told to anybody. It goes, because the versions before cannot read a record that has one.
    if (tail && !whole(tail)) { settled = false; await cut(end); bytes = bytes.subarray(0, end); }
    if (!settled) { await settle(); settled = true; } return bytes.toString();
  };
  return {
    lines: () => inTurn(async () => (await sure()).split('\n').filter(whole)),
    // A damaged line in the middle can only come from a version before, or from outside. It stays where it is, and whoever reads the record is told of it.
    damaged: () => inTurn(async () => (await sure()).split('\n').filter((l) => l && !whole(l)).length),
    // Gives back how many there are. A change that is there already, by its name, is not added again: a device sends one again when it did not hear that it arrived.
    add: (change) => inTurn(async () => {
      const text = await sure(), have = text.split('\n').filter(whole), name = typeof change.k === 'string' && change.k ? `"k":${JSON.stringify(change.k)}` : '';
      if (name && have.some((l) => l.includes(name) && JSON.parse(l).k === change.k)) return have.length;
      settled = false; await add(`${text && !text.endsWith('\n') ? '\n' : ''}${JSON.stringify(change)}\n`); await settle(); settled = true; return have.length + 1;
    }),
  };
}
