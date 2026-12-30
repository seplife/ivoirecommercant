import { useCallback, useState, type FormEvent } from "react";
import { BOUTIQUE_DEFAUT, soldes, soldesFournisseurs, uid, useData, type Boutique, type ToastType } from "./store";
import {
  IconCart, IconClose, IconDashboard, IconMenu, IconMic, IconPackage, IconReceipt,
  IconSettings, IconStore, IconTrending, IconTruck, IconUsers, IconWallet,
} from "./components/Icons";
import { ConfirmModal, Modal, ToastContainer, type Toast } from "./components/UI";
import Tableau from "./pages/Tableau";
import Ventes from "./pages/Ventes";
import NoteVocale from "./pages/NoteVocale";
import Stock from "./pages/Stock";
import Depenses from "./pages/Depenses";
import Credits from "./pages/Credits";
import Fournisseurs from "./pages/Fournisseurs";
import Caisse from "./pages/Caisse";
import Conseils from "./pages/Conseils";

export type PageId =
  | "Tableau de bord"
  | "Ventes"
  | "Note vocale"
  | "Stock"
  | "Dépenses"
  | "Crédits clients"
  | "Fournisseurs"
  | "Caisse"
  | "Prix et rentabilité";

type NavItem = { id: PageId; label: string; short: string; icon: typeof IconDashboard; group: "Principal" | "Gestion" | "Analyse" };

const NAV: NavItem[] = [
  { id: "Tableau de bord", label: "Tableau de bord", short: "Accueil", icon: IconDashboard, group: "Principal" },
  { id: "Ventes", label: "Ventes & Caisse rapide", short: "Ventes", icon: IconCart, group: "Principal" },
  { id: "Note vocale", label: "Note vocale", short: "Vocal", icon: IconMic, group: "Principal" },
  { id: "Stock", label: "Stock & Articles", short: "Stock", icon: IconPackage, group: "Principal" },
  { id: "Dépenses", label: "Dépenses", short: "Dépenses", icon: IconReceipt, group: "Gestion" },
  { id: "Crédits clients", label: "Crédits clients", short: "Crédits", icon: IconUsers, group: "Gestion" },
  { id: "Fournisseurs", label: "Fournisseurs", short: "Fournis.", icon: IconTruck, group: "Gestion" },
  { id: "Caisse", label: "Journal de caisse", short: "Caisse", icon: IconWallet, group: "Analyse" },
  { id: "Prix et rentabilité", label: "Prix & rentabilité", short: "Prix", icon: IconTrending, group: "Analyse" },
];

const GROUPS = ["Principal", "Gestion", "Analyse"] as const;
const MOBILE_TABS: PageId[] = ["Tableau de bord", "Ventes", "Note vocale", "Stock"];

export default function App() {
  const { data, erreur, maj, restaurer } = useData();
  const [page, setPage] = useState<PageId>("Tableau de bord");
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<{
    titre: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const boutique = { ...BOUTIQUE_DEFAUT, ...(data.boutique ?? {}) };
  const [formBoutique, setFormBoutique] = useState<Boutique>(boutique);

  const notifier = useCallback((msg: string, type: ToastType = "success") => {
    const id = uid();
    setToasts(prev => [...prev.slice(-3), { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
  }, []);

  const confirmer = useCallback((opts: { titre: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void }) => {
    setConfirmState(opts);
  }, []);

  const allerVers = (id: PageId) => {
    setPage(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const ouvrirParametres = () => {
    setFormBoutique({ ...BOUTIQUE_DEFAUT, ...(data.boutique ?? {}) });
    setMenuOpen(false);
    setSettingsOpen(true);
  };

  const enregistrerBoutique = (e: FormEvent) => {
    e.preventDefault();
    maj({ ...data, boutique: { ...formBoutique, nom: formBoutique.nom.trim() || "IvoireCommerçant" } });
    setSettingsOpen(false);
    notifier("Informations de la boutique enregistrées.");
  };

  // Live alert counters for sidebar badges
  const alertesStock = data.produits.filter(p => p.stock <= p.seuil).length;
  const nbCredits = soldes(data).filter(([, m]) => m > 0).length;
  const nbDettesFourn = soldesFournisseurs(data).filter(([, m]) => m > 0).length;

  const badgePour = (id: PageId) => {
    if (id === "Stock" && alertesStock > 0) return { n: alertesStock, cls: "bg-amber-400 text-slate-950" };
    if (id === "Crédits clients" && nbCredits > 0) return { n: nbCredits, cls: "bg-rose-500 text-white" };
    if (id === "Fournisseurs" && nbDettesFourn > 0) return { n: nbDettesFourn, cls: "bg-sky-500 text-white" };
    return null;
  };

  const p = { data, maj, notifier, confirmer };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-100">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <button onClick={() => allerVers("Tableau de bord")} className="flex min-w-0 items-center gap-2.5 text-left">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-navy-950 shadow-sm">
            <IconStore size={20} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight text-white">{boutique.nom}</p>
            <p className="truncate text-[11px] font-medium text-amber-300/90">Gestion commerciale</p>
          </div>
        </button>
        <button onClick={() => setMenuOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Fermer le menu">
          <IconClose size={18} />
        </button>
      </div>

      {/* Quick Action */}
      <div className="space-y-2 px-3 pt-4 pb-2">
        <button
          onClick={() => allerVers("Ventes")}
          className="btn w-full justify-center shadow-md"
        >
          <IconCart size={16} />
          Nouvelle vente
        </button>
        <button
          onClick={() => allerVers("Note vocale")}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-white/8 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-white/14"
        >
          <IconMic size={15} />
          Dicter une vente
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Navigation principale">
        {GROUPS.map(group => (
          <div key={group}>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">{group}</p>
            <div className="space-y-1">
              {NAV.filter(n => n.group === group).map(item => {
                const Icon = item.icon;
                const actif = page === item.id;
                const badge = badgePour(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => allerVers(item.id)}
                    aria-current={actif ? "page" : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                      actif
                        ? "bg-white/14 text-white shadow-inner ring-1 ring-white/10"
                        : "text-slate-300 hover:bg-white/8 hover:text-white"
                    }`}
                  >
                    <Icon size={18} className={actif ? "text-amber-400" : "text-slate-400"} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge && (
                      <span className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Settings */}
      <div className="border-t border-white/10 p-3">
        <button
          onClick={ouvrirParametres}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/8 hover:text-white"
        >
          <IconSettings size={18} className="text-slate-400" />
          <span>Ma boutique &amp; paramètres</span>
        </button>
        <p className="mt-2 px-3 text-[10px] text-slate-500">Données enregistrées localement</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 shadow-xl lg:block print:hidden">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]" onClick={() => setMenuOpen(false)} />
          <div className="relative h-full w-72 max-w-[85vw] shadow-2xl">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Mobile / Tablet Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-2 border-amber-400 bg-navy-950 px-3 py-2.5 text-white shadow-sm lg:hidden print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={() => setMenuOpen(true)}
            className="rounded-xl p-2 text-slate-200 hover:bg-white/10"
            aria-label="Ouvrir le menu"
          >
            <IconMenu size={20} />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold leading-tight">{boutique.nom}</p>
            <p className="truncate text-[11px] text-amber-300">{NAV.find(n => n.id === page)?.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => allerVers("Note vocale")}
            className="rounded-xl p-2 text-amber-300 hover:bg-white/10"
            aria-label="Note vocale"
          >
            <IconMic size={19} />
          </button>
          <button
            onClick={ouvrirParametres}
            className="rounded-xl p-2 text-slate-200 hover:bg-white/10"
            aria-label="Paramètres"
          >
            <IconSettings size={19} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-h-screen pb-24 lg:ml-64 lg:pb-10 print:m-0 print:p-0">
        <div className="mx-auto max-w-6xl space-y-5 p-3.5 sm:p-6 print:max-w-none print:p-0">
          {erreur && (
            <div role="alert" className="carte flex items-center gap-3 border-rose-200 bg-rose-50 text-sm font-medium text-rose-800 print:hidden">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />
              {erreur}
            </div>
          )}

          {page === "Tableau de bord" && (
            <Tableau {...p} restaurer={restaurer} naviguer={allerVers} ouvrirParametres={ouvrirParametres} />
          )}
          {page === "Ventes" && <Ventes {...p} />}
          {page === "Note vocale" && <NoteVocale {...p} />}
          {page === "Stock" && <Stock {...p} />}
          {page === "Dépenses" && <Depenses {...p} />}
          {page === "Crédits clients" && <Credits {...p} />}
          {page === "Fournisseurs" && <Fournisseurs {...p} />}
          {page === "Caisse" && <Caisse {...p} />}
          {page === "Prix et rentabilité" && <Conseils {...p} />}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,41,74,0.06)] backdrop-blur lg:hidden print:hidden"
        aria-label="Accès rapide"
      >
        {MOBILE_TABS.map(id => {
          const item = NAV.find(n => n.id === id)!;
          const Icon = item.icon;
          const actif = page === id;
          const badge = badgePour(id);
          return (
            <button
              key={id}
              onClick={() => allerVers(id)}
              className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold ${
                actif ? "text-navy-900" : "text-slate-500"
              }`}
            >
              <div className={`relative rounded-xl px-3 py-1 transition-colors ${actif ? "bg-amber-400/25 text-navy-900" : ""}`}>
                <Icon size={19} />
                {badge && (
                  <span className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ${badge.cls.includes("amber") ? "bg-amber-500" : "bg-rose-500"}`} />
                )}
              </div>
              <span>{item.short}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMenuOpen(true)}
          className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold ${
            !MOBILE_TABS.includes(page) ? "text-navy-900" : "text-slate-500"
          }`}
        >
          <div className={`rounded-xl px-3 py-1 ${!MOBILE_TABS.includes(page) ? "bg-amber-400/25 text-navy-900" : ""}`}>
            <IconMenu size={19} />
          </div>
          <span>Plus</span>
        </button>
      </nav>

      {/* Boutique Settings Modal */}
      <Modal open={settingsOpen} title="Ma boutique &amp; reçus" onClose={() => setSettingsOpen(false)}>
        <form onSubmit={enregistrerBoutique} className="space-y-4">
          <label>
            Nom de la boutique
            <input
              required
              placeholder="Ex. Quincaillerie Espoir"
              value={formBoutique.nom}
              onChange={e => setFormBoutique({ ...formBoutique, nom: e.target.value })}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Téléphone (affiché sur le reçu)
              <input
                type="tel"
                placeholder="+225 07 00 00 00 00"
                value={formBoutique.telephone}
                onChange={e => setFormBoutique({ ...formBoutique, telephone: e.target.value })}
              />
            </label>
            <label>
              Quartier / Ville
              <input
                placeholder="Ex. Cocody, Abidjan"
                value={formBoutique.adresse}
                onChange={e => setFormBoutique({ ...formBoutique, adresse: e.target.value })}
              />
            </label>
          </div>
          <label>
            Message en bas du reçu
            <textarea
              rows={2}
              placeholder="Merci de votre visite !"
              value={formBoutique.messageRecu}
              onChange={e => setFormBoutique({ ...formBoutique, messageRecu: e.target.value })}
            />
          </label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={() => setSettingsOpen(false)}>Annuler</button>
            <button type="submit" className="btn-primary">Enregistrer</button>
          </div>
        </form>
      </Modal>

      {/* Global Feedback */}
      <ConfirmModal state={confirmState} onClose={() => setConfirmState(null)} />
      <ToastContainer toasts={toasts} onClose={id => setToasts(prev => prev.filter(t => t.id !== id))} />
    </div>
  );
}
