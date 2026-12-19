SHADOWDARK — TIMER DE TORCHE (CLOUDFLARE)

Cette version est adaptée à Cloudflare Workers et Durable Objects.
Elle utilise une salle unique permanente :
- écran MJ : ouvrir l'adresse principale, configurer un mot de passe MJ lors du premier accès, puis se connecter ;
- écran joueur : lien permanent terminé par ?player=1 ;
- état de la torche conservé dans le stockage du Durable Object, même après redémarrage du Worker.

DÉPLOIEMENT
Le dépôt doit contenir à sa racine : package.json, wrangler.jsonc, src/ et public/.
Dans Cloudflare Workers & Pages, le projet doit être relié au dépôt GitHub contenant ces fichiers.
Commande de déploiement : npx wrangler deploy
Commande de build : laisser vide.
Le fichier wrangler.jsonc crée la liaison Durable Object TORCH_ROOM et son stockage SQLite.

IMPORTANT
Ne pas déployer cette version en gardant les anciens fichiers Node.js à la racine.
Le premier accès à l'adresse principale permet de créer le mot de passe MJ (6 caractères minimum).
Les joueurs utilisent uniquement le lien ?player=1. Ne leur communique pas l'adresse principale réservée au MJ.
