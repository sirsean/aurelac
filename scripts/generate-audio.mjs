import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';

const cues = {
  cut: [0.5, 'Instant close-up Foley of a fine scalpel making one short clean incision through thick damp plant skin. A tiny crisp wet tick, immediately at the start.'],
  fold: [0.5, 'One quick light click as a fine steel blade finishes slicing a taut fleshy plant fold. Close-up macro Foley, no echo.'],
  drag: [0.5, 'A short tactile scrape as a dull scalpel drags slowly against tough damp plant hide. Rough low friction, close dry mix.'],
  spray: [0.5, 'One brief press of a hand-pumped spray nozzle, with immediate fine pressurized droplets spattering on wet tissue. Close dry Foley.'],
  wipe: [0.5, 'One fast gritty pass of a small cloth lifting wet sticky resin from a polished crystal. Soft close-up texture.'],
  release: [0.5, 'A supple wet strip of thick plant skin separates cleanly from adhesive tissue with a short delicate suction pop.'],
  tear: [0.5, 'Sharp sudden irregular rip of a tough wet plant membrane tearing incorrectly. Fibrous texture and a short sticky snap.'],
  stone: [0.5, 'One short crisp ceramic whetstone stroke against a small metal scalpel. Immediate fine granular scrape.'],
  rupture: [2.4, 'A contained organic blister bursts with a wet low pop, then harsh chemical vapor rushes and dwindles to a thin corrosive hiss. Single close sound, subdued and unsettling.'],
  case: [0.5, 'A small hand-carried padded specimen case shuts with one solid mechanical latch click and a muted hollow thump.'],
  rim: [0.5, 'One tiny mineral crystal chips against the hard rim of a case, a high brittle crack and a smaller tick.'],
  depart: [0.7, 'Short mechanical departure acknowledgment from a battered industrial transport, a low pneumatic clunk followed by a quick gritty analog confirmation tone.'],
  horn: [1.1, 'Two warning blasts from a worn ship bulkhead buzzer, low and insistent. Close, gritty electrical signal, with a quick decay.'],
  sale: [0.6, 'A small industrial port cashier token mechanism, one compact positive coin clink and a warm analog confirmation pip.'],
  scan: [0.6, 'A battered handheld field resonator sends one short pulse, a tactile hard click followed by a slightly rising chirrup with a grainy analog pickup.'],
  'lift-spot': [0.5, 'A brief dry static tick with a thin hard warning chirp from an industrial tally sensor sweeping a tray.'],
  'lift-caught': [0.9, 'A small tally desk alarm catches a hand in the tray, one abrupt ugly descending electronic buzz with a dry relay clack.'],
  'pod-release': [0.7, 'A heavy mounting pin retracts with a gritty metallic clack and a small pneumatic hiss heard from inside a worn industrial drop pod.'],
  'pod-ignition': [1.4, 'Inside a rickety old drop pod, a short starter chatter catches into a heavy rough low thruster burn. Confined hull resonance and a vibrating loose bracket.'],
  'pod-rattle': [0.6, 'One quick irregular burst of metallic panel rattle from loose old fasteners in a cramped industrial cockpit jolted by turbulence.'],
  'pod-impact': [1.0, 'One sudden deep mechanical impact from inside a little metal vehicle, with a short settling clank of the hull and fasteners. Weighty but small-scale.'],
  'acid-leak': [0.65, 'A tiny close pressurized spit of liquid from one puncture in moist plant tissue, immediately followed by a short thin fizz. Small close warning sound with a dry tail.'],
  'blister-out': [0.55, 'An already severed grape-sized fleshy plant sac is pulled out of a shallow cavity. A short low tacky suction release and light wet flap, close macro Foley.'],
  fazer: [0.52, 'One very short fine aerosol burst from a small metal atomizer onto a coated crystal. Crisp valve attack and bright tight liquid mist hiss. Close dry recording.'],
  'gear-fit': [0.6, 'A compact industrial tool module slides a short way into a field kit and locks with one satisfying chunky metal detent. Dead close and understated.'],
  'grip-snag': [0.5, 'A short low elastic creak from wet tough plant skin stretching against a lip and holding. The material stays attached. Close macro Foley.'],
  'kit-load': [0.5, 'A hand loads one small plastic dose cartridge into a lined kit slot. Tiny hollow tick and a soft fabric scrape, quiet close Foley.'],
  'ledger-stamp': [0.55, 'A heavy mechanical date stamp punches one small paper ticket on a frontier station counter. Quick dry click-thunk and slight paper flick.'],
  'lift-clear': [0.6, 'A small hard mineral bead slips into the lining of a fabric coat pocket. Discreet soft fabric slide and low padded tick, very close.'],
  'pearl-ready': [0.62, 'One tiny high clear glasslike ping, the faint resonance of a polished mineral being uncovered under a work lamp. Delicate, dry, and brief.'],
  'pearl-seat': [0.5, 'A little heavy gemstone is set into a soft fitted padded recess. A quiet low cushioned knock with a very short lining rustle. Open case.'],
  'pearl-stow': [0.75, 'Immediate close Foley: a hard little mineral bead taps gently onto a felt tray first, then the tray slides an inch along a wooden rail. Two soft, distinct motions.'],
  'pod-dock': [0.95, 'Inside a cramped drop pod as heavy docking jaws close from both sides, metallic double clunk, deep coupling knock, then a short pneumatic seal hiss.'],
  'pump-empty': [0.5, 'A tiny dry double click from a handheld spray nozzle and a brief hollow puff of empty air. Quiet, clear, close Foley.'],
  'scan-hit': [0.69, 'A worn handheld field scanner acquires a real echo. One sharp mechanical trigger click immediately followed by two short bright rising analog return tones. Dry, direct and distinct.'],
  'tool-pick': [0.5, 'Quiet close Foley of a short steel hand tool lifted from a lined work tray. Single light contact tick and tiny fabric movement.'],
  'work-light': [0.5, 'A small old bench lamp toggle flips with a tactile dry mechanical twack and a faint electrical relay tick. Very close, quiet, one operation.'],
};

const beds = {
  freighter: [16, 'Inside the passageway of a tired industrial freighter. Continuous low ventilation wash and gentle hull vibration, subtle distant metal structure resonance. Steady room tone with no distinct event.'],
  port: [16, 'An isolated frontier prospecting port under a metal awning. Wind rubs against canvas, with a quiet distant working generator. Steady unobtrusive environmental room tone.'],
  field: [18, 'Muted wind drifts through thick unfamiliar conifer forest and fern cover on a distant green moon. A faint irregular insect texture far in the background. Quiet continuous environmental tone.'],
  bench: [14, 'Close, sheltered prospecting workbench with soft continuous air through a filtration intake, gentle indoor resonance and trace wind outside. Understated room tone with empty space for foreground Foley.'],
  cabin: [12, 'Continuous muffled rough thruster rumble and air rushing against a cramped dented drop pod, heard from the inside. Low uneven motor flutter and restrained sheet-metal resonance. Steady engine bed.'],
};

const samples = { ...cues, ...beds };
const args = process.argv.slice(2);
const replace = args.includes('--replace');
const names = args.filter((name) => name !== '--replace');
const selected = [...new Set(names.length ? names : Object.keys(samples))];

if (selected.some((name) => !Object.hasOwn(samples, name))) {
  throw new Error(`Choose sound IDs from: ${Object.keys(samples).join(', ')}`);
}
const key = process.env.ELEVENLABS_API_KEY?.trim();
if (!key) throw new Error('Set ELEVENLABS_API_KEY in the generation environment.');

const destination = new URL('../public/audio/', import.meta.url);
const catalogPath = new URL('../src/audio-library.json', import.meta.url);
const catalog = new Set(JSON.parse(await readFile(catalogPath, 'utf8')));
await mkdir(destination, { recursive: true });

for (const name of selected) {
  const file = new URL(`${name}.mp3`, destination);
  const existing = await stat(file).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  if (replace || !existing?.size) {
    const [duration_seconds, description] = samples[name];
    const loop = Object.hasOwn(beds, name);
    const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: `${description} No music, no voices.`,
        model_id: loop ? 'eleven_text_to_sound_v2' : 'eleven_text_to_sound_v3',
        duration_seconds,
        loop,
        prompt_influence: 0.65,
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
      throw new Error(`ElevenLabs could not generate ${name} (HTTP ${response.status}). Check the key's Sound Effects access and remaining credits.`);
    }
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.length) throw new Error(`ElevenLabs returned an empty clip for ${name}.`);
    const temporary = new URL(`${name}.mp3.tmp`, destination);
    await writeFile(temporary, data);
    await rename(temporary, file);
    console.log(`Generated ${name} (${data.length} bytes)`);
  }
  if (!catalog.has(name)) {
    catalog.add(name);
    const temporary = new URL('audio-library.json.tmp', catalogPath);
    await writeFile(temporary, `${JSON.stringify([...catalog].sort(), null, 2)}\n`);
    await rename(temporary, catalogPath);
  }
}
