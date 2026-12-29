import { useSyncExternalStore } from 'react';
import { useTrouble } from './record';
import { onVoiceNote, readingNote, voiceNote } from './voice';

// What is not saved is kept, and the person is told; nothing is shown while all is well.
export function SavingNote() {
  const { waiting, refused, unkept, damaged } = useTrouble(), some = (n: number, is = 'is', are = 'are') => (n === 1 ? `1 change ${is}` : `${n} changes ${are}`);
  const said = [
    unkept && `${some(unkept)} only in this window, because this device has no room left. Keep the window open until this message goes away.`,
    waiting && `${some(waiting)} not saved yet. ${waiting === 1 ? 'It is' : 'They are'} kept on this device and sent again until there is an answer.`,
    refused && `${some(refused)} too big to save. ${refused === 1 ? 'It is' : 'They are'} kept on this device only.`,
    damaged && `${damaged === 1 ? 'One line' : `${damaged} lines`} of the record on your computer cannot be read. Nothing was taken away from it.`,
  ].filter(Boolean);
  const voice = useSyncExternalStore(onVoiceNote, voiceNote), reading = useSyncExternalStore(onVoiceNote, readingNote);
  return <>{said.length > 0 && <aside className="usage-notice" role="status" data-testid="saving-note"><p><strong>{waiting || refused || unkept ? 'Not everything is saved.' : 'Something cannot be read.'}</strong> {said.join(' ')}</p></aside>}
    {voice && <aside className="usage-notice" role="status" data-testid="voice-note">
      <p>{voice.state === 'slow' ? <><strong>The voice is not ready yet.</strong> What you said is kept and is written down as soon as it is. Keep this page open.</>
        : <><strong>What you said is not written down yet.</strong> The recording is kept while this page is open.</>}</p>
      {voice.again && <button type="button" className="set-btn" onClick={voice.again}>Try again</button>}
      {voice.drop && <button type="button" className="set-btn" onClick={voice.drop}>Let it go</button>}
    </aside>}
    {reading && <aside className="usage-notice" role="status" data-testid="reading-note"><p><strong>The voice is not ready yet.</strong> Your browser's own voice reads this.</p></aside>}</>;
}
