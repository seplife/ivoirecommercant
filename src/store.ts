import { useState } from "react";

export type ModePaiement = "Espèces" | "Wave / Mobile Money" | "Carte" | "Chèque";

export type Produit = {
  id: string;
  nom: string;
  categorie: string;
  unite: string;
  prixAchat: number;
  prixVente: number;
  stock: number;
  seuil: number;
};

export type Ligne = {
  produitId: string;
  nom: string;
  unite: string;
  qte: number;
  prix: number;
  cout: number;
};

export type Vente = {
  id: string;
  date: string;
  client: string;
  lignes: Ligne[];
  paye: number;
  remise?: number;
  modePaiement?: ModePaiement;
  numero?: string;
};

export type Depense = {
  id: string;
  date: string;
  libelle: string;
  montant: number;
  categorie?: string;
};

export type Paiement = {
  id: string;
  date: string;
  client: string;
  montant: number;
  mode?: ModePaiement;
};

export type Achat = {
  id: string;
  date: string;
  fournisseur: string;
  produitId: string;
  nom: string;
  qte: number;
  cout: number;
  paye: number;
};

export type Reglement = {
  id: string;
  date: string;
  fournisseur: string;
  montant: number;
  mode?: ModePaiement;
};

export type Mouvement = {
  id: string;
  date: string;
  libelle: string;
  montant: number;
};

export type Boutique = {
  nom: string;
  telephone: string;
  adresse: string;
  messageRecu: string;
};

export type Data = {
  boutique?: Boutique;
  achats: Achat[];
  reglements: Reglement[];
  caisse: Mouvement[];
  produits: Produit[];
  ventes: Vente[];
  depenses: Depense[];
  paiements: Paiement[];
};

export type ToastType = "success" | "error" | "info" | "warning";

export type Props = {
  data: Data;
  maj: (d: Data) => void;
  notifier: (msg: string, type?: ToastType) => void;
  confirmer: (opts: { titre: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void }) => void;
};

export const CATEGORIES_DEPENSES = [
  "Loyer",
  "Transport",
  "Salaires",
  "Électricité / Eau",
  "Téléphone / Internet",
  "Entretien",
  "Taxes & impôts",
  "Divers",
] as const;

export const MODES_PAIEMENT: ModePaiement[] = [
  "Espèces",
  "Wave / Mobile Money",
  "Carte",
  "Chèque",
];

export const BOUTIQUE_DEFAUT: Boutique = {
  nom: "IvoireCommerçant",
  telephone: "",
  adresse: "",
  messageRecu: "Merci de votre confiance et à très bientôt !",
};

const CLE = "ivoirecommercant-v1";
const vide: Data = {
  boutique: BOUTIQUE_DEFAUT,
  achats: [],
  reglements: [],
  caisse: [],
  produits: [],
  ventes: [],
  depenses: [],
  paiements: [],
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
export const fcfa = (n: number) => Math.round(n).toLocaleString("fr-FR") + " FCFA";
export const formatDateFR = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
};

export const sousTotal = (v: Pick<Vente, "lignes">) =>
  Math.round(v.lignes.reduce((s, l) => s + l.qte * l.prix, 0));

export const total = (v: Vente) =>
  Math.max(0, sousTotal(v) - Math.round(v.remise ?? 0));

export const coutVente = (v: Vente) =>
  Math.round(v.lignes.reduce((s, l) => s + l.qte * l.cout, 0));

export const moisPrecedent = (mois: string) => {
  const [y, m] = mois.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function soldes(d: Data) {
  const s = new Map<string, number>();
  d.ventes.forEach(v => {
    if (v.client) s.set(v.client, (s.get(v.client) ?? 0) + total(v) - v.paye);
  });
  d.paiements.forEach(p => s.set(p.client, (s.get(p.client) ?? 0) - p.montant));
  return [...s].filter(([, m]) => m !== 0).sort((a, b) => b[1] - a[1]);
}

export function soldesFournisseurs(d: Data) {
  const dettes = new Map<string, number>();
  d.achats.forEach(a =>
    dettes.set(a.fournisseur, (dettes.get(a.fournisseur) ?? 0) + Math.round(a.qte * a.cout) - a.paye)
  );
  d.reglements.forEach(r =>
    dettes.set(r.fournisseur, (dettes.get(r.fournisseur) ?? 0) - r.montant)
  );
  return [...dettes].filter(([, m]) => m !== 0).sort((a, b) => b[1] - a[1]);
}

export function genererNumeroRecu(ventes: Vente[]) {
  const date = aujourdhui().replace(/-/g, "").slice(2);
  const seq = String(ventes.length + 1).padStart(3, "0");
  return `RC-${date}-${seq}`;
}

export function exporterCSV(nomFichier: string, entetes: string[], lignes: (string | number)[][]) {
  const echapper = (v: string | number) => {
    const s = String(v ?? "");
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const contenu = "\uFEFF" + [entetes, ...lignes].map(r => r.map(echapper).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([contenu], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichier;
  a.click();
  URL.revokeObjectURL(url);
}

export function creerDonneesDemo(): Data {
  const d0 = aujourdhui();
  const jourIlYa = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE");
  const produits: Produit[] = [
    { id: "p-cim", nom: "Ciment 50 kg", categorie: "Maçonnerie", unite: "sac", prixAchat: 4500, prixVente: 5200, stock: 80, seuil: 20 },
    { id: "p-fer", nom: "Fer à béton 10 mm", categorie: "Fer", unite: "barre", prixAchat: 3200, prixVente: 3900, stock: 45, seuil: 15 },
    { id: "p-pei", nom: "Peinture blanche 20 L", categorie: "Peinture", unite: "seau", prixAchat: 14000, prixVente: 18500, stock: 6, seuil: 8 },
    { id: "p-cab", nom: "Câble électrique 2,5 mm²", categorie: "Électricité", unite: "mètre", prixAchat: 300, prixVente: 450, stock: 200, seuil: 50 },
    { id: "p-tuy", nom: "Tuyau PVC 100", categorie: "Plomberie", unite: "barre", prixAchat: 2800, prixVente: 3500, stock: 25, seuil: 10 },
    { id: "p-ser", nom: "Serrure porte blindée", categorie: "Quincaillerie", unite: "pièce", prixAchat: 7500, prixVente: 10500, stock: 4, seuil: 6 },
    { id: "p-bro", nom: "Rouleau de peinture", categorie: "Peinture", unite: "pièce", prixAchat: 1200, prixVente: 2000, stock: 0, seuil: 5 },
    { id: "p-vis", nom: "Boîte de vis à bois (200 pcs)", categorie: "Quincaillerie", unite: "boîte", prixAchat: 1500, prixVente: 2200, stock: 18, seuil: 5 },
  ];

  const ventes: Vente[] = [
    {
      id: uid(), numero: "RC-DEMO-005", date: d0, client: "Kouassi BTP", modePaiement: "Wave / Mobile Money",
      lignes: [
        { produitId: "p-cim", nom: "Ciment 50 kg", unite: "sac", qte: 10, prix: 5200, cout: 4500 },
        { produitId: "p-fer", nom: "Fer à béton 10 mm", unite: "barre", qte: 5, prix: 3900, cout: 3200 },
      ],
      paye: 71500,
    },
    {
      id: uid(), numero: "RC-DEMO-004", date: jourIlYa(1), client: "Traoré Mamadou", modePaiement: "Espèces",
      lignes: [
        { produitId: "p-pei", nom: "Peinture blanche 20 L", unite: "seau", qte: 2, prix: 18500, cout: 14000 },
        { produitId: "p-bro", nom: "Rouleau de peinture", unite: "pièce", qte: 2, prix: 2000, cout: 1200 },
      ],
      paye: 25000,
    },
    {
      id: uid(), numero: "RC-DEMO-003", date: jourIlYa(2), client: "", modePaiement: "Espèces",
      lignes: [
        { produitId: "p-cab", nom: "Câble électrique 2,5 mm²", unite: "mètre", qte: 40, prix: 450, cout: 300 },
      ],
      paye: 18000,
    },
    {
      id: uid(), numero: "RC-DEMO-002", date: jourIlYa(4), client: "Aïcha Koné", modePaiement: "Espèces",
      lignes: [
        { produitId: "p-tuy", nom: "Tuyau PVC 100", unite: "barre", qte: 8, prix: 3500, cout: 2800 },
        { produitId: "p-ser", nom: "Serrure porte blindée", unite: "pièce", qte: 1, prix: 10500, cout: 7500 },
      ],
      paye: 20000,
    },
    {
      id: uid(), numero: "RC-DEMO-001", date: jourIlYa(6), client: "Kouassi BTP", modePaiement: "Carte",
      lignes: [
        { produitId: "p-cim", nom: "Ciment 50 kg", unite: "sac", qte: 20, prix: 5200, cout: 4500 },
      ],
      paye: 104000,
    },
  ];

  const depenses: Depense[] = [
    { id: uid(), date: jourIlYa(1), libelle: "Transport livraison chantier", montant: 12000, categorie: "Transport" },
    { id: uid(), date: jourIlYa(3), libelle: "Facture électricité CIE", montant: 28500, categorie: "Électricité / Eau" },
    { id: uid(), date: jourIlYa(5), libelle: "Crédit téléphone boutique", montant: 5000, categorie: "Téléphone / Internet" },
  ];

  const achats: Achat[] = [
    { id: uid(), date: jourIlYa(5), fournisseur: "Socim CI", produitId: "p-cim", nom: "Ciment 50 kg", qte: 50, cout: 4500, paye: 150000 },
  ];

  const caisse: Mouvement[] = [
    { id: uid(), date: jourIlYa(7), libelle: "Fonds de départ caisse", montant: 150000 },
  ];

  return {
    boutique: {
      nom: "Quincaillerie Espoir Abidjan",
      telephone: "+225 07 00 00 00 00",
      adresse: "Cocody Angré, Abidjan",
      messageRecu: "Merci de votre confiance ! Marchandise ni reprise ni échangée après 48h.",
    },
    produits,
    ventes,
    depenses,
    paiements: [],
    achats,
    reglements: [],
    caisse,
  };
}

export const estValide = (d: any): d is Data =>
  !!d && ["produits", "ventes", "depenses", "paiements"].every(k => Array.isArray(d[k]));

function charger(): { data: Data; erreur: string } {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return { data: vide, erreur: "" };
    const d = JSON.parse(brut);
    if (estValide(d)) return { data: { ...vide, ...d, boutique: { ...BOUTIQUE_DEFAUT, ...(d.boutique ?? {}) } }, erreur: "" };
  } catch { /* signalé ci-dessous */ }
  return { data: vide, erreur: "Les données enregistrées sont illisibles. Rien ne sera écrasé : restaurez une sauvegarde." };
}

export function useData() {
  const [etat, setEtat] = useState(charger);
  const maj = (data: Data) => {
    let erreur = etat.erreur;
    if (!erreur) {
      try { localStorage.setItem(CLE, JSON.stringify(data)); }
      catch { erreur = "Enregistrement impossible. Téléchargez une sauvegarde."; }
    }
    setEtat({ data, erreur });
  };
  const restaurer = (data: Data) => {
    const complet = { ...vide, ...data, boutique: { ...BOUTIQUE_DEFAUT, ...(data.boutique ?? {}) } };
    try {
      localStorage.setItem(CLE, JSON.stringify(complet));
      setEtat({ data: complet, erreur: "" });
    } catch {
      setEtat({ data: complet, erreur: "Enregistrement impossible sur cet appareil." });
    }
  };
  return { ...etat, maj, restaurer };
}
