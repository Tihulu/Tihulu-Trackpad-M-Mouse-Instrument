// Logic Pro MIDI FX > Scripter. Receive only Tihulu World Keyboard MPE Out.
// Track MIDI In and Out Channel: All. This adapter consumes the tuning bend
// preceding each note on the dedicated lower-zone port. Sustain releases are
// already scheduled by Tihulu. Keep MIDI channel identity for overlapping keys.
var bends = [];
var voices = [];

function HandleMIDI(event) {
    var channel = event.channel;
    if (channel < 2 || channel > 16) return;
    if (event instanceof PitchBend) {
        bends[channel] = event.value;
        return;
    }
    if (event instanceof NoteOn && event.velocity > 0) {
        var bend = bends[channel];
        if (typeof bend !== "number") return;
        var offset = 200 * bend / (bend >= 0 ? 8191 : 8192);
        var target = event.pitch + offset / 100;
        var pitch = Math.max(0, Math.min(127, Math.round(target)));
        voices[channel] = {input: event.pitch, output: pitch};
        event.pitch = pitch;
        event.detune = (target - pitch) * 100;
        event.send();
    } else if (event instanceof NoteOff || event instanceof NoteOn) {
        var voice = voices[channel];
        if (voice && voice.input === event.pitch) {
            event.pitch = voice.output;
            delete voices[channel];
            event.send();
        }
    }
}

function Reset() {
    for (var channel = 2; channel <= 16; channel++) {
        if (voices[channel]) {
            var off = new NoteOff();
            off.channel = channel;
            off.pitch = voices[channel].output;
            off.send();
        }
    }
    voices = [];
    bends = [];
}
