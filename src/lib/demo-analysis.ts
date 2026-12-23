import type { Analysis } from "./schema";

export const SAMPLE_FILES = [
  { id: "s1", name: "Accueil", file: "01-accueil.png" },
  { id: "s2", name: "Carte", file: "02-carte.png" },
  { id: "s3", name: "Panier", file: "03-panier.png" },
  { id: "s4", name: "Paiement", file: "04-paiement.png" },
  { id: "s5", name: "Paiement en cours", file: "05-paiement-en-cours.png" },
] as const;

export const demoAnalysis: Analysis = {
  summary:
    "Les cinq captures décrivent un parcours de commande en boutique : accueil, carte, panier, formulaire de paiement, puis un écran d'attente bancaire. La confirmation, l'échec et plusieurs états vides n'apparaissent pas dans les images fournies.",
  screens: [
    {
      id: "s1",
      name: "Accueil",
      role: "Point d'entrée du parcours de commande",
      apparentState: "Utilisateur connecté, commande du jour mise en avant",
      interactiveElements: [
        { label: "Voir la carte", kind: "button" },
        { label: "Reprendre une commande", kind: "button" },
      ],
      observations: [
        "Le nom du compte Camille R. est visible.",
        "Deux actions principales sont proposées, sans indication de destination.",
      ],
    },
    {
      id: "s2",
      name: "Carte",
      role: "Sélection des boissons",
      apparentState: "Liste de produits avec action Ajouter",
      interactiveElements: [
        { label: "Ajouter", kind: "button" },
        { label: "Voir le panier · 2", kind: "button" },
      ],
      observations: [
        "Le panier indique déjà 2 articles.",
        "Chaque ligne a un bouton Ajouter identique.",
      ],
    },
    {
      id: "s3",
      name: "Panier",
      role: "Récapitulatif avant paiement",
      apparentState: "Panier rempli, total 8,20 €",
      interactiveElements: [
        { label: "Passer au paiement", kind: "button" },
        { label: "Continuer mes achats", kind: "button" },
      ],
      observations: [
        "Deux articles sont listés avec options.",
        "Aucune action de suppression ou de quantité n'est visible.",
      ],
    },
    {
      id: "s4",
      name: "Paiement",
      role: "Saisie des informations de commande",
      apparentState: "Formulaire prérempli, champs marqués d'un astérisque",
      interactiveElements: [
        { label: "Nom *", kind: "field", required: true },
        { label: "Heure de retrait *", kind: "field", required: true },
        { label: "Carte *", kind: "field", required: true },
        { label: "Payer 8,20 €", kind: "button" },
      ],
      observations: [
        "Trois champs portent un astérisque, donc un caractère obligatoire apparent.",
        "Le texte indique qu'aucun message d'erreur n'est visible.",
      ],
    },
    {
      id: "s5",
      name: "Paiement en cours",
      role: "État d'attente après le paiement",
      apparentState: "Chargement, connexion à la banque",
      interactiveElements: [],
      observations: [
        "L'écran demande de ne pas fermer la page.",
        "Aucune action d'annulation n'est visible.",
      ],
    },
  ],
  flows: [
    {
      id: "f1",
      name: "Commander et payer",
      steps: ["s1", "s2", "s3", "s4", "s5"],
      confidence: "high",
      rationale:
        "Les titres, le total du panier et l'enchaînement carte → panier → paiement forment une séquence cohérente.",
    },
  ],
  edges: [
    {
      from: "s1",
      to: "s2",
      action: "Voir la carte",
      status: "inferred",
      rationale:
        "L'accueil propose cette action, et l'écran suivant s'appelle Carte. Le lien n'est pas prouvé par un prototype.",
    },
    {
      from: "s1",
      to: null,
      action: "Reprendre une commande",
      status: "unknown",
      rationale:
        "Aucun écran importé ne montre une commande passée ou un historique.",
    },
    {
      from: "s2",
      to: "s3",
      action: "Voir le panier · 2",
      status: "inferred",
      rationale: "Le libellé du bouton correspond au titre de l'écran Panier.",
    },
    {
      from: "s3",
      to: "s4",
      action: "Passer au paiement",
      status: "inferred",
      rationale: "Le bouton nomme explicitement le paiement, écran suivant fourni.",
    },
    {
      from: "s3",
      to: "s2",
      action: "Continuer mes achats",
      status: "inferred",
      rationale: "Retour probable vers la carte, non confirmé par une interaction définie.",
    },
    {
      from: "s4",
      to: "s5",
      action: "Payer 8,20 €",
      status: "inferred",
      rationale:
        "L'écran d'attente bancaire suit logiquement le bouton Payer, sans preuve de transition.",
    },
    {
      from: "s5",
      to: null,
      action: "Fin du traitement bancaire",
      status: "unknown",
      rationale:
        "Aucun écran de succès, d'échec ou de reçu n'a été importé.",
    },
  ],
  findings: [
    {
      id: "o1",
      kind: "observation",
      category: "ambiguity",
      title: "Actions visibles sans écran cible identifié",
      detail:
        "« Reprendre une commande » sur l'accueil et la fin du paiement en cours n'ont pas d'écran correspondant parmi les captures.",
      whyItMatters:
        "Un développeur ne peut pas savoir quelle vue construire, ni quel état afficher après la banque.",
      relatedScreens: ["s1", "s5"],
    },
    {
      id: "o2",
      kind: "observation",
      category: "inconsistency",
      title: "Panier déjà rempli dès la carte",
      detail:
        "La capture Carte affiche le bouton « Voir le panier · 2 ». L'accueil, lui, ne montre aucun article déjà ajouté.",
      whyItMatters:
        "Les deux captures ne montrent pas le même moment du panier. Il faut confirmer si c'est voulu avant de figer le parcours.",
      relatedScreens: ["s1", "s2"],
    },
    {
      id: "h1",
      kind: "hypothesis",
      category: "missing-state",
      title: "Confirmation de commande absente des captures",
      detail:
        "Après « Paiement en cours », aucun écran de succès, de numéro de commande ou de reçu n'est présent.",
      whyItMatters:
        "L'absence dans l'import ne prouve pas que l'écran n'existe pas. Elle signale seulement qu'il faut le vérifier avant le développement.",
      relatedScreens: ["s5"],
    },
    {
      id: "h2",
      kind: "hypothesis",
      category: "missing-state",
      title: "Erreur de validation ou échec bancaire non représenté",
      detail:
        "Le formulaire a des champs obligatoires apparents, et le paiement dépend d'une banque. Aucune capture ne montre un champ invalide, un refus de carte ou une erreur serveur.",
      whyItMatters:
        "Ces états changent le texte, les actions de reprise et parfois le parcours. Ils se conçoivent avant le développement, pas après.",
      relatedScreens: ["s4", "s5"],
    },
    {
      id: "h3",
      kind: "hypothesis",
      category: "alternate-path",
      title: "Annulation, retour et panier vide à envisager",
      detail:
        "Le panier n'a pas d'état vide, le paiement en cours n'a pas d'annulation, et le retour arrière n'est visible nulle part.",
      whyItMatters:
        "Un utilisateur interrompt souvent une commande. Sans ces chemins, le produit réel improvisera.",
      relatedScreens: ["s3", "s4", "s5"],
    },
    {
      id: "h4",
      kind: "hypothesis",
      category: "missing-screen",
      title: "Session expirée ou droit insuffisant",
      detail:
        "L'accueil montre un compte nommé. Aucune capture ne montre une déconnexion, une session expirée ou un paiement refusé pour permission.",
      whyItMatters:
        "Ces cas n'apparaissent que si on les cherche. L'outil les propose comme questions, pas comme défauts constatés.",
      relatedScreens: ["s1", "s4"],
    },
  ],
  questions: [
    "Que se passe-t-il après « Connexion à la banque » si le paiement réussit ?",
    "Où mène « Reprendre une commande » ?",
    "Le compteur « panier · 2 » sur la carte est-il un état déjà avancé du même scénario ?",
    "Comment l'utilisateur corrige-t-il un champ obligatoire vide ou une carte refusée ?",
    "Peut-on annuler pendant l'attente bancaire ?",
    "Existe-t-il un panier vide, et que voit-on alors ?",
  ],
};
