// DIAGNOSTIC ONLY - select the original physical keyboard, not a Tihulu port.
// This bypasses Tihulu's mapping, channel allocator and tuning-bend protocol.
// Hold a low key (A3 = MIDI 57), play changing higher notes, then release.
// No generated notes, pedal, wheel, other CC or other pitch processing.
var held = {};

function centsFor(pitch) {
    if (pitch < 60) return 25;
    return [-40, 35, -20][pitch % 3];
}

function HandleMIDI(event) {
    if (!(event instanceof NoteOn) && !(event instanceof NoteOff)) return;
    var channel = event.channel;
    var pitch = event.pitch;
    if (channel % 1 !== 0 || channel < 1 || channel > 16 ||
        pitch % 1 !== 0 || pitch < 0 || pitch > 127) return;
    var key = channel + ":" + pitch;
    if (event instanceof NoteOn && event.velocity > 0) {
        if (held[key]) return;
        event.detune = centsFor(pitch);
        held[key] = {channel: channel, pitch: pitch};
        event.send();
    } else {
        if (!held[key]) return;
        delete held[key];
        event.send();
    }
}

function Reset() {
    Object.keys(held).forEach(function(key) {
        var voice = held[key];
        var off = new NoteOff();
        off.channel = voice.channel;
        off.pitch = voice.pitch;
        off.send();
    });
    held = {};
}
