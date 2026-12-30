import { useMemo, useState } from "react";
import {
  aujourdhui, BOUTIQUE_DEFAUT, exporterCSV, fcfa, formatDateFR, genererNumeroRecu,
  MODES_PAIEMENT, sousTotal, total, uid, type Ligne, type ModePaiement, type Produit,
  type Props, type Vente,
} from "../store";
import {
  IconCart, IconCheck, IconDownload, IconMessage, IconMinus, IconPlus,
  IconPrint, IconReceipt, IconSearch, IconTrash,
} from "../components/Icons";
import { EmptyState, Modal, PageHeader } from "../components/UI";

export default function Ventes({ data, maj, notifier, confirmer }: Props) {
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState("Toutes");
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [client, setClient] = useState("");
  const [remise, setRemise] = useState("");
  const [paye, setPaye] = useState("");
  const [modePaiement, setModePaiement] = useState<ModePaiement>("Espèces");
  const [recu, setRecu] = useState<Vente | null>(null);
  const [filtreHist, setFiltreHist] = useState("");
  const [statutHist, setStatutHist] = useState<"Toutes" | "Payées" | "Crédit">("Toutes");

  const boutique = { ...BOUTIQUE_DEFAUT, ...(data.boutique ?? {}) };

  const categories = useMemo(
    () => ["Toutes", ...new Set(data.produits.map(p => p.categorie).filter(Boolean))],
    [data.produits]
  );

  const produitsFiltres = useMemo(
    () =>
      data.produits.filter(p => {
        const matchCat = categorie === "Toutes" || p.categorie === categorie;
        const matchQ = (p.nom + " " + p.categorie).toLowerCase().includes(recherche.toLowerCase());
        return matchCat && matchQ;
      }),
    [data.produits, categorie, recherche]
  );

  const clientsConnus = useMemo(
    () => [...new Set(data.ventes.map(v => v.client).filter(Boolean))],
    [data.ventes]
  );

  const bruts = sousTotal({ lignes });
  const remiseNum = Math.max(0, Math.min(bruts, Math.round(Number(remise) || 0)));
  const somme = Math.max(0, bruts - remiseNum);
  const payeNum = paye === "" ? somme : Number(paye);
  const monnaie = paye !== "" && payeNum > somme ? payeNum - somme : 0;
  const reste = paye !== "" && payeNum < somme ? somme - payeNum : 0;

  const qteDansPanier = (produitId: string) =>
    lignes.find(l => l.produitId === produitId)?.qte ?? 0;

  const ajouterProduit = (p: Produit) => {
    if (p.stock <= 0) return notifier(`${p.nom} est en rupture de stock.`, "warning");
    const existant = lignes.find(l => l.produitId === p.id);
    if (existant) {
      if (existant.qte + 1 > p.stock) return notifier(`Stock insuffisant : ${p.stock} ${p.unite}(s) disponible(s).`, "warning");
      setLignes(lignes.map(l => l.produitId === p.id ? { ...l, qte: l.qte + 1 } : l));
    } else {
      setLignes([...lignes, { produitId: p.id, nom: p.nom, unite: p.unite, qte: 1, prix: p.prixVente, cout: p.prixAchat }]);
    }
  };

  const modifierQte = (produitId: string, nouvelleQte: number) => {
    if (nouvelleQte <= 0) {
      setLignes(lignes.filter(l => l.produitId !== produitId));
      return;
    }
    const p = data.produits.find(x => x.id === produitId);
    if (p && nouvelleQte > p.stock) {
      notifier(`Stock max disponible : ${p.stock} ${p.unite}(s).`, "warning");
      return;
    }
    setLignes(lignes.map(l => l.produitId === produitId ? { ...l, qte: nouvelleQte } : l));
  };

  const valider = () => {
    if (!lignes.length) return notifier("Ajoutez au moins un article au panier.", "warning");
    if (isNaN(payeNum) || payeNum < 0) return notifier("Montant payé invalide.", "error");
    const verseEnregistre = Math.min(payeNum, somme);
    const nom = client.trim();
    if (verseEnregistre < somme && !nom) {
      return notifier("Indiquez le nom du client pour enregistrer une vente à crédit.", "warning");
    }
    const v: Vente = {
      id: uid(),
      numero: genererNumeroRecu(data.ventes),
      date: aujourdhui(),
      client: nom,
      lignes,
      paye: verseEnregistre,
      remise: remiseNum || undefined,
      modePaiement,
    };
    maj({
      ...data,
      ventes: [v, ...data.ventes],
      produits: data.produits.map(p => ({
        ...p,
        stock: p.stock - lignes.filter(l => l.produitId === p.id).reduce((s, l) => s + l.qte, 0),
      })),
    });
    setRecu(v);
    setLignes([]);
    setClient("");
    setRemise("");
    setPaye("");
    notifier(monnaie > 0 ? `Vente enregistrée ! Monnaie à rendre : ${fcfa(monnaie)}` : "Vente enregistrée avec succès !");
  };

  const annuler = (v: Vente) => {
    confirmer({
      titre: "Annuler cette vente ?",
      message: `Les articles de la vente ${v.numero ?? ""} (${fcfa(total(v))}) seront automatiquement remis en stock.`,
      confirmLabel: "Annuler la vente",
      danger: true,
      onConfirm: () => {
        maj({
          ...data,
          ventes: data.ventes.filter(x => x.id !== v.id),
          produits: data.produits.map(p => ({
            ...p,
            stock: p.stock + v.lignes.filter(l => l.produitId === p.id).reduce((s, l) => s + l.qte, 0),
          })),
        });
        if (recu?.id === v.id) setRecu(null);
        notifier("Vente annulée et stock mis à jour.", "info");
      },
    });
  };

  const partagerWhatsApp = (v: Vente) => {
    const lignesTxt = v.lignes.map(l => `- ${l.qte} ${l.unite} × ${l.nom} : ${fcfa(l.qte * l.prix)}`).join("\n");
    const texte = [
      `*${boutique.nom}*`,
      v.numero ? `Reçu N° ${v.numero}` : "Reçu de vente",
      `Date : ${formatDateFR(v.date)}`,
      v.client ? `Client : ${v.client}` : "",
      "",
      lignesTxt,
      v.remise ? `Remise : -${fcfa(v.remise)}` : "",
      `*Total : ${fcfa(total(v))}*`,
      `Payé (${v.modePaiement ?? "Espèces"}) : ${fcfa(v.paye)}`,
      total(v) - v.paye > 0 ? `Reste dû : ${fcfa(total(v) - v.paye)}` : "",
      "",
      boutique.messageRecu,
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, "_blank", "noopener");
  };

  const historique = useMemo(
    () =>
      data.ventes.filter(v => {
        const resteV = total(v) - v.paye;
        if (statutHist === "Payées" && resteV > 0) return false;
        if (statutHist === "Crédit" && resteV <= 0) return false;
        const txt = `${v.date} ${v.client} ${v.numero ?? ""} ${v.lignes.map(l => l.nom).join(" ")}`.toLowerCase();
        return txt.includes(filtreHist.toLowerCase());
      }),
    [data.ventes, filtreHist, statutHist]
  );

  const exporterHist = () => {
    if (!historique.length) return notifier("Aucune vente à exporter.", "warning");
    exporterCSV(
      `historique-ventes-${aujourdhui()}.csv`,
      ["Date", "N° Reçu", "Client", "Mode", "Sous-total", "Remise", "Total", "Payé", "Reste"],
      historique.map(v => [
        v.date, v.numero ?? "", v.client || "Client comptant", v.modePaiement ?? "Espèces",
        sousTotal(v), v.remise ?? 0, total(v), v.paye, total(v) - v.paye,
      ])
    );
    notifier("Historique des ventes exporté en CSV.");
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Ventes &amp; Point de vente"
        subtitle="Sélectionnez vos articles, encaissez rapidement et imprimez ou partagez le reçu"
      />

      {/* Split POS Area */}
      <div className="grid gap-5 lg:grid-cols-12 print:hidden">
        {/* Catalog */}
        <div className="space-y-3 lg:col-span-7">
          <div className="carte space-y-3 p-3.5 sm:p-4">
            <div className="relative">
              <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
              <input
                placeholder="Rechercher un article ou une catégorie…"
                value={recherche}
                onChange={e => setRecherche(e.target.value)}
                className="pl-10"
              />
            </div>
            {categories.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {categories.map(cat => (
                  <button
                    key={cat}
                    onClick={() => setCategorie(cat)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      categorie === cat ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {produitsFiltres.length === 0 ? (
            <EmptyState
              icon={<IconCart size={24} />}
              title="Aucun article trouvé"
              text="Ajoutez vos articles dans l’onglet Stock ou modifiez votre recherche."
            />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {produitsFiltres.map(p => {
                const dansPanier = qteDansPanier(p.id);
                const rupture = p.stock <= 0;
                const bas = !rupture && p.stock <= p.seuil;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => ajouterProduit(p)}
                    disabled={rupture}
                    className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                      rupture
                        ? "cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60"
                        : dansPanier > 0
                        ? "border-amber-400 bg-amber-50/40 ring-1 ring-amber-400/50 hover:bg-amber-50/70"
                        : "border-slate-200 bg-white shadow-2xs hover:border-navy-700/40 hover:shadow-sm active:scale-[0.99]"
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{p.nom}</p>
                        <p className="text-[11px] font-medium text-slate-500">{p.categorie || "Divers"} · {p.unite}</p>
                      </div>
                      {dansPanier > 0 && (
                        <span className="inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-extrabold text-slate-950">
                          {dansPanier}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex w-full items-center justify-between gap-2">
                      <span className="tabular-nums text-base font-extrabold text-navy-900">{fcfa(p.prixVente)}</span>
                      <span className={`badge ${rupture ? "badge-danger" : bas ? "badge-warning" : "badge-success"}`}>
                        {rupture ? "Rupture" : `${p.stock} en stock`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Cart */}
        <div className="lg:col-span-5">
          <div className="carte space-y-4 lg:sticky lg:top-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <IconCart size={18} className="text-amber-500" />
                Panier en cours
                {lignes.length > 0 && <span className="badge badge-info">{lignes.reduce((s, l) => s + l.qte, 0)}</span>}
              </h3>
              {lignes.length > 0 && (
                <button className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => setLignes([])}>
                  Vider
                </button>
              )}
            </div>

            {lignes.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Touchez un article à gauche pour l’ajouter au panier.
              </p>
            ) : (
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {lignes.map(l => (
                  <div key={l.produitId} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-800">{l.nom}</p>
                      <p className="tabular-nums text-[11px] text-slate-500">{fcfa(l.prix)} / {l.unite}</p>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => modifierQte(l.produitId, l.qte - 1)}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        aria-label="Diminuer la quantité"
                      >
                        <IconMinus size={13} />
                      </button>
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={l.qte}
                        onChange={e => modifierQte(l.produitId, Number(e.target.value))}
                        className="w-12 border-0 bg-transparent p-0 text-center text-xs font-bold shadow-none focus:ring-0"
                        aria-label={`Quantité pour ${l.nom}`}
                      />
                      <button
                        type="button"
                        onClick={() => modifierQte(l.produitId, l.qte + 1)}
                        className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        aria-label="Augmenter la quantité"
                      >
                        <IconPlus size={13} />
                      </button>
                    </div>
                    <span className="tabular-nums w-20 text-right text-xs font-bold text-slate-900">
                      {fcfa(l.qte * l.prix)}
                    </span>
                    <button
                      type="button"
                      onClick={() => modifierQte(l.produitId, 0)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Retirer"
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Totals */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Sous-total</span>
                <span className="tabular-nums font-semibold">{fcfa(bruts)}</span>
              </div>
              {remiseNum > 0 && (
                <div className="flex justify-between text-xs text-emerald-700">
                  <span>Remise</span>
                  <span className="tabular-nums font-semibold">-{fcfa(remiseNum)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-sm font-bold text-slate-900">Total à payer</span>
                <span className="tabular-nums text-2xl font-black text-navy-900">{fcfa(somme)}</span>
              </div>
            </div>

            {/* Checkout Fields */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2">
                Client (obligatoire si crédit)
                <input
                  value={client}
                  onChange={e => setClient(e.target.value)}
                  placeholder="Client comptant"
                  list="clients-datalist"
                />
                <datalist id="clients-datalist">
                  {clientsConnus.map(c => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label>
                Mode de paiement
                <select value={modePaiement} onChange={e => setModePaiement(e.target.value as ModePaiement)}>
                  {MODES_PAIEMENT.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label>
                Remise (FCFA)
                <input type="number" min="0" placeholder="0" value={remise} onChange={e => setRemise(e.target.value)} />
              </label>
              <label className="sm:col-span-2">
                Montant reçu (laisser vide = payé en totalité)
                <input type="number" min="0" placeholder={somme ? String(somme) : "0"} value={paye} onChange={e => setPaye(e.target.value)} />
              </label>
            </div>

            {monnaie > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-800">
                <span>Monnaie à rendre</span>
                <span className="tabular-nums">{fcfa(monnaie)}</span>
              </div>
            )}
            {reste > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-900">
                <span>Reste à crédit</span>
                <span className="tabular-nums">{fcfa(reste)}</span>
              </div>
            )}

            <button
              type="button"
              onClick={valider}
              disabled={!lignes.length}
              className="btn w-full py-3 text-base"
            >
              <IconCheck size={18} />
              Valider la vente ({fcfa(somme)})
            </button>
          </div>
        </div>
      </div>

      {/* Sales History */}
      <div className="carte space-y-4 print:hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Historique des ventes ({historique.length})</h3>
            <p className="text-xs text-slate-500">Consultez, réimprimez ou annulez une vente</p>
          </div>
          <button className="btn-secondary" onClick={exporterHist}>
            <IconDownload size={15} /> Exporter CSV
          </button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <IconSearch size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              placeholder="Filtrer par client, numéro de reçu, article…"
              value={filtreHist}
              onChange={e => setFiltreHist(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-1.5">
            {(["Toutes", "Payées", "Crédit"] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatutHist(s)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  statutHist === s ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {historique.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Aucune vente correspondante.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="pb-2.5 pr-3">Date / N°</th>
                  <th className="pb-2.5 pr-3">Client</th>
                  <th className="pb-2.5 pr-3">Mode</th>
                  <th className="pb-2.5 pr-3 text-right">Total</th>
                  <th className="pb-2.5 pr-3 text-center">Statut</th>
                  <th className="pb-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historique.map(v => {
                  const tot = total(v);
                  const du = tot - v.paye;
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-800">{formatDateFR(v.date)}</p>
                        <p className="text-[11px] text-slate-400">{v.numero ?? "—"}</p>
                      </td>
                      <td className="py-3 pr-3 font-medium text-slate-800">
                        {v.client || <span className="text-slate-400">Client comptant</span>}
                        <p className="text-[11px] text-slate-500">{v.lignes.length} article(s)</p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{v.modePaiement ?? "Espèces"}</td>
                      <td className="tabular-nums py-3 pr-3 text-right font-bold text-slate-900">{fcfa(tot)}</td>
                      <td className="py-3 pr-3 text-center">
                        {du > 0 ? (
                          <span className="badge badge-warning">Reste {fcfa(du)}</span>
                        ) : (
                          <span className="badge badge-success">Payée</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button className="btn-ghost" onClick={() => setRecu(v)} title="Voir le reçu">
                            <IconReceipt size={15} /> Reçu
                          </button>
                          <button className="btn-ghost text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => annuler(v)} title="Annuler la vente">
                            <IconTrash size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receipt Modal + Print View */}
      <Modal open={!!recu} title="Reçu de vente" onClose={() => setRecu(null)}>
        {recu && (
          <div className="space-y-4">
            <div className="print-receipt rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-5 text-sm text-slate-800">
              <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                <p className="text-lg font-black text-navy-950">{boutique.nom}</p>
                {boutique.adresse && <p className="text-xs text-slate-600">{boutique.adresse}</p>}
                {boutique.telephone && <p className="text-xs text-slate-600">Tél : {boutique.telephone}</p>}
              </div>
              <div className="flex justify-between py-2.5 text-xs text-slate-600">
                <span>Date : {formatDateFR(recu.date)}</span>
                <span>{recu.numero ?? ""}</span>
              </div>
              {recu.client && <p className="pb-2 text-xs font-semibold">Client : {recu.client}</p>}
              <div className="space-y-1.5 border-y border-dashed border-slate-300 py-3">
                {recu.lignes.map((l, i) => (
                  <div key={i} className="flex justify-between gap-2 text-xs">
                    <span>{l.qte} {l.unite} × {l.nom}</span>
                    <span className="tabular-nums shrink-0 font-semibold">{fcfa(l.qte * l.prix)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 pt-3 text-xs">
                {recu.remise ? (
                  <>
                    <div className="flex justify-between"><span>Sous-total</span><span className="tabular-nums">{fcfa(sousTotal(recu))}</span></div>
                    <div className="flex justify-between text-emerald-700"><span>Remise</span><span className="tabular-nums">-{fcfa(recu.remise)}</span></div>
                  </>
                ) : null}
                <div className="flex justify-between pt-1 text-base font-black text-slate-900">
                  <span>TOTAL</span>
                  <span className="tabular-nums">{fcfa(total(recu))}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Payé ({recu.modePaiement ?? "Espèces"})</span>
                  <span className="tabular-nums font-semibold">{fcfa(recu.paye)}</span>
                </div>
                {total(recu) - recu.paye > 0 && (
                  <div className="flex justify-between font-bold text-rose-700">
                    <span>Reste dû</span>
                    <span className="tabular-nums">{fcfa(total(recu) - recu.paye)}</span>
                  </div>
                )}
              </div>
              <p className="mt-4 border-t border-dashed border-slate-300 pt-3 text-center text-[11px] italic text-slate-500">
                {boutique.messageRecu}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 print:hidden">
              <button className="btn-success" onClick={() => partagerWhatsApp(recu)}>
                <IconMessage size={16} /> Partager WhatsApp
              </button>
              <button className="btn-primary" onClick={() => window.print()}>
                <IconPrint size={16} /> Imprimer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
