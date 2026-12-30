import { useMemo, useState, type FormEvent } from "react";
import {
  aujourdhui, CATEGORIES_DEPENSES, exporterCSV, fcfa, formatDateFR, uid, type Props,
} from "../store";
import { IconDownload, IconPlus, IconReceipt, IconSearch, IconTrash } from "../components/Icons";
import { EmptyState, PageHeader, StatCard } from "../components/UI";

export default function Depenses({ data, maj, notifier, confirmer }: Props) {
  const [date, setDate] = useState(aujourdhui());
  const [libelle, setLibelle] = useState("");
  const [categorie, setCategorie] = useState<string>("Divers");
  const [montant, setMontant] = useState("");
  const [mois, setMois] = useState(aujourdhui().slice(0, 7));
  const [filtreCat, setFiltreCat] = useState("Toutes");
  const [q, setQ] = useState("");

  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    const m = Number(montant);
    if (!libelle.trim() || !(m > 0)) return notifier("Indiquez un motif et un montant valide.", "warning");
    maj({
      ...data,
      depenses: [{ id: uid(), date, libelle: libelle.trim(), montant: m, categorie }, ...data.depenses],
    });
    setLibelle("");
    setMontant("");
    notifier("Dépense enregistrée.");
  };

  const depMois = useMemo(() => data.depenses.filter(d => d.date.startsWith(mois)), [data.depenses, mois]);
  const totalMois = depMois.reduce((s, d) => s + d.montant, 0);

  const parCategorie = useMemo(() => {
    const map = new Map<string, number>();
    depMois.forEach(d => {
      const cat = d.categorie || "Divers";
      map.set(cat, (map.get(cat) ?? 0) + d.montant);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [depMois]);

  const filtres = useMemo(
    () =>
      depMois.filter(d => {
        if (filtreCat !== "Toutes" && (d.categorie || "Divers") !== filtreCat) return false;
        return `${d.libelle} ${d.categorie ?? ""}`.toLowerCase().includes(q.toLowerCase());
      }),
    [depMois, filtreCat, q]
  );

  const supprimer = (id: string, nom: string) => {
    confirmer({
      titre: "Supprimer cette dépense ?",
      message: `La dépense « ${nom} » sera définitivement supprimée.`,
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => {
        maj({ ...data, depenses: data.depenses.filter(x => x.id !== id) });
        notifier("Dépense supprimée.", "info");
      },
    });
  };

  const exporter = () => {
    if (!filtres.length) return notifier("Aucune dépense à exporter.", "warning");
    exporterCSV(
      `depenses-${mois}.csv`,
      ["Date", "Catégorie", "Motif", "Montant (FCFA)"],
      filtres.map(d => [d.date, d.categorie ?? "Divers", d.libelle, d.montant])
    );
    notifier("Dépenses exportées en CSV.");
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Dépenses &amp; charges"
        subtitle="Suivez vos frais de fonctionnement (loyer, transport, salaires, factures…)"
        actions={
          <>
            <input type="month" value={mois} onChange={e => setMois(e.target.value)} className="w-auto py-2" aria-label="Choisir le mois" />
            <button className="btn-secondary" onClick={exporter}>
              <IconDownload size={15} /> Exporter CSV
            </button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total du mois" value={fcfa(totalMois)} sub={`${depMois.length} dépense(s)`} icon={<IconReceipt size={20} />} tone="rose" />
        <StatCard label="Poste principal" value={parCategorie[0]?.[0] ?? "—"} sub={parCategorie[0] ? fcfa(parCategorie[0][1]) : "Aucune dépense"} icon={<IconReceipt size={20} />} tone="amber" />
        <StatCard label="Moyenne / dépense" value={fcfa(depMois.length ? totalMois / depMois.length : 0)} sub="Sur la période" icon={<IconReceipt size={20} />} tone="sky" />
      </div>

      {/* Add Form */}
      <form onSubmit={ajouter} className="carte space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Enregistrer une nouvelle dépense</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label>Date<input required type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label>
            Catégorie
            <select value={categorie} onChange={e => setCategorie(e.target.value)}>
              {CATEGORIES_DEPENSES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>Motif / description<input required placeholder="Ex. Loyer magasin" value={libelle} onChange={e => setLibelle(e.target.value)} /></label>
          <label>Montant (FCFA)<input required type="number" min="1" placeholder="0" value={montant} onChange={e => setMontant(e.target.value)} /></label>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">N’ajoutez pas ici les achats de marchandises : leur coût est déjà déduit à chaque vente.</p>
          <button type="submit" className="btn"><IconPlus size={16} /> Ajouter la dépense</button>
        </div>
      </form>

      {/* Breakdown by category */}
      {parCategorie.length > 0 && (
        <div className="carte space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Répartition par catégorie</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {parCategorie.map(([cat, m]) => {
              const pct = totalMois > 0 ? Math.round((m / totalMois) * 100) : 0;
              return (
                <div key={cat}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-semibold text-slate-700">{cat}</span>
                    <span className="tabular-nums font-bold text-slate-900">{fcfa(m)} ({pct}%)</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-rose-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* List */}
      <div className="carte space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <IconSearch size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input placeholder="Rechercher une dépense…" value={q} onChange={e => setQ(e.target.value)} className="pl-10" />
          </div>
          <select value={filtreCat} onChange={e => setFiltreCat(e.target.value)} className="sm:w-52">
            <option value="Toutes">Toutes catégories</option>
            {CATEGORIES_DEPENSES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {filtres.length === 0 ? (
          <EmptyState icon={<IconReceipt size={22} />} title="Aucune dépense" text="Aucune dépense enregistrée pour cette sélection." />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtres.map(d => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{d.libelle}</span>
                    <span className="badge badge-neutral">{d.categorie ?? "Divers"}</span>
                  </div>
                  <p className="text-xs text-slate-500">{formatDateFR(d.date)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-sm font-extrabold text-rose-700">-{fcfa(d.montant)}</span>
                  <button className="btn-ghost text-rose-600 hover:bg-rose-50" onClick={() => supprimer(d.id, d.libelle)} aria-label="Supprimer">
                    <IconTrash size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
