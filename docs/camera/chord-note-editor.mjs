import {normalizeChordSlot, chordOctaveChoices} from "./music.02d1c48ce81ecb6adf2c571a8660590e30141695.mjs";

const pitchClasses = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

// The label names the lowest sounding note so players can choose a register
// without calculating it from the root, inversion or individual voice tuning.
export function createChordOctavePicker({id,onChange}) {
  const element=document.createElement("label"), select=document.createElement("select");
  element.textContent="Chord octave · bass note"; select.id=id; element.append(select);
  let lastChoices="";
  select.addEventListener("change",()=>{ if (!select.disabled) onChange(Number(select.value)); });
  function updateChoices(options,current,locked) {
    const key=JSON.stringify([options,current]);
    if(key!==lastChoices) {
      const nodes=options.map(({offset,label})=>new Option(label,String(offset)));
      if(!options.some(({offset})=>offset===current)) {
        const invalid=new Option("Outside pitch range",String(current)); invalid.disabled=true; nodes.push(invalid);
      }
      select.replaceChildren(...nodes); select.value=String(current); lastChoices=key;
    }
    select.disabled=locked || !options.length;
  }
  return {element,select,updateChoices,update(slot,context,locked) {
    updateChoices(chordOctaveChoices(slot,context),slot.octaveOffset??0,locked);
  }};
}

export function createChordNoteEditor({id, onChange, onError = () => {}}) {
  const element = document.createElement("div");
  element.className = "individualNotes";
  const rows = document.createElement("div");
  rows.className = "individualNoteRows";
  const inversionLabel = document.createElement("label");
  inversionLabel.textContent = "Inversion";
  const inversion = document.createElement("select");
  inversion.id = id + "-inversion";
  inversionLabel.append(inversion);
  const add = document.createElement("button");
  add.type = "button";
  add.textContent = "Add note";
  add.id = id + "-add-note";
  const status = document.createElement("p");
  status.className = "editorError";
  status.setAttribute("role", "status");
  element.append(rows, inversionLabel, add, status);
  let octaveOffset = 0, name = "", disabled = false, controls = [], optionCount=-1;

  function read() {
    if (controls.some(row => row.octave.value.trim() === "" || row.cents.value.trim() === ""))
      throw new RangeError("Give every note an octave and a cent value.");
    return normalizeChordSlot({name, octaveOffset, inversion:Number(inversion.value), notes:controls.map(row => ({
      midi:(Number(row.octave.value) + 1) * 12 + Number(row.note.value),
      cents:Number(row.cents.value)
    }))});
  }

  function changed() {
    try {
      const value = read();
      status.textContent = "";
      onError("");
      onChange(value);
    } catch (error) {
      status.textContent = error.message;
      onError(error.message);
    }
  }

  function updateButtons() {
    for (const control of element.querySelectorAll("input,select,button")) control.disabled = disabled;
    add.disabled = disabled || controls.length >= 12;
    for (const row of controls) row.remove.disabled = disabled || controls.length === 1;
    if (optionCount !== controls.length) {
      const previous = Math.min(Number(inversion.value) || 0, controls.length - 1);
      inversion.replaceChildren(...controls.map((_, index) => new Option(index === 0
        ? "Original voicing" : "Raise lowest " + index + (index === 1 ? " note" : " notes"), String(index))));
      inversion.value = String(previous);
      optionCount=controls.length;
    }
  }

  function appendNote(value) {
    const number = controls.length + 1;
    const row = document.createElement("div");
    row.className = "individualNoteRow";
    const inputs = {};
    for (const [key, title] of [["note", "Note"], ["octave", "Octave"], ["cents", "Cents"]]) {
      const label = document.createElement("label");
      label.textContent = title;
      const input = document.createElement(key === "note" ? "select" : "input");
      input.id = id + "-voice-" + number + "-" + key;
      input.setAttribute("aria-label", "Voice " + number + " " + title.toLowerCase());
      if (key === "note") {
        input.replaceChildren(...pitchClasses.map((pitch, index) => new Option(pitch, String(index))));
        input.value = String(value.midi % 12);
      } else {
        input.type = "number";
        input.min = key === "octave" ? "-1" : "-200";
        input.max = key === "octave" ? "9" : "200";
        input.step = key === "octave" ? "1" : ".01";
        input.value = key === "octave" ? String(Math.floor(value.midi / 12) - 1) : String(value.cents);
      }
      input.addEventListener("change", changed);
      label.append(input);
      row.append(label);
      inputs[key] = input;
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove voice " + number);
    row.append(remove);
    rows.append(row);
    const control = {...inputs, remove, row};
    controls.push(control);
    remove.addEventListener("click", () => {
      const index = controls.indexOf(control);
      controls.splice(index, 1);
      row.remove();
      renumber();
      updateButtons();
      changed();
    });
  }

  function renumber() {
    controls.forEach((row, index) => {
      for (const key of ["note", "octave", "cents"]) {
        row[key].id = id + "-voice-" + (index + 1) + "-" + key;
        row[key].setAttribute("aria-label", "Voice " + (index + 1) + " " + key);
      }
      row.remove.setAttribute("aria-label", "Remove voice " + (index + 1));
    });
  }

  add.addEventListener("click", () => {
    if (add.disabled) return;
    let value;
    try { value = read(); } catch { changed(); return; }
    const occupied = new Set(value.notes.map(note => note.midi));
    let midi = Math.min(127, Math.max(...occupied) + 1);
    while (occupied.has(midi) && midi > 0) midi--;
    appendNote({midi, cents:0});
    updateButtons();
    changed();
    controls.at(-1).note.focus();
  });
  inversion.addEventListener("change", changed);

  return {
    element,
    read,
    setValue(value) {
      const chord = normalizeChordSlot(value);
      if (!chord.notes) throw new RangeError("Choose individual notes for this editor.");
      name = chord.name; octaveOffset = chord.octaveOffset??0;
      controls = [];
      rows.replaceChildren();
      chord.notes.forEach(appendNote);
      updateButtons();
      inversion.value = String(chord.inversion);
      status.textContent = "";
    },
    setOctaveOffset(value) { octaveOffset=value; },
    setName(value) { name = value; },
    setDisabled(value) {
      if (disabled === Boolean(value)) return;
      disabled = Boolean(value); updateButtons();
    }
  };
}
