// SPDX-License-Identifier: AGPL-3.0-or-later
import {SoundEngine as PanelSoundEngine} from '../mobile-studio/audio.js';

export class SoundEngine extends PanelSoundEngine {
  releaseInputNotes(index) {
    for(const voice of [...this._voices])
      if(voice.player===index && String(voice.key).startsWith('input:'))this._dispose(voice);
  }
}
