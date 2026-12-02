// Logic Pro MIDI FX > Scripter. Receive only the dedicated World keyboard port.
// MPE Out uses Tihulu's emulated pedal; Logic Out uses native CC64 sustain.
// Track MIDI In and Out Channel: All. Use a polyphonic note-detune receiver,
// not a second MPE pitch-bend processor. Member bends are tuning data;
// channel 1 carries separate performance bend and expressive CCs.
var bends = [];
var voices = [];
// The receiving instrument may already have a saved or latched value.
// Suppress repeats only after forwarding a value in this session.
var pedalValue = null;
var performanceBend = null;
var performanceCC = {};
var PluginParameters = [{name: "Trace routing", type: "checkbox", defaultValue: 0}];
var traceRouting = false;
var traceBudget = 24;
var warned = {};

function warnOnce(key, message) {
    if (warned[key]) return;
    warned[key] = true;
    Trace("TIHULU World: " + message);
}

function traceDetail(message) {
    if (!traceRouting || traceBudget <= 0) return;
    traceBudget--;
    Trace("TIHULU World: " + message);
    if (traceBudget === 0) Trace("TIHULU World: trace limit reached; toggle Trace routing to capture again.");
}

function ParameterChanged(index, value) {
    if (index !== 0) return;
    traceRouting = value === 1;
    if (traceRouting) {
        traceBudget = 24;
        warned = {};
        Trace("TIHULU World: listening for bends and notes on channels 2-16, pedal on channel 1.");
    }
}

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

// The new Logic port reserves channel 1 for performance expression.
function allowedPerformanceCC(number) {
    return number === 1 || number === 4 || number === 7 ||
           number === 11 || number === 74;
}
function neutralPerformanceCC(number) {
    return number === 7 || number === 11 ? 127 : 0;
}
function sendPerformanceBend(value) {
    for (var channel = 2; channel <= 16; channel++) {
        var bend = new PitchBend();
        bend.channel = channel;
        bend.value = value;
        bend.send();
    }
}
function sendPerformanceCC(number, value) {
    for (var channel = 2; channel <= 16; channel++) {
        var cc = new ControlChange();
        cc.channel = channel;
        cc.number = number;
        cc.value = value;
        cc.send();
    }
}

function HandleMIDI(event) {
    var channel = event.channel;
    if (channel === 1 && event instanceof PitchBend) {
        var value = event.value;
        if (typeof value !== "number" || value < -8192 || value > 8191 ||
            value % 1 !== 0 || value === performanceBend) return;
        performanceBend = value;
        sendPerformanceBend(value);
        traceDetail("performance bend " + value);
        return;
    }
    if (channel === 1 && event instanceof ControlChange && allowedPerformanceCC(event.number)) {
        var number = event.number;
        var ccValue = event.value;
        if (typeof ccValue !== "number" || ccValue < 0 || ccValue > 127 ||
            ccValue % 1 !== 0) return;
        if (performanceCC[number] === ccValue) return;
        performanceCC[number] = ccValue;
        sendPerformanceCC(number, ccValue);
        traceDetail("performance CC" + number + " = " + ccValue);
        return;
    }
    if (channel === 1 && event instanceof ControlChange && event.number === 64) {
        if (typeof event.value !== "number" || event.value < 0 || event.value > 127 ||
            event.value % 1 !== 0 || event.value === pedalValue) return;
        pedalValue = event.value;
        sendPedal(pedalValue);
        traceDetail("CC64 " + pedalValue);
        return;
    }
    if (typeof channel !== "number" || channel < 2 || channel > 16 || channel % 1 !== 0) {
        if (event instanceof NoteOn && event.velocity > 0) {
            warnOnce("channel", "Note arrived on channel " + channel + ". Select the dedicated Tihulu World output, not the physical keyboard; set MIDI In and Out Channel to All.");
        }
        return;
    }
    if (event instanceof PitchBend) {
        // A new bend is meaningful only before a new attack. It cannot
        // change the detune of an already sounding key or its release tail.
        if (!voices[channel] && typeof event.value === "number" &&
            event.value >= -8192 && event.value <= 8191 && event.value % 1 === 0) {
            bends[channel] = event.value;
            traceDetail("bend ch " + channel + " = " + event.value);
        } else if (voices[channel]) {
            warnOnce("heldBend", "Bend on an occupied member ignored to preserve the held note. Check channel routing and stop/restart if this repeats.");
        } else {
            delete bends[channel];
            warnOnce("invalidBend", "Invalid tuning bend rejected.");
        }
        return;
    }
    if (event instanceof NoteOn && event.velocity > 0) {
        if (voices[channel]) {
            warnOnce("occupied", "Another attack arrived on an occupied member channel " + channel + ". Preserve MIDI channel identity (All, not Round Robin). Stop and rearm with keys and pedal up.");
            return;
        }
        var bend = bends[channel];
        if (typeof bend !== "number") {
            warnOnce("missingBend", "Missing tuning bend before note on channel " + channel + ". Note muted rather than losing its comma. Check the World port and channel settings; restart after loading the script.");
            return;
        }
        delete bends[channel];
        var offset = 200 * bend / (bend >= 0 ? 8191 : 8192);
        var target = event.pitch + offset / 100;
        var pitch = Math.max(0, Math.min(127, Math.round(target)));
        voices[channel] = {input: event.pitch, output: pitch};
        event.pitch = pitch;
        var detune = (target - pitch) * 100;
        event.detune = detune;
        event.send();
        if (traceRouting && traceBudget > 0) {
            traceDetail("note ch " + channel + " input " + voices[channel].input + " -> " + pitch + " + " + detune.toFixed(3) + " cents");
        }
    } else if (event instanceof NoteOff || event instanceof NoteOn) {
        var voice = voices[channel];
        if (voice && voice.input === event.pitch) {
            event.pitch = voice.output;
            delete voices[channel];
            delete bends[channel];
            event.send();
            traceDetail("release ch " + channel + " pitch " + event.pitch);
        } else if (voice) {
            warnOnce("releaseMismatch", "Note release does not match the held member. Stop and rearm to prevent a stuck note.");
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
    if (pedalValue !== null && pedalValue !== 0) sendPedal(0);
    if (performanceBend !== null && performanceBend !== 0) sendPerformanceBend(0);
    [1, 4, 7, 11, 74].forEach(function(number) {
        var neutral = neutralPerformanceCC(number);
        if (typeof performanceCC[number] === "number" && performanceCC[number] !== neutral) {
            sendPerformanceCC(number, neutral);
        }
    });
    pedalValue = null;
    performanceBend = null;
    performanceCC = {};
    voices = [];
    bends = [];
    warned = {};
    if (traceRouting) Trace("TIHULU World: receiver reset; release all keys and restart the World keyboard if needed.");
}
