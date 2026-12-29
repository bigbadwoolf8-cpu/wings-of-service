// Wings of Service — static game data: nations, branches, aircraft, ranks, call signs.
'use strict';
const WOS = window.WOS = window.WOS || {};

// perf: [stallSpeed m/s (clean), vmax sea level m/s, thrust/weight, roll deg/s, g limit, thrust lapse exponent]
function A(id, name, role, shape, perf, o) {
  o = o || {};
  return Object.assign({
    id, name, role, shape,
    vs: perf[0], vmax: perf[1], tw: perf[2], roll: perf[3], g: perf[4], lapse: perf[5],
    ab: false, prop: false, carrier: false, hook: false, stovl: false,
    guns: false, aam: 0, bombs: 0, guided: false, crew: 1,
    minScore: 50, slots: [1, 2], pop: 1, status: 'active', bases: ['Home base'],
    fuel: 90, subsonic: true, engines: 1, color: 0x8a939c, size: 1, note: ''
  }, o);
}

const AC = {};
function add(list) { list.forEach(a => { AC[a.id] = a; }); }

// ---------------- Trainers ----------------
add([
  A('T6A', 'T-6A Texan II', 'trainer', 'trainerProp', [40, 140, 0.33, 180, 7, 0.8], { prop: true, bases: ['Columbus AFB, Mississippi', 'Laughlin AFB, Texas', 'Vance AFB, Oklahoma'], fuel: 120, color: 0xdfe3e6 }),
  A('T6B', 'T-6B Texan II', 'trainer', 'trainerProp', [40, 140, 0.33, 180, 7, 0.8], { prop: true, bases: ['NAS Whiting Field, Florida', 'NAS Corpus Christi, Texas'], fuel: 120, color: 0xf2f2f2 }),
  A('TEXANT1', 'Texan T1', 'trainer', 'trainerProp', [40, 140, 0.33, 180, 7, 0.8], { prop: true, bases: ['RAF Valley, Anglesey'], fuel: 120, color: 0x22262b }),
  A('PREFECT', 'Grob 120TP Prefect T1', 'trainer', 'trainerProp', [32, 95, 0.3, 140, 6, 0.85], { prop: true, bases: ['RAF Barkston Heath, Lincolnshire'], fuel: 150, color: 0xf2f2f2 }),
  A('PC7', 'Pilatus PC-7 Mk II', 'trainer', 'trainerProp', [38, 130, 0.3, 170, 6, 0.8], { prop: true, bases: ['Air Force Academy, Dundigal'], fuel: 120, color: 0xf2f2f2 }),
  A('YAK152', 'Yak-152', 'trainer', 'trainerProp', [34, 135, 0.32, 180, 8, 0.8], { prop: true, bases: ['Krasnodar Higher Military Aviation School'], fuel: 110, color: 0xf2f2f2 }),
  A('KIRAN', 'HJT-16 Kiran Mk II', 'trainer', 'trainerJet', [50, 190, 0.36, 160, 7, 0.75], { bases: ['Air Force Academy, Dundigal'], fuel: 70, color: 0xf2f2f2, engines: 1 }),
  A('T45', 'T-45C Goshawk', 'trainer', 'trainerJet', [50, 290, 0.5, 180, 7.3, 0.7], { carrier: true, hook: true, guns: true, bases: ['NAS Kingsville, Texas', 'NAS Meridian, Mississippi'], fuel: 90, color: 0xf4f4f4 }),
  A('T7A', 'T-7A Red Hawk', 'trainer', 'trainerT7', [58, 300, 0.85, 240, 7.5, 0.65], { ab: true, bases: ['JBSA-Randolph, Texas'], fuel: 80, color: 0xe9ecef, note: 'Replacing the T-38C; first students from 2027.' }),
  A('T38', 'T-38C Talon', 'trainer', 'trainerJet', [65, 330, 0.62, 220, 7.3, 0.65], { ab: true, bases: ['Columbus AFB, Mississippi', 'Laughlin AFB, Texas', 'Vance AFB, Oklahoma'], fuel: 70, color: 0xf2f2f2, engines: 2, subsonic: false }),
  A('HAWK132', 'BAE Hawk Mk132', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, bases: ['AFS Bidar, Karnataka'], fuel: 90, color: 0xf2f2f2 }),
  A('HAWKT2', 'BAE Hawk T2', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, bases: ['RAF Valley, Anglesey'], fuel: 90, color: 0x16191d }),
  A('YAK130', 'Yak-130', 'trainer', 'trainerJet', [55, 290, 0.7, 220, 8, 0.7], { guns: true, bases: ['Borisoglebsk training centre'], fuel: 90, color: 0xdfe3e6, engines: 2 }),
]);

// ---------------- United States Navy ----------------
add([
  A('FA18E', 'F/A-18E/F Super Hornet', 'fighter', 'fighterTwin', [62, 380, 0.93, 200, 7.6, 0.6], { ab: true, carrier: true, hook: true, guns: true, aam: 4, bombs: 4, guided: true, crew: 2, minScore: 74, slots: [2, 3], pop: 9, bases: ['NAS Lemoore, California', 'NAS Oceana, Virginia'], subsonic: false, engines: 2, color: 0x8c96a0 }),
  A('F35C', 'F-35C Lightning II', 'fighter', 'stealthFighter', [66, 370, 0.85, 200, 7.5, 0.6], { ab: true, carrier: true, hook: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 82, slots: [1, 2], pop: 10, bases: ['NAS Lemoore, California'], subsonic: false, color: 0x6f7780 }),
  A('EA18G', 'EA-18G Growler', 'ew', 'fighterTwin', [62, 370, 0.9, 190, 7.0, 0.6], { ab: true, carrier: true, hook: true, aam: 2, crew: 2, minScore: 70, slots: [1, 2], pop: 6, bases: ['NAS Whidbey Island, Washington'], subsonic: false, engines: 2, color: 0x8c96a0 }),
  A('E2D', 'E-2D Advanced Hawkeye', 'awacs', 'turbopropRadome', [48, 180, 0.32, 60, 3, 0.8], { prop: true, carrier: true, hook: true, crew: 5, minScore: 55, slots: [1, 2], pop: 4, bases: ['NAS Norfolk, Virginia', 'NAS Point Mugu, California'], engines: 2, color: 0xa4acb4, size: 1.4, fuel: 300 }),
  A('C2A', 'C-2A Greyhound', 'transport', 'turbopropTwin', [48, 175, 0.32, 60, 3, 0.8], { prop: true, carrier: true, hook: true, crew: 4, minScore: 50, slots: [0, 1], pop: 2, status: 'retiring', bases: ['NAS North Island, California'], engines: 2, color: 0xa4acb4, size: 1.4, fuel: 300, note: 'Being replaced by the CMV-22B Osprey.' }),
  A('P8A', 'P-8A Poseidon', 'maritime', 'jetTwin', [65, 250, 0.28, 45, 2.5, 0.65], { crew: 9, bombs: 4, guided: true, minScore: 50, slots: [2, 4], pop: 4, bases: ['NAS Jacksonville, Florida', 'NAS Whidbey Island, Washington'], engines: 2, size: 2.6, fuel: 420, color: 0xa4acb4 }),
  A('E6B', 'E-6B Mercury', 'ew', 'jetQuad', [70, 250, 0.27, 40, 2.5, 0.65], { crew: 14, minScore: 50, slots: [0, 2], pop: 2, bases: ['Tinker AFB, Oklahoma'], engines: 4, size: 3, fuel: 600, color: 0xe8ebee }),
  A('T45I', 'T-45C Goshawk (instructor)', 'trainer', 'trainerJet', [50, 290, 0.5, 180, 7.3, 0.7], { carrier: true, hook: true, guns: true, minScore: 78, slots: [0, 1], pop: 3, bases: ['NAS Kingsville, Texas'], fuel: 90, color: 0xf4f4f4, note: 'Stay on as a flight instructor.' }),
  A('F14D', 'F-14D Tomcat', 'fighter', 'fighterSwing', [60, 410, 0.9, 180, 7.5, 0.55], { ab: true, carrier: true, hook: true, guns: true, aam: 6, crew: 2, minScore: 86, slots: [0, 1], pop: 10, status: 'retired', bases: ['NAS Oceana, Virginia'], subsonic: false, engines: 2, color: 0x9aa3ac, note: 'Retired in 2006. A special-selection slot in this game.' }),
]);

// ---------------- United States Air Force ----------------
add([
  A('F22', 'F-22A Raptor', 'fighter', 'stealthFighter', [70, 420, 1.15, 240, 9, 0.6], { ab: true, guns: true, aam: 6, minScore: 88, slots: [0, 1], pop: 10, bases: ['JB Langley-Eustis, Virginia', 'JB Elmendorf-Richardson, Alaska', 'Tyndall AFB, Florida'], subsonic: false, color: 0x7d858d, size: 1.1 }),
  A('F35A', 'F-35A Lightning II', 'fighter', 'stealthFighter', [72, 380, 0.9, 200, 9, 0.6], { ab: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 82, slots: [1, 2], pop: 9, bases: ['Hill AFB, Utah', 'Luke AFB, Arizona', 'Eglin AFB, Florida'], subsonic: false, color: 0x6f7780 }),
  A('F15EX', 'F-15EX Eagle II', 'fighter', 'fighterTwin', [70, 400, 1.0, 220, 9, 0.55], { ab: true, guns: true, aam: 8, bombs: 4, guided: true, crew: 1, minScore: 78, slots: [1, 1], pop: 8, bases: ['Eglin AFB, Florida', 'Portland ANGB, Oregon'], subsonic: false, engines: 2, color: 0x8a939c, size: 1.15 }),
  A('F15E', 'F-15E Strike Eagle', 'strike', 'fighterTwin', [70, 400, 0.95, 210, 9, 0.55], { ab: true, guns: true, aam: 4, bombs: 6, guided: true, crew: 2, minScore: 74, slots: [1, 2], pop: 8, bases: ['Seymour Johnson AFB, North Carolina', 'Mountain Home AFB, Idaho'], subsonic: false, engines: 2, color: 0x5d646b, size: 1.15 }),
  A('F16', 'F-16C Fighting Falcon', 'fighter', 'fighterSingle', [68, 400, 1.05, 300, 9, 0.6], { ab: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 72, slots: [2, 3], pop: 9, bases: ['Shaw AFB, South Carolina', 'Luke AFB, Arizona', 'Misawa AB, Japan'], subsonic: false, color: 0x9aa3ac }),
  A('A10', 'A-10C Thunderbolt II', 'attack', 'attackTwin', [55, 200, 0.36, 120, 7.3, 0.75], { guns: true, aam: 2, bombs: 6, guided: true, minScore: 65, slots: [0, 2], pop: 7, status: 'retiring', bases: ['Davis-Monthan AFB, Arizona', 'Moody AFB, Georgia'], engines: 2, color: 0x6b7378, fuel: 150 }),
  A('B52', 'B-52H Stratofortress', 'bomber', 'bomberHeavy', [65, 270, 0.3, 30, 2, 0.65], { bombs: 12, guided: true, crew: 5, minScore: 58, slots: [1, 3], pop: 5, bases: ['Barksdale AFB, Louisiana', 'Minot AFB, North Dakota'], engines: 8, size: 4, fuel: 700, color: 0x6c7277 }),
  A('B1B', 'B-1B Lancer', 'bomber', 'bomberSwing', [70, 360, 0.4, 60, 3, 0.6], { ab: true, bombs: 12, guided: true, crew: 4, minScore: 68, slots: [1, 2], pop: 6, bases: ['Dyess AFB, Texas', 'Ellsworth AFB, South Dakota'], subsonic: false, engines: 4, size: 3, fuel: 500, color: 0x55595d }),
  A('B2', 'B-2A Spirit', 'stealth', 'flyingWing', [70, 270, 0.3, 60, 2.5, 0.65], { bombs: 8, guided: true, crew: 2, minScore: 85, slots: [0, 1], pop: 7, bases: ['Whiteman AFB, Missouri'], engines: 4, size: 3.4, fuel: 600, color: 0x3b3f44 }),
  A('KC135', 'KC-135R Stratotanker', 'tanker', 'jetQuad', [70, 250, 0.25, 40, 2.5, 0.65], { crew: 3, minScore: 45, slots: [2, 4], pop: 3, bases: ['Fairchild AFB, Washington', 'MacDill AFB, Florida'], engines: 4, size: 2.8, fuel: 600, color: 0xa4acb4 }),
  A('KC46', 'KC-46A Pegasus', 'tanker', 'jetTwin', [68, 255, 0.27, 40, 2.5, 0.65], { crew: 3, minScore: 45, slots: [1, 3], pop: 3, bases: ['McConnell AFB, Kansas', 'Pease ANGB, New Hampshire'], engines: 2, size: 3, fuel: 600, color: 0xa4acb4 }),
  A('C17', 'C-17A Globemaster III', 'transport', 'airlifter', [55, 240, 0.28, 40, 2.5, 0.65], { crew: 3, minScore: 52, slots: [2, 3], pop: 4, bases: ['JB Charleston, South Carolina', 'Travis AFB, California', 'JB Lewis-McChord, Washington'], engines: 4, size: 3.2, fuel: 500, color: 0x5d646b }),
  A('C130J', 'C-130J Super Hercules', 'transport', 'turbopropQuad', [50, 175, 0.3, 45, 3, 0.8], { prop: true, crew: 3, minScore: 45, slots: [2, 3], pop: 3, bases: ['Little Rock AFB, Arkansas', 'Dyess AFB, Texas'], engines: 4, size: 2.4, fuel: 500, color: 0x6c7277 }),
  A('C5M', 'C-5M Super Galaxy', 'transport', 'airlifter', [60, 245, 0.23, 30, 2.5, 0.65], { crew: 4, minScore: 50, slots: [0, 1], pop: 2, bases: ['Dover AFB, Delaware', 'Travis AFB, California'], engines: 4, size: 4.2, fuel: 700, color: 0x7b8288 }),
  A('E3G', 'E-3G Sentry (AWACS)', 'awacs', 'jetQuadRadome', [70, 245, 0.25, 35, 2.5, 0.65], { crew: 4, minScore: 50, slots: [0, 1], pop: 2, status: 'retiring', bases: ['Tinker AFB, Oklahoma'], engines: 4, size: 2.8, fuel: 600, color: 0xa4acb4 }),
  A('RC135', 'RC-135V/W Rivet Joint', 'recon', 'jetQuad', [70, 250, 0.25, 40, 2.5, 0.65], { crew: 4, minScore: 55, slots: [0, 1], pop: 3, bases: ['Offutt AFB, Nebraska'], engines: 4, size: 2.8, fuel: 650, color: 0xa4acb4 }),
  A('U2', 'U-2S Dragon Lady', 'recon', 'glider', [38, 220, 0.35, 40, 2.5, 0.85], { minScore: 80, slots: [0, 1], pop: 5, bases: ['Beale AFB, California'], fuel: 600, color: 0x2b2f33 }),
  A('MQ9', 'MQ-9A Reaper (remotely piloted)', 'drone', 'drone', [30, 120, 0.28, 60, 2.5, 0.8], { prop: true, bombs: 4, guided: true, minScore: 40, slots: [2, 4], pop: 2, bases: ['Creech AFB, Nevada', 'Holloman AFB, New Mexico'], fuel: 900, color: 0x8c949c }),
  A('T38I', 'T-38C Talon (instructor)', 'trainer', 'trainerJet', [65, 330, 0.62, 220, 7.3, 0.65], { ab: true, minScore: 78, slots: [0, 1], pop: 3, bases: ['Columbus AFB, Mississippi'], fuel: 70, color: 0xf2f2f2, engines: 2, subsonic: false, note: 'First Assignment Instructor Pilot (FAIP).' }),
  A('SR71', 'SR-71A Blackbird', 'recon', 'sr71', [90, 330, 0.45, 60, 3, 0.2], { ab: true, crew: 2, minScore: 90, slots: [0, 1], pop: 10, status: 'retired', bases: ['Beale AFB, California'], subsonic: false, engines: 2, size: 1.9, fuel: 90, color: 0x15171a, note: 'Retired in 1998. Special-selection slot: needs top precision and smooth hands.', req: { precision: 75, smoothness: 70 } }),
  A('F117', 'F-117A Nighthawk', 'stealth', 'f117', [80, 280, 0.4, 120, 6, 0.65], { bombs: 2, guided: true, minScore: 85, slots: [0, 1], pop: 9, status: 'retired', bases: ['Holloman AFB, New Mexico', 'Tonopah Test Range, Nevada'], engines: 2, color: 0x1d2024, note: 'Officially retired in 2008. Special-selection slot.', req: { precision: 70 } }),
]);

// ---------------- India ----------------
add([
  A('SU30MKI', 'Su-30MKI', 'fighter', 'fighterTwin', [68, 400, 1.0, 250, 9, 0.55], { ab: true, guns: true, aam: 6, bombs: 4, guided: true, crew: 2, minScore: 74, slots: [2, 3], pop: 9, bases: ['AFS Lohegaon, Pune', 'AFS Bareilly', 'AFS Tezpur', 'AFS Halwara'], subsonic: false, engines: 2, size: 1.2, color: 0x7f8d9a }),
  A('RAFALE', 'Rafale EH/DH', 'fighter', 'deltaCanard', [62, 390, 1.05, 270, 9, 0.6], { ab: true, guns: true, aam: 6, bombs: 4, guided: true, minScore: 82, slots: [1, 1], pop: 10, bases: ['AFS Ambala', 'AFS Hasimara'], subsonic: false, engines: 2, color: 0x7c848c }),
  A('TEJAS', 'Tejas Mk1A', 'fighter', 'delta', [65, 370, 0.95, 250, 8, 0.6], { ab: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 68, slots: [1, 3], pop: 7, bases: ['AFS Sulur, Coimbatore', 'AFS Nal, Bikaner'], subsonic: false, color: 0x9aa6b1 }),
  A('MIG29UPG', 'MiG-29UPG', 'fighter', 'fighterTwin', [68, 400, 1.05, 250, 9, 0.6], { ab: true, guns: true, aam: 6, minScore: 70, slots: [1, 2], pop: 7, bases: ['AFS Adampur', 'AFS Jamnagar'], subsonic: false, engines: 2, color: 0x8b98a3 }),
  A('M2000', 'Mirage 2000I', 'fighter', 'delta', [66, 400, 0.95, 270, 9, 0.6], { ab: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 75, slots: [1, 1], pop: 8, bases: ['AFS Gwalior'], subsonic: false, color: 0x8c9aa8 }),
  A('JAGUAR', 'Jaguar IS (DARIN III)', 'strike', 'jaguar', [70, 350, 0.55, 180, 8.6, 0.6], { ab: true, guns: true, aam: 2, bombs: 4, guided: true, minScore: 62, slots: [1, 2], pop: 5, bases: ['AFS Ambala', 'AFS Jamnagar', 'AFS Gorakhpur'], subsonic: false, engines: 2, color: 0x6e7a5c }),
  A('C17IN', 'C-17 Globemaster III', 'transport', 'airlifter', [55, 240, 0.28, 40, 2.5, 0.65], { crew: 3, minScore: 52, slots: [1, 2], pop: 4, bases: ['AFS Hindan, Ghaziabad'], engines: 4, size: 3.2, fuel: 500, color: 0x5d646b }),
  A('C130JIN', 'C-130J-30 Super Hercules', 'transport', 'turbopropQuad', [50, 175, 0.3, 45, 3, 0.8], { prop: true, crew: 3, minScore: 48, slots: [1, 2], pop: 4, bases: ['AFS Hindan, Ghaziabad', 'AFS Arjan Singh, Panagarh'], engines: 4, size: 2.4, fuel: 500, color: 0x6c7277 }),
  A('IL76', 'Il-76MD Gajraj', 'transport', 'airlifter', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 4, minScore: 45, slots: [1, 2], pop: 2, bases: ['AFS Chandigarh'], engines: 4, size: 3, fuel: 500, color: 0xa4acb4 }),
  A('IL78', 'Il-78MKI tanker', 'tanker', 'airlifter', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 4, minScore: 45, slots: [0, 1], pop: 2, bases: ['AFS Agra'], engines: 4, size: 3, fuel: 600, color: 0xa4acb4 }),
  A('AN32', 'An-32RE Sutlej', 'transport', 'turbopropTwin', [48, 150, 0.32, 50, 3, 0.8], { prop: true, crew: 3, minScore: 40, slots: [2, 4], pop: 2, bases: ['AFS Chandigarh', 'AFS Jorhat'], engines: 2, size: 1.8, fuel: 400, color: 0x9aa3ac }),
  A('C295', 'C-295MW', 'transport', 'turbopropTwin', [42, 135, 0.32, 55, 3, 0.8], { prop: true, crew: 2, minScore: 40, slots: [1, 3], pop: 2, bases: ['AFS Vadodara'], engines: 2, size: 1.6, fuel: 400, color: 0x9aa3ac }),
  A('NETRA', 'Netra AEW&C (Embraer)', 'awacs', 'jetTwinRadome', [60, 230, 0.3, 40, 2.5, 0.65], { crew: 6, minScore: 50, slots: [0, 1], pop: 2, bases: ['AFS Bathinda'], engines: 2, size: 1.8, fuel: 400, color: 0xa4acb4 }),
  A('A50EI', 'A-50EI Phalcon', 'awacs', 'jetQuadRadome', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 6, minScore: 52, slots: [0, 1], pop: 2, bases: ['AFS Agra'], engines: 4, size: 3, fuel: 600, color: 0xa4acb4 }),
  A('HERON', 'Heron Mk II (remotely piloted)', 'drone', 'drone', [28, 80, 0.3, 50, 2.5, 0.8], { prop: true, minScore: 38, slots: [1, 2], pop: 1, bases: ['AFS Bathinda'], fuel: 900, color: 0xb9c0c6 }),
  A('HAWKI', 'Hawk Mk132 (instructor)', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, minScore: 78, slots: [0, 1], pop: 3, bases: ['AFS Bidar, Karnataka'], fuel: 90, color: 0xf2f2f2, note: 'Qualified Flying Instructor stream.' }),
  A('MIG21', 'MiG-21 Bison', 'fighter', 'mig21', [78, 360, 0.85, 200, 8.5, 0.6], { ab: true, guns: true, aam: 4, minScore: 72, slots: [0, 1], pop: 8, status: 'retired', bases: ['AFS Nal, Bikaner'], subsonic: false, color: 0x8b98a3, note: 'Retired in September 2025. Special-selection slot.' }),
  // Indian Navy
  A('MIG29K', 'MiG-29K', 'fighter', 'fighterTwin', [64, 390, 1.0, 230, 8, 0.6], { ab: true, carrier: true, hook: true, guns: true, aam: 4, bombs: 4, guided: true, minScore: 76, slots: [1, 2], pop: 9, bases: ['INS Hansa, Goa (INAS 303)'], subsonic: false, engines: 2, color: 0x6d7d8c }),
  A('RAFALEM', 'Rafale M', 'fighter', 'deltaCanard', [60, 390, 1.05, 270, 9, 0.6], { ab: true, carrier: true, hook: true, guns: true, aam: 6, bombs: 4, guided: true, minScore: 84, slots: [0, 1], pop: 10, status: 'arriving', bases: ['INS Hansa, Goa'], subsonic: false, engines: 2, color: 0x7c848c, note: '26 ordered in 2025 for INS Vikrant.' }),
  A('P8I', 'P-8I Neptune', 'maritime', 'jetTwin', [65, 250, 0.28, 45, 2.5, 0.65], { crew: 9, bombs: 4, guided: true, minScore: 50, slots: [1, 2], pop: 4, bases: ['INS Rajali, Arakkonam'], engines: 2, size: 2.6, fuel: 420, color: 0xa4acb4 }),
  A('DO228', 'Dornier 228 (maritime)', 'maritime', 'turbopropTwin', [35, 120, 0.32, 60, 3, 0.85], { prop: true, crew: 3, minScore: 40, slots: [2, 4], pop: 2, bases: ['INS Garuda, Kochi', 'INS Utkrosh, Port Blair'], engines: 2, size: 1.1, fuel: 400, color: 0xf2f2f2 }),
  A('SEAGUARD', 'MQ-9B SeaGuardian (remotely piloted)', 'drone', 'drone', [30, 120, 0.28, 60, 2.5, 0.8], { prop: true, minScore: 40, slots: [0, 2], pop: 2, bases: ['INS Rajali, Arakkonam'], fuel: 900, color: 0x8c949c }),
  A('HAWKIN', 'Hawk Mk132 (INAS 551 instructor)', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, minScore: 76, slots: [0, 1], pop: 3, bases: ['INS Hansa, Goa (INAS 551)'], fuel: 90, color: 0xf2f2f2 }),
  A('SHAR', 'Sea Harrier FRS51', 'fighter', 'harrier', [70, 330, 0.95, 200, 7.8, 0.6], { carrier: true, stovl: true, guns: true, aam: 2, minScore: 80, slots: [0, 1], pop: 9, status: 'retired', bases: ['INS Hansa, Goa (INAS 300)'], color: 0x6d7d8c, note: 'Retired in 2016. Special-selection slot.' }),
  A('TU142', 'Tu-142ME', 'maritime', 'turbopropBomber', [70, 240, 0.3, 30, 2, 0.75], { prop: true, crew: 11, bombs: 4, minScore: 55, slots: [0, 1], pop: 5, status: 'retired', bases: ['INS Rajali, Arakkonam'], engines: 4, size: 4, fuel: 800, color: 0xb3b9be, note: 'Retired in 2017. Special-selection slot.' }),
]);

// ---------------- United Kingdom ----------------
add([
  A('F35B', 'F-35B Lightning', 'fighter', 'stealthFighter', [70, 370, 0.9, 200, 7, 0.6], { ab: true, carrier: true, stovl: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 80, slots: [1, 2], pop: 10, bases: ['RAF Marham, Norfolk'], subsonic: false, color: 0x6f7780 }),
  A('TYPHOON', 'Typhoon FGR4', 'fighter', 'deltaCanard', [62, 400, 1.15, 270, 9, 0.6], { ab: true, guns: true, aam: 6, bombs: 4, guided: true, minScore: 76, slots: [2, 3], pop: 9, bases: ['RAF Coningsby, Lincolnshire', 'RAF Lossiemouth, Moray'], subsonic: false, engines: 2, color: 0x8a939c }),
  A('VOYAGER', 'Voyager KC2/KC3 (A330 MRTT)', 'tanker', 'jetTwin', [65, 260, 0.27, 35, 2.5, 0.65], { crew: 3, minScore: 45, slots: [1, 2], pop: 3, bases: ['RAF Brize Norton, Oxfordshire'], engines: 2, size: 3.2, fuel: 700, color: 0xe5e8eb }),
  A('A400M', 'A400M Atlas C1', 'transport', 'turbopropQuad', [52, 210, 0.32, 45, 2.8, 0.8], { prop: true, crew: 3, minScore: 48, slots: [1, 3], pop: 3, bases: ['RAF Brize Norton, Oxfordshire'], engines: 4, size: 2.8, fuel: 500, color: 0x6c7277 }),
  A('C17UK', 'C-17A Globemaster III', 'transport', 'airlifter', [55, 240, 0.28, 40, 2.5, 0.65], { crew: 3, minScore: 52, slots: [0, 1], pop: 4, bases: ['RAF Brize Norton, Oxfordshire'], engines: 4, size: 3.2, fuel: 500, color: 0x5d646b }),
  A('P8UK', 'Poseidon MRA1', 'maritime', 'jetTwin', [65, 250, 0.28, 45, 2.5, 0.65], { crew: 9, bombs: 4, guided: true, minScore: 50, slots: [1, 2], pop: 4, bases: ['RAF Lossiemouth, Moray'], engines: 2, size: 2.6, fuel: 420, color: 0xa4acb4 }),
  A('E7', 'E-7A Wedgetail', 'awacs', 'jetTwinRadome', [65, 250, 0.28, 40, 2.5, 0.65], { crew: 6, minScore: 52, slots: [0, 1], pop: 2, status: 'arriving', bases: ['RAF Lossiemouth, Moray'], engines: 2, size: 2.6, fuel: 500, color: 0xa4acb4 }),
  A('RC135UK', 'RC-135W Airseeker', 'recon', 'jetQuad', [70, 250, 0.25, 40, 2.5, 0.65], { crew: 4, minScore: 55, slots: [0, 1], pop: 3, bases: ['RAF Waddington, Lincolnshire'], engines: 4, size: 2.8, fuel: 650, color: 0xa4acb4 }),
  A('SHADOW', 'Shadow R2 (King Air 350)', 'recon', 'turbopropTwin', [40, 150, 0.32, 60, 3, 0.85], { prop: true, crew: 4, minScore: 45, slots: [1, 2], pop: 2, bases: ['RAF Waddington, Lincolnshire'], engines: 2, size: 1, fuel: 500, color: 0x5d646b }),
  A('PROTECTOR', 'Protector RG1 (remotely piloted)', 'drone', 'drone', [30, 120, 0.28, 60, 2.5, 0.8], { prop: true, bombs: 4, guided: true, minScore: 40, slots: [1, 3], pop: 2, bases: ['RAF Waddington, Lincolnshire'], fuel: 900, color: 0x8c949c }),
  A('HAWKT2I', 'Hawk T2 (instructor)', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, minScore: 78, slots: [0, 1], pop: 3, bases: ['RAF Valley, Anglesey'], fuel: 90, color: 0x16191d }),
  A('TORNADO', 'Tornado GR4', 'strike', 'fighterSwing', [75, 390, 0.75, 180, 7.5, 0.6], { ab: true, guns: true, aam: 2, bombs: 6, guided: true, crew: 2, minScore: 78, slots: [0, 1], pop: 9, status: 'retired', bases: ['RAF Marham, Norfolk'], subsonic: false, engines: 2, color: 0x7d858d, note: 'Retired in 2019. Special-selection slot.' }),
  // Royal Navy Fleet Air Arm (fixed wing)
  A('F35BRN', 'F-35B Lightning (809 NAS)', 'fighter', 'stealthFighter', [70, 370, 0.9, 200, 7, 0.6], { ab: true, carrier: true, stovl: true, guns: true, aam: 4, bombs: 2, guided: true, minScore: 78, slots: [1, 3], pop: 10, bases: ['RAF Marham / HMS Queen Elizabeth'], subsonic: false, color: 0x6f7780 }),
  A('AVENGER', 'Avenger T1 (750 NAS)', 'trainer', 'turbopropTwin', [40, 150, 0.32, 60, 3, 0.85], { prop: true, crew: 3, minScore: 40, slots: [2, 4], pop: 2, bases: ['RNAS Culdrose, Cornwall'], engines: 2, size: 1, fuel: 500, color: 0x22262b, note: 'Flies observer trainees for the fleet.' }),
  A('PREFECTI', 'Prefect T1 (instructor)', 'trainer', 'trainerProp', [32, 95, 0.3, 140, 6, 0.85], { prop: true, minScore: 70, slots: [1, 2], pop: 2, bases: ['RAF Barkston Heath, Lincolnshire'], fuel: 150, color: 0xf2f2f2 }),
  A('HAWKRN', 'Hawk T2 (instructor, RN exchange)', 'trainer', 'trainerJet', [55, 280, 0.6, 200, 8, 0.7], { guns: true, minScore: 76, slots: [0, 1], pop: 3, bases: ['RAF Valley, Anglesey'], fuel: 90, color: 0x16191d }),
  A('SHARFA2', 'Sea Harrier FA2', 'fighter', 'harrier', [70, 330, 0.95, 200, 7.8, 0.6], { carrier: true, stovl: true, guns: true, aam: 4, minScore: 82, slots: [0, 1], pop: 9, status: 'retired', bases: ['RNAS Yeovilton, Somerset'], color: 0x5f6a74, note: 'Retired in 2006. Special-selection slot.' }),
]);

// ---------------- Russia ----------------
add([
  A('SU57', 'Su-57', 'fighter', 'stealthFighterRu', [68, 420, 1.15, 270, 9, 0.6], { ab: true, guns: true, aam: 6, bombs: 2, guided: true, minScore: 88, slots: [0, 1], pop: 10, bases: ['Akhtubinsk', 'Lipetsk'], subsonic: false, engines: 2, size: 1.2, color: 0x6c7d8d }),
  A('SU35S', 'Su-35S', 'fighter', 'fighterTwin', [68, 400, 1.1, 260, 9, 0.55], { ab: true, guns: true, aam: 8, bombs: 4, guided: true, minScore: 78, slots: [1, 2], pop: 9, bases: ['Lipetsk', 'Besovets'], subsonic: false, engines: 2, size: 1.2, color: 0x5e7f9e }),
  A('SU30SM', 'Su-30SM2', 'fighter', 'fighterTwin', [68, 400, 1.0, 250, 9, 0.55], { ab: true, guns: true, aam: 6, bombs: 4, guided: true, crew: 2, minScore: 72, slots: [1, 2], pop: 8, bases: ['Domna', 'Baltimore AB, Voronezh'], subsonic: false, engines: 2, size: 1.2, color: 0x7f8d9a }),
  A('SU34', 'Su-34', 'strike', 'fighterTwin', [75, 370, 0.7, 150, 7, 0.55], { ab: true, guns: true, aam: 2, bombs: 8, guided: true, crew: 2, minScore: 68, slots: [1, 3], pop: 7, bases: ['Lipetsk', 'Marinovka', 'Morozovsk'], subsonic: false, engines: 2, size: 1.25, color: 0x6c7d8d }),
  A('MIG31', 'MiG-31BM', 'interceptor', 'mig31', [85, 420, 0.85, 120, 5, 0.35], { ab: true, aam: 4, crew: 2, minScore: 74, slots: [1, 2], pop: 7, bases: ['Savasleyka', 'Kansk'], subsonic: false, engines: 2, size: 1.3, color: 0x9aa3ac }),
  A('SU25', 'Su-25SM3', 'attack', 'attackSu25', [60, 260, 0.5, 180, 6.5, 0.7], { guns: true, aam: 2, bombs: 6, minScore: 60, slots: [1, 2], pop: 5, bases: ['Budyonnovsk', 'Chernigovka'], engines: 2, color: 0x6e7a5c }),
  A('TU160', 'Tu-160M', 'bomber', 'bomberSwing', [80, 360, 0.45, 50, 2.5, 0.6], { ab: true, bombs: 12, guided: true, crew: 4, minScore: 70, slots: [0, 1], pop: 7, bases: ['Engels'], subsonic: false, engines: 4, size: 3.4, fuel: 600, color: 0xeef0f2 }),
  A('TU95', 'Tu-95MS', 'bomber', 'turbopropBomber', [70, 240, 0.3, 30, 2, 0.75], { prop: true, bombs: 8, guided: true, crew: 7, minScore: 55, slots: [1, 2], pop: 4, bases: ['Engels', 'Ukrainka'], engines: 4, size: 3.8, fuel: 800, color: 0xb3b9be }),
  A('TU22M3', 'Tu-22M3', 'bomber', 'bomberSwing', [80, 330, 0.45, 50, 2.5, 0.6], { ab: true, bombs: 8, guided: true, crew: 4, minScore: 62, slots: [1, 2], pop: 5, bases: ['Shaykovka', 'Belaya'], subsonic: false, engines: 2, size: 2.6, fuel: 500, color: 0xb3b9be }),
  A('IL76RU', 'Il-76MD-90A', 'transport', 'airlifter', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 5, minScore: 45, slots: [2, 3], pop: 3, bases: ['Taganrog', 'Pskov'], engines: 4, size: 3, fuel: 500, color: 0xb3b9be }),
  A('IL78RU', 'Il-78M-90A tanker', 'tanker', 'airlifter', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 5, minScore: 45, slots: [1, 2], pop: 2, bases: ['Engels'], engines: 4, size: 3, fuel: 600, color: 0xb3b9be }),
  A('A50U', 'A-50U', 'awacs', 'jetQuadRadome', [62, 230, 0.27, 35, 2.5, 0.65], { crew: 10, minScore: 52, slots: [0, 1], pop: 2, bases: ['Ivanovo-Severny'], engines: 4, size: 3, fuel: 600, color: 0xb3b9be }),
  A('AN124', 'An-124 Ruslan', 'transport', 'airlifter', [62, 240, 0.25, 30, 2.5, 0.65], { crew: 6, minScore: 50, slots: [0, 1], pop: 2, bases: ['Seshcha'], engines: 4, size: 4.2, fuel: 700, color: 0xb3b9be }),
  A('ORION', 'Orion (Inokhodets) (remotely piloted)', 'drone', 'drone', [28, 70, 0.3, 50, 2.5, 0.8], { prop: true, bombs: 2, guided: true, minScore: 38, slots: [1, 2], pop: 1, bases: ['Kubinka'], fuel: 900, color: 0xb9c0c6 }),
  A('YAK130I', 'Yak-130 (instructor)', 'trainer', 'trainerJet', [55, 290, 0.7, 220, 8, 0.7], { guns: true, minScore: 76, slots: [0, 1], pop: 3, bases: ['Borisoglebsk training centre'], fuel: 90, color: 0xdfe3e6, engines: 2 }),
  A('MIG25', 'MiG-25PD', 'interceptor', 'mig31', [90, 330, 0.8, 100, 4.5, 0.25], { ab: true, aam: 4, minScore: 80, slots: [0, 1], pop: 8, status: 'retired', bases: ['Savasleyka'], subsonic: false, engines: 2, size: 1.3, color: 0xb3b9be, note: 'Retired from Russian service. Special-selection slot.' }),
  // Russian Naval Aviation
  A('SU33', 'Su-33', 'fighter', 'fighterTwin', [62, 400, 1.0, 220, 8, 0.55], { ab: true, carrier: true, hook: true, guns: true, aam: 6, minScore: 80, slots: [0, 1], pop: 9, bases: ['Severomorsk-3 (279th OKIAP)'], subsonic: false, engines: 2, size: 1.2, color: 0x8b98a3 }),
  A('MIG29KR', 'MiG-29KR', 'fighter', 'fighterTwin', [64, 390, 1.0, 230, 8, 0.6], { ab: true, carrier: true, hook: true, guns: true, aam: 4, bombs: 4, guided: true, minScore: 74, slots: [1, 2], pop: 8, bases: ['Severomorsk-3 (100th OKIAP)'], subsonic: false, engines: 2, color: 0x6d7d8c }),
  A('SU30SMN', 'Su-30SM (Naval Aviation)', 'fighter', 'fighterTwin', [68, 400, 1.0, 250, 9, 0.55], { ab: true, guns: true, aam: 6, bombs: 4, guided: true, crew: 2, minScore: 70, slots: [1, 2], pop: 7, bases: ['Saki', 'Yeysk'], subsonic: false, engines: 2, size: 1.2, color: 0x7f8d9a }),
  A('SU24M', 'Su-24M', 'strike', 'fighterSwing', [80, 380, 0.6, 140, 6.5, 0.6], { ab: true, guns: true, bombs: 6, guided: true, crew: 2, minScore: 62, slots: [0, 2], pop: 5, bases: ['Saki', 'Chkalovsk'], subsonic: false, engines: 2, color: 0x8b98a3 }),
  A('TU142RU', 'Tu-142MK', 'maritime', 'turbopropBomber', [70, 240, 0.3, 30, 2, 0.75], { prop: true, crew: 11, bombs: 4, minScore: 52, slots: [1, 2], pop: 4, bases: ['Kipelovo'], engines: 4, size: 4, fuel: 800, color: 0xb3b9be }),
  A('IL38N', 'Il-38N', 'maritime', 'turbopropQuad', [55, 180, 0.3, 40, 2.5, 0.8], { prop: true, crew: 7, bombs: 4, minScore: 45, slots: [1, 3], pop: 3, bases: ['Yelizovo', 'Severomorsk-1'], engines: 4, size: 2.6, fuel: 600, color: 0xb3b9be }),
  A('YAK130N', 'Yak-130 (NITKA instructor)', 'trainer', 'trainerJet', [55, 290, 0.7, 220, 8, 0.7], { guns: true, hook: true, minScore: 74, slots: [0, 1], pop: 3, bases: ['Yeysk'], fuel: 90, color: 0xdfe3e6, engines: 2 }),
]);

WOS.AC = AC;
WOS.ord = n => { const v = n % 100; return n + ((v >= 11 && v <= 13) ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] || 'th')); };

// ---------------- Ranks ----------------
const RANKS = {
  USN: ['Ensign', 'Lieutenant (j.g.)', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain'],
  USAF: ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel'],
  IAF: ['Flying Officer', 'Flight Lieutenant', 'Squadron Leader', 'Wing Commander', 'Group Captain', 'Air Commodore'],
  IN: ['Sub Lieutenant', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Commodore'],
  RAF: ['Pilot Officer', 'Flying Officer', 'Flight Lieutenant', 'Squadron Leader', 'Wing Commander', 'Group Captain'],
  RN: ['Sub-Lieutenant', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Commodore'],
  RU: ['Lieutenant', 'Senior Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel'],
};
const CADET = { USN: 'Student Naval Aviator', USAF: 'Student Pilot', IAF: 'Flight Cadet', IN: 'Trainee Pilot', RAF: 'Student Pilot', RN: 'Student Pilot', RU: 'Cadet (Kursant)' };
WOS.RANKS = RANKS; WOS.CADET = CADET;

// ---------------- Nations and branches ----------------
// carrier: catobar (catapult + wires), stobar (ski jump + wires), stovl (ski jump, vertical landing)
WOS.NATIONS = {
  US: {
    id: 'US', name: 'United States', insignia: 'us', flag: ['#3c3b6e', '#ffffff', '#b22234'],
    branches: {
      navy: {
        id: 'navy', name: 'United States Navy', rankKey: 'USN', wings: 'Naval Aviator wings ("Wings of Gold")',
        phases: [
          { key: 'primary', name: 'Primary', trainer: 'T6B', base: 'NAS Whiting Field, Florida' },
          { key: 'advanced', name: 'Advanced Strike', trainer: 'T45', base: 'NAS Kingsville, Texas' }],
        carrier: { name: 'USS Gerald R. Ford (CVN-78)', type: 'catobar', length: 333, beam: 78, wires: 3 },
        aircraft: ['FA18E', 'F35C', 'EA18G', 'E2D', 'C2A', 'P8A', 'E6B', 'T45I', 'F14D'],
        ground: 'Aircraft handler / Public Affairs', squadronFmt: (a, n) => ({ FA18E: 'VFA-' + n, F35C: 'VFA-' + n, EA18G: 'VAQ-' + n, E2D: 'VAW-' + n, C2A: 'VRC-' + n, P8A: 'VP-' + n, E6B: 'VQ-' + n, T45I: 'VT-' + (20 + n % 5), F14D: 'VF-' + n })[a] || ('Squadron ' + n)
      },
      airforce: {
        id: 'airforce', name: 'United States Air Force', rankKey: 'USAF', wings: 'USAF pilot wings',
        phases: [
          { key: 'primary', name: 'Primary (T-6)', trainer: 'T6A', base: 'Columbus AFB, Mississippi' },
          { key: 'advanced', name: 'Advanced (T-38)', trainer: 'T38', base: 'Columbus AFB, Mississippi' }],
        carrier: null,
        aircraft: ['F22', 'F35A', 'F15EX', 'F15E', 'F16', 'A10', 'B52', 'B1B', 'B2', 'KC135', 'KC46', 'C17', 'C130J', 'C5M', 'E3G', 'RC135', 'U2', 'MQ9', 'T38I', 'SR71', 'F117'],
        ground: 'Aircrew Flight Equipment / Public Affairs', squadronFmt: (a, n) => WOS.ord(n) + ({ F22: ' Fighter Squadron', F35A: ' Fighter Squadron', F15EX: ' Fighter Squadron', F15E: ' Fighter Squadron', F16: ' Fighter Squadron', A10: ' Fighter Squadron', B52: ' Bomb Squadron', B1B: ' Bomb Squadron', B2: ' Bomb Squadron', KC135: ' Air Refueling Squadron', KC46: ' Air Refueling Squadron', C17: ' Airlift Squadron', C130J: ' Airlift Squadron', C5M: ' Airlift Squadron', E3G: ' Airborne Air Control Squadron', RC135: ' Reconnaissance Squadron', U2: ' Reconnaissance Squadron', MQ9: ' Attack Squadron', T38I: ' Flying Training Squadron', SR71: ' Strategic Reconnaissance Squadron', F117: ' Fighter Squadron' }[a] || ' Squadron')
      }
    }
  },
  IN: {
    id: 'IN', name: 'India', insignia: 'in', flag: ['#ff9933', '#ffffff', '#138808'],
    branches: {
      navy: {
        id: 'navy', name: 'Indian Navy', rankKey: 'IN', wings: 'Indian Navy pilot wings',
        phases: [
          { key: 'primary', name: 'Stage I (Basic)', trainer: 'PC7', base: 'Air Force Academy, Dundigal' },
          { key: 'advanced', name: 'Stage III (Hawk)', trainer: 'HAWK132', base: 'AFS Bidar / INS Hansa' }],
        carrier: { name: 'INS Vikrant (R11)', type: 'stobar', length: 262, beam: 62, wires: 3 },
        aircraft: ['MIG29K', 'RAFALEM', 'P8I', 'DO228', 'SEAGUARD', 'HAWKIN', 'SHAR', 'TU142'],
        ground: 'Air Engineering / Public Relations', squadronFmt: (a, n) => 'INAS ' + ({ MIG29K: 303, RAFALEM: 300, P8I: 312, DO228: 310 + (n % 4) * 8, SEAGUARD: 314, HAWKIN: 551, SHAR: 300, TU142: 312 }[a] || 300 + n)
      },
      airforce: {
        id: 'airforce', name: 'Indian Air Force', rankKey: 'IAF', wings: 'IAF pilot wings',
        phases: [
          { key: 'primary', name: 'Stage I (PC-7)', trainer: 'PC7', base: 'Air Force Academy, Dundigal' },
          { key: 'intermediate', name: 'Stage II (Kiran)', trainer: 'KIRAN', base: 'Air Force Academy, Dundigal' },
          { key: 'advanced', name: 'Stage III (Hawk)', trainer: 'HAWK132', base: 'AFS Bidar, Karnataka' }],
        carrier: null,
        aircraft: ['SU30MKI', 'RAFALE', 'TEJAS', 'MIG29UPG', 'M2000', 'JAGUAR', 'C17IN', 'C130JIN', 'IL76', 'IL78', 'AN32', 'C295', 'NETRA', 'A50EI', 'HERON', 'HAWKI', 'MIG21'],
        ground: 'Ground Duty / Public Relations', squadronFmt: (a, n) => 'No. ' + n + ' Squadron'
      }
    }
  },
  UK: {
    id: 'UK', name: 'United Kingdom', insignia: 'uk', flag: ['#012169', '#ffffff', '#c8102e'],
    branches: {
      navy: {
        id: 'navy', name: 'Royal Navy (Fleet Air Arm)', rankKey: 'RN', wings: 'Fleet Air Arm pilot wings',
        phases: [
          { key: 'primary', name: 'Elementary (Prefect)', trainer: 'PREFECT', base: 'RAF Barkston Heath' },
          { key: 'intermediate', name: 'Basic Fast Jet (Texan)', trainer: 'TEXANT1', base: 'RAF Valley, Anglesey' },
          { key: 'advanced', name: 'Advanced Fast Jet (Hawk)', trainer: 'HAWKT2', base: 'RAF Valley, Anglesey' }],
        carrier: { name: 'HMS Queen Elizabeth (R08)', type: 'stovl', length: 284, beam: 73, wires: 0 },
        aircraft: ['F35BRN', 'AVENGER', 'PREFECTI', 'HAWKRN', 'SHARFA2'],
        ground: 'Aircraft handler / Media and Communications', squadronFmt: (a, n) => ({ F35BRN: '809 Naval Air Squadron', AVENGER: '750 Naval Air Squadron', PREFECTI: '703 Naval Air Squadron', HAWKRN: 'IV(AC) Squadron', SHARFA2: '801 Naval Air Squadron' })[a] || 'Naval Air Squadron'
      },
      airforce: {
        id: 'airforce', name: 'Royal Air Force', rankKey: 'RAF', wings: 'RAF pilot wings',
        phases: [
          { key: 'primary', name: 'Elementary (Prefect)', trainer: 'PREFECT', base: 'RAF Barkston Heath' },
          { key: 'intermediate', name: 'Basic Fast Jet (Texan)', trainer: 'TEXANT1', base: 'RAF Valley, Anglesey' },
          { key: 'advanced', name: 'Advanced Fast Jet (Hawk)', trainer: 'HAWKT2', base: 'RAF Valley, Anglesey' }],
        carrier: null,
        aircraft: ['F35B', 'TYPHOON', 'VOYAGER', 'A400M', 'C17UK', 'P8UK', 'E7', 'RC135UK', 'SHADOW', 'PROTECTOR', 'HAWKT2I', 'TORNADO'],
        ground: 'Ground Branch / Media and Communications', squadronFmt: (a, n) => ({ F35B: '617 Squadron', TYPHOON: ['3(F)', 'XI(F)', '6', '1(F)', 'II(AC)', 'IX(B)'][n % 6] + ' Squadron', VOYAGER: '10 Squadron', A400M: 'LXX Squadron', C17UK: '99 Squadron', P8UK: '120 Squadron', E7: '8 Squadron', RC135UK: '51 Squadron', SHADOW: '14 Squadron', PROTECTOR: '31 Squadron', HAWKT2I: 'IV(AC) Squadron', TORNADO: 'IX(B) Squadron' })[a] || 'Squadron'
      }
    }
  },
  RU: {
    id: 'RU', name: 'Russia', insignia: 'ru', flag: ['#ffffff', '#0039a6', '#d52b1e'],
    branches: {
      navy: {
        id: 'navy', name: 'Russian Naval Aviation', rankKey: 'RU', wings: 'Military pilot badge',
        phases: [
          { key: 'primary', name: 'Initial (Yak-152)', trainer: 'YAK152', base: 'Krasnodar Higher Military Aviation School' },
          { key: 'advanced', name: 'Advanced (Yak-130)', trainer: 'YAK130', base: 'Yeysk / NITKA, Saki' }],
        carrier: { name: 'Admiral Kuznetsov', type: 'stobar', length: 305, beam: 72, wires: 4 },
        aircraft: ['SU33', 'MIG29KR', 'SU30SMN', 'SU24M', 'TU142RU', 'IL38N', 'YAK130N'],
        ground: 'Technical Staff / Press Service', squadronFmt: (a, n) => ({ SU33: '279th Shipborne Fighter Regiment', MIG29KR: '100th Shipborne Fighter Regiment', SU30SMN: '43rd Naval Assault Regiment', SU24M: '43rd Naval Assault Regiment', TU142RU: '73rd Anti-Submarine Squadron', IL38N: '289th Anti-Submarine Regiment', YAK130N: '859th Training Centre' })[a] || 'Aviation Regiment'
      },
      airforce: {
        id: 'airforce', name: 'Russian Aerospace Forces (VKS)', rankKey: 'RU', wings: 'Military pilot badge',
        phases: [
          { key: 'primary', name: 'Initial (Yak-152)', trainer: 'YAK152', base: 'Krasnodar Higher Military Aviation School' },
          { key: 'advanced', name: 'Advanced (Yak-130)', trainer: 'YAK130', base: 'Borisoglebsk training centre' }],
        carrier: null,
        aircraft: ['SU57', 'SU35S', 'SU30SM', 'SU34', 'MIG31', 'SU25', 'TU160', 'TU95', 'TU22M3', 'IL76RU', 'IL78RU', 'A50U', 'AN124', 'ORION', 'YAK130I', 'MIG25'],
        ground: 'Technical Staff / Press Service', squadronFmt: (a, n) => WOS.ord(n) + ({ SU57: ' Fighter Aviation Regiment', SU35S: ' Guards Fighter Regiment', SU30SM: ' Fighter Aviation Regiment', SU34: ' Bomber Aviation Regiment', MIG31: ' Interceptor Regiment', SU25: ' Assault Aviation Regiment', TU160: ' Guards Heavy Bomber Regiment', TU95: ' Heavy Bomber Regiment', TU22M3: ' Long-Range Bomber Regiment', IL76RU: ' Military Transport Regiment', IL78RU: ' Air Refuelling Regiment', A50U: ' AEW Squadron', AN124: ' Heavy Transport Regiment', ORION: ' UAV Squadron', YAK130I: ' Training Regiment', MIG25: ' Interceptor Regiment' }[a] || ' Aviation Regiment')
      }
    }
  }
};

// ---------------- Call signs ----------------
// Chosen from the trait profile measured across training. Quirk-based names win when a quirk is strong,
// as in real squadrons, where call signs are often earned through mistakes.
WOS.CALLSIGNS = {
  quirk: {
    lowFly: [['Dirt', 'kept flying low enough to trim the grass'], ['Gopher', 'spent more time near the ground than above it'], ['Mole', 'flew below the training floor again and again']],
    bingo: [['Bingo', 'came home on fumes more than once'], ['Fumes', 'landed with almost no fuel left'], ['Sip', 'treated the low-fuel warning as a suggestion']],
    overG: [['Crusher', 'over-stressed the trainer'], ['Bender', 'bent the G-meter needle'], ['Squeeze', 'pulled more G than the airframe was cleared for']],
    stall: [['Brick', 'stalled the aircraft more than anyone in the class'], ['Anvil', 'tested the stall warning a few too many times'], ['Rock', 'flew like a well-thrown rock at low speed']],
    hardLand: [['Thud', 'arrived on the runway rather than landed on it'], ['Slam', 'made the landing gear earn its pay'], ['Pogo', 'bounced more than once']],
    bolter: [['Bolter', 'missed the wires again and again'], ['Waveoff', 'collected wave-offs from the LSO'], ['Hook', 'never quite found the wire']],
    overspeed: [['Mach', 'kept blowing through the speed limit'], ['Redline', 'lived on the speed limit'], ['Turbo', 'never met a throttle stop he or she did not like']],
    crash: [['Lawn Dart', 'met the ground in a way nobody forgot'], ['Splash', 'went for an unplanned swim'], ['Smoke', 'left a crater on the range']],
  },
  aggrPrec: [['Reaper', 'aggressive and accurate in every merge'], ['Saber', 'cut through the syllabus fast and clean'], ['Talon', 'grabbed every target on the first pass'], ['Viper', 'struck fast and rarely missed']],
  aggrImprec: [['Havoc', 'aggressive, loud and all over the sky'], ['Bull', 'charged every exercise head-first'], ['Tornado', 'left chaos in every pattern'], ['Rowdy', 'flew hard and a little wild']],
  cautPrec: [['Surgeon', 'precise to the foot and never rushed'], ['Ghost', 'quiet, careful and always exactly on profile'], ['Monk', 'disciplined and patient in every sortie'], ['Clock', 'on speed, on altitude, on time']],
  cautImprec: [['Turtle', 'slow and careful, if not always on line'], ['Sunday', 'flew like it was a Sunday drive'], ['Gramps', 'the most careful driver in the class']],
  smooth: [['Silk', 'the smoothest hands the instructors had seen'], ['Butter', 'landings like butter'], ['Glide', 'never made a sudden input']],
  rough: [['Jolt', 'yanked and banked the whole syllabus'], ['Yank', 'pulled the stick like a starter cord'], ['Spike', 'never met a G-spike he or she did not like']],
};

// Real top speeds, level flight, full power, clean: [sea level km/h, at altitude (km/h, or Mach when
// below 4), altitude m]. The flight model is calibrated to pass through both points.
WOS.SPEEDS = {
  T6A: [500, 585, 4900], T6B: [500, 585, 4900], TEXANT1: [500, 585, 4900], PREFECT: [340, 385, 3000], PREFECTI: [340, 385, 3000],
  PC7: [460, 500, 6000], YAK152: [470, 500, 2000], KIRAN: [672, 704, 4600], T45: [990, 1006, 2440], T45I: [990, 1006, 2440],
  T7A: [1040, 0.98, 9000], T38: [1190, 1.3, 11000], T38I: [1190, 1.3, 11000],
  HAWK132: [1028, 0.84, 11000], HAWKT2: [1028, 0.84, 11000], HAWKI: [1028, 0.84, 11000], HAWKIN: [1028, 0.84, 11000], HAWKT2I: [1028, 0.84, 11000], HAWKRN: [1028, 0.84, 11000],
  YAK130: [1050, 0.93, 9000], YAK130I: [1050, 0.93, 9000], YAK130N: [1050, 0.93, 9000],
  FA18E: [1360, 1.8, 11000], EA18G: [1330, 1.8, 11000], F35C: [1330, 1.6, 11000], F35A: [1370, 1.6, 11000], F35B: [1330, 1.6, 11000], F35BRN: [1330, 1.6, 11000],
  E2D: [560, 648, 6000], C2A: [560, 635, 6000], P8A: [780, 907, 7600], P8I: [780, 907, 7600], P8UK: [780, 907, 7600], E6B: [800, 981, 9000],
  F14D: [1470, 2.34, 11000], F22: [1510, 2.25, 11000], F15EX: [1440, 2.5, 11000], F15E: [1440, 2.5, 11000], F16: [1440, 2.05, 11000],
  A10: [690, 706, 1500], B52: [820, 1046, 7000], B1B: [1130, 1.25, 11000], B2: [900, 0.95, 11000], KC135: [800, 933, 9100], KC46: [800, 0.86, 10500],
  C17: [760, 0.8, 10000], C17IN: [760, 0.8, 10000], C17UK: [760, 0.8, 10000], C130J: [590, 671, 6700], C130JIN: [590, 671, 6700], C5M: [770, 920, 7600],
  E3G: [760, 855, 9000], RC135: [800, 933, 9100], RC135UK: [800, 933, 9100], U2: [600, 805, 15000], MQ9: [400, 482, 7000], SEAGUARD: [350, 389, 7000], PROTECTOR: [350, 389, 7000],
  SR71: [1100, 3.3, 24000], F117: [950, 0.92, 9000],
  SU30MKI: [1350, 2.0, 11000], SU30SM: [1350, 2.0, 11000], SU30SMN: [1350, 2.0, 11000], RAFALE: [1390, 1.8, 11000], RAFALEM: [1390, 1.8, 11000], TEJAS: [1350, 1.6, 11000],
  MIG29UPG: [1500, 2.25, 11000], MIG29K: [1400, 2.0, 11000], MIG29KR: [1400, 2.0, 11000], M2000: [1110, 2.2, 11000], JAGUAR: [1350, 1699, 11000],
  IL76: [700, 900, 9000], IL78: [700, 900, 9000], IL76RU: [700, 900, 9000], IL78RU: [700, 900, 9000], AN32: [470, 530, 6000], C295: [420, 480, 6000],
  NETRA: [700, 0.78, 11000], A50EI: [700, 850, 9000], A50U: [700, 850, 9000], HERON: [220, 259, 6000], MIG21: [1300, 2.05, 11000], DO228: [390, 428, 3000],
  SHAR: [1180, 0.92, 11000], SHARFA2: [1180, 0.92, 11000], TU142: [650, 855, 7600], TU142RU: [650, 855, 7600], TU95: [650, 920, 7600],
  TYPHOON: [1530, 2.0, 11000], VOYAGER: [800, 0.86, 10500], A400M: [640, 781, 9000], E7: [780, 0.78, 10000], SHADOW: [500, 560, 7000], AVENGER: [500, 560, 7000],
  TORNADO: [1480, 2400, 9000], SU57: [1400, 2.0, 11000], SU35S: [1400, 2.25, 11000], SU34: [1400, 1900, 11000], MIG31: [1500, 3000, 17500], SU25: [950, 940, 5000],
  TU160: [1030, 2220, 11000], TU22M3: [1050, 2000, 11000], AN124: [700, 865, 10000], ORION: [180, 200, 5000], MIG25: [1200, 3000, 13000], SU33: [1300, 2300, 11000], SU24M: [1315, 1.35, 11000],
  IL38N: [540, 645, 6400]
};
Object.keys(WOS.SPEEDS).forEach(k => { if (WOS.AC[k]) WOS.AC[k].vmax = WOS.SPEEDS[k][0] / 3.6; });
