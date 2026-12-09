// SPDX-License-Identifier: AGPL-3.0-or-later
import { mountMidiPanel } from './midi-panel.js';
import { MidiManager } from './midi.js';
import { profilesFromHost, selectInstrumentProfile } from './instrument-profiles.js';

async function openPairedPanel() {
  const host = window.webkit?.messageHandlers?.pocketPanel;
  if (!host) throw new Error('Open the paired MIDI panel from Pocket Studio.');
  const session = await host.postMessage('route');
  const response = await fetch('./index.html');
  if (!response.ok) throw new Error('The Pocket MIDI panel could not open.');
  const template = new DOMParser().parseFromString(await response.text(), 'text/html');
  const panel = document.importNode(template.getElementById('pocket-midi-panel'), true);
  document.getElementById('paired-panel').append(panel);
  panel.open = true;
  document.documentElement.lang = session.language;
  const midi = new MidiManager();
  midi.setPeerOutput(bytes => host.postMessage(Array.from(bytes)).catch(error => {
    panel.inert = true;
    document.getElementById('paired-panel').textContent = error.message;
  }));
  const destination = {mode:'midi', output:'peer-midi', channel:session.channel};
  const engine = {
    routes: { [session.part]: destination },
    ports: () => ({outputs:[{id:destination.output,name:session.port}]}),
    control: (_, action, value, owner) => midi.control(destination.output, destination.channel, action, value, owner),
    releaseControl: (_, owner) => midi.releaseOwner(owner),
  };
  let profiles = null, reading = false, closed = false;
  const controls = mountMidiPanel(panel, {engine, perform:fn=>fn(), language:()=>session.language,
    currentPart:()=>session.part, getProfile:route=>selectInstrumentProfile(profiles,route.channel)});
  async function refreshProfile() {
    if (reading || closed) return;
    reading = true;
    try {
      const context = await host.postMessage('profile');
      if (!closed) profiles = profilesFromHost(context);
    } catch { profiles = null; }
    finally { reading = false; if (!closed) controls.refresh(); }
  }
  const profileTimer = setInterval(refreshProfile,750);
  void refreshProfile();
  window.addEventListener('pagehide',()=>{closed=true;clearInterval(profileTimer);profiles=null;});
  panel.querySelector('#panel-part').closest('label').hidden = true;
  window.addEventListener('blur', controls.releaseGestures);
  window.addEventListener('pagehide', controls.releaseGestures);
  document.addEventListener('visibilitychange', () => { if (document.hidden) controls.releaseGestures(); });
}
openPairedPanel().catch(error => { document.getElementById('paired-panel').textContent = error.message; });
