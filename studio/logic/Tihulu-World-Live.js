// Logic Pro MIDI FX > Scripter. Receive only the dedicated World keyboard port.
// MPE Out uses Tihulu's emulated pedal; Logic Out uses native CC64 sustain.
// Track MIDI In and Out Channel: All. Use a polyphonic note-detune receiver,
// not a second MPE pitch-bend processor. The wire bend is tuning data only.
var bends = [];
var voices = [];
var pedalValue = 0;

function sendPedal(value) {
    // Match the channels of all possible NoteOn/NoteOff events. Never
    // forward tuning pitch bends or RPN to the actual instrument.
    for (var channel = 2; channel <= 16; channel++) {
        var pedal = new ControlChange();
        pedal.channel = channel;
        pedal.number = 64;
        pedal.value = value;
        pedal.send();
    }
}

function HandleMIDI(event) {
    var channel = event.channel;
    if (channel === 1 && event instanceof ControlChange && event.number === 64) {
        if (typeof event.value !== "number" || event.value < 0 || event.value > 127 ||
            event.value % 1 !== 0 || event.value === pedalValue) return;
        pedalValue = event.value;
        sendPedal(pedalValue);
        return;
    }
    if (channel < 2 || channel > 16) return;
    if (event instanceof PitchBend) {
        // A new bend is meaningful only before a new attack. It cannot
        // change the detune of an already sounding key or its release tail.
        if (!voices[channel] && typeof event.value === "number" &&
            event.value >= -8192 && event.value <= 8191 && event.value % 1 === 0) {
            bends[channel] = event.value;
        }
        return;
    }
    if (event instanceof NoteOn && event.velocity > 0) {
        if (voices[channel]) return;
        var bend = bends[channel];
        if (typeof bend !== "number") return;
        delete bends[channel];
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
            delete bends[channel];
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
    if (pedalValue !== 0) sendPedal(0);
    pedalValue = 0;
    voices = [];
    bends = [];
}
