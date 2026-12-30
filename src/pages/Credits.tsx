import { useMemo, useState } from "react";
import {
  aujourdhui, BOUTIQUE_DEFAUT, fcfa, formatDateFR, MODES_PAIEMENT, soldes, uid,
  type ModePaiement, type Props,
} from "../store";
import { IconCheck, IconMessage, IconSearch, IconTrash, IconUsers } from "../components/Icons";
import { EmptyState, PageHeader, StatCard } from "../components/UI";

export default function Credits({ data, maj, notifier, confirmer }: Props) {
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<ModePaiement>("Espèces");
  const [q, setQ] = useState("");
  const boutique = { ...BOUTIQUE_DEFAUT, ...(data.boutique ?? {}) };

  const liste = useMemo(() => soldes(data), [data]);
  const filtres = liste.filter(([c]) => c.toLowerCase().includes(q.toLowerCase()));

  const totalARecouvrer = liste.reduce((s, [, m]) => s + Math.max(m, 0), 0);
  const nbDebiteurs = liste.filter(([, m]) => m > 0).length;
  const mois = aujourdhui().slice(0, 7);
  const encaisseMois = data.paiements.filter(p => p.date.startsWith(mois)).reduce((s, p) => s + p.montant, 0);

  const encaisser = (client: string, du: number, montantFixe?: number) => {
    const montant = montantFixe ?? Number(saisie[client]);
    if (!(montant > 0) || montant > du) {
      return notifier(`Saisissez un montant entre 1 et ${fcfa(du)}.`, "warning");
    }
    maj({
      ...data,
      paiements: [{ id: uid(), date: aujourdhui(), client, montant, mode }, ...data.paiements],
    });
    setSaisie({ ...saisie, [client]: "" });
    notifier(`Versement de ${fcfa(montant)} enregistré pour ${client}.`);
  };

  const relancerWhatsApp = (client: string, du: number) => {
    const msg = `Bonjour ${client}, sauf erreur de notre part, votre solde restant auprès de *${boutique.nom}* s’élève à *${fcfa(du)}*. Merci de nous contacter pour le règlement. Excellente journée !`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };

  const supprimerPaiement = (id: string, client: string, montant: number) => {
    confirmer({
      titre: "Supprimer ce versement ?",
      message: `Le versement de ${fcfa(montant)} reçu de ${client} sera annulé et son solde sera recalculé.`,
      confirmLabel: "Supprimer",
      danger: true,
      onConfirm: () => {
        maj({ ...data, paiements: data.paiements.filter(x => x.id !== id) });
        notifier("Versement supprimé.", "info");
      },
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Crédits clients"
        subtitle="Suivez les ventes à crédit, encaissez les versements et relancez vos clients via WhatsApp"
        actions={
          <select value={mode} onChange={e => setMode(e.target.value as ModePaiement)} className="w-auto py-2" aria-label="Mode d’encaissement">
            {MODES_PAIEMENT.map(m => <option key={m} value={m}>Encaisser par : {m}</option>)}
          </select>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total à recouvrer" value={fcfa(totalARecouvrer)} sub={`${nbDebiteurs} client(s) débiteur(s)`} icon={<IconUsers size={20} />} tone={totalARecouvrer > 0 ? "rose" : "emerald"} />
        <StatCard label="Encaissé ce mois" value={fcfa(encaisseMois)} sub="Règlements clients reçus" icon={<IconCheck size={20} />} tone="emerald" />
        <StatCard label="Clients suivis" value={String(liste.length)} sub="Avec solde ouvert ou avance" icon={<IconUsers size={20} />} tone="sky" />
      </div>

      <div className="relative">
        <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
        <input placeholder="Rechercher un client…" value={q} onChange={e => setQ(e.target.value)} className="pl-10" />
      </div>

      {filtres.length === 0 ? (
        <EmptyState
          icon={<IconUsers size={24} />}
          title="Aucun crédit en cours"
          text="Les ventes partiellement payées avec un nom de client apparaîtront automatiquement ici."
        />
      ) : (
        <div className="space-y-3">
          {filtres.map(([client, du]) => (
            <div key={client} className="carte flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white uppercase">
                  {client.slice(0, 2)}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{client}</p>
                  <span className={`badge mt-0.5 ${du > 0 ? "badge-danger" : "badge-success"}`}>
                    {du > 0 ? `Doit ${fcfa(du)}` : `Avance de ${fcfa(-du)}`}
                  </span>
                </div>
              </div>

              {du > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    placeholder="Montant"
                    aria-label={`Versement de ${client}`}
                    value={saisie[client] ?? ""}
                    onChange={e => setSaisie({ ...saisie, [client]: e.target.value })}
                    className="w-32"
                  />
                  <button className="btn" onClick={() => encaisser(client, du)}>Encaisser</button>
                  <button className="btn-secondary" onClick={() => encaisser(client, du, du)}>Solder</button>
                  <button
                    className="btn-success px-3"
                    onClick={() => relancerWhatsApp(client, du)}
                    title="Envoyer un rappel sur WhatsApp"
                  >
                    <IconMessage size={16} />
                    <span className="hidden sm:inline">Relancer</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Payment History */}
      <div className="carte space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Historique des versements reçus ({data.paiements.length})</h3>
        {data.paiements.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">Aucun versement enregistré pour le moment.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.paiements.map(p => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <span className="font-bold text-slate-900">{p.client}</span>
                  <span className="ml-2 text-xs text-slate-500">{formatDateFR(p.date)} · {p.mode ?? "Espèces"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums font-bold text-emerald-700">+{fcfa(p.montant)}</span>
                  <button className="btn-ghost text-rose-600 hover:bg-rose-50" onClick={() => supprimerPaiement(p.id, p.client, p.montant)} aria-label="Supprimer">
                    <IconTrash size={14} />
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
