/* preset.js — pré-remplissage transmis du tournoi vers le formulaire d'ajout (séance choisie) */
let preset = null;
export const setPreset = (p) => { preset = p; };
export function takePreset() { const p = preset; preset = null; return p; }
