# Parcours

Application web de critique de design. Elle part uniquement des écrans: captures PNG/JPG, ou un lien Figma si le token serveur le permet.

Dépôt: [sylvienguyen75/critique-n-QA-copilot](https://github.com/sylvienguyen75/critique-n-QA-copilot)

Elle ne dépend pas de Cursor. Cursor sert seulement à écrire le code. L'app tourne ensuite comme n'importe quel site Next.js.

## Ce que fait la V1

1. Importer des captures, ou un fichier Figma accessible.
2. Identifier les écrans, actions visibles, états apparents.
3. Proposer un graphe de navigation et les destinations inconnues.
4. Produire une analyse QA qui sépare les constats observables des hypothèses.

Un état absent des captures n'est jamais présenté comme un manque certain. Il est proposé comme hypothèse, avec la raison de le vérifier.

## Lancer en local

```bash
npm install
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

Sans clé, le bouton **Essayer le parcours d'exemple** montre le parcours complet.

Pour analyser vos propres écrans, copier `.env.example` vers `.env.local` et renseigner `AI_GATEWAY_API_KEY`.

Pour Figma, ajouter `FIGMA_ACCESS_TOKEN`.

## Mettre en ligne

1. Pousser ce dépôt sur GitHub.
2. Importer le dépôt dans Vercel, ou un autre hébergeur Node.js.
3. Ajouter les variables d'environnement côté serveur.
4. Déployer. L'URL publique est l'app, indépendante de Cursor.

Ne jamais mettre les clés dans le code, ni dans une variable `NEXT_PUBLIC_`.

## Choix techniques

- Next.js pour une seule app: interface + routes serveur.
- Les clés restent sur le serveur. Le navigateur n'appelle jamais le modèle ni Figma directement.
- L'analyse demande une sortie structurée, validée par un schéma. L'interface n'affiche pas du texte libre non contrôlé.
- L'import d'images est la priorité 1. Figma est la priorité 2. Les interactions de prototype sont lues quand le fichier les expose.
