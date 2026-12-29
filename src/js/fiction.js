// Fictional setting: the four playable nations, their services, bases, ships and squadrons are invented.
// Nothing in the game represents, or is endorsed by, a real country or armed force. Internal ids
// (US, IN, UK, RU, navy, airforce) are kept so saved careers still load.
'use strict';
(function () {
  const W = window.WOS;
  W.DISCLAIMER = 'Wings of Service is a work of fiction. Its nations, armed services, units, bases and ships are invented and are not affiliated with, or endorsed by, any real country, armed force or aircraft manufacturer.';

  const F = {
    US: {
      name: 'Aurelian Republic', adj: 'Aurelian', insignia: 'aur', flag: ['#1B2A4A', '#D4AF37', '#FFFFFF'],
      navy: { name: 'Aurelian Naval Force', wings: 'Naval aviator wings', ship: 'ARS Meridian', train: ['Saltmarsh Naval Air Station', 'Gullhaven Naval Air Station'] },
      airforce: { name: 'Aurelian Air Corps', wings: 'Air Corps pilot wings', train: ['Prairie Ridge Air Base', 'Prairie Ridge Air Base'] },
      bases: ['Fort Halloway Air Base', 'Cedar Plains Air Base', 'Redmesa Air Base', 'Lakeshore Air Base', 'Granite Bay Air Base', 'Northwind Air Base', 'Silver Creek Air Base', 'Harbor Point Naval Air Station'],
      nick: ['Kestrels', 'Lancers', 'Comets', 'Ravens', 'Bulldogs', 'Rattlers', 'Mustangs', 'Night Owls'],
    },
    IN: {
      name: 'Tamaran Federation', adj: 'Tamaran', insignia: 'tam', flag: ['#0F4C3A', '#008080', '#E5A93C'],
      navy: { name: 'Tamaran Federal Navy', wings: 'Fleet aviation pilot wings', ship: 'TFS Monsoon', train: ['Coral Point Flying Academy', 'Sandbar Naval Air Station'] },
      airforce: { name: 'Tamaran Federal Air Force', wings: 'Federal Air Force pilot wings', train: ['Highmesa Flying Academy', 'Highmesa Flying Academy', 'Redrock Air Station'] },
      bases: ['Ambergate Air Station', 'Palmyra Ridge Air Station', 'Saltpan Air Station', 'Tealwater Air Station', 'Sundown Air Station', 'Kingfisher Air Station', 'Banyan Air Station', 'Coral Point Naval Air Station'],
      nick: ['Cobras', 'Peacocks', 'Falcons', 'Monsoons', 'Tuskers', 'Panthers', 'Hornbills', 'Lightning'],
    },
    UK: {
      name: 'Kingdom of Wessmark', adj: 'Wessmark', insignia: 'wes', flag: ['#8B0000', '#111111', '#D4AF37'],
      navy: { name: 'Royal Wessmark Navy', wings: 'Naval Air Service pilot wings', ship: 'WMS Sovereign', train: ['Heathfield Flying School', 'Greystone Air Station', 'Greystone Air Station'] },
      airforce: { name: 'Royal Wessmark Air Force', wings: 'Royal Air Force pilot wings', train: ['Heathfield Flying School', 'Greystone Air Station', 'Greystone Air Station'] },
      bases: ['Moorcross Air Station', 'Fenwick Air Station', 'Ashdown Air Station', 'Highcliff Air Station', 'Larkmoor Air Station', 'Kestrel Ness Air Station', 'Westholme Air Station', 'Portmere Naval Air Station'],
      nick: ['Harriers', 'Griffins', 'Stags', 'Wyverns', 'Merlins', 'Foxhounds', 'Boars', 'Swifts'],
    },
    RU: {
      name: 'Drovenian Union', adj: 'Drovenian', insignia: 'dro', flag: ['#990000', '#22252A', '#E5B22E'],
      navy: { name: 'Drovenian Union Navy', wings: 'Naval pilot badge', ship: 'DUS Admiral Varenko', train: ['Steppegate Flying School', 'Kalinmor Naval Air Station'] },
      airforce: { name: 'Drovenian Union Air Force', wings: 'Military pilot badge', train: ['Steppegate Flying School', 'Ostrava Ridge Training Centre'] },
      bases: ['Belograd Air Base', 'Kamensk Ridge Air Base', 'Lesnoy Air Base', 'Volny Air Base', 'Tundra Gate Air Base', 'Severin Air Base', 'Zarya Air Base', 'Kalinmor Naval Air Station'],
      nick: ['Bears', 'Wolves', 'Sabres', 'Hawks', 'Lynx', 'Stormbirds', 'Arrows', 'Sentinels'],
    },
  };
  W.FACTION = F;

  // squadron names by role: "<n> <Role> Squadron '<nickname>'"
  const ROLE_SQN = { fighter: 'Fighter', interceptor: 'Fighter', multirole: 'Fighter', strike: 'Strike', attack: 'Attack', bomber: 'Bomber', tanker: 'Tanker', transport: 'Airlift', awacs: 'Early Warning', ew: 'Electronic Warfare', recon: 'Reconnaissance', maritime: 'Maritime Patrol', drone: 'Remote Systems', trainer: 'Training', utility: 'Utility' };

  // aircraft names: designations only, no manufacturer, unit or service names
  const NAME_FIX = {
    PREFECT: 'Prefect T1', PC7: 'PC-7 Mk II', HAWK132: 'Hawk Mk132', HAWKT2: 'Hawk T2', HJT16: 'HJT-16 Kiran',
    IL76: 'Il-76MD', AN32: 'An-32RE', NETRA: 'ERJ-145 AEW&C', DO228: '228 maritime patrol', HAWKIN: 'Hawk Mk132 (instructor)',
    F35BRN: 'F-35B Lightning (naval)', AVENGER: 'Avenger T1', HAWKRN: 'Hawk T2 (naval instructor)', SU30SMN: 'Su-30SM (naval)',
    YAK130N: 'Yak-130 (carrier instructor)', JAGUAR: 'Jaguar IS', SHADOW: 'Shadow R2 (King Air 350)', A50EI: 'A-50 AEW&C',
    IL78: 'Il-78 tanker', ORION: 'Orion (remotely piloted)',
  };

  Object.values(W.AC).forEach(a => { a.bases = ['Heathfield Flying School', 'Prairie Ridge Air Base', 'Highmesa Flying Academy', 'Steppegate Flying School']; });
  Object.keys(F).forEach(nid => {
    const n = W.NATIONS[nid], f = F[nid]; if (!n) return;
    n.name = f.name; n.insignia = f.insignia; n.flag = f.flag;
    ['navy', 'airforce'].forEach(bid => {
      const b = n.branches[bid], fb = f[bid]; if (!b) return;
      b.name = fb.name; b.wings = fb.wings;
      b.phases.forEach((p, i) => { p.base = fb.train[Math.min(i, fb.train.length - 1)]; });
      if (b.carrier) b.carrier.name = fb.ship;
      b.ground = b.ground.replace(/Public Affairs|Public Relations|Media and Communications|Press Service/, 'Public Information');
      const nick = f.nick;
      b.squadronFmt = (a, num) => {
        const ac = W.AC[a] || {};
        return W.ord(num) + ' ' + (ROLE_SQN[ac.role] || 'Flying') + ' Squadron "' + nick[(num + (a.length || 0)) % nick.length] + '"';
      };
      // operational aircraft get this nation's bases
      b.aircraft.forEach((id, i) => { const ac = W.AC[id]; if (ac) ac.bases = [f.bases[i % (f.bases.length - 1)], f.bases[(i + 3) % (f.bases.length - 1)]].concat(bid === 'navy' ? [f.bases[f.bases.length - 1]] : []); });
    });
  });
  Object.values(W.AC).forEach(a => {
    if (NAME_FIX[a.id]) a.name = NAME_FIX[a.id];
    a.name = a.name.replace(/^(BAE|Grob|Pilatus|Dornier|Lockheed|Boeing|Sukhoi|Dassault|HAL)\s+/, '');
  });
  // ranks are generic; the cadet titles too
  W.CADET.RU = 'Cadet';
})();
