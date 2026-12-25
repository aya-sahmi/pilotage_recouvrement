# React + Vite

## Import des performances

L'import associe chaque ligne à un gestionnaire existant. Les lignes dont le
gestionnaire n'est pas reconnu sont ignorées et affichées avec leur numéro
après l'import. Les compteurs de l'historique indiquent le nombre de lignes
importées et ignorées. Si aucun gestionnaire n'est reconnu, aucun import n'est
enregistré.

Chaque import réussi de classement des gestionnaires, responsables ou clients
remplace les données et l'historique précédents du même type. Les encaissements
fonctionnent également par remplacement. Un échec conserve l'import précédent ;
les imports de portefeuille ne sont pas concernés.

## Déploiement Netlify

Attention : aucune authentification n'est prévue dans ce projet. Le site et
les API, notamment l'import et la suppression de données, seront accessibles
publiquement. Protégez-les avant de les utiliser avec des données réelles.

1. Connectez le dépôt à Netlify, avec le répertoire de base à la racine.
   `netlify.toml` construit le frontend et les fonctions backend.
2. Dans Supabase Storage, créez un bucket **privé** et réglez les limites
   globale et du bucket pour accepter les fichiers souhaités (maximum Free :
   50 Mo). Les imports Netlify acceptent uniquement `.xlsx`, jusqu'à
   50 000 000 octets.
3. Configurez sur Netlify les variables d'environnement serveur `DATABASE_URL`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_IMPORT_BUCKET`,
   `THREECX_API_URL`, `THREECX_CLIENT_ID` et `THREECX_CLIENT_SECRET`.
   Les clés secrètes ne doivent jamais être préfixées par `VITE_`.
   L'utilisateur PostgreSQL doit pouvoir créer la table `netlify_import_jobs`.
4. Supprimez l'ancienne variable `VITE_API_URL` pointant vers Cloudflare, ou
   définissez-la à `/api`, puis redéployez pour que le frontend utilise les
   fonctions du même site. Vérifiez `/api/health`, l'accès à 3CX et un import.

Les fichiers sont envoyés directement vers le bucket avec une URL temporaire ;
le traitement se fait en arrière-plan et ne peut pas dépasser 15 minutes.
En cas d'interruption ou de dépassement du délai, vérifiez l'historique avant
de relancer : certains imports peuvent avoir été partiellement enregistrés.
Les fichiers temporaires normalement supprimés après traitement peuvent rester
dans le bucket si le transfert ou la fonction est interrompu ; surveillez et
nettoyez le bucket manuellement. Les limites et la disponibilité du plan
Netlify/Supabase et la connectivité 3CX doivent être vérifiées sur le déploiement.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
