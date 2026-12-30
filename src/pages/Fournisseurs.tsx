import { useMemo, useState, type FormEvent } from "react";
import {
  aujourdhui, exporterCSV, fcfa, formatDateFR, soldesFournisseurs, uid,
  type Achat, type Props,
} from "../store";
import { IconDownload, IconPlus, IconSearch, IconTruck, IconWallet } from "../components/Icons";
import { EmptyState, PageHeader, StatCard } from "../components/UI";

export default function Fournisseurs({ data, maj, notifier }: Props) {
  const [f, setF] = useState({ fournisseur: "", produitId: "", qte: "", cout: "", paye: "" });
  const [versements, setVersements] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");

  const fournisseursConnus = useMemo(
    () => [...new Set(data.achats.map(a => a.fournisseur).filter(Boolean))],
    [data.achats]
  );

  const dettes = useMemo(() => soldesFournisseurs(data).filter(([, du]) => du > 0), [data]);
  const totalDu = dettes.reduce((s, [, m]) => s + m, 0);
  const mois = aujourdhui().slice(0, 7);
  const achatsMois = data.achats.filter(a => a.date.startsWith(mois)).reduce((s, a) => s + Math.round(a.qte * a.cout), 0);

  const totalPreview = Math.round((Number(f.qte) || 0) * (Number(f.cout) || 0));

  const choisirProduit = (produitId: string) => {
    const p = data.produits.find(x => x.id === produitId);
    setF({ ...f, produitId, cout: p ? String(Math.round(p.prixAchat)) : f.cout });
  };

  const acheter = (e: FormEvent) => {
    e.preventDefault();
    const p = data.produits.find(x => x.id === f.produitId);
    const qte = Number(f.qte);
    const cout = Number(f.cout);
    const somme = Math.round(qte * cout);
    const paye = f.paye === "" ? somme : Number(f.paye);
    if (!p || !(qte > 0) || !(cout >= 0) || paye < 0 || paye > somme || !f.fournisseur.trim()) {
      return notifier("Vérifiez les champs de l’achat (quantité, coût, montant payé).", "warning");
    }
    const achat: Achat = {
      id: uid(),
      date: aujourdhui(),
      fournisseur: f.fournisseur.trim(),
      produitId: p.id,
      nom: p.nom,
      qte,
      cout,
      paye,
    };
    const prixAchat = (Math.max(p.stock, 0) * p.prixAchat + qte * cout) / (Math.max(p.stock, 0) + qte);
    maj({
      ...data,
      achats: [achat, ...data.achats],
      produits: data.produits.map(x => (x.id === p.id ? { ...x, stock: x.stock + qte, prixAchat } : x)),
    });
    setF({ fournisseur: "", produitId: "", qte: "", cout: "", paye: "" });
    notifier(`Achat enregistré ! Stock de ${p.nom} mis à jour (+${qte}).`);
  };

  const regler = (fournisseur: string, du: number, montantFixe?: number) => {
    const montant = montantFixe ?? Number(versements[fournisseur]);
    if (!(montant > 0) || montant > du) {
      return notifier(`Saisissez un montant entre 1 et ${fcfa(du)}.`, "warning");
    }
    maj({
      ...data,
      reglements: [{ id: uid(), date: aujourdhui(), fournisseur, montant }, ...data.reglements],
    });
    setVersements({ ...versements, [fournisseur]: "" });
    notifier(`Paiement de ${fcfa(montant)} enregistré pour ${fournisseur}.`);
  };

  const achatsFiltres = data.achats.filter(a =>
    `${a.date} ${a.fournisseur} ${a.nom}`.toLowerCase().includes(q.toLowerCase())
  );

  const exporter = () => {
    if (!data.achats.length) return notifier("Aucun achat à exporter.", "warning");
    exporterCSV(
      `achats-fournisseurs-${aujourdhui()}.csv`,
      ["Date", "Fournisseur", "Article", "Quantité", "Coût unitaire", "Total", "Payé", "Reste"],
      data.achats.map(a => {
        const tot = Math.round(a.qte * a.cout);
        return [a.date, a.fournisseur, a.nom, a.qte, a.cout, tot, a.paye, tot - a.paye];
      })
    );
    notifier("Achats fournisseurs exportés en CSV.");
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Fournisseurs &amp; Achats"
        subtitle="Réapprovisionnez votre stock avec recalcul automatique du coût moyen (CUMP)"
        actions={
          <button className="btn-secondary" onClick={exporter}>
            <IconDownload size={15} /> Exporter CSV
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Dettes fournisseurs" value={fcfa(totalDu)} sub={`${dettes.length} fournisseur(s) à régler`} icon={<IconWallet size={20} />} tone={totalDu > 0 ? "sky" : "emerald"} />
        <StatCard label="Achats du mois" value={fcfa(achatsMois)} sub="Approvisionnements enregistrés" icon={<IconTruck size={20} />} tone="navy" />
        <StatCard label="Fournisseurs" value={String(fournisseursConnus.length)} sub="Partenaires enregistrés" icon={<IconTruck size={20} />} tone="amber" />
      </div>

      {/* Purchase Form */}
      <form onSubmit={acheter} className="carte space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Enregistrer un approvisionnement (entrée de stock)</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            Fournisseur *
            <input
              required
              placeholder="Ex. Socim CI"
              list="fournisseurs-list"
              value={f.fournisseur}
              onChange={e => setF({ ...f, fournisseur: e.target.value })}
            />
            <datalist id="fournisseurs-list">
              {fournisseursConnus.map(n => <option key={n} value={n} />)}
            </datalist>
          </label>
          <label>
            Article reçu *
            <select required value={f.produitId} onChange={e => choisirProduit(e.target.value)}>
              <option value="">Choisir un article</option>
              {data.produits.map(p => <option key={p.id} value={p.id}>{p.nom} (stock : {p.stock})</option>)}
            </select>
          </label>
          <label>
            Quantité reçue *
            <input required type="number" min="0.01" step="any" placeholder="0" value={f.qte} onChange={e => setF({ ...f, qte: e.target.value })} />
          </label>
          <label>
            Prix d’achat unitaire (FCFA) *
            <input required type="number" min="0" step="any" placeholder="0" value={f.cout} onChange={e => setF({ ...f, cout: e.target.value })} />
          </label>
          <label>
            Montant payé (vide = payé en totalité)
            <input type="number" min="0" placeholder={totalPreview ? String(totalPreview) : "0"} value={f.paye} onChange={e => setF({ ...f, paye: e.target.value })} />
          </label>
          <div className="flex items-end">
            <button type="submit" className="btn w-full">
              <IconPlus size={16} /> Enregistrer {totalPreview > 0 ? `(${fcfa(totalPreview)})` : "l’achat"}
            </button>
          </div>
        </div>
      </form>

      {/* Supplier Debts */}
      {dettes.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Soldes à payer aux fournisseurs</h3>
          {dettes.map(([nom, du]) => (
            <div key={nom} className="carte flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900">{nom}</p>
                <span className="badge badge-info mt-0.5">Vous devez {fcfa(du)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min="1"
                  placeholder="Montant"
                  aria-label={`Versement à ${nom}`}
                  value={versements[nom] ?? ""}
                  onChange={e => setVersements({ ...versements, [nom]: e.target.value })}
                  className="w-32"
                />
                <button className="btn" onClick={() => regler(nom, du)}>Payer</button>
                <button className="btn-secondary" onClick={() => regler(nom, du, du)}>Solder</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Purchase History */}
      <div className="carte space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-bold text-slate-900">Historique des achats ({achatsFiltres.length})</h3>
          <div className="relative sm:w-64">
            <IconSearch size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input placeholder="Filtrer…" value={q} onChange={e => setQ(e.target.value)} className="py-2 pl-10" />
          </div>
        </div>
        {achatsFiltres.length === 0 ? (
          <EmptyState icon={<IconTruck size={22} />} title="Aucun achat enregistré" text="Vos réapprovisionnements apparaîtront ici." />
        ) : (
          <div className="divide-y divide-slate-100">
            {achatsFiltres.map(a => {
              const tot = Math.round(a.qte * a.cout);
              const reste = tot - a.paye;
              return (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-bold text-slate-900">{a.nom} <span className="font-normal text-slate-500">× {a.qte}</span></p>
                    <p className="text-xs text-slate-500">{formatDateFR(a.date)} · {a.fournisseur}</p>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums font-bold text-slate-900">{fcfa(tot)}</p>
                    {reste > 0 ? (
                      <span className="badge badge-warning">Reste {fcfa(reste)}</span>
                    ) : (
                      <span className="badge badge-success">Soldé</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
