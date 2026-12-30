import type { Ligne, ModePaiement, Produit } from "../store";

export type ParsedItem = {
  id: string;
  raw: string;
  produitId: string | null;
  nomDetecte: string;
  qte: number;
  prix: number;
  cout: number;
  unite: string;
  stockDispo: number;
  confiance: number; // 0 to 1
  erreur?: string;
};

export type ParsedVoiceSale = {
  transcript: string;
  items: ParsedItem[];
  client: string;
  modePaiement: ModePaiement;
  estCredit: boolean;
  montantPaye: number | null; // null = payé en totalité
  notesNonReconnues: string[];
};

const STOP_WORDS = new Set([
  "vendu", "vente", "vendre", "achete", "acheté", "pris", "commande", "donne", "donné",
  "jai", "j", "ai", "je", "viens", "de", "du", "des", "d", "le", "la", "les", "l",
  "un", "une", "pour", "au", "aux", "avec", "et", "puis", "ensuite", "aussi", "plus",
  "sac", "sacs", "barre", "barres", "metre", "metres", "seau", "seaux", "piece", "pieces",
  "boite", "boites", "litre", "litres", "kg", "kilo", "kilos", "paquet", "paquets",
  "rouleau", "rouleaux", "bidon", "bidons", "carton", "cartons", "pot", "pots",
]);

export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, " ")
    .replace(/[^a-z0-9,.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MOTS_NOMBRES: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5,
  six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12,
  treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50,
  soixante: 60, cent: 100, cents: 100, mille: 1000,
};

function convertirMotsEnNombre(mots: string[]): number | null {
  let total = 0;
  let courant = 0;
  let trouve = false;

  for (let i = 0; i < mots.length; i++) {
    const m = mots[i];
    if (m === "et") continue;
    if (m === "demi" || m === "demie") {
      if (trouve) {
        courant += 0.5;
      } else {
        courant = 0.5;
        trouve = true;
      }
      continue;
    }
    if (m === "quatre" && mots[i + 1] === "vingt" || (m === "quatre" && mots[i + 1] === "vingts")) {
      courant += 80;
      trouve = true;
      i++;
      continue;
    }
    const val = MOTS_NOMBRES[m];
    if (val === undefined) {
      if (trouve) break;
      return null;
    }
    trouve = true;
    if (val === 100) {
      courant = (courant === 0 ? 1 : courant) * 100;
    } else if (val === 1000) {
      total += (courant === 0 ? 1 : courant) * 1000;
      courant = 0;
    } else {
      courant += val;
    }
  }
  return trouve ? total + courant : null;
}

function extraireQuantite(segment: string): { qte: number; reste: string } {
  const norm = normaliser(segment).replace(/-/g, " ");

  // 1) Look for leading digits like "5 sacs", "2,5 metres", "10 x ciment"
  const numMatch = norm.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s*(?:x|fois))?(?:\s|$)/);
  if (numMatch && numMatch.index !== undefined) {
    const q = Number(numMatch[1].replace(",", "."));
    if (q > 0 && q < 100000) {
      const before = norm.slice(0, numMatch.index).trim();
      const after = norm.slice(numMatch.index + numMatch[0].length).trim();
      return { qte: q, reste: `${before} ${after}`.trim() };
    }
  }

  // 2) Look for French number words
  const tokens = norm.split(" ").filter(Boolean);
  for (let i = 0; i < Math.min(tokens.length, 4); i++) {
    const sub = tokens.slice(i, i + 4);
    const val = convertirMotsEnNombre(sub);
    if (val !== null && val > 0) {
      // Count how many tokens belonged to the number
      let consumed = 0;
      for (const tok of sub) {
        if (tok === "et" || tok === "demi" || tok === "demie" || tok === "vingt" || tok === "vingts" || MOTS_NOMBRES[tok] !== undefined) {
          consumed++;
        } else {
          break;
        }
      }
      const resteTokens = [...tokens.slice(0, i), ...tokens.slice(i + Math.max(1, consumed))];
      return { qte: val, reste: resteTokens.join(" ").trim() };
    }
  }

  return { qte: 1, reste: norm };
}

function tokeniserUtiles(texte: string): string[] {
  return normaliser(texte)
    .split(/[\s-]+/)
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t))
    .map(t => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t));
}

function scoreProduit(segment: string, p: Produit): number {
  const segNorm = normaliser(segment);
  const nomNorm = normaliser(p.nom);
  const catNorm = normaliser(p.categorie || "");

  if (!segNorm) return 0;
  if (segNorm.includes(nomNorm)) return 0.98;
  if (nomNorm.includes(segNorm) && segNorm.length >= 4) return 0.85;

  const segTokens = tokeniserUtiles(segNorm);
  const nomTokens = tokeniserUtiles(nomNorm);
  const catTokens = tokeniserUtiles(catNorm);
  if (!segTokens.length || !nomTokens.length) return 0;

  let hits = 0;
  for (const nt of nomTokens) {
    if (segTokens.some(st => st === nt || (st.length >= 4 && nt.startsWith(st)) || (nt.length >= 4 && st.startsWith(nt)))) {
      hits += 1;
    }
  }
  const exactRatio = hits / nomTokens.length;
  const reverseHits = segTokens.filter(st => nomTokens.some(nt => nt === st || nt.startsWith(st) || st.startsWith(nt))).length;
  const segRatio = reverseHits / segTokens.length;

  let catBonus = 0;
  if (catTokens.length && segTokens.some(st => catTokens.includes(st))) {
    catBonus = 0.12;
  }

  return Math.min(0.95, Math.max(exactRatio * 0.7 + segRatio * 0.3, hits > 0 ? 0.38 + hits * 0.18 : 0) + catBonus);
}

function nettoyerNomClient(brut: string): string {
  return brut
    .replace(/\b(a|à)\s+credit\b.*$/i, "")
    .replace(/\bpay[eé]\b.*$/i, "")
    .replace(/\bvers[eé]\b.*$/i, "")
    .replace(/\bpar\s+(wave|orange|mtn|moov|mobile|carte|cheque|chèque|especes|espèces)\b.*$/i, "")
    .replace(/[.,;]+$/, "")
    .trim();
}

export function parserNoteVocale(transcript: string, produits: Produit[]): ParsedVoiceSale {
  let texte = transcript.trim();
  const norm = normaliser(texte);

  // 1) Payment mode detection
  let modePaiement: ModePaiement = "Espèces";
  if (/\b(wave|orange money|mtn money|moov money|mobile money|om|momo)\b/.test(norm)) {
    modePaiement = "Wave / Mobile Money";
  } else if (/\b(carte|cb|visa|mastercard)\b/.test(norm)) {
    modePaiement = "Carte";
  } else if (/\b(cheque)\b/.test(norm)) {
    modePaiement = "Chèque";
  }

  // 2) Credit / Paid amount detection
  const estCredit = /\b(credit|a credit|non paye|pas paye|impaye|plus tard|dette)\b/.test(norm);
  let montantPaye: number | null = estCredit ? 0 : null;

  const payeMatch = norm.match(/\b(?:paye|verse|avance(?:\s+de)?|a\s+donne|regle)\s+(\d[\d\s.,]*)/);
  if (payeMatch) {
    const val = Number(payeMatch[1].replace(/\s+/g, "").replace(",", "."));
    if (!isNaN(val) && val >= 0) {
      montantPaye = Math.round(val);
    }
  }

  // 3) Client name detection
  let client = "";
  const clientMatch = texte.match(/(?:\bpour\s+(?:le\s+client\s+|madame\s+|monsieur\s+|m\.\s+)?|\bclient\s+)([A-ZÀ-Üa-zà-ü0-9'’\-\s]{2,32}?)(?=\s*(?:,|;|\.|à\s+cr[ée]dit|a\s+credit|pay[ée]|vers[ée]|par\s+wave|par\s+orange|par\s+mtn|par\s+moov|par\s+carte|par\s+ch[èe]que|et\s+\d|$))/i);
  if (clientMatch?.[1]) {
    const candidat = nettoyerNomClient(clientMatch[1]);
    if (candidat.length >= 2 && !/^\d+$/.test(candidat)) {
      client = candidat.replace(/\b\w/g, c => c.toUpperCase());
      texte = texte.replace(clientMatch[0], " ");
    }
  }

  // Strip payment phrases before splitting items
  const texteProduits = texte
    .replace(/\b(?:à|a)\s+cr[ée]dit\b/gi, " ")
    .replace(/\b(?:non\s+pay[ée]|pas\s+pay[ée]|impay[ée])\b/gi, " ")
    .replace(/\b(?:pay[ée]|vers[ée]|avance(?:\s+de)?|a\s+donn[ée]|r[ée]gl[ée])\s+\d[\d\s.,]*(?:\s*f(?:cfa)?)?/gi, " ")
    .replace(/\bpar\s+(?:wave|orange\s+money|mtn\s+money|moov\s+money|mobile\s+money|carte|ch[èe]que|esp[èe]ces)\b/gi, " ")
    .replace(/\b(?:j'ai\s+vendu|vente\s+de|vendu)\b/gi, " ")
    .trim();

  // 4) Split into item clauses
  const segments = texteProduits
    .split(/(?:,|;|\+|\n|\s+\bet\b\s+(?=(?:\d|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|quarante|cinquante))|\s+\bpuis\b\s+|\s+\bensuite\b\s+|\s+\baussi\b\s+|\s+\bplus\b\s+)/i)
    .map(s => s.trim())
    .filter(s => s.length >= 2);

  const items: ParsedItem[] = [];
  const notesNonReconnues: string[] = [];

  for (const seg of segments) {
    const { qte, reste } = extraireQuantite(seg);
    if (!reste || tokeniserUtiles(reste).length === 0) continue;

    let meilleur: Produit | null = null;
    let meilleurScore = 0;

    for (const p of produits) {
      const s = scoreProduit(reste, p);
      if (s > meilleurScore) {
        meilleurScore = s;
        meilleur = p;
      }
    }

    if (meilleur && meilleurScore >= 0.38) {
      const existant = items.find(i => i.produitId === meilleur!.id);
      if (existant) {
        existant.qte += qte;
        existant.erreur = existant.qte > meilleur.stock ? `Stock insuffisant (${meilleur.stock} dispo)` : undefined;
      } else {
        items.push({
          id: `${meilleur.id}-${items.length}-${Date.now()}`,
          raw: seg,
          produitId: meilleur.id,
          nomDetecte: meilleur.nom,
          qte,
          prix: meilleur.prixVente,
          cout: meilleur.prixAchat,
          unite: meilleur.unite,
          stockDispo: meilleur.stock,
          confiance: meilleurScore,
          erreur: qte > meilleur.stock ? `Stock insuffisant (${meilleur.stock} dispo)` : undefined,
        });
      }
    } else {
      notesNonReconnues.push(seg);
      items.push({
        id: `unknown-${items.length}-${Date.now()}`,
        raw: seg,
        produitId: null,
        nomDetecte: reste,
        qte,
        prix: 0,
        cout: 0,
        unite: "unité",
        stockDispo: 0,
        confiance: meilleurScore,
        erreur: "Article non trouvé — choisissez-le dans la liste",
      });
    }
  }

  return {
    transcript,
    items,
    client,
    modePaiement,
    estCredit,
    montantPaye,
    notesNonReconnues,
  };
}

export function versLignesVente(items: ParsedItem[]): Ligne[] {
  return items
    .filter((i): i is ParsedItem & { produitId: string } => !!i.produitId && i.qte > 0)
    .map(i => ({
      produitId: i.produitId,
      nom: i.nomDetecte,
      unite: i.unite,
      qte: i.qte,
      prix: i.prix,
      cout: i.cout,
    }));
}
