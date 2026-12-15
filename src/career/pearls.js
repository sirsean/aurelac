// The resonance is shared by several kinds. It identifies a useful lead before extraction,
// while clarity and the exact kind are confirmed at appraisal.
export const PEARL_KINDS = {
  amber: { name: 'Honey amber', rarity: 'Common', signal: 'Warm echo', value: 100, form: 'honey' },
  cloud: { name: 'Cloud white', rarity: 'Common', signal: 'Pale echo', value: 100, form: 'cloud' },
  rust: { name: 'Rustseed', rarity: 'Common', signal: 'Warm echo', value: 108, form: 'honey',
    colors: ['#f8b979', '#a45132', '#542722', '#291d1d'] },
  reed: { name: 'Reedglass', rarity: 'Common', signal: 'Green echo', value: 115, form: 'cloud',
    colors: ['#d9e4a2', '#719652', '#386445', '#1f382d'] },
  salt: { name: 'Salt lace', rarity: 'Unusual', signal: 'Pale echo', value: 130, form: 'cloud',
    colors: ['#fff4d5', '#b1a9a2', '#786d8c', '#3d3451'] },
  iron: { name: 'Iron rose', rarity: 'Unusual', signal: 'Red echo', value: 145, form: 'violet',
    colors: ['#f1c0a0', '#ab625c', '#622c49', '#362535'] },
  jade: { name: 'Moss jade', rarity: 'Unusual', signal: 'Green echo', value: 155, form: 'honey',
    colors: ['#d1e5a5', '#56916f', '#22574c', '#18382c'] },
  opal: { name: 'Channel opal', rarity: 'Unusual', signal: 'Blue echo', value: 165, form: 'cloud',
    colors: ['#def2df', '#6eacbc', '#50648d', '#30425c'] },
  violet: { name: 'Smoky violet', rarity: 'Rare', signal: 'Violet echo', value: 175, form: 'violet' },
  star: { name: 'Frost star', rarity: 'Rare', signal: 'Pale echo', value: 205, form: 'violet',
    colors: ['#f9f4e0', '#a8c9de', '#687cb2', '#353f6d'] },
  blood: { name: 'Vermilion fire', rarity: 'Rare', signal: 'Red echo', value: 235, form: 'violet',
    colors: ['#ffd4a9', '#db6142', '#922e47', '#441e31'] },
  midnight: { name: 'Midnight glass', rarity: 'Rare', signal: 'Violet echo', value: 255, form: 'cloud',
    colors: ['#c4b4e5', '#595686', '#24283e', '#161923'] },
  eclipse: { name: 'Eclipse heart', rarity: 'Exceptional', signal: 'Double echo', value: 410, form: 'violet',
    colors: ['#eddca6', '#947449', '#4f3545', '#161926'] },
  aurora: { name: 'Aurora crown', rarity: 'Exceptional', signal: 'Double echo', value: 600, form: 'cloud',
    colors: ['#eff3cd', '#649e9c', '#73578d', '#35294d'] },
};

export function pearlKindName(id) {
  return PEARL_KINDS[id]?.name ?? 'Root pearl';
}

export function pearlClue(encounter) {
  const kind = PEARL_KINDS[encounter.intrinsic?.kind];
  if (!kind) return '';
  const scanner = encounter.scanner ?? 'hand';
  if (['spectral', 'prism', 'lattice', 'crown'].includes(scanner)) return `${kind.signal} · likely ${kind.name}`;
  return kind.signal;
}

// A second roll derived from the committed specimen pattern leaves the existing
// encounter sequence, cuts and appraisals reproducible while identifying the pearl.
export function pickPearlKind(weights, pattern, rareMultiplier = 1) {
  const entries = Object.entries(weights).map(([id, weight]) => {
    const rarity = PEARL_KINDS[id].rarity;
    const multiplier = rarity === 'Exceptional' ? rareMultiplier ** 2 : rarity === 'Rare' ? rareMultiplier : 1;
    return [id, weight * multiplier];
  });
  let hash = Math.imul(pattern ^ (pattern >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  let roll = ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000
    * entries.reduce((sum, [, weight]) => sum + weight, 0);
  return entries.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? entries.at(-1)[0];
}
