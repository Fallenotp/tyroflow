import { createRoot } from 'react-dom/client';
import { Editor } from './editor';
import { Shell } from './shell';
import { PlanPanel } from './plan-panel';
import { ChatPanel, ScratchPad } from './side-panels';
import './details.css';
import './friendly.css';

import { DetailsPanel } from './details-panel';

createRoot(document.getElementById('root')!).render(
  <Shell
    talk={<ChatPanel floating />}
    panels={{
      chat: <ChatPanel />,
      canvas: <Editor />,
      scratch: <ScratchPad />,
      extra1: <PlanPanel />,
      extra2: <DetailsPanel id="extra2" />,
    }}
  />
);
