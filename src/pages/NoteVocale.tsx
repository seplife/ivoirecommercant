import { useEffect, useRef, useState } from "react";
import {
  aujourdhui, fcfa, formatDateFR, genererNumeroRecu, MODES_PAIEMENT, total, uid,
  type ModePaiement, type Props, type Vente,
} from "../store";
import { parserNoteVocale, versLignesVente, type ParsedItem, type ParsedVoiceSale } from "../lib/voiceParser";
import {
  IconAlert, IconCheck, IconMic, IconMicOff, IconMinus, IconPlus,
  IconSparkles, IconTrash, IconVolume,
} from "../components/Icons";
import { EmptyState, PageHeader } from "../components/UI";

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: {
    length: number;
    [idx: number]: {
      isFinal: boolean;
      [idx: number]: { transcript: string };
    };
  };
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type NoteJournal = {
  id: string;
  heure: string;
  texte: string;
  statut: "enregistree" | "brouillon";
  venteId?: string;
  montant?: number;
};

const getSpeechRecognition = (): (new () => SpeechRecognitionLike) | null => {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const parler = (texte: string) => {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "fr-FR";
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  } catch { /* optionnel */ }
};

export default function NoteVocale({ data, maj, notifier }: Props) {
  const [supporte] = useState(() => !!getSpeechRecognition());
  const [ecoute, setEcoute] = useState(false);
  const [texte, setTexte] = useState("");
  const [intermediaire, setIntermediaire] = useState("");
  const [autoEnregistrer, setAutoEnregistrer] = useState(true);
  const [retourVocal, setRetourVocal] = useState(true);
  const [analyse, setAnalyse] = useState<ParsedVoiceSale | null>(null);
  const [journal, setJournal] = useState<NoteJournal[]>([]);
  const [erreurMicro, setErreurMicro] = useState("");

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const texteRef = useRef("");
  texteRef.current = texte;

  useEffect(() => {
    return () => {
      try { recRef.current?.stop(); } catch { /* ignore */ }
    };
  }, []);

  const enregistrerVente = (parsed: ParsedVoiceSale, sourceTexte: string, silencieuxSiErreur = false): boolean => {
    const lignes = versLignesVente(parsed.items);
    if (!lignes.length) {
      if (!silencieuxSiErreur) notifier("Aucun article reconnu à enregistrer.", "warning");
      return false;
    }

    // Verify no unmatched items or stock shortage
    const nonReconnus = parsed.items.filter(i => !i.produitId);
    if (nonReconnus.length > 0) {
      if (!silencieuxSiErreur) notifier("Associez d’abord les articles non reconnus dans la liste.", "warning");
      return false;
    }

    for (const l of lignes) {
      const p = data.produits.find(x => x.id === l.produitId);
      if (!p || l.qte > p.stock) {
        if (!silencieuxSiErreur) {
          notifier(`Stock insuffisant pour ${l.nom} (${p?.stock ?? 0} disponible).`, "warning");
        }
        return false;
      }
    }

    const somme = Math.round(lignes.reduce((s, l) => s + l.qte * l.prix, 0));
    const paye = parsed.montantPaye === null ? somme : Math.min(somme, Math.max(0, parsed.montantPaye));
    if (paye < somme && !parsed.client.trim()) {
      if (!silencieuxSiErreur) notifier("Indiquez le nom du client pour une vente à crédit.", "warning");
      return false;
    }

    const vente: Vente = {
      id: uid(),
      numero: genererNumeroRecu(data.ventes),
      date: aujourdhui(),
      client: parsed.client.trim(),
      lignes,
      paye,
      modePaiement: parsed.modePaiement,
    };

    maj({
      ...data,
      ventes: [vente, ...data.ventes],
      produits: data.produits.map(p => ({
        ...p,
        stock: p.stock - lignes.filter(l => l.produitId === p.id).reduce((s, l) => s + l.qte, 0),
      })),
    });

    const heure = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    setJournal(prev => [
      { id: uid(), heure, texte: sourceTexte, statut: "enregistree", venteId: vente.id, montant: total(vente) },
      ...prev.slice(0, 19),
    ]);

    const resume = `Vente enregistrée : ${lignes.map(l => `${l.qte} ${l.nom}`).join(", ")}. Total ${Math.round(somme)} francs CFA.`;
    notifier(`Vente enregistrée automatiquement (${fcfa(somme)}) ! Stock mis à jour.`);
    if (retourVocal) parler(resume);

    setAnalyse(null);
    setTexte("");
    setIntermediaire("");
    return true;
  };

  const traiterTexte = (brut: string) => {
    const clean = brut.trim();
    if (!clean) return notifier("Parlez dans le micro ou saisissez une note de vente.", "warning");
    if (data.produits.length === 0) {
      return notifier("Ajoutez d’abord vos articles dans Stock pour que la note vocale les reconnaisse.", "warning");
    }

    const res = parserNoteVocale(clean, data.produits);
    if (res.items.length === 0) {
      setAnalyse(res);
      notifier("Aucun article détecté. Essayez par exemple : « 3 sacs de ciment ».", "warning");
      return;
    }

    const peutAutoEnregistrer =
      autoEnregistrer &&
      res.items.every(i => !!i.produitId && !i.erreur) &&
      !(res.montantPaye !== null && res.montantPaye < res.items.reduce((s, i) => s + i.qte * i.prix, 0) && !res.client.trim());

    if (peutAutoEnregistrer) {
      enregistrerVente(res, clean, true);
    } else {
      setAnalyse(res);
      const heure = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      setJournal(prev => [
        { id: uid(), heure, texte: clean, statut: "brouillon" },
        ...prev.slice(0, 19),
      ]);
      if (autoEnregistrer) {
        notifier("Vente détectée ! Vérifiez les détails ci-dessous avant de valider.", "info");
      } else {
        notifier("Note analysée ! Vérifiez puis cliquez sur Enregistrer.", "info");
      }
    }
  };

  const demarrerEcoute = () => {
    setErreurMicro("");
    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) {
      setErreurMicro("La reconnaissance vocale directe n’est pas disponible sur ce navigateur. Utilisez le micro du clavier de votre téléphone ou saisissez le texte ci-dessous.");
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "fr-FR";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let finalTxt = "";
        let interimTxt = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTxt += t + " ";
          } else {
            interimTxt += t;
          }
        }
        if (finalTxt) {
          setTexte(prev => (prev + " " + finalTxt).replace(/\s+/g, " ").trim());
        }
        setIntermediaire(interimTxt);
      };

      rec.onerror = (e: { error: string }) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setErreurMicro("Accès au microphone refusé. Autorisez le micro dans les paramètres de votre navigateur.");
        } else if (e.error === "no-speech") {
          // ignore quiet pauses
        } else {
          setErreurMicro(`Erreur microphone (${e.error}). Vous pouvez aussi saisir la note manuellement.`);
        }
        setEcoute(false);
      };

      rec.onend = () => {
        setEcoute(false);
        setIntermediaire("");
      };

      recRef.current = rec;
      rec.start();
      setEcoute(true);
    } catch {
      setErreurMicro("Impossible de démarrer le microphone.");
      setEcoute(false);
    }
  };

  const arreterEtTraiter = () => {
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setEcoute(false);
    const complet = `${texteRef.current} ${intermediaire}`.trim();
    setIntermediaire("");
    setTexte(complet);
    if (complet) {
      traiterTexte(complet);
    }
  };

  const basculerMicro = () => {
    if (ecoute) {
      arreterEtTraiter();
    } else {
      demarrerEcoute();
    }
  };

  const majItem = (id: string, patch: Partial<ParsedItem>) => {
    if (!analyse) return;
    setAnalyse({
      ...analyse,
      items: analyse.items.map(it => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.produitId !== undefined) {
          const p = data.produits.find(x => x.id === patch.produitId);
          if (p) {
            next.nomDetecte = p.nom;
            next.prix = p.prixVente;
            next.cout = p.prixAchat;
            next.unite = p.unite;
            next.stockDispo = p.stock;
            next.confiance = 1;
          } else {
            next.prix = 0;
            next.cout = 0;
            next.stockDispo = 0;
          }
        }
        next.erreur = !next.produitId
          ? "Article non trouvé — choisissez-le dans la liste"
          : next.qte > next.stockDispo
          ? `Stock insuffisant (${next.stockDispo} dispo)`
          : undefined;
        return next;
      }),
    });
  };

  const supprimerItem = (id: string) => {
    if (!analyse) return;
    setAnalyse({ ...analyse, items: analyse.items.filter(i => i.id !== id) });
  };

  const totalAnalyse = analyse
    ? Math.round(analyse.items.filter(i => i.produitId).reduce((s, i) => s + i.qte * i.prix, 0))
    : 0;

  const exemples = [
    "3 sacs de ciment et 2 barres de fer",
    "1 seau de peinture blanche pour Moussa payé par Wave",
    "5 tuyaux PVC pour Kouassi BTP à crédit",
    "10 mètres de câble électrique",
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Note vocale intelligente"
        subtitle="Parlez naturellement : l’application détecte vos ventes, les enregistre et déduit le stock automatiquement"
      />

      {/* Voice Control Card */}
      <div className="carte overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-6 text-white sm:p-8">
        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={basculerMicro}
            className={`relative flex h-24 w-24 items-center justify-center rounded-full shadow-2xl transition-all active:scale-95 ${
              ecoute
                ? "bg-rose-500 text-white ring-8 ring-rose-500/30 animate-pulse"
                : "bg-amber-400 text-navy-950 hover:bg-amber-300 ring-8 ring-amber-400/20"
            }`}
            aria-label={ecoute ? "Arrêter et enregistrer la note" : "Démarrer la dictée vocale"}
          >
            {ecoute ? <IconMicOff size={36} /> : <IconMic size={36} />}
          </button>

          <p className="mt-5 text-base font-bold">
            {ecoute ? "Je vous écoute… parlez maintenant !" : "Appuyez sur le micro pour dicter une vente"}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-300">
            {ecoute
              ? "Appuyez de nouveau sur le bouton rouge quand vous avez terminé."
              : "Ex. « 5 sacs de ciment et 2 fers à béton pour Moussa par Wave »"}
          </p>

          {/* Toggles */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={autoEnregistrer}
                onChange={e => setAutoEnregistrer(e.target.checked)}
                className="h-4 w-4 rounded border-white/30 bg-white/10 accent-amber-400"
              />
              Enregistrer et déduire le stock automatiquement
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={retourVocal}
                onChange={e => setRetourVocal(e.target.checked)}
                className="h-4 w-4 rounded border-white/30 bg-white/10 accent-amber-400"
              />
              <IconVolume size={14} className="text-amber-300" /> Confirmation vocale
            </label>
          </div>
        </div>
      </div>

      {erreurMicro && (
        <div role="alert" className="carte flex items-start gap-3 border-amber-200 bg-amber-50 text-sm text-amber-900">
          <IconAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <p>{erreurMicro}</p>
        </div>
      )}

      {!supporte && !erreurMicro && (
        <div className="carte flex items-start gap-3 border-sky-200 bg-sky-50 text-xs text-sky-900">
          <IconAlert size={17} className="mt-0.5 shrink-0 text-sky-600" />
          <p>
            Votre navigateur ne supporte pas l’API vocale directe. Pour de meilleurs résultats au micro, utilisez Chrome, Edge ou Safari — ou utilisez le bouton micro du clavier de votre téléphone dans la zone ci-dessous.
          </p>
        </div>
      )}

      {/* Transcript Input & Manual Fallback */}
      <div className="carte space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Transcription en direct / Saisie rapide</h3>
          {texte && (
            <button className="text-xs font-semibold text-slate-500 hover:text-rose-600" onClick={() => { setTexte(""); setIntermediaire(""); }}>
              Effacer
            </button>
          )}
        </div>
        <textarea
          rows={3}
          placeholder="Votre parole s’affichera ici… ou écrivez / dictez avec le clavier"
          value={intermediaire ? `${texte} ${intermediaire}`.trim() : texte}
          onChange={e => { setTexte(e.target.value); setIntermediaire(""); }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {exemples.map(ex => (
              <button
                key={ex}
                type="button"
                onClick={() => { setTexte(ex); traiterTexte(ex); }}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-amber-100 hover:text-amber-900"
              >
                « {ex} »
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => traiterTexte(texte)}
            disabled={!texte.trim() && !intermediaire.trim()}
            className="btn"
          >
            <IconSparkles size={16} /> Analyser &amp; enregistrer
          </button>
        </div>
      </div>

      {/* Verification / Editable Parsed Sale */}
      {analyse && (
        <div className="carte space-y-4 border-amber-300 ring-2 ring-amber-400/20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Vérification de la vente détectée</h3>
              <p className="text-xs text-slate-500">Corrigez si besoin puis confirmez l’enregistrement</p>
            </div>
            <button className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => setAnalyse(null)}>
              Annuler
            </button>
          </div>

          {analyse.items.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              Aucun article reconnu dans cette phrase. Essayez de mentionner le nom exact d’un produit de votre stock.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analyse.items.map(item => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 ${item.erreur ? "border-amber-300 bg-amber-50/60" : "border-slate-200 bg-slate-50/50"}`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <select
                        value={item.produitId ?? ""}
                        onChange={e => majItem(item.id, { produitId: e.target.value || null })}
                      >
                        <option value="">— Choisir l’article (« {item.raw} ») —</option>
                        {data.produits.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.nom} ({p.stock} {p.unite} dispo — {fcfa(p.prixVente)})
                          </option>
                        ))}
                      </select>
                      {item.erreur && <p className="mt-1 text-[11px] font-semibold text-amber-800">{item.erreur}</p>}
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => majItem(item.id, { qte: Math.max(1, item.qte - 1) })}
                          className="rounded p-1 hover:bg-slate-100"
                        >
                          <IconMinus size={13} />
                        </button>
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={item.qte}
                          onChange={e => majItem(item.id, { qte: Number(e.target.value) })}
                          className="w-14 border-0 bg-transparent p-0 text-center text-xs font-bold shadow-none focus:ring-0"
                        />
                        <button
                          type="button"
                          onClick={() => majItem(item.id, { qte: item.qte + 1 })}
                          className="rounded p-1 hover:bg-slate-100"
                        >
                          <IconPlus size={13} />
                        </button>
                      </div>
                      <span className="tabular-nums w-24 text-right text-sm font-bold text-slate-900">
                        {fcfa(item.qte * item.prix)}
                      </span>
                      <button
                        type="button"
                        onClick={() => supprimerItem(item.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Retirer"
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <label>
              Client
              <input
                placeholder="Client comptant"
                value={analyse.client}
                onChange={e => setAnalyse({ ...analyse, client: e.target.value })}
              />
            </label>
            <label>
              Mode de paiement
              <select
                value={analyse.modePaiement}
                onChange={e => setAnalyse({ ...analyse, modePaiement: e.target.value as ModePaiement })}
              >
                {MODES_PAIEMENT.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label>
              Montant payé (vide = tout)
              <input
                type="number"
                min="0"
                placeholder={String(totalAnalyse)}
                value={analyse.montantPaye === null ? "" : analyse.montantPaye}
                onChange={e => setAnalyse({
                  ...analyse,
                  montantPaye: e.target.value === "" ? null : Number(e.target.value),
                })}
              />
            </label>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-bold text-slate-700">
              Total : <span className="tabular-nums text-xl font-black text-navy-900">{fcfa(totalAnalyse)}</span>
            </p>
            <button
              type="button"
              onClick={() => enregistrerVente(analyse, analyse.transcript)}
              className="btn py-2.5"
            >
              <IconCheck size={17} /> Confirmer &amp; déduire le stock
            </button>
          </div>
        </div>
      )}

      {/* Session Voice Journal */}
      <div className="carte space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Notes vocales récentes (session)</h3>
        {journal.length === 0 ? (
          <EmptyState
            icon={<IconMic size={22} />}
            title="Aucune note vocale pour l’instant"
            text="Dictez votre première vente ci-dessus : elle apparaîtra ici avec son statut d’enregistrement."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {journal.map(n => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-800">« {n.texte} »</p>
                  <p className="text-xs text-slate-400">{formatDateFR(aujourdhui())} à {n.heure}</p>
                </div>
                <div className="flex items-center gap-2">
                  {n.montant !== undefined && (
                    <span className="tabular-nums font-bold text-slate-900">{fcfa(n.montant)}</span>
                  )}
                  <span className={`badge ${n.statut === "enregistree" ? "badge-success" : "badge-warning"}`}>
                    {n.statut === "enregistree" ? "Enregistrée" : "À vérifier"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
