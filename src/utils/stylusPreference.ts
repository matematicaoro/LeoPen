const KEY = 'leopen_solo_stilo';

/** «Solo Stilo» resta com'era all'ultimo uso: il polso va escluso anche prima che la penna tocchi lo schermo. */
export function loadStylusOnly(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function saveStylusOnly(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // archivio del browser non disponibile: vale solo per questa sessione
  }
}
