# Parcours

Application web de critique de design. Elle part uniquement des écrans: captures PNG/JPG, ou un lien Figma si le token serveur le permet.

Dépôt: [sylvienguyen75/critique-n-QA-copilot](https://github.com/sylvienguyen75/critique-n-QA-copilot)

Elle ne dépend pas de Cursor. Cursor sert seulement à écrire le code. L'app tourne ensuite comme n'importe quel site Next.js.

## V1

1. Importer des captures PNG/JPG.
2. Identifier les écrans, actions visibles, états apparents.
3. Proposer un graphe de navigation et les destinations inconnues.
4. Produire une analyse QA qui sépare les constats observables des hypothèses.

## V2

1. Prévisualiser un fichier Figma, ou le prototype d'exemple.
2. Choisir les frames à analyser.
3. Lire les transitions de prototype et les marquer comme observées.
4. Exporter le rapport QA en Markdown.

Un état absent des captures n'est jamais présenté comme un manque certain. Il est proposé comme hypothèse, avec la raison de le vérifier.

## Lancer en local

```bash
npm install
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

Sans clé, **Essayer le parcours d'exemple** et **Essayer le prototype d'exemple** montrent le produit.

Pour analyser vos propres écrans, copier `.env.example` vers `.env.local` et renseigner `AI_GATEWAY_API_KEY`.

Pour un vrai fichier Figma, ajouter `FIGMA_ACCESS_TOKEN`.

## Mettre en ligne

1. Pousser ce dépôt sur GitHub.
2. Importer le dépôt dans Vercel, ou un autre hébergeur Node.js.
3. Ajouter les variables d'environnement côté serveur.
4. Déployer. L'URL publique est l'app, indépendante de Cursor.

Ne jamais mettre les clés dans le code, ni dans une variable `NEXT_PUBLIC_`.

## Choix techniques

- Next.js pour une seule app: interface + routes serveur.
- Les clés restent sur le serveur. Le navigateur n'appelle jamais le modèle ni Figma directement.
- L'analyse demande une sortie structurée, validée par un schéma.
- V1: import d'images. V2: Figma + prototype. Les transitions définies priment sur les inférences.
