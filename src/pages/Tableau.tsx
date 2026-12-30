import { useMemo, useState } from "react";
import {
  aujourdhui, coutVente, creerDonneesDemo, estValide, exporterCSV, fcfa, moisPrecedent,
  soldes, soldesFournisseurs, total, type Data, type Props,
} from "../store";
import type { PageId } from "../App";
import {
  IconAlert, IconArrowDownRight, IconArrowUpRight, IconCart, IconDownload,
  IconPackage, IconReceipt, IconSettings, IconSparkles, IconTrending,
  IconUpload, IconUsers, IconWallet,
} from "../components/Icons";
import { PageHeader, StatCard } from "../components/UI";

type TableauProps = Props & {
  restaurer: (d: Data) => void;
  naviguer: (p: PageId) => void;
  ouvrirParametres: () => void;
};

export default function Tableau({ data, restaurer, notifier, confirmer, naviguer, ouvrirParametres }: TableauProps) {
  const [mois, setMois] = useState(aujourdhui().slice(0, 7));
  const moisPrec = moisPrecedent(mois);
  const jour = aujourdhui();

  const stats = useMemo(() => {
    const ventesMois = data.ventes.filter(v => v.date.startsWith(mois));
    const ventesPrec = data.ventes.filter(v => v.date.startsWith(moisPrec));
    const depMois = data.depenses.filter(d => d.date.startsWith(mois));
    const depPrec = data.depenses.filter(d => d.date.startsWith(moisPrec));

    const ca = ventesMois.reduce((s, v) => s + total(v), 0);
    const caPrec = ventesPrec.reduce((s, v) => s + total(v), 0);
    const cout = ventesMois.reduce((s, v) => s + coutVente(v), 0);
    const dep = depMois.reduce((s, d) => s + d.montant, 0);
    const depP = depPrec.reduce((s, d) => s + d.montant, 0);
    const benefice = ca - cout - dep;
    const beneficePrec = caPrec - ventesPrec.reduce((s, v) => s + coutVente(v), 0) - depP;
    const ventesJour = data.ventes.filter(v => v.date === jour).reduce((s, v) => s + total(v), 0);
    const nbVentesJour = data.ventes.filter(v => v.date === jour).length;
    const credits = soldes(data).reduce((s, [, m]) => s + Math.max(m, 0), 0);
    const dettesF = soldesFournisseurs(data).reduce((s, [, m]) => s + Math.max(m, 0), 0);
    const valStockAchat = data.produits.reduce((s, p) => s + Math.max(p.stock, 0) * p.prixAchat, 0);
    const valStockVente = data.produits.reduce((s, p) => s + Math.max(p.stock, 0) * p.prixVente, 0);

    // Last 7 days bar chart
    const jours7 = Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(Date.now() - (6 - i) * 864e5);
      const iso = dt.toLocaleDateString("sv-SE");
      const label = dt.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
      const v = data.ventes.filter(x => x.date === iso).reduce((s, x) => s + total(x), 0);
      const d = data.depenses.filter(x => x.date === iso).reduce((s, x) => s + x.montant, 0);
      return { iso, label, ventes: v, depenses: d };
    });
    const maxJour = Math.max(1, ...jours7.map(j => Math.max(j.ventes, j.depenses)));

    // Top 5 products sold this month
    const topMap = new Map<string, { nom: string; unite: string; qte: number; ca: number }>();
    ventesMois.forEach(v => v.lignes.forEach(l => {
      const cur = topMap.get(l.produitId) ?? { nom: l.nom, unite: l.unite, qte: 0, ca: 0 };
      cur.qte += l.qte;
      cur.ca += l.qte * l.prix;
      topMap.set(l.produitId, cur);
    }));
    const topProduits = [...topMap.values()].sort((a, b) => b.ca - a.ca).slice(0, 5);
    const maxTopCa = Math.max(1, ...topProduits.map(p => p.ca));

    // Payment mode breakdown
    const modesMap = new Map<string, number>();
    ventesMois.forEach(v => {
      const mode = v.modePaiement ?? "Espèces";
      modesMap.set(mode, (modesMap.get(mode) ?? 0) + v.paye);
      const reste = total(v) - v.paye;
      if (reste > 0) modesMap.set("À crédit", (modesMap.get("À crédit") ?? 0) + reste);
    });
    const modes = [...modesMap.entries()].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);

    return {
      ca, caPrec, dep, benefice, beneficePrec, ventesJour, nbVentesJour,
      credits, dettesF, valStockAchat, valStockVente, nbVentesMois: ventesMois.length,
      jours7, maxJour, topProduits, maxTopCa, modes,
    };
  }, [data, mois, moisPrec, jour]);

  const bas = data.produits.filter(p => p.stock <= p.seuil).sort((a, b) => a.stock - b.stock);

  const delta = (actuel: number, precedent: number) => {
    if (precedent <= 0) return null;
    const pct = Math.round(((actuel - precedent) / precedent) * 100);
    const pos = pct >= 0;
    return (
      <span className={`inline-flex items-center gap-0.5 font-semibold ${pos ? "text-emerald-600" : "text-rose-600"}`}>
        {pos ? <IconArrowUpRight size={13} /> : <IconArrowDownRight size={13} />}
        {pos ? "+" : ""}{pct}% vs mois préc.
      </span>
    );
  };

  const sauvegarder = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ivoirecommercant-${aujourdhui()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notifier("Sauvegarde JSON téléchargée avec succès.");
  };

  const exporterVentesMois = () => {
    const lignes = data.ventes
      .filter(v => v.date.startsWith(mois))
      .map(v => [v.date, v.numero ?? "", v.client || "Client comptant", v.modePaiement ?? "Espèces", total(v), v.paye, total(v) - v.paye]);
    if (!lignes.length) return notifier("Aucune vente à exporter pour ce mois.", "warning");
    exporterCSV(`ventes-${mois}.csv`, ["Date", "Reçu", "Client", "Mode", "Total (FCFA)", "Payé (FCFA)", "Reste (FCFA)"], lignes);
    notifier("Export CSV des ventes téléchargé.");
  };

  const importer = async (f?: File) => {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!estValide(d)) throw new Error();
      confirmer({
        titre: "Restaurer la sauvegarde ?",
        message: "Toutes les données actuellement enregistrées sur cet appareil seront remplacées par ce fichier.",
        confirmLabel: "Restaurer",
        danger: true,
        onConfirm: () => {
          restaurer(d);
          notifier("Sauvegarde restaurée avec succès.");
        },
      });
    } catch {
      notifier("Ce fichier n’est pas une sauvegarde IvoireCommerçant valide.", "error");
    }
  };

  const chargerDemo = () => {
    confirmer({
      titre: "Charger des données de démonstration ?",
      message: "Des articles, ventes, dépenses et achats d’exemple seront ajoutés pour vous montrer toutes les fonctionnalités.",
      confirmLabel: "Charger la démo",
      onConfirm: () => {
        restaurer(creerDonneesDemo());
        notifier("Données de démonstration chargées !");
      },
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Tableau de bord"
        subtitle={`Suivi commercial et financier — ${data.produits.length} article(s) référencé(s)`}
        actions={
          <>
            <input
              type="month"
              value={mois}
              onChange={e => setMois(e.target.value)}
              className="w-auto py-2"
              aria-label="Choisir le mois"
            />
            <button onClick={() => naviguer("Ventes")} className="btn">
              <IconCart size={16} />
              Vente rapide
            </button>
          </>
        }
      />

      {/* Welcome banner when empty */}
      {data.produits.length === 0 && (
        <div className="carte flex flex-col gap-4 border-amber-200 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase">
              <IconSparkles size={14} /> Bienvenue sur IvoireCommerçant
            </p>
            <h3 className="text-lg font-bold">Prêt à démarrer votre boutique ?</h3>
            <p className="max-w-xl text-sm text-slate-300">
              Ajoutez vos premiers articles dans le stock, configurez le nom de votre boutique pour vos reçus, ou chargez des exemples pour tester l’application.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={chargerDemo} className="btn">
              <IconSparkles size={16} /> Charger une démo
            </button>
            <button onClick={ouvrirParametres} className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20">
              <IconSettings size={16} className="mr-1.5 inline" /> Configurer
            </button>
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Ventes du mois"
          value={fcfa(stats.ca)}
          sub={delta(stats.ca, stats.caPrec) ?? `${stats.nbVentesMois} vente(s) enregistrée(s)`}
          icon={<IconCart size={20} />}
          tone="navy"
        />
        <StatCard
          label="Bénéfice net estimé"
          value={fcfa(stats.benefice)}
          sub={delta(stats.benefice, stats.beneficePrec) ?? `Après coût marchandises et dépenses`}
          icon={<IconTrending size={20} />}
          tone={stats.benefice >= 0 ? "emerald" : "rose"}
        />
        <StatCard
          label="Ventes du jour"
          value={fcfa(stats.ventesJour)}
          sub={`${stats.nbVentesJour} ticket(s) aujourd’hui`}
          icon={<IconWallet size={20} />}
          tone="amber"
        />
        <StatCard
          label="Dépenses du mois"
          value={fcfa(stats.dep)}
          sub="Hors achats de marchandises"
          icon={<IconReceipt size={20} />}
          tone="rose"
        />
        <StatCard
          label="Crédits clients à recouvrer"
          value={fcfa(stats.credits)}
          sub={
            <button onClick={() => naviguer("Crédits clients")} className="lien">
              Gérer les relances →
            </button>
          }
          icon={<IconUsers size={20} />}
          tone={stats.credits > 0 ? "rose" : "sky"}
        />
        <StatCard
          label="Valeur du stock (achat)"
          value={fcfa(stats.valStockAchat)}
          sub={`Potentiel vente : ${fcfa(stats.valStockVente)}`}
          icon={<IconPackage size={20} />}
          tone="sky"
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 7-day bar chart */}
        <div className="carte lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Activité des 7 derniers jours</h3>
              <p className="text-xs text-slate-500">Comparaison ventes vs dépenses</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy-900" /> Ventes</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Dépenses</span>
            </div>
          </div>
          <div className="flex h-48 items-end justify-between gap-2 pt-4">
            {stats.jours7.map(j => {
              const hv = Math.max(j.ventes > 0 ? 6 : 0, Math.round((j.ventes / stats.maxJour) * 100));
              const hd = Math.max(j.depenses > 0 ? 6 : 0, Math.round((j.depenses / stats.maxJour) * 100));
              const isToday = j.iso === jour;
              return (
                <div key={j.iso} className="group flex h-full flex-1 flex-col items-center gap-2">
                  <div className="relative flex h-full w-full items-end justify-center gap-1">
                    <div
                      title={`Ventes : ${fcfa(j.ventes)}`}
                      className="w-full max-w-[20px] rounded-t-md bg-navy-900 transition-all duration-300 group-hover:bg-navy-700"
                      style={{ height: `${hv}%` }}
                    />
                    <div
                      title={`Dépenses : ${fcfa(j.depenses)}`}
                      className="w-full max-w-[20px] rounded-t-md bg-amber-400 transition-all duration-300 group-hover:bg-amber-300"
                      style={{ height: `${hd}%` }}
                    />
                  </div>
                  <span className={`text-[11px] font-semibold capitalize ${isToday ? "text-navy-900 underline decoration-amber-400 decoration-2 underline-offset-4" : "text-slate-500"}`}>
                    {j.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment breakdown */}
        <div className="carte flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Modes de paiement</h3>
            <p className="text-xs text-slate-500">Répartition du mois sélectionné</p>
            {stats.modes.length === 0 ? (
              <p className="mt-8 text-center text-xs text-slate-400">Aucune vente sur ce mois.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {stats.modes.map(([mode, m]) => {
                  const pct = stats.ca > 0 ? Math.round((m / stats.ca) * 100) : 0;
                  const barColor = mode === "À crédit" ? "bg-rose-500" : mode.includes("Wave") ? "bg-sky-500" : mode === "Carte" ? "bg-emerald-500" : "bg-navy-900";
                  return (
                    <div key={mode}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{mode}</span>
                        <span className="tabular-nums font-bold text-slate-900">{fcfa(m)} <span className="text-slate-400">({pct}%)</span></span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {stats.dettesF > 0 && (
            <div className="mt-5 flex items-center justify-between rounded-xl bg-sky-50 px-3 py-2.5 text-xs">
              <span className="font-medium text-sky-900">Dettes fournisseurs : <b className="tabular-nums">{fcfa(stats.dettesF)}</b></span>
              <button onClick={() => naviguer("Fournisseurs")} className="font-bold text-sky-700 hover:underline">Voir</button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Insights Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Top 5 Products */}
        <div className="carte">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Top articles vendus (mois)</h3>
            <button onClick={() => naviguer("Prix et rentabilité")} className="lien">Rentabilité →</button>
          </div>
          {stats.topProduits.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">Les meilleures ventes du mois apparaîtront ici.</p>
          ) : (
            <div className="space-y-3">
              {stats.topProduits.map((p, idx) => (
                <div key={p.nom} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-800">{p.nom}</span>
                      <span className="tabular-nums shrink-0 font-bold text-slate-900">{fcfa(p.ca)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.round((p.ca / stats.maxTopCa) * 100)}%` }} />
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500">{p.qte} {p.unite}(s)</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="carte">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <IconAlert size={16} className={bas.length ? "text-amber-500" : "text-slate-400"} />
              Articles à réapprovisionner
            </h3>
            <button onClick={() => naviguer("Fournisseurs")} className="lien">Commander →</button>
          </div>
          {bas.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 px-4 py-6 text-center text-xs font-medium text-emerald-800">
              Tout est en ordre ! Aucun article sous le seuil d’alerte.
            </div>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {bas.map(p => (
                <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{p.nom}</p>
                    <p className="text-xs text-slate-500">Seuil d’alerte : {p.seuil} {p.unite}(s)</p>
                  </div>
                  <span className={`badge shrink-0 ${p.stock <= 0 ? "badge-danger" : "badge-warning"}`}>
                    {p.stock <= 0 ? "Rupture" : `${p.stock} ${p.unite}(s)`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Backup & Tools */}
      <div className="carte flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Sauvegarde &amp; exportation</h3>
          <p className="text-xs text-slate-500">Pensez à sauvegarder régulièrement vos données (format JSON compatible IvoireComptable).</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={sauvegarder}>
            <IconDownload size={15} /> Sauvegarder (.json)
          </button>
          <label className="btn-secondary cursor-pointer">
            <IconUpload size={15} /> Restaurer
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={e => {
                importer(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button className="btn-secondary" onClick={exporterVentesMois}>
            <IconDownload size={15} /> CSV du mois
          </button>
        </div>
      </div>
    </div>
  );
}
